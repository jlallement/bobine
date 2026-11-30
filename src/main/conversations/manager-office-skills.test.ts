import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ConversationEvent } from '@shared/agent'
import { OFFICE_SKILLS, PYTHON_MODULES } from '@shared/office-skills'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { OPENCODE_SKILL_CALLS } from '../agent/opencode-skills'
import { OPENCODE_SUBAGENT_STREAM } from '../agent/opencode-contract'
import { OPENCODE_SUBAGENT_FORMAT } from '../agent/opencode-subagents'
import type { AgentProfile } from '../agent/profiles'
import { OfficeSkills } from '../office-skills/service'
import { relaunchDiscussionsOnToggle } from '../office-skills/relaunch'
import { ConversationManager } from './manager'
import { discussionContext, DISCUSSION_CONTEXT } from './discussion-space'
import { POSIX_MODES, tempDir } from '../test-platform'

const READY = JSON.stringify({
  version: [3, 12, 1],
  found: Object.fromEntries(PYTHON_MODULES.map((m) => [m.module, true]))
})

/**
 * Skills Office (fiche 296) : gestionnaire sur des dossiers jetables, agent factice qui ouvre le
 * skill comme OpenCode 2.3.0 (scénario `skills-office`), outils factices (Python dédié qui ne fait
 * rien : sa réponse est simulée).
 */
/** `delay` : pause de l'agent factice entre ses étapes (ms), pour écrire pendant un tour. */
/** `agent` : autre scénario de l'agent factice et champs de profil en plus (sous-agents). */
function launch(
  enabled: { on: boolean },
  contextText?: () => Promise<string>,
  delay = '0',
  agent: { scenario?: string; profile?: Partial<AgentProfile>; followMs?: number[] } = {}
) {
  const root = tempDir('office-')
  const home = mkdtempSync(join(tmpdir(), 'maison-'))
  const bundle = join(root, 'livres')
  for (const skill of OFFICE_SKILLS) {
    mkdirSync(join(bundle, skill), { recursive: true })
    writeFileSync(join(bundle, skill, 'SKILL.md'), `---\nname: ${skill}\n---\n# ${skill}\n`)
  }
  const toolsDir = join(home, 'Library', 'Application Support', 'Bobine', 'office-tools')
  mkdirSync(join(toolsDir, 'python', 'bin'), { recursive: true })
  writeFileSync(join(toolsDir, 'python', 'bin', 'python'), '#!/bin/sh\nexit 1\n')
  chmodSync(join(toolsDir, 'python', 'bin', 'python'), 0o755)
  const officeSkills = new OfficeSkills({
    bundle,
    toolsDir,
    home,
    supported: true,
    enabled: () => enabled.on,
    // Ni `node` ni `npm` : les outils Python seuls suffisent.
    path: () => '/nulle-part',
    globalSkillDirs: () => [],
    run: async () => READY,
    libreOfficeApp: '/nulle-part/soffice'
  })
  const profile: AgentProfile = {
    id: 'texte',
    label: 'Factice',
    command: process.execPath,
    args: [
      MOCK_AGENT_ENTRY,
      '--scenario',
      agent.scenario ?? 'skills-office',
      '--delay',
      delay,
      '--store',
      join(root, 's')
    ],
    env: {},
    skillCalls: OPENCODE_SKILL_CALLS,
    ...agent.profile
  }
  const workspace = mkdtempSync(join(tmpdir(), 'projet-'))
  const events: ConversationEvent[] = []
  const manager = new ConversationManager({
    profiles: [profile],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: workspace,
    neutralFolder: join(root, 'workspace'),
    pathEnv: () => process.env['PATH'],
    emit: (event) => events.push(event),
    emitList: () => {},
    agentHome: home,
    officeSkills,
    ...(contextText ? { contextText } : {}),
    ...(agent.followMs ? { subagentFollowMs: agent.followMs } : {})
  })
  return { manager, workspace, toolsDir, officeSkills }
}

async function waitUntil(test: () => boolean, ms = 10_000): Promise<void> {
  const start = Date.now()
  while (!test()) {
    if (Date.now() - start > ms) throw new Error('délai dépassé')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

const replies = (manager: ConversationManager, id: string) =>
  manager
    .view(id)
    .transcript.items.flatMap((i) => (i.kind === 'agent' ? [i.text] : []))
    .join('\n')

describe('consigne de la Discussion (fiche 296)', () => {
  it('phrases en plus dans la balise ; sans rien, la consigne telle quelle', () => {
    expect(discussionContext(undefined)).toBe(DISCUSSION_CONTEXT)
    const told = discussionContext('Office tools are provided.')
    expect(told.endsWith('Office tools are provided.\n</bobine_discussion>')).toBe(true)
    expect(told).toContain('do not install anything')
  })
})

describe.skipIf(!POSIX_MODES)('skills Office dans une Discussion (fiche 296)', () => {
  it('activés : posés avant que l’agent démarre, carte « skill · xlsx », outils dans la consigne et le PATH', async () => {
    const { manager } = launch({ on: true })
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await manager.prompt(id, 'Fais un classeur de suivi.')
    expect(
      readFileSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md'), 'utf8')
    ).toContain('# xlsx')
    const card = manager
      .view(id)
      .transcript.items.find((i) => i.kind === 'tool' && i.title === 'skill')
    expect(card).toMatchObject({ kind: 'tool', skill: 'xlsx', status: 'completed' })
    expect(replies(manager, id)).toContain(
      'Outils Office dans la consigne : oui ; dans le PATH : oui.'
    )
    // Le document écrit par l'agent est un document ; `.agents` n'en est pas un.
    expect(existsSync(join(workspace, 'Budget_suivi.xlsx'))).toBe(true)
    manager.stopAll()
  })

  it('espace Code : rien posé, rien dit, même activés', async () => {
    const { manager, workspace } = launch({ on: true })
    const view = await manager.create({ workspace })
    await manager.prompt(view.summary.id, 'Fais un classeur.')
    expect(existsSync(join(workspace, '.agents'))).toBe(false)
    expect(replies(manager, view.summary.id)).toContain('consigne : non ; dans le PATH : non.')
    manager.stopAll()
  })

  it('désactivés ensuite : retirés au lancement suivant de l’agent ; les outils restent', async () => {
    const enabled = { on: true }
    const { manager, toolsDir } = launch(enabled)
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await manager.prompt(id, 'Premier message.')
    expect(existsSync(join(workspace, '.agents', 'skills', 'xlsx'))).toBe(true)
    enabled.on = false
    // « Relancer » : un nouveau processus de l'agent, donc une nouvelle préparation.
    await manager.restart(id)
    await manager.prompt(id, 'Second message, agent relancé.')
    expect(existsSync(join(workspace, '.agents'))).toBe(false)
    expect(replies(manager, id)).toContain('Aucun skill « xlsx »')
    expect(existsSync(join(toolsDir, 'python', 'bin', 'python'))).toBe(true)
    manager.stopAll()
  })

  it('activés pendant qu’une discussion attend (agent déjà lancé) : relancée, son message a les skills', async () => {
    const enabled = { on: false }
    const { manager, officeSkills } = launch(enabled)
    const listeners: (() => void)[] = []
    relaunchDiscussionsOnToggle({
      settings: { onChange: (l) => listeners.push(l) },
      conversations: manager,
      skills: officeSkills
    })
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await waitUntil(
      () => manager.state().conversations.find((c) => c.id === id)?.status === 'ready'
    )
    expect(existsSync(join(workspace, '.agents'))).toBe(false)
    enabled.on = true
    for (const l of listeners) l()
    await waitUntil(() => existsSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md')))
    await waitUntil(
      () => manager.state().conversations.find((c) => c.id === id)?.status === 'ready'
    )
    await manager.prompt(id, 'Fais un classeur.')
    expect(replies(manager, id)).toContain('J’ai créé **Budget_suivi.xlsx**')
    manager.stopAll()
  })

  it('basculé pendant qu’un message se prépare : le message part, la relance attend la fin du tour', async () => {
    const enabled = { on: false }
    let release: (text: string) => void = () => {}
    const slow = new Promise<string>((resolve) => (release = resolve))
    let reading = false
    const { manager, officeSkills } = launch(enabled, () => {
      reading = true
      return slow
    })
    const listeners: (() => void)[] = []
    relaunchDiscussionsOnToggle({
      settings: { onChange: (l) => listeners.push(l) },
      conversations: manager,
      skills: officeSkills
    })
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await waitUntil(
      () => manager.state().conversations.find((c) => c.id === id)?.status === 'ready'
    )
    // `@terminal` lu par le main pendant la préparation : la préparation dure jusqu'à `release`.
    const sent = manager.prompt(id, 'Fais un classeur.', [{ kind: 'context', source: 'terminal' }])
    // L'hôte prépare le message (il lit `@terminal`) : toujours « prêt », mais pas au repos.
    await waitUntil(() => reading)
    enabled.on = true
    for (const l of listeners) l()
    // La relance refusée l'est tout de suite (`restartable`) : rien n'a été relancé ni posé.
    await new Promise((resolve) => setImmediate(resolve))
    expect(existsSync(join(workspace, '.agents'))).toBe(false)
    expect(manager.state().conversations.find((c) => c.id === id)?.status).toBe('ready')
    release('sortie du terminal')
    await sent
    // Le message est parti (sans les skills : posés avant le lancement seulement)…
    expect(replies(manager, id)).toContain('Aucun skill « xlsx »')
    // … puis, l'agent redevenu prêt, il est relancé avec les skills.
    await waitUntil(() => existsSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md')))
    manager.stopAll()
  })

  it('bug A1 : basculé pendant la préparation d’un message refusé : relancé aussitôt, le suivant a les skills', async () => {
    const enabled = { on: false }
    let release: (text: string) => void = () => {}
    const slow = new Promise<string>((resolve) => (release = resolve))
    let reading = false
    const { manager, officeSkills } = launch(enabled, () => {
      reading = true
      return slow
    })
    const listeners: (() => void)[] = []
    relaunchDiscussionsOnToggle({
      settings: { onChange: (l) => listeners.push(l) },
      conversations: manager,
      skills: officeSkills
    })
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await waitUntil(
      () => manager.state().conversations.find((c) => c.id === id)?.status === 'ready'
    )
    // `@terminal` lent et un fichier absent : préparé longuement, puis refusé.
    const sent = manager.prompt(id, 'Fais un classeur.', [
      { kind: 'context', source: 'terminal' },
      { kind: 'file', path: '/nulle-part/absent-a1.txt' }
    ])
    await waitUntil(() => reading)
    enabled.on = true
    for (const l of listeners) l()
    release('sortie du terminal')
    await expect(sent).rejects.toThrow()
    // Plus rien en préparation : la relance en attente part, sans nouveau message.
    await waitUntil(() => existsSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md')))
    await waitUntil(
      () => manager.state().conversations.find((c) => c.id === id)?.status === 'ready'
    )
    await manager.prompt(id, 'Fais un classeur.')
    expect(replies(manager, id)).toContain('J’ai créé **Budget_suivi.xlsx**')
    manager.stopAll()
  })

  it('message refusé sans bascule : pas de relance (le lancement suit déjà le réglage)', async () => {
    const enabled = { on: false }
    const { manager, officeSkills } = launch(enabled)
    const restart = vi.spyOn(manager, 'restart')
    relaunchDiscussionsOnToggle({
      settings: { onChange: () => {} },
      conversations: manager,
      skills: officeSkills
    })
    const view = await manager.create({ space: 'discussion' })
    const { id } = view.summary
    await waitUntil(
      () => manager.state().conversations.find((c) => c.id === id)?.status === 'ready'
    )
    await expect(
      manager.prompt(id, 'Fais un classeur.', [{ kind: 'file', path: '/nulle-part/absent.txt' }])
    ).rejects.toThrow()
    // Rien à attendre (aucune relance ne doit partir) : quelques tours de boucle suffisent, le
    // « prêt » redit part avant que le refus ne remonte.
    await new Promise((resolve) => setImmediate(resolve))
    expect(restart).not.toHaveBeenCalled()
    manager.stopAll()
  })
})

/**
 * Revue de la fiche 296 (testeur, 2026-11-29) : le « prêt » de fin de tour part avant la file
 * d'attente (`afterTurn`) ; une relance déclenchée par ce « prêt » passait la file au nouvel hôte,
 * où elle attend l'utilisateur (fiche 043), et arrêtait l'hôte en pleine fin de tour.
 */
describe.skipIf(!POSIX_MODES)('revue 296 : interrupteur basculé autour d’une fin de tour', () => {
  function withToggle(delay: string) {
    const enabled = { on: false }
    const launched = launch(enabled, undefined, delay)
    const listeners: (() => void)[] = []
    relaunchDiscussionsOnToggle({
      settings: { onChange: (l) => listeners.push(l) },
      conversations: launched.manager,
      skills: launched.officeSkills
    })
    const toggle = () => {
      enabled.on = true
      for (const l of listeners) l()
    }
    return { ...launched, toggle }
  }
  const statusOf = (manager: ConversationManager, id: string) =>
    manager.state().conversations.find((c) => c.id === id)?.status

  it('message en file pendant le tour, basculé pendant le tour : la file part d’elle-même, puis la relance', async () => {
    const { manager, toggle } = withToggle('40')
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await waitUntil(() => statusOf(manager, id) === 'ready')
    const first = manager.prompt(id, 'Premier message.')
    await waitUntil(() => statusOf(manager, id) === 'busy')
    // Un second message pendant le tour : mis en file, il doit partir à la fin du tour.
    const second = manager.prompt(id, 'Second message, en file.')
    await waitUntil(() => (manager.view(id).snapshot?.queued?.length ?? 0) > 0)
    // L'utilisateur active les skills pendant le tour (agent au travail : pas de relance).
    toggle()
    await first
    await second
    // Fin du tour : le message en file est envoyé, comme sans bascule.
    await waitUntil(
      () =>
        manager
          .view(id)
          .transcript.items.some((i) => i.kind === 'user' && i.text.includes('Second message')),
      8000
    )
    // Puis, l'agent redevenu prêt après ce second tour, il est relancé avec les skills.
    await waitUntil(() => existsSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md')))
    expect(manager.view(id).snapshot?.queued ?? []).toEqual([])
    manager.stopAll()
  }, 20_000)

  it('basculé au « prêt » même de la fin du tour, file vide : pas de relance pendant la fin de tour, relance juste après', async () => {
    const { manager, toggle } = withToggle('0')
    const view = await manager.create({ space: 'discussion' })
    const { id, workspace } = view.summary
    await waitUntil(() => statusOf(manager, id) === 'ready')
    // Au premier « prêt » qui suit le tour (émis dans `afterTurn`), l'interrupteur bascule.
    let busy = false
    let atToggle: string | undefined
    const unsubscribe = manager.subscribe({
      event: ({ conversationId, event }) => {
        if (conversationId !== id || event.type !== 'status') return
        if (event.snapshot.status === 'busy') busy = true
        else if (busy && event.snapshot.status === 'ready' && atToggle === undefined) {
          toggle()
          // Une relance faite ici (partie synchrone de `restart`) aurait déjà remplacé l'hôte.
          atToggle = statusOf(manager, id)
        }
      }
    })
    await manager.prompt(id, 'Fais un classeur.')
    unsubscribe()
    expect(atToggle).toBe('ready')
    expect(replies(manager, id)).toContain('Aucun skill « xlsx »')
    // La fin de tour finie, rien en file : la relance a lieu (le « prêt » est redit).
    await waitUntil(() => existsSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md')))
    manager.stopAll()
  }, 20_000)
})

/**
 * Chasse 1.3 : un sous-agent d'OpenCode lancé en arrière-plan travaille encore après la fin du
 * tour (fiche 255, séquence réelle 2.3.0) ; basculer l'interrupteur à ce moment ne doit pas
 * arrêter l'agent (et son sous-agent) : la relance attend la fin de ce travail.
 */
describe.skipIf(!POSIX_MODES)(
  'chasse 1.3 : interrupteur basculé pendant un travail en arrière-plan',
  () => {
    it('sous-agent encore au travail : pas de relance ; relancé quand ce travail retombe', async () => {
      const enabled = { on: false }
      const { manager, officeSkills } = launch(enabled, undefined, '0', {
        scenario: 'sous-agent-hors-tour-explo-2-3',
        profile: {
          subagentFormat: OPENCODE_SUBAGENT_FORMAT,
          subagentReplay: true,
          subagentStream: OPENCODE_SUBAGENT_STREAM
        },
        followMs: [150, 150, 60_000]
      })
      // Abonné avant la relance : il voit la retombée avant le « démarre » qu'elle provoque.
      const seen: string[] = []
      let id = ''
      manager.subscribe({
        event: ({ conversationId, event }) => {
          if (conversationId !== id) return
          if (event.type === 'background-work') seen.push(event.active ? 'fond' : 'fond fini')
          if (event.type === 'status' && event.snapshot.status === 'starting') seen.push('relance')
        }
      })
      const listeners: (() => void)[] = []
      relaunchDiscussionsOnToggle({
        settings: { onChange: (l) => listeners.push(l) },
        conversations: manager,
        skills: officeSkills
      })
      const view = await manager.create({ space: 'discussion' })
      id = view.summary.id
      const { workspace } = view.summary
      const statusOf = () => manager.state().conversations.find((c) => c.id === id)?.status
      await waitUntil(() => statusOf() === 'ready')
      seen.length = 0
      await manager.prompt(id, 'Lance un sous-agent explore qui liste les endpoints REST')
      expect(manager.view(id).transcript.backgroundWork).toBe(true)
      enabled.on = true
      for (const l of listeners) l()
      await new Promise((resolve) => setImmediate(resolve))
      // Prêt, mais un sous-agent travaille encore : rien n'est relancé ni posé.
      expect(statusOf()).toBe('ready')
      expect(existsSync(join(workspace, '.agents'))).toBe(false)
      expect(seen).toEqual(['fond'])
      // Le travail retombe (fin du sous-agent, puis silence) : la relance a lieu, avec les skills.
      await waitUntil(
        () => existsSync(join(workspace, '.agents', 'skills', 'xlsx', 'SKILL.md')),
        20_000
      )
      expect(seen.slice(0, 3)).toEqual(['fond', 'fond fini', 'relance'])
      manager.stopAll()
    }, 40_000)
  }
)
