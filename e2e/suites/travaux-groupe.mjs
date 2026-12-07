import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, check, sleep, withApp } from '../lib.mjs'

/**
 * Carte de groupe (fiche 264, écrans C et D des maquettes de la fiche 260), contre l'agent
 * factice, dans un dépôt git jetable. Scénario `travaux-groupe` : trois travaux proposés à la fois
 * (un rôle qui écrit, un sans rôle, un avis) ; « Tout lancer » ; en cours (retenus par le verrou
 * de fin de tour), finis ; au réveil, l'agent donne son avis dans le fil ; « Demander à l'agent de
 * fusionner » (fiche 329) envoie la consigne à l'agent, Bobine ne fusionne rien. Puis un travail
 * qui écrit, demandé par une bulle `@rôle`, avec le même bouton dans sa carte ; avant, « Faire
 * relire » : le Code reviewer, rangé dans la carte du travail (fiche 265). Captures
 * `264-groupe-*`, `264-travail-ecrit`, `329-*-demande-fusion`, `265-relecture-travail`.
 */
export async function travauxGroupeSuite(scheme) {
  console.log(`\n— Carte de groupe et « Demander à l’agent de fusionner » (${scheme})`)
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-travaux-')))
  const locks = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-travaux-verrou-')))
  const turnLock = join(locks, 'verrou')
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd,
      encoding: 'utf8'
    }).trim()
  writeFileSync(join(workspace, 'README.md'), '# Carnet de courses\n')
  git(workspace, 'init', '-q', '-b', 'main')
  git(workspace, 'add', '.')
  git(workspace, 'commit', '-q', '-m', 'init')
  /** Commit de tout un worktree, comme « Committer » ; réessayé si l'app lit l'index en même temps. */
  const commitAll = async (cwd, message) => {
    for (let attempt = 0; ; attempt++) {
      try {
        git(cwd, 'add', '-A')
        git(cwd, 'commit', '-q', '-m', message)
        return
      } catch (error) {
        if (attempt >= 5 || !String(error.message).includes('index.lock')) throw error
        await sleep(200)
      }
    }
  }
  const env = { BOBINE_WORKSPACE: workspace, MOCK_AGENT_TURN_LOCK: turnLock }
  try {
    await withApp(
      scheme,
      (ui) => groupRun(ui, { workspace, git, commitAll, turnLock }),
      undefined,
      'travaux-groupe',
      env
    )
    await withApp(scheme, (ui) => writerRun(ui, { workspace, git, commitAll }), undefined, 'echo', {
      BOBINE_WORKSPACE: workspace
    })
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(locks, { recursive: true, force: true })
  }
}

const rows = `[...document.querySelectorAll('[data-testid=work-row]')]`
/** La ligne d'un travail, par son titre (les lignes lancées suivent l'ordre de lancement). */
const rowOf = (title) =>
  `${rows}.find((r) => r.querySelector('[data-testid=work-row-name]')?.innerText === ${JSON.stringify(title)})`

/** Tours retenus par le verrou de l'agent factice (une ligne chacun dans `<verrou>.retenus`). */
async function heldTurns(turnLock, count, timeoutMs = 30000) {
  const file = `${turnLock}.retenus`
  const read = () =>
    existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0
  const deadline = Date.now() + timeoutMs
  while (read() < count) {
    if (Date.now() > deadline) {
      throw new Error(`tours retenus par le verrou : ${read()} sur ${count} après ${timeoutMs} ms`)
    }
    await sleep(50)
  }
}

/** Ouvre la conversation d'un travail puis revient : les cartes relisent les branches. */
async function reread(ui, mother, row) {
  const toggle = `${row}.querySelector('[data-testid=work-row-toggle]')`
  if ((await ui.ev(`${toggle}?.getAttribute('aria-expanded')`)) !== 'true') {
    await ui.reveal(toggle)
    await ui.click(toggle)
  }
  const open = `${row}.querySelector('[data-testid=work-open]')`
  await ui.waitFor(`!!${open}`)
  await ui.reveal(open)
  await ui.click(open)
  await ui.waitFor(`!!${ui.$('title-origin')}`)
  await ui.click(ui.$('title-origin'))
  await ui.waitFor(`document.querySelector('.history-item.active')?.dataset.id === '${mother}'`)
}

/**
 * Le pied de la carte de groupe : une rangée de boutons qui passe à la ligne dans la carte ; aucun
 * bouton ne dépasse son bord (revue du lot 264 : un bouton coupé à droite).
 */
async function footInside(ui, group, where) {
  const out = await ui.ev(`(() => {
    const card = ${group}.getBoundingClientRect()
    const foot = ${group}.querySelector('[data-testid=work-group-merge]')
    const buttons = [...(foot?.querySelectorAll('button, label') ?? [])]
    const out = buttons
      .filter((b) => {
        const r = b.getBoundingClientRect()
        return r.width > 0 && (r.right > card.right + 0.5 || r.left < card.left - 0.5 || b.scrollWidth > b.clientWidth + 1)
      })
      .map((b) => b.innerText.trim())
    return { count: buttons.length, out }
  })()`)
  check(
    out.count >= 2 && out.out.length === 0,
    `pied (${where}) : aucun bouton ne dépasse la carte (${out.count} lus${out.out.length ? ', dehors : ' + out.out.join(', ') : ''})`
  )
}

async function groupRun(ui, { workspace, git, commitAll, turnLock }) {
  await ui.ready()
  await ui.closePanel()
  await ui.send('/scenario echo Écris le carnet')
  await ui.ready()
  const mother = await ui.ev(`document.querySelector('.history-item.active')?.dataset.id`)

  // 1 · Proposés : une seule carte, trois lignes, « Tout lancer ».
  await ui.send('Découpe la suite en travaux indépendants.')
  const group = ui.$('work-group')
  await ui.waitFor(`${group}?.dataset.pending === '3'`, 30000)
  await ui.reveal(group)
  await ui.shot('264-groupe-proposes')
  // Fenêtre étroite (revue UX) : les boutons d'une ligne passent sous son texte.
  await ui.viewport(900, 760)
  await ui.reveal(group)
  await ui.shot('264-groupe-proposes-900')
  await ui.viewport()

  // 2 · En cours : retenus par le verrou ; la carte reste à sa place et change sur place.
  writeFileSync(turnLock, '')
  // Actif, pas seulement affiché (dossier de lancement encore en lecture : bouton désactivé).
  await ui.waitFor(`${ui.$('work-group-start-all')}?.disabled === false`, 30000)
  await ui.click(ui.$('work-group-start-all'))
  await ui.waitFor(`${rows}.length === 3`, 30000)
  await heldTurns(turnLock, 3)
  await ui.waitFor(`${rows}.every((r) => r.dataset.state === 'running')`, 15000)
  await ui.reveal(group)
  await ui.shot('264-groupe-en-cours')
  rmSync(turnLock)

  // 3 · Finis : au réveil, l'agent donne son avis dans le fil ; l'avis du travail se déplie.
  await ui.waitFor(`${rows}.every((r) => r.dataset.state === 'replied')`, 60000)
  await ui.ready()
  const folders = Object.fromEntries(
    await ui.ev(
      `window.api.conversations.get().then((s) => s.conversations.filter((c) => c.startedFrom?.id === '${mother}').map((c) => [c.title, c.workspace]))`
    )
  )
  await commitAll(folders['Tri des articles par rayon'], 'feat: tri par rayon')
  await commitAll(folders['Tests de la sauvegarde locale'], 'test: sauvegarde locale')
  await reread(ui, mother, `${rows}[0]`)
  const ask = `${group}.querySelector('[data-testid=work-group-merge] [data-testid=ask-merge]')`
  await ui.waitFor(`${ask}?.innerText === ${JSON.stringify(L('askMerge.action'))}`, 30000)
  const advice = rowOf('Relire l’accessibilité de l’écran')
  await ui.click(`${advice}.querySelector('[data-testid=work-row-toggle]')`)
  await ui.waitFor(`!!${advice}.querySelector('[data-testid=work-body]')`)
  check(
    (await ui.ev(`${ui.$('work-group-counts')}.innerText`)).includes(
      L('workGroup.count.done', { count: 3 })
    ) && (await ui.ev(`${advice}.querySelector('[data-testid=work-body]').innerText`)).length > 200,
    'finis : « 3 finis », l’avis déplié sur sa réponse entière, « Demander à l’agent de fusionner »'
  )
  await footInside(ui, group, 'largeur normale')
  await ui.reveal(group)
  await ui.shot('264-groupe-finis')
  await ui.viewport(900, 760)
  // Plus haute que la fenêtre (une ligne dépliée) : son haut à l'écran.
  await ui.ev(`${group}.scrollIntoView({ block: 'start' }), true`)
  await footInside(ui, group, '900 px')
  await ui.shot('264-groupe-finis-900')
  await ui.viewport()

  // 4 · Fiche 329 : la consigne part à l'agent de la conversation ; Bobine ne fusionne rien.
  const mainBefore = git(workspace, 'rev-parse', 'main')
  await ui.click(ask)
  await ui.waitFor(`${ask}?.dataset.state === 'sent'`, 15000)
  await ui.waitFor(
    `[...document.querySelectorAll('[data-testid=merge-instruction]')].some((m) => m.textContent.includes('Please merge these child branches'))`,
    15000
  )
  await ui.ready()
  const sent = await ui.ev(
    `[...document.querySelectorAll('[data-testid=merge-instruction]')].map((m) => m.textContent).find((t) => t.includes('Please merge'))`
  )
  check(
    sent.includes('Tri des articles par rayon') &&
      sent.includes('Tests de la sauvegarde locale') &&
      !sent.includes('Relire l’accessibilité') &&
      git(workspace, 'rev-parse', 'main') === mainBefore,
    'demander la fusion : une consigne à l’agent (les deux branches, pas l’avis), main intact'
  )
  await ui.reveal(ask)
  await ui.shot('329-groupe-demande-fusion')
}

async function writerRun(ui, { commitAll }) {
  await ui.ready()
  await ui.closePanel()
  await ui.send('Bonjour')
  await ui.ready()
  const mother = await ui.ev(`document.querySelector('.history-item.active')?.dataset.id`)
  await ui.ev(`${ui.$('composer-input')}.focus()`)
  await ui.type('@front-architect Ajoute un tri des articles par rayon.\n/scenario rayons')
  await ui.press('Escape')
  await ui.waitFor(`!!${ui.$('role-destination')}`)
  await ui.enter()
  const card = `document.querySelector('[data-testid=work-card][data-role=front-architect]')`
  await ui.waitFor(`${card}?.dataset.state === 'replied'`, 30000)
  const [[folder, branch]] = await ui.ev(
    `window.api.conversations.get().then((s) => s.conversations.filter((c) => c.startedFrom?.id === '${mother}').map((c) => [c.workspace, c.branch]))`
  )
  // Le tri du groupe est déjà dans main (même dépôt) : ce travail-ci ajoute son ordre de tri.
  writeFileSync(join(folder, 'src', 'ordre.js'), "export const ORDRE = 'rayon'\n")
  await commitAll(folder, 'feat: rayons')
  // Revenir de sa conversation : la carte relit sa branche.
  await ui.click(`${card}.querySelector('[data-testid=work-open]')`)
  await ui.waitFor(`!!${ui.$('title-origin')}`)
  await ui.click(ui.$('title-origin'))
  await ui.waitFor(`document.querySelector('.history-item.active')?.dataset.id === '${mother}'`)
  const ask = `${card}.querySelector('[data-testid=ask-merge]')`
  await ui.waitFor(`!!${ask}`, 30000)
  await ui.reveal(card)
  await ui.shot('264-travail-ecrit')

  // « Faire relire » (fiche 265) : le Code reviewer relit la branche ; sa bulle et sa carte dans
  // la carte du travail, pas plus bas dans le fil.
  await ui.click(`${card}.querySelector('[data-testid=work-review]')`)
  await ui.waitFor(`!!${ui.$('review-dialog')}`)
  // La portée est calculée à l'ouverture (fiche 330).
  await ui.waitFor(`!${ui.$('review-launch')}.disabled`)
  check(
    (await ui.ev(`${ui.$('review-scope')}.innerText`)).includes(branch),
    'Faire relire un travail : sa branche relue'
  )
  await ui.click(ui.$('review-launch'))
  await ui.waitFor(`!${ui.$('review-dialog')}`)
  const nested = `${card}.querySelector('[data-testid=work-reviews] [data-testid=work-card][data-role=code-reviewer]')`
  await ui.waitFor(
    `${nested}?.dataset.state === 'replied' && ${nested}.dataset.findings === '2'`,
    30000
  )
  await ui.reveal(nested)
  await ui.shot('265-relecture-travail')
  await ui.viewport(900, 760)
  await ui.reveal(nested)
  await ui.shot('265-relecture-travail-900')
  await ui.viewport()
  await ui.click(ask)
  await ui.waitFor(`${ask}?.dataset.state === 'sent'`, 15000)
  await ui.reveal(ask)
  await ui.shot('329-travail-demande-fusion')
}
