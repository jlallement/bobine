import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, check, sleep, withApp } from '../lib.mjs'

/**
 * Message de commit rédigé par l'agent (fiche 246, ADR-0056), dans un dépôt git jetable, contre
 * l'agent factice :
 * 1. « Committer » dans la vue Git d'une mère : le message est rédigé par l'agent (session à part,
 *    rien dans le fil), modifiable ; puis D4 : « Committer » — la vue Git ouverte et la puce de
 *    branche se relisent d'elles-mêmes, sans « Actualiser » (fiche 329 : plus de fusion).
 * 2. Agent qui ne répond pas (`MOCK_AGENT_COMMIT=message-commit-lent`, délai raccourci) :
 *    « Rédaction par… », puis le repli en anglais déduit des fichiers et sa raison ; « Réessayer »
 *    relance un agent, qui tombe à son tour au délai.
 * 3. Même agent, délai habituel : « Arrêter » pendant la rédaction. Aucun processus de rédaction
 *    ne survit.
 */
export async function commitRedigeSuite(scheme) {
  console.log(`\n— Message de commit rédigé par l’agent (${scheme})`)
  await withChildCard(scheme)
  await withStreamedDraft(scheme)
  await withoutAgent(scheme)
}

/** Contraste WCAG de la couleur du texte d'un élément sur le fond de `onto`, mesuré dans la page. */
const contrastOf = (element, onto) => `(() => {
  const rgb = (c) => (c.match(/[\\d.]+/g) ?? []).slice(0, 3).map(Number)
  const lum = (c) => {
    const [r, g, b] = rgb(c).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const a = lum(getComputedStyle(${element}).color)
  const b = lum(getComputedStyle(${onto}).backgroundColor)
  return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100
})()`

/**
 * Fiche 327, inc. 3 (maquette A, scène 5) : rien de coché, un vrai champ, son étiquette, la branche
 * et son texte d'exemple ; un seul anneau au focus ; cocher ne lance pas l'agent (fiche 246,
 * décision du 2026-12-06) ; au clic sur « ✦ Rédiger », le sujet de l'agent arrive dans le champ,
 * un mot à la fois, en lecture seule, avec « Arrêter » ; ensuite « ✦ Rédiger à nouveau » et
 * « Committer ⌘↩ », ⌘↩ lisible (≥ 4,5:1).
 */
async function withStreamedDraft(scheme) {
  const { workspace, work } = repo('bob-e2e-commit-flux-')
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('/scenario echo Ajoute le filtre par statut')
        await ui.ready()
        work()
        await openGitView(ui)
        const field = ui.$('changes-commit-message')
        await ui.waitFor(
          `document.querySelectorAll('[data-testid=changes-file]').length === 2`,
          15000
        )
        // Rien de coché : un vrai champ, actif, avec son étiquette, la branche et le texte d'exemple.
        check(
          (await ui.ev(
            `${field}.value === '' && !${field}.readOnly && !${field}.disabled && ${field}.placeholder === ${JSON.stringify(L('changes.dock.placeholder'))} && ${ui.$('changes-commit-branch')}.innerText === 'main' && document.querySelector('.git-compose-label').innerText === ${JSON.stringify(L('worktreeCycle.commit.message'))}`
          )) === true,
          'fiche 327 : rien de coché, le pupitre a un vrai champ, son étiquette, la branche, un exemple'
        )
        // Un seul anneau au focus : il remplace la bordure.
        await ui.click(field)
        await ui.waitFor(`document.activeElement === ${field}`)
        const ring = await ui.ev(
          `(() => { const s = getComputedStyle(${field}); return { outline: s.outlineStyle, width: s.outlineWidth, border: s.borderTopColor } })()`
        )
        check(
          ring.outline === 'solid' && /rgba\(.*, 0\)/.test(ring.border),
          `fiche 327 : un seul anneau au focus, la bordure s'efface (${JSON.stringify(ring)})`
        )
        await ui.shot('327-pupitre-vide-focus')
        // Les deux fichiers cochés : la proposition de Bobine, et aucune rédaction ne part seule
        // (fiche 246, décision du 2026-12-06 : chaque rédaction coûte).
        await ui.ev(
          `[...document.querySelectorAll('[data-testid=git-section-check]')].forEach((b) => b.click()), true`
        )
        await sleep(2000)
        const proposed = await ui.ev(`${field}.value`)
        check(
          (await ui.ev(
            `${ui.$('changes-commit-form')}.dataset.draft === undefined && !${field}.readOnly && ${ui.$('changes-commit-write')}.innerText === ${JSON.stringify(L('changes.dock.write'))}`
          )) === true && proposed.startsWith('feat'),
          `fiche 246 : cocher ne lance pas l'agent, le champ montre la proposition de Bobine (« ${proposed} »)`
        )
        await ui.shot('246-coche-sans-redaction')
        // « ✦ Rédiger » : le sujet arrive dans le champ, un mot à la fois, en lecture seule.
        await ui.click(ui.$('changes-commit-write'))
        await ui.waitFor(`${ui.$('changes-commit-form')}?.dataset.draft === 'drafting'`, 15000)
        await ui.waitFor(`${field}.readOnly && ${field}.getAttribute('aria-busy') === 'true'`)
        await ui.waitFor(`/^feat:? ?\\S*$/.test(${field}.value) && ${field}.value !== ''`, 15000)
        const partial = await ui.ev(`${field}.value`)
        check(
          (await ui.ev(
            `!!${ui.$('changes-commit-drafting')} && ${ui.$('changes-commit-confirm')}.disabled`
          )) && partial.split(' ').length < 4,
          `fiche 327 : pendant la rédaction, le sujet arrive dans le champ (« ${partial} »), « Arrêter », « Committer » grisé`
        )
        // L'indicateur tient sur une ligne (« Committer » passe dessous s'il le faut).
        const note = await ui.ev(
          `(() => { const n = ${ui.$('changes-commit-drafting')}; const line = parseFloat(getComputedStyle(n).lineHeight) || 18; return { height: Math.round(n.getBoundingClientRect().height), line } })()`
        )
        check(
          note.height <= note.line + 4,
          `fiche 327 : « … rédige… Arrêter » sur une ligne (${JSON.stringify(note)})`
        )
        await ui.shot('327-pupitre-redaction')
        await ui.waitFor(`${ui.$('changes-commit-form')}?.dataset.draft === 'agent'`, 30000)
        const done = await ui.ev(`${field}.value`)
        check(
          done.startsWith(partial.trim()) &&
            done.length > partial.length &&
            (await ui.ev(`!${field}.readOnly && !${field}.hasAttribute('aria-busy')`)) &&
            (await ui.ev(`${ui.$('changes-commit-write')}.innerText`)) ===
              L('changes.dock.writeAgain'),
          `fiche 327 : la réponse dans le champ, modifiable, puis « ✦ Rédiger à nouveau » (« ${done} »)`
        )
        // « Committer ⌘↩ » sans nombre ; ⌘↩ sans opacité, au contraste du libellé.
        const confirm = ui.$('changes-commit-confirm')
        const kbd = `${confirm}.querySelector('kbd')`
        const contrast = await ui.ev(contrastOf(kbd, confirm))
        check(
          (await ui.ev(`getComputedStyle(${kbd}).opacity`)) === '1' &&
            contrast >= 4.5 &&
            (await ui.ev(`${confirm}.innerText.replace(/\\s+/g, ' ').trim()`)).startsWith(
              L('changes.dock.commit') + ' '
            ) &&
            !(await ui.ev(`/\\d/.test(${confirm}.innerText)`)),
          `fiche 327 : « Committer ⌘↩ », sans nombre, ⌘↩ à ${contrast}:1`
        )
        await ui.shot('327-pupitre-redige')
      },
      undefined,
      'echo',
      { BOBINE_WORKSPACE: workspace, MOCK_AGENT_COMMIT: 'message-commit-flux' }
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}

/**
 * Fiche 327, inc. 3 : agent non connecté (scénario `connexion-terminal`). Le pupitre a un vrai
 * champ, jamais une ligne à cliquer ; « ✦ Rédiger » grisé dit pourquoi ; aucune rédaction ne part ;
 * un message écrit à la main se committe.
 */
async function withoutAgent(scheme) {
  const { workspace, work, git } = repo('bob-e2e-commit-sans-agent-')
  try {
    await withApp(
      scheme,
      async (ui) => {
        // L'agent attend sa connexion (commande dans un terminal) : il n'est pas connecté.
        await ui.waitFor(`!!${ui.$('blocker-auth')}`, 20000)
        work()
        await ui.click(ui.$('git-branch'))
        await ui.waitFor(`!!${ui.$('git-view')}`, 20000)
        await ui.waitFor(
          `document.querySelectorAll('[data-testid=changes-file]').length === 2`,
          15000
        )
        const field = ui.$('changes-commit-message')
        const write = ui.$('changes-commit-write')
        await ui.ev(
          `[...document.querySelectorAll('[data-testid=git-section-check]')].forEach((b) => b.click()), true`
        )
        // Cocher ne lance jamais l'agent ; ici, « ✦ Rédiger » est grisé, rien ne part.
        await sleep(2000)
        check(
          (await ui.ev(
            `${write}.disabled && ${write}.title === ${JSON.stringify(L('changes.dock.notConnected', { agent: 'Agent factice' }))} && ${ui.$('changes-commit-form')}.dataset.draft === undefined && !${field}.readOnly`
          )) === true,
          'fiche 327 : sans agent connecté, « ✦ Rédiger » grisé avec sa raison, aucune rédaction'
        )
        await ui.click(field)
        await ui.ev(`${field}.select(), true`)
        await ui.type('docs: écrit à la main')
        await ui.waitFor(`!${ui.$('changes-commit-confirm')}.disabled`)
        await ui.shot('327-pupitre-sans-agent')
        await ui.click(ui.$('changes-commit-confirm'))
        await ui.waitFor(`!!${ui.$('changes-commit-note')}`, 15000)
        check(
          git(workspace, 'log', '-1', '--format=%s') === 'docs: écrit à la main',
          'fiche 327 : sans agent, le message écrit à la main est committé'
        )
      },
      undefined,
      'connexion-terminal',
      { BOBINE_WORKSPACE: workspace }
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}

function repo(prefix) {
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd,
      encoding: 'utf8'
    }).trim()
  mkdirSync(join(workspace, 'public'))
  writeFileSync(join(workspace, 'README.md'), '# Carnet\n')
  writeFileSync(
    join(workspace, 'public', 'app.js'),
    "const list = document.getElementById('books')\n"
  )
  git(workspace, 'init', '-q', '-b', 'main')
  git(workspace, 'add', '.')
  git(workspace, 'commit', '-q', '-m', 'init')
  git(workspace, 'config', 'user.name', 'e2e')
  git(workspace, 'config', 'user.email', 'e2e@example.invalid')
  /** Le travail de la conversation, pas encore commité. */
  const work = () => {
    writeFileSync(
      join(workspace, 'public', 'app.js'),
      "const list = document.getElementById('books')\nconst select = document.getElementById('status')\n"
    )
    writeFileSync(join(workspace, 'public', 'filters.js'), 'export const statuses = []\n')
  }
  const pids = join(mkdtempSync(join(tmpdir(), 'bob-e2e-commit-pids-')), 'pids')
  writeFileSync(pids, '')
  return { workspace, git, work, pids }
}

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const pidsIn = (file) => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(Number)

/** Processus lancés depuis `before` (agents des rédactions) : tous finissent, sans orphelin. */
async function draftAgentsGone(file, before) {
  const started = Date.now()
  for (;;) {
    const fresh = pidsIn(file).filter((pid) => !before.includes(pid))
    if (fresh.every((pid) => !alive(pid))) return fresh
    if (Date.now() - started > 10_000) return fresh.filter(alive).map((pid) => -pid)
    await sleep(100)
  }
}

/** Panneau, onglet Modifications (« + » s'il a été fermé), vue Git. */
async function openGitView(ui) {
  const tab = `document.querySelector('.side-panel-tab[data-tab=changes]')`
  if (!(await ui.ev(`!!${ui.$('side-panel')}`))) await ui.click(ui.$('panel-toggle'))
  await ui.waitFor(`!!${ui.$('side-panel')}`)
  if (await ui.ev(`!!${tab}`)) await ui.click(tab)
  else {
    await ui.click(ui.$('panel-more'))
    await ui.waitFor(`!!${ui.$('panel-more-menu')}`)
    await ui.click(`${ui.$('panel-more-menu')}.querySelector('[data-tab=changes]')`)
  }
  await ui.waitFor(`!!${ui.$('changes-view-git')}`)
  await ui.click(ui.$('changes-view-git'))
}

async function withChildCard(scheme) {
  const { workspace, git, work, pids } = repo('bob-e2e-commit-redige-')
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('/scenario echo Ajoute le filtre par statut')
        await ui.ready()
        const mother = await ui.ev(`document.querySelector('.history-item.active')?.dataset.id`)
        // Une fille, dans son worktree, qui a commité son travail.
        await ui.ev(
          `window.api.conversations.startChild('${mother}', ${JSON.stringify({ title: 'Page d’aide', text: '/scenario echo Page d’aide' })}).then(() => true)`
        )
        // Sa carte seule (fiche 264).
        await ui.waitFor(
          `document.querySelector('[data-testid=work-card]')?.dataset.state === 'replied'`,
          60000
        )
        const [help] = await ui.ev(
          `window.api.conversations.get().then((s) => s.conversations.filter((c) => c.startedFrom?.id === '${mother}').map((c) => c.workspace))`
        )
        writeFileSync(join(help, 'AIDE.md'), '# Aide\n')
        git(help, 'add', '-A')
        git(help, 'commit', '-q', '-m', 'docs: aide')
        // Revenir à la mère depuis la fille : la carte relit les branches.
        const open = `document.querySelector('[data-testid=work-card] [data-testid=work-open]')`
        await ui.reveal(open)
        // Lien ordinaire : cliqué sans viser (la carte grandit quand sa branche est lue).
        await ui.ev(`${open}.click()`)
        await ui.waitFor(`!!${ui.$('title-origin')}`)
        await ui.click(ui.$('title-origin'))
        await ui.waitFor(
          `document.querySelector('.history-item.active')?.dataset.id === '${mother}'`
        )

        // La mère a travaillé dans le dossier principal, sans committer.
        work()
        await openGitView(ui)
        // Fiche 312 : rien de coché d'office ; la case de chaque section (fiche 327, inc. 2), le pupitre.
        const quick = `[...document.querySelectorAll('[data-testid=git-section-check]')]`
        await ui.waitFor(
          `document.querySelectorAll('[data-testid=changes-file]').length === 2`,
          15000
        )
        const before = pidsIn(pids)
        await ui.ev(`${quick}.forEach((b) => b.click()), true`)
        // Les deux fichiers cochés ; « Committer », sans nombre (fiche 327, inc. 3).
        await ui.waitFor(
          `document.querySelectorAll('[data-testid=changes-file][data-checked]').length === 2 && ${ui.$('changes-commit-confirm')}?.innerText.startsWith(${JSON.stringify(L('changes.dock.commit'))})`
        )
        // La rédaction ne part qu'au clic (fiche 246, décision du 2026-12-06).
        await ui.click(ui.$('changes-commit-write'))
        await ui.waitFor(`${ui.$('changes-commit-form')}?.dataset.draft === 'agent'`, 15000)
        await ui.shot('246-message-redige')
        await draftAgentsGone(pids, before)
        // Tout décoché : le champ reste, vide, et « Committer » attend une case (fiche 327, inc. 3).
        await ui.ev(`${quick}.forEach((b) => b.click()), true`)
        await ui.waitFor(
          `${ui.$('changes-commit-message')}?.value === '' && ${ui.$('changes-commit-confirm')}.disabled`
        )

        // D4 : « Committer » depuis la vue Git (fiche 329 : plus de « Committer puis fusionner »).
        await ui.ev(`${quick}.forEach((b) => b.click()), true`)
        await ui.waitFor(`${ui.$('changes-commit-form')}?.dataset.draft === 'agent'`, 15000)
        await ui.click(ui.$('changes-commit-confirm'))
        // Sans « Actualiser » : la vue Git se relit d'elle-même (évènement `changes:gitChanged`).
        await ui.waitFor(`!document.querySelector('[data-testid=changes-file]')`, 10000)
        // La puce de branche sous la saisie aussi : plus de point « non commité ».
        await ui.waitFor(`${ui.$('git-branch')}?.dataset.dirty !== 'true'`, 10000)
        check(
          git(workspace, 'status', '--porcelain') === '' &&
            git(workspace, 'log', '-2', '--format=%s').includes(
              'feat: update app.js and filters.js'
            ) &&
            (await ui.ev(`!document.querySelector('[data-testid=changes-file]')`)) &&
            (await ui.ev(`${ui.$('git-branch')}?.dataset.dirty !== 'true'`)),
          'D4 : après « Committer », la vue Git et la puce de branche sont à jour sans « Actualiser »'
        )
        await ui.shot('246-vue-git-a-jour')
      },
      undefined,
      'echo',
      { BOBINE_WORKSPACE: workspace, MOCK_AGENT_PID_FILE: pids }
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}
