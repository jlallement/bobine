import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'
import { REVIEW_BRIEF_LEAD, type Review } from '@shared/review'
import { childContext, childNews } from '@shared/children'
import { splitRoleBrief } from '@shared/roles'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { REVIEW_BRIEF_LEAD as MOCK_LEAD } from '../../mock-agent/agent.mts'
import type { AgentProfile } from '../agent/profiles'
import { Worktrees, type HeldWorktree } from '../changes/worktrees'
import { queuedGit, withGitLanguage } from '../git/git-queue'
import { runCommand } from '../simulator/run'
import { childrenToolsModule } from '../mcp/children-tools'
import { AppToolServer } from '../mcp/tool-server'
import { ChildConversations } from './children'
import { reviewHandlers } from './children-review'
import { ConversationManager } from './manager'
import { until } from './manager-until'
import { builtinRoles } from '../roles/builtin'
import { startRoleChildren } from '../roles/invoke'
import type { RoleView } from '@shared/roles'

/** Gestionnaire de l'essai en cours (un seul par essai), suivi par `waitFor`. */
let current: ConversationManager | undefined

/**
 * Attente sur évènement du gestionnaire de l'essai (`until`, comme `children.test.ts`) : pas de
 * sondage toutes les 10 ms. Mesuré (30 passages, 4 en parallèle) : chaque attente dure moins
 * d'une seconde, y compris les départs ratés. Délai sous celui d'un essai (15 s) : un échec dit
 * ce qui était attendu plutôt qu'un essai coupé.
 */
function waitFor(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  if (!current) throw new Error('waitFor : aucun gestionnaire')
  return until(current, predicate, predicate.toString(), timeoutMs)
}

const stops: (() => void)[] = []
afterEach(() => {
  for (const stop of stops.splice(0)) stop()
})

/** Dépôt git jetable, gestionnaire sur l'agent factice, filles et relectures branchées. */
async function environment() {
  const root = mkdtempSync(join(tmpdir(), 'relecture-'))
  const repo = realpathSync(mkdtempSync(join(tmpdir(), 'relecture-depot-')))
  // Config git de l'essai, la même partout (fiche 267, CI rouge du 2026-11-20) : la portée
  // d'office ne prend que les commits de l'utilisateur (`git config user.email`). La config
  // globale de la machine est remplacée par celle d'un autre (comme la CI, qui pose la sienne) ;
  // l'identité de l'essai est celle du dépôt, qui fait ses commits.
  const globalConfig = join(root, 'gitconfig-global')
  writeFileSync(globalConfig, '[user]\n\tname = Autre\n\temail = autre@example.invalid\n')
  const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: globalConfig, GIT_CONFIG_NOSYSTEM: '1' }
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', env: gitEnv }).trim()
  writeFileSync(join(repo, 'README.md'), '# Carnet\n\nVersion 1\n\n## Utilisation\n')
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 't')
  git('config', 'user.email', 't@example.invalid')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  /** Tout ajouté puis commité, daté de maintenant + `offset` s (dates de git à la seconde). */
  const commitAt = (message: string, offset: number) => {
    const date = `@${Math.floor(Date.now() / 1000) + offset} +0000`
    git('add', '.')
    execFileSync('git', ['commit', '-q', '-m', message], {
      cwd: repo,
      env: { ...gitEnv, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date }
    })
    return git('rev-parse', 'HEAD')
  }
  const mock = (id: string, scenario: string): AgentProfile => ({
    id,
    label: `Factice ${id}`,
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', join(root, 's')],
    env: {},
    childModelChoice: 'ask'
  })
  const toolServer = new AppToolServer()
  await toolServer.start()
  let children: ChildConversations | undefined = undefined
  // Le git de Bobine sous la même config que celui de l'essai.
  const run = queuedGit(withGitLanguage(runCommand, () => gitEnv))
  const manager: ConversationManager = new ConversationManager({
    profiles: [
      mock('modifs', 'modifications'),
      mock('echo', 'echo'),
      { ...mock('casse', 'echo'), command: join(root, 'agent-introuvable') }
    ],
    toolServer,
    toolModules: [childrenToolsModule(() => children)],
    keepLive: (id) => children?.keepLive(id) ?? false,
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: repo,
    neutralFolder: repo,
    pathEnv: () => process.env['PATH'],
    worktrees: new Worktrees(run, 'git', {
      // Comme l'app : la vraie liste des worktrees tenus (revue B v3 D6).
      held: (): HeldWorktree[] => manager.heldWorktrees()
    }),
    agentHome: mkdtempSync(join(tmpdir(), 'maison-vide-'))
  })
  current = manager
  // Les rôles fournis par Bobine (fiche 223), dont Code reviewer.
  const roles: RoleView[] = builtinRoles().map((role) => ({ ...role, enabled: true }))
  children = new ChildConversations(manager, {
    run,
    roles: { active: () => roles, find: (_dir, name) => roles.find((r) => r.name === name) }
  })
  const module = children
  const reviewModule = module.reviews
  manager.subscribe({
    event: (payload) => module.onEvent(payload),
    deleted: (id) => module.forget(id)
  })
  stops.push(() => {
    manager.stopAll()
    toolServer.stop()
  })
  const items = (id: string) => manager.view(id).transcript.items
  const card = (id: string): Review | undefined => {
    const item = items(id).findLast((i) => i.kind === 'review')
    return item?.kind === 'review' ? item : undefined
  }
  /** Conversation de départ (agent `modifications`) : README.md modifié, src/app.js créé. */
  const author = async () => {
    const id = manager.state().activeId
    await manager.startActive()
    await manager.prompt(id, 'Mets à jour le carnet')
    return id
  }
  const idle = (id: string) => waitFor(() => manager.view(id).summary.status === 'ready')
  return {
    repo,
    git,
    commitAt,
    manager,
    children: module,
    reviews: reviewModule,
    items,
    card,
    author,
    idle
  }
}

describe('relecture avant fusion (fiche 177)', () => {
  it('consigne de l’app reconnue par l’agent factice', () => {
    expect(MOCK_LEAD).toBe(REVIEW_BRIEF_LEAD)
  })

  it('relit le non commité dans le même dossier ; remarques par `report_findings`, code cité', async () => {
    const env = await environment()
    const author = await env.author()
    const reviewer = await env.reviews.start(author)
    // Fille de la conversation relue, dans son dossier, sans worktree ni branche.
    expect(reviewer.startedFrom?.id).toBe(author)
    expect(reviewer.reviewOf?.id).toBe(author)
    expect(reviewer.workspace).toBe(env.repo)
    expect(reviewer.branch).toBeUndefined()
    expect(env.children.role(reviewer.id)).toBe('reviewer')
    expect(env.card(author)).toMatchObject({ status: 'running', scope: 'uncommitted', files: 2 })
    await waitFor(() => env.items(reviewer.id).some((i) => i.kind === 'user'))
    // Fiche 265 : le rôle Code reviewer, en lecture seule ; sa consigne de relecture est dans le
    // bloc du rôle (repliée dans son fil), jamais affichée comme la demande.
    expect(reviewer.role).toMatchObject({ name: 'code-reviewer', readOnly: true })
    const first = env.items(reviewer.id).find((i) => i.kind === 'user')
    const opening = splitRoleBrief(first?.kind === 'user' ? first.text : '')
    // La demande à l'agent en anglais (ADR-0014) ; la bulle dans la langue de l'interface.
    expect(opening.request).toBe(t('review.ask.uncommitted', { count: 2, lng: 'en' }))
    expect(opening.brief).toContain(REVIEW_BRIEF_LEAD)
    expect(opening.brief).toContain('git diff HEAD')
    expect(opening.request).not.toContain(REVIEW_BRIEF_LEAD)
    // Dans le fil où la relecture est demandée : la bulle « @Code reviewer Relis … » qui nomme
    // la conversation relue, puis le lancement qui la nomme (carte-réponse, fiche 263).
    const bubble = env.items(author).find((i) => i.kind === 'role-request')
    expect(bubble).toMatchObject({
      text: t('review.ask.uncommitted', { count: 2 }),
      works: [
        {
          childId: reviewer.id,
          role: { name: 'code-reviewer', readOnly: true },
          review: { of: author }
        }
      ]
    })
    const started = env.items(author).find((i) => i.kind === 'child-started')
    expect(started).toMatchObject({
      childId: reviewer.id,
      request: bubble?.kind === 'role-request' ? bubble.requestId : 'x'
    })
    expect(started?.kind === 'child-started' && started.branch).toBeFalsy()
    expect(env.card(author)?.authorId).toBe(author)

    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(reviewer.id)
    const review = env.card(author)
    expect(review?.findings).toHaveLength(2)
    expect(review?.findings[0]).toMatchObject({
      id: `${reviewer.id}:1`,
      file: 'src/app.js',
      line: 2,
      severity: 'high',
      code: "  console.log('bonjour')"
    })
    expect(review?.findings[1]).toMatchObject({ line: 1, endLine: 3, severity: 'low' })
    expect(review?.findings[1]?.code.split('\n')).toHaveLength(3)
    expect(review?.summary).toBe('Une remarque haute à corriger.')
    // Dossier inchangé : rien de signalé ; une seule carte de relecture dans ce fil.
    expect(review?.changed).toBeUndefined()
    expect(env.items(author).filter((i) => i.kind === 'review')).toHaveLength(1)
    // Sa réponse, comme celle de tout travail qui a sa carte : entière, et transmise avec le
    // prochain message, ses remarques jointes (« Demander à … de corriger »).
    await waitFor(() =>
      env.items(author).some((i) => i.kind === 'child-report' && i.childId === reviewer.id)
    )
    const report = env.items(author).find((i) => i.kind === 'child-report')
    expect(report?.kind === 'child-report' && report.reply).toContain(
      'Une remarque haute à corriger.'
    )
    const context = childContext(childNews(env.items(author)), env.items(author), reviewer.id)
    expect(context).toContain('Structured review findings')
    expect(context).toContain('[high] src/app.js:2 — Le message est écrit en dur')
    expect(context).toContain('[low] src/app.js:1-3')
    // L'outil a répondu à l'agent (son résultat, dans la carte de l'outil) ; sa réponse est son avis.
    const tool = env.items(reviewer.id).find((i) => i.kind === 'tool')
    expect(JSON.stringify(tool)).toContain('2 finding(s) delivered')
    const reply = env.items(reviewer.id).findLast((i) => i.kind === 'agent')
    expect(reply?.kind === 'agent' && reply.text).toBe('Une remarque haute à corriger.')
    // Pas d'avis en double du garde-fou des rôles en lecture seule : la relecture a le sien.
    expect(
      env
        .items(reviewer.id)
        .some((i) => i.kind === 'notice' && i.message?.key === 'roles.notice.watchFailed')
    ).toBe(false)
  })

  it('« Répondre à Code reviewer » : même conversation, empreinte reprise au départ du tour', async () => {
    const env = await environment()
    const author = await env.author()
    const reviewer = await env.reviews.start(author)
    await waitFor(() =>
      env.items(author).some((i) => i.kind === 'child-report' && i.childId === reviewer.id)
    )
    await env.idle(reviewer.id)
    await env.reviews.settled(reviewer.id)
    // L'auteur corrige entre deux tours du relecteur : ce n'est pas le relecteur qui écrit.
    writeFileSync(join(env.repo, 'src', 'app.js'), 'export const corrige = true\n')
    // La suite relit sans rien écrire (l'agent factice de ce profil écrirait sinon).
    const again = 'Relis à nouveau\n/scenario relecture-vide'
    expect(env.children.reply(author, reviewer.id, again)).toBe('sent')
    await waitFor(() => env.items(author).filter((i) => i.kind === 'child-report').length === 2)
    await env.idle(reviewer.id)
    await env.reviews.settled(reviewer.id)
    // Bulle de suite dans le fil de l'auteur ; la suite part au même relecteur.
    expect(
      env.items(author).some((i) => i.kind === 'role-request' && i.followUp && i.text === again)
    ).toBe(true)
    expect(
      env
        .items(reviewer.id)
        .filter((i) => i.kind === 'user')
        .map((i) => i.kind === 'user' && i.text)
    ).toContain(again)
    await waitFor(() => env.card(author)?.status === 'reported')
    expect(env.card(author)?.changed).toBeUndefined()
  })

  it('un relecteur qui écrit dans le dossier est signalé ; un relecteur muet aussi', async () => {
    const env = await environment()
    const author = await env.author()
    const writer = await env.reviews.start(author, { focus: '/scenario relecture-modifie' })
    await waitFor(() => env.card(author)?.changed === true)
    expect(
      env
        .items(writer.id)
        .some((i) => i.kind === 'notice' && i.message?.key === 'roles.notice.folderChanged')
    ).toBe(true)
    await env.idle(writer.id)
    // Une relecture de plus : le fichier écrit compte désormais parmi les modifications.
    const mute = await env.reviews.start(author, { focus: '/scenario relecture-muette' })
    await waitFor(
      () => env.card(author)?.reviewId === mute.id && env.card(author)?.status === 'silent'
    )
    // Relecture rendue en texte libre : gardée sur la carte, pour ne pas la perdre.
    expect(env.card(author)?.reply).toBe('J’ai relu : ça me semble correct.')
  })

  it('la fille d’une mère est relue par sa sœur, sur sa branche depuis son départ', async () => {
    const env = await environment()
    const mother = env.manager.state().activeId
    await env.manager.startActive()
    await env.manager.prompt(mother, 'Prépare le travail')
    const child = await env.children.start(mother, { text: 'Consigne', profileId: 'modifs' })
    await waitFor(() => env.items(child.id).some((i) => i.kind === 'agent'))
    await env.idle(child.id)
    const reviewer = await env.reviews.start(child.id, { profileId: 'echo' })
    expect(reviewer.startedFrom?.id).toBe(mother)
    expect(reviewer.profileId).toBe('echo')
    expect(reviewer.workspace).toBe(child.workspace)
    const review = env.card(child.id)
    expect(review).toMatchObject({ scope: 'branch', baseBranch: 'main', files: 2 })
    expect(review?.base).toBe(env.git('rev-parse', '--short=7', 'HEAD'))
    // Fiche 265 : demandée dans le fil de la mère — la bulle nomme la branche et le travail relu,
    // la carte de relecture y est aussi (celle du fil du travail donne les remarques de diff).
    const bubble = env.items(mother).find((i) => i.kind === 'role-request')
    expect(bubble).toMatchObject({
      text: t('review.ask.branch', { branch: child.branch ?? '' }),
      works: [{ review: { of: child.id } }]
    })
    expect(env.card(mother)).toMatchObject({ reviewId: reviewer.id, authorId: child.id })
    await waitFor(() => env.card(child.id)?.status === 'reported')
    await waitFor(() => env.card(mother)?.status === 'reported')
    expect(env.card(mother)?.findings).toEqual(env.card(child.id)?.findings)
    // Sa réponse arrive chez la mère, comme celle de tout travail qui a sa carte.
    await waitFor(() =>
      env.items(mother).some((i) => i.kind === 'child-report' && i.childId === reviewer.id)
    )
  })

  it('relecteur qui ne démarre pas : dit sur ses cartes ; « Relancer » repart avec sa consigne', async () => {
    const env = await environment()
    const author = await env.author()
    const reviewer = await env.reviews.start(author, { profileId: 'casse' })
    await waitFor(() => env.card(author)?.status === 'failed')
    // Comme tout travail : une réponse en erreur dans le fil de la mère (carte « en erreur »).
    const reports = () =>
      env
        .items(author)
        .filter(
          (i) => i.kind === 'child-report' && i.childId === reviewer.id && i.outcome === 'error'
        )
    expect(reports()).toHaveLength(1)
    // « Relancer » (la même demande) : le premier message refait, jamais la demande seule.
    expect(env.children.reply(author, reviewer.id, 'Relis les modifications')).toBe('sent')
    await waitFor(() => reports().length === 2)
    expect(env.items(reviewer.id).some((i) => i.kind === 'user')).toBe(false)
  })

  it('`@code-reviewer` tapé dans la saisie : le même chemin, le texte tapé en points à surveiller', async () => {
    const env = await environment()
    const author = await env.author()
    const typed = 'Regarde surtout la gestion des erreurs'
    const result = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer', 'ux-ui-expert'],
      text: typed
    })
    expect(result.failed).toEqual([])
    const reviewerId = result.started.find((s) => s.role === 'code-reviewer')?.childId ?? ''
    const reviewer = env.children.summary(reviewerId)
    expect(reviewer.reviewOf?.id).toBe(author)
    expect(env.children.role(reviewerId)).toBe('reviewer')
    // Une seule bulle pour le message : le texte tapé ; seul le Code reviewer y relit.
    const bubbles = env.items(author).filter((i) => i.kind === 'role-request')
    expect(bubbles).toHaveLength(1)
    const bubble = bubbles[0]
    expect(bubble?.kind === 'role-request' && bubble.text).toBe(typed)
    expect(
      bubble?.kind === 'role-request' && bubble.works.map((w) => [w.role.name, w.review])
    ).toEqual([
      ['code-reviewer', { of: author }],
      ['ux-ui-expert', undefined]
    ])
    // Portée d'office : le non commité ; le texte tapé, gardé avec la relecture et dans sa consigne.
    expect(env.card(author)).toMatchObject({ scope: 'uncommitted', files: 2, focus: typed })
    await waitFor(() => env.items(reviewerId).some((i) => i.kind === 'user'))
    const first = env.items(reviewerId).find((i) => i.kind === 'user')
    const opening = splitRoleBrief(first?.kind === 'user' ? first.text : '')
    expect(opening.brief).toContain(`look in particular at:\n${typed}`)
    // `report_findings` comme « Faire relire ».
    await waitFor(() => env.card(author)?.status === 'reported')
    expect(env.card(author)?.findings).toHaveLength(2)
  })

  it('« Faire relire… » juste après un commit : la portée annoncée, puis relue, est le commit de la conversation (fiche 330)', async () => {
    const env = await environment()
    const author = await env.author()
    const init = env.git('rev-parse', 'HEAD')
    const head = env.commitAt('travail', 60)
    // Ce que le dialogue annonce avant le clic : ce qui sera relu, pas « le non commité ».
    const announced = await env.reviews.scope(author)
    expect(announced).toMatchObject({ scope: 'commits', files: 2, commits: 1 })
    // Le dossier change entre l'annonce et le clic : refusé, jamais relu en silence.
    writeFileSync(join(env.repo, 'tard.txt'), 't\n')
    await expect(env.reviews.start(author, { expect: announced.key })).rejects.toThrow(
      t('review.error.scopeChanged')
    )
    rmSync(join(env.repo, 'tard.txt'))
    const reviewer = await env.reviews.start(author, { expect: announced.key })
    // Le dialogue refuse ce que le lancement refuserait (revue du lot A).
    await expect(env.reviews.scope(reviewer.id)).rejects.toThrow(t('review.error.reviewer'))
    expect(env.card(author)).toMatchObject({
      scope: 'commits',
      commits: 1,
      since: init,
      head,
      files: 2
    })
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(reviewer.id)
  })

  it('`@code-reviewer` sans rien de non commité : la branche courante, sinon les commits de la conversation (fiche 267)', async () => {
    const env = await environment()
    const author = await env.author()
    const init = env.git('rev-parse', 'HEAD')
    // Un commit fait pendant la conversation (dates de git à la seconde : une minute plus tard).
    const head = env.commitAt('travail', 60)
    const first = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Relis'
    })
    expect(first.failed).toEqual([])
    // Le commit de la conversation, pas celui d'avant ; la fin relue gardée pour le diff.
    expect(env.card(author)).toMatchObject({
      scope: 'commits',
      commits: 1,
      since: init,
      head,
      files: 2
    })
    expect(env.card(author)?.withUncommitted).toBeUndefined()
    const reviewer = first.started[0]?.childId ?? ''
    await waitFor(() => env.items(reviewer).some((i) => i.kind === 'user'))
    const sent = env.items(reviewer).find((i) => i.kind === 'user')
    const opening = splitRoleBrief(sent?.kind === 'user' ? sent.text : '')
    expect(opening.request).toContain(`(2 files, ${init.slice(0, 7)}..${head.slice(0, 7)})`)
    expect(opening.brief).toContain(`git diff ${init} ${head}`)
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(reviewer)
    await env.reviews.settled(reviewer)
    // Un autre commit de la conversation : la relecture suivante part du dernier commit relu.
    writeFileSync(join(env.repo, 'suite.js'), 'export const suite = 1\n')
    env.commitAt('suite', 60)
    const next = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Et la suite ?'
    })
    expect(next.failed).toEqual([])
    expect(env.card(author)).toMatchObject({ scope: 'commits', commits: 1, since: head, files: 1 })
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(next.started[0]?.childId ?? '')
    await env.reviews.settled(next.started[0]?.childId ?? '')
    // Une branche de travail (pas main) : ses commits de la conversation depuis la dernière
    // relecture, comme « Faire relire… » (fiche 333 ; avant : la branche entière contre main).
    const reviewed = env.git('rev-parse', 'HEAD')
    env.git('checkout', '-q', '-b', 'tri')
    writeFileSync(join(env.repo, 'tri.js'), 'export const tri = 1\n')
    env.commitAt('tri', 120)
    const second = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Et la branche ?'
    })
    expect(second.failed).toEqual([])
    expect(env.card(author)).toMatchObject({
      scope: 'commits',
      origin: 'reviewed',
      since: reviewed,
      commits: 1,
      files: 1
    })
    const bubble = env.items(author).findLast((i) => i.kind === 'role-request')
    expect(bubble?.kind === 'role-request' && bubble.text).toBe('Et la branche ?')
  })

  it('fiche 333 : `@code-reviewer` relit la portée que « Faire relire… » annonce, pas la branche entière', async () => {
    const env = await environment()
    // Une branche de travail avec un commit d'avant la conversation.
    env.git('checkout', '-q', '-b', 'tri')
    writeFileSync(join(env.repo, 'vieux.js'), 'export const vieux = 1\n')
    env.commitAt('vieux', -120)
    // README.md modifié, src/app.js créé, rien de commité pendant la conversation.
    const author = await env.author()
    const announced = await env.reviews.scope(author)
    expect(announced).toMatchObject({ scope: 'uncommitted', files: 2 })
    const started = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Relis'
    })
    expect(started.failed).toEqual([])
    // Avant : `branch` contre main, 3 fichiers (vieux.js, d'avant la conversation, compris).
    expect(env.card(author)).toMatchObject({ scope: 'uncommitted', files: 2 })
    expect(env.card(author)?.baseBranch).toBeUndefined()
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(started.started[0]?.childId ?? '')
  })

  it('`start_child` de l’agent avec le rôle Code reviewer : la même relecture, sur sa ligne de carte', async () => {
    const env = await environment()
    const author = await env.author()
    // Comme `start_child` le fait (`children-tools.ts`) : la clé de sa proposition, par l'agent.
    const reviewer = await env.children.start(
      author,
      {
        text: 'Relis la gestion des erreurs',
        title: 'Relecture',
        role: 'code-reviewer',
        card: 'k1'
      },
      'agent'
    )
    expect(reviewer.reviewOf?.id).toBe(author)
    expect(env.children.role(reviewer.id)).toBe('reviewer')
    // Pas de bulle : le lancement porte la clé de la proposition, et l'agent attend ce travail.
    expect(env.items(author).some((i) => i.kind === 'role-request')).toBe(false)
    expect(env.items(author).find((i) => i.kind === 'child-started')).toMatchObject({
      childId: reviewer.id,
      card: 'k1',
      by: 'agent'
    })
    expect(env.children.holds(author)).toBe(true)
    expect(env.card(author)).toMatchObject({
      scope: 'uncommitted',
      focus: 'Relis la gestion des erreurs'
    })
    await waitFor(() => env.card(author)?.status === 'reported')
    expect(env.card(author)?.findings).toHaveLength(2)
  })

  it('une seule relecture à la fois par conversation relue (revue QA)', async () => {
    const env = await environment()
    const author = await env.author()
    const first = await env.reviews.start(author)
    await expect(env.reviews.start(author)).rejects.toThrow(
      t('review.error.reviewing', { title: env.children.summary(author).title })
    )
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(first.id)
    await env.reviews.settled(first.id)
    // Finie : une autre peut partir.
    const second = await env.reviews.start(author)
    expect(second.id).not.toBe(first.id)
  })

  it('fiche 267, revue QA : le HEAD relu est gardé même avec du non commité ; la suivante part de là', async () => {
    const env = await environment()
    const author = await env.author()
    const first = env.commitAt('un', 60)
    writeFileSync(join(env.repo, 'sale.js'), 'export const sale = 1\n')
    const one = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Relis'
    })
    const reviewer = one.started[0]?.childId ?? ''
    expect(env.card(author)).toMatchObject({
      scope: 'commits',
      withUncommitted: true,
      reviewedHead: first
    })
    expect(env.card(author)?.head).toBeUndefined()
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(reviewer)
    await env.reviews.settled(reviewer)
    env.commitAt('deux', 120)
    const two = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Et ?'
    })
    expect(two.failed).toEqual([])
    expect(env.card(author)).toMatchObject({
      scope: 'commits',
      origin: 'reviewed',
      since: first,
      commits: 1
    })
  })

  it('fiche 267, revue QA : « Relancer » ne garde rien de la portée d’avant', async () => {
    const env = await environment()
    const author = await env.author()
    const prompt = env.manager.prompt.bind(env.manager)
    let refuse = true
    env.manager.prompt = ((id: string, text: string, ...rest: unknown[]) => {
      if (id !== author && refuse) return Promise.reject(new Error('agent indisponible'))
      return (prompt as (...args: unknown[]) => Promise<void>)(id, text, ...rest)
    }) as typeof env.manager.prompt
    env.commitAt('un', 60)
    const started = await startRoleChildren(env.children, author, {
      roles: ['code-reviewer'],
      text: 'Relis'
    })
    const reviewer = started.started[0]?.childId ?? ''
    await waitFor(() => env.card(author)?.status === 'failed')
    expect(env.card(author)).toMatchObject({ scope: 'commits', commits: 1 })
    // Entre-temps, le commit est défait (ses changements gardés) : la portée devient le non commité.
    env.git('reset', '-q', '--soft', 'HEAD~1')
    refuse = false
    expect(env.children.reply(author, reviewer, 'Relis', { retry: true })).toBe('sent')
    await waitFor(() => env.card(author)?.scope === 'uncommitted')
    const card = env.card(author)
    expect(card?.commits).toBeUndefined()
    expect(card?.head).toBeUndefined()
    expect(card?.origin).toBeUndefined()
    expect(card?.withUncommitted).toBeUndefined()
  })

  it('départ raté, puis une suite tapée : le premier message part, puis la suite (revue QA)', async () => {
    const env = await environment()
    const author = await env.author()
    const sent = new Map<string, string[]>()
    const prompt = env.manager.prompt.bind(env.manager)
    let refuse = true
    env.manager.prompt = ((id: string, text: string, ...rest: unknown[]) => {
      sent.set(id, [...(sent.get(id) ?? []), text])
      if (id !== author && refuse) return Promise.reject(new Error('agent indisponible'))
      return (prompt as (...args: unknown[]) => Promise<void>)(id, text, ...rest)
    }) as typeof env.manager.prompt
    const reviewer = await env.reviews.start(author)
    await waitFor(() => env.card(author)?.status === 'failed')
    refuse = false
    const asked = 'Regarde aussi les tests\n/scenario relecture-vide'
    expect(env.children.reply(author, reviewer.id, asked)).toBe('sent')
    await waitFor(() => (sent.get(reviewer.id)?.length ?? 0) === 3)
    const [first, again, extra] = sent.get(reviewer.id) ?? []
    expect(again).toBe(first)
    expect(splitRoleBrief(again ?? '').brief).toContain(REVIEW_BRIEF_LEAD)
    expect(extra).toBe(asked)
  })

  it('`@code-reviewer` : les avis « agent ou modèle du rôle indisponible » restent dits', async () => {
    const env = await environment()
    const author = await env.author()
    const reviewer = await env.children.start(author, {
      text: 'Relis',
      role: 'code-reviewer',
      notices: [{ key: 'roles.notice.agentMissing', params: { agent: 'Autre' } }]
    })
    expect(
      env
        .items(reviewer.id)
        .some((i) => i.kind === 'notice' && i.message?.key === 'roles.notice.agentMissing')
    ).toBe(true)
  })

  it('« Relancer » après un redémarrage : la même portée et les points à surveiller', async () => {
    const env = await environment()
    const author = await env.author()
    // Le premier message du relecteur ne part pas (agent indisponible à ce moment-là).
    const sent = new Map<string, string[]>()
    const prompt = env.manager.prompt.bind(env.manager)
    let refuse = true
    env.manager.prompt = ((id: string, text: string, ...rest: unknown[]) => {
      sent.set(id, [...(sent.get(id) ?? []), text])
      if (id !== author && refuse) return Promise.reject(new Error('agent indisponible'))
      return (prompt as (...args: unknown[]) => Promise<void>)(id, text, ...rest)
    }) as typeof env.manager.prompt
    // Chaque étape de la carte, telle qu'elle est posée.
    const steps: string[] = []
    env.manager.subscribe({
      event: ({ conversationId, event }) => {
        if (conversationId === author && event.type === 'review') {
          steps.push(`${event.review.status}${event.review.error ? ':erreur' : ''}`)
        }
      }
    })
    const reviewer = await env.reviews.start(author, { focus: 'Les erreurs réseau' })
    await waitFor(() => env.card(author)?.status === 'failed')
    expect(env.card(author)?.focus).toBe('Les erreurs réseau')
    // Redémarrage : le premier message gardé en mémoire est perdu ; la carte, elle, est enregistrée.
    env.reviews.forget(reviewer.id)
    refuse = false
    expect(env.children.reply(author, reviewer.id, 'Relis les modifications')).toBe('sent')
    await waitFor(() => (sent.get(reviewer.id)?.length ?? 0) === 2)
    const again = splitRoleBrief(sent.get(reviewer.id)?.[1] ?? '')
    expect(again.request).toBe('Relis les modifications')
    expect(again.brief).toContain(REVIEW_BRIEF_LEAD)
    expect(again.brief).toContain('look in particular at:\nLes erreurs réseau')
    expect(again.brief).toContain('git diff HEAD')
    await waitFor(() => env.card(author)?.status === 'reported')
    // Au départ du tour relancé, la carte repasse « en cours », l'erreur effacée (revue QA).
    const failedAt = steps.indexOf('failed:erreur')
    expect(failedAt).toBeGreaterThan(-1)
    expect(steps.slice(failedAt + 1)).toContain('running')
    expect(steps.slice(failedAt + 1).every((step) => !step.endsWith(':erreur'))).toBe(true)
    expect(env.card(author)?.error).toBeUndefined()
  })

  it('relecture d’avant (sans lancement chez la mère) : ni compte rendu ni « Répondre »', async () => {
    const env = await environment()
    const author = await env.author()
    const reviewer = await env.reviews.start(author)
    await waitFor(() => env.card(author)?.status === 'reported')
    await env.idle(reviewer.id)
    // Une conversation d'avant la fiche 265 : ni bulle ni lancement dans le fil de l'auteur.
    const before = env.items(author).filter((i) => i.kind === 'child-report').length
    const view = env.manager.view(author)
    view.transcript.items.splice(
      0,
      view.transcript.items.length,
      ...view.transcript.items.filter(
        (i) => i.kind !== 'child-started' && i.kind !== 'role-request'
      )
    )
    expect(() => env.children.reply(author, reviewer.id, 'Encore')).toThrow(
      t('workCard.error.gone')
    )
    expect(env.items(author).filter((i) => i.kind === 'child-report')).toHaveLength(before)
  })

  it('refus clairs : rien à relire, relecteur relu, `report_findings` hors du dossier', async () => {
    const env = await environment()
    const author = await env.author()
    // Un commit d'avant la conversation (daté de la veille) : rien d'elle à relire (fiche 330 : un
    // commit fait pendant la conversation serait relu).
    env.commitAt('travail', -86_400)
    expect(await env.reviews.scope(author)).toMatchObject({ scope: 'uncommitted', files: 0 })
    await expect(env.reviews.start(author)).rejects.toThrow(t('review.error.nothing'))
    writeFileSync(join(env.repo, 'nouveau.txt'), 'a\nb\n')
    const reviewer = await env.reviews.start(author, { focus: '/scenario relecture-vide' })
    await expect(env.reviews.start(reviewer.id)).rejects.toThrow(t('review.error.reviewer'))
    // Un relecteur ne lance pas de fille, ni par `start_child` ni par `@rôle` (fiche 223) : il est
    // toujours rattaché (`startedFrom`), le refus « un seul niveau » vaut.
    expect(reviewer.startedFrom).toBeDefined()
    await expect(
      env.children.start(reviewer.id, { text: 'Relis', role: 'code-reviewer' })
    ).rejects.toThrow(t('children.error.oneLevel'))
    await expect(
      env.reviews.report(reviewer.id, {
        findings: [
          {
            file: '../ailleurs.txt',
            line: 1,
            severity: 'high',
            category: 'correctness',
            title: 'x',
            why: 'y'
          }
        ]
      })
    ).rejects.toThrow('inside the reviewed folder')
    await expect(env.reviews.report(author, { findings: [] })).rejects.toThrow(
      t('review.error.notReviewer')
    )
    await waitFor(() => env.card(author)?.status === 'reported')
    expect(env.card(author)?.findings).toEqual([])
    // Plafond total d'une relecture, tous appels confondus (revue QA).
    const forty = Array.from({ length: 40 }, (_, i) => ({
      file: 'nouveau.txt',
      line: 1,
      severity: 'low',
      title: `Remarque ${i}`,
      why: 'Parce que.'
    }))
    await env.reviews.report(reviewer.id, { findings: forty })
    await env.reviews.report(reviewer.id, { findings: forty })
    await expect(env.reviews.report(reviewer.id, { findings: forty })).rejects.toThrow(
      '100 findings at most'
    )
    expect(env.card(author)?.findings).toHaveLength(80)
  })

  it('IPC : arguments vérifiés, module absent refusé', async () => {
    const start = async (_id: string) => ({}) as never
    const scope = async (_id: string) => ({ scope: 'uncommitted' as const, files: 0, key: 'k' })
    const handlers = reviewHandlers({ start, scope })
    expect(() => handlers['conversation:startReview']('', {})).toThrow('id')
    expect(() =>
      handlers['conversation:startReview']('c', { focus: 3 } as unknown as { focus: string })
    ).toThrow('focus')
    expect(() => reviewHandlers(undefined)['conversation:startReview']('c', {})).toThrow()
    expect(() => handlers['conversation:reviewScope']('')).toThrow('id')
    expect(() => reviewHandlers(undefined)['conversation:reviewScope']('c')).toThrow()
  })
})
