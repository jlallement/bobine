import { L, MAIN_PORT, check, withApp } from '../lib.mjs'
import { affirm, probes } from '../affirm.mjs'
import {
  cardComposerChip,
  cardEightModels,
  chipLists,
  chipScroll,
  cardKeyboard,
  cardSessionChip
} from './chasse-opencode-carte.mjs'

/**
 * Chasse 1.4 du 2026-12-02, défauts liés à OpenCode (fiche 323), avec l'agent factice qui rejoue
 * l'essai réel isolé du même jour :
 * - F1, `sous-agent-deplace` : un sous-agent déplace sa session dans un worktree (`session_move`) ;
 *   relu dans ce dossier, sa ligne finit avec sa réponse, la conversation n'est plus « en cours » ;
 * - F1, `sous-agent-deplace-sans-annonce` : chaque relecture refusée ; bornée, la ligne finit « en
 *   échec » avec la raison et « Voir son travail », plus de « Travaille encore… » ;
 * - F5, `quota-gratuit-apres-outils` : la carte du quota ne pose qu'une question « les relancer ? »,
 *   la puce de modèle reste utilisable et pose la même question.
 * Captures `323-*`.
 */
export async function chasseOpenCodeSuite(scheme) {
  console.log(`\n— Chasse 1.4, OpenCode : sous-agent déplacé, quota épuisé (${scheme})`)
  // Options de session (`loadInOwnCwd`) : scénarios choisis au lancement, pas par `/scenario`.
  const run = (fn) => async (ui) => {
    await narrowPanel(ui)
    ui.scheme = scheme
    await fn(ui, (name) => shots(ui, scheme, name), { audit })
  }
  await withApp(scheme, run(movedSubagent), undefined, 'sous-agent-deplace')
  await withApp(scheme, run(notAnnounced), undefined, 'sous-agent-deplace-sans-annonce')
  // Spec v5 : la carte d'un modèle refusé, au clavier, par la puce de la saisie, par celle de Session.
  await withApp(scheme, run(cardKeyboard), undefined, 'quota-gratuit-apres-outils')
  await withApp(scheme, run(cardComposerChip), undefined, 'quota-gratuit-apres-outils')
  await withApp(scheme, run(cardSessionChip), undefined, 'quota-gratuit-apres-outils')
  // Huit modèles : la liste ouverte depuis une carte en bas de fenêtre, puis l'état 7.
  // `--inspect` : la vraie fenêtre est mise à sa plus petite taille par le main.
  await withApp(
    scheme,
    run(cardEightModels),
    undefined,
    'modele-indisponible-amont',
    { MOCK_MODELS: EXTRA_MODELS },
    [`--inspect=${MAIN_PORT}`]
  )
  // Dix modèles : la liste de la puce, sans recherche, défile.
  await withApp(scheme, run(chipScroll), undefined, 'modele-indisponible-amont', {
    MOCK_MODELS: SCROLL_MODELS
  })
  // Plus de dix modèles : la liste de la puce a sa recherche (menu à hauteur fixe).
  await withApp(scheme, run(chipLists), undefined, 'modele-indisponible-amont', {
    MOCK_MODELS: SEARCH_MODELS
  })
}

const row = `[...document.querySelectorAll('[data-testid=subagent]')].at(-1)`
// « Travaille encore… » : le pied de la réponse (fiche 255), ou l'indicateur du bas.
const working = `!!document.querySelector('[data-testid=turn-working], [data-testid=working]')`

/** Panneau de droite à 340 px (revue UI 323) : tiré à la main, retenu, puis la page rechargée. */
async function narrowPanel(ui) {
  await ui.ready()
  await ui.ev(`(() => {
    const saved = JSON.parse(localStorage.getItem('bobine.panel') ?? '{}') ?? {}
    localStorage.setItem('bobine.panel', JSON.stringify({ ...saved, open: true, customWidth: 340 }))
    location.reload()
    return true
  })()`)
  await ui.waitFor(`!!document.querySelector('[data-testid=side-panel]')`, 20_000)
  await ui.ready()
}

/** Capture dans le thème de l'essai, puis en Aurore (clair) ou Aurore nuit (sombre). */
async function shots(ui, scheme, name) {
  await ui.shot(name)
  const key = scheme === 'dark' ? 'darkTheme' : 'lightTheme'
  const palette = scheme === 'dark' ? 'auroraNight' : 'aurora'
  const set = (value) =>
    ui.ev(`window.api.settings.setPreferences({ ${key}: '${value}' }).then(() => true)`)
  await set(palette)
  await ui.waitFor(`document.documentElement.dataset.palette === '${palette}'`)
  await ui.shot(`${name}-${palette}`)
  await set(scheme)
  await ui.waitFor(`!document.documentElement.dataset.palette`)
}

/**
 * Liste avant relecture (I1, I2, I11) : la scène à 640, 760 et 820 px de large, rien qui défile de
 * côté ni coupé sans infobulle, dans la fenêtre ; les textes nouveaux à 4,5:1 au moins ; la carte
 * alignée sur la saisie. `inside` : la boîte qui doit tenir dans la fenêtre.
 */
async function audit(ui, name, { inside, texts = [], aligned }) {
  const fit = [
    probes.noSideScroll(),
    probes.inWidth(inside),
    probes.nothingClipped(inside, { allowTitled: true })
  ]
  // Taille d'origine relevée d'abord : la retrouver par une émulation à cette taille (le retour par
  // `clearDeviceMetricsOverride` n'arrive pas toujours au second audit d'une page, fiche 285).
  const [w, h] = await ui.ev('[innerWidth, innerHeight]')
  for (const width of [640, 760, 820]) {
    await ui.viewport(width, 820)
    await affirm(ui, `${name}-${width}`, fit)
  }
  await ui.viewport(w, h)
  await affirm(ui, `${name}-mesures`, [
    ...texts.map((selector) => probes.contrast(selector)),
    ...(aligned ? [probes.sameLeft(aligned, 1)] : [])
  ])
  await auroraContrast(ui, name, texts)
}

/** Les mêmes contrastes en Aurore (clair) ou Aurore nuit (sombre) : I1, les quatre thèmes. */
async function auroraContrast(ui, name, texts) {
  if (texts.length === 0) return
  const dark = ui.scheme === 'dark'
  const key = dark ? 'darkTheme' : 'lightTheme'
  const palette = dark ? 'auroraNight' : 'aurora'
  const set = (value) =>
    ui.ev(`window.api.settings.setPreferences({ ${key}: '${value}' }).then(() => true)`)
  await set(palette)
  await ui.waitFor(`document.documentElement.dataset.palette === '${palette}'`)
  await affirm(
    ui,
    `${name}-mesures-${palette}`,
    texts.map((selector) => probes.contrast(selector))
  )
  await set(dark ? 'dark' : 'light')
  await ui.waitFor(`!document.documentElement.dataset.palette`)
}

async function openRow(ui) {
  if (!(await ui.ev(`${row}.open`))) await ui.click(`${row}.querySelector('summary')`)
}

async function movedSubagent(ui, shoot) {
  await ui.ready()
  // F1, cause : relu dans le dossier annoncé, fini avec sa réponse.
  await ui.send('Lance un sous-agent dans un worktree')
  await ui.waitFor(`!!${row}`)
  await ui.waitFor(`${row}?.dataset.status === 'completed'`, 40_000)
  await openRow(ui)
  await ui.waitFor(
    `${row}.querySelector('[data-testid=subagent-answer]')?.textContent.includes('Mission accomplie')`
  )
  await ui.waitFor(`!${working}`, 20_000)
  await ui.waitFor(`!!document.querySelector('[data-testid=turn-summary]')`)
  check(true, 'F1 : sous-agent déplacé relu dans son dossier, fini avec sa réponse, bilan du tour')
  // Le bilan compte le travail du sous-agent (≈ 3 s ici), pas seulement la réponse du tour.
  const summary = await ui.ev(`document.querySelector('[data-testid=turn-summary]').innerText`)
  const seconds = Number(/(\d+)\s*s\b/.exec(summary)?.[1] ?? 0)
  check(
    !summary.includes('< 1') && seconds >= 2,
    `bilan du tour : le temps du sous-agent compté (${summary.replace(/\s+/g, ' ')})`
  )
  await ui.reveal(row)
  await shoot('323-f1-sous-agent-deplace-fini')
  await audit(ui, '323-f1-sous-agent-deplace-fini', {
    inside: '[data-testid=subagents]',
    texts: ['[data-testid=subagents-counts]', '[data-testid=subagent-toggle]']
  })
}

/** F1, garde-fou : relectures refusées, bornées, puis « en échec ». */
async function notAnnounced(ui, shoot) {
  await ui.ready()
  await ui.send('Lance un sous-agent dans un worktree')
  await ui.waitFor(`!!${row}`)
  // Pendant (I7) : relu, pas encore perdu.
  await ui.reveal(row)
  await ui.shot('323-f1-pendant')
  // Suivi perdu : statut neutre (revue UI 323), ni « fini » ni « en échec ».
  await ui.waitFor(`${row}?.dataset.status === 'lost'`, 90_000)
  await openRow(ui)
  check(
    (await ui.ev(
      `${row}.querySelector('[data-testid=subagent-follow-failed]')?.textContent ?? ''`
    )) === L('toolCall.subagent.followFailed') &&
      (await ui.ev(`!!${row}.querySelector('[data-testid=subagent-work-show]')`)),
    'F1 : suivi impossible dit, « Voir son travail » proposé'
  )
  await ui.waitFor(`!${working}`, 20_000)
  check(true, 'F1 : la conversation n’est plus « en cours »')
  await ui.reveal(row)
  // Revue UI 323 v2 (3) : la ligne et le pied du tour écrivent la durée de la même façon.
  const [rowTime, footTime] = await ui.ev(
    `[${row}.querySelector('[data-testid=subagent-meta]').textContent, document.querySelector('[data-testid=turn-summary]').innerText]`
  )
  const style = (text) => (/\d s\b/.test(text) ? 'espace' : /\ds\b/.test(text) ? 'collé' : '?')
  check(
    style(rowTime) === style(footTime) && style(rowTime) !== '?',
    `durée : même format dans la ligne (${rowTime}) et le pied (${footTime.replace(/\s+/g, ' ')})`
  )
  await shoot('323-f1-suivi-perdu')
  await audit(ui, '323-f1-suivi-perdu', {
    inside: '[data-testid=subagents]',
    texts: [
      '[data-testid=subagents-counts]',
      '[data-testid=subagent-toggle]',
      '[data-testid=subagent-follow-failed]',
      '[data-testid=subagent-work-show]'
    ]
  })
  // Session › En cours : « Suivi perdu : 1 », ni « Finis » ni « En échec ».
  const toggle = `document.querySelector('[data-testid=session-finished-toggle]')`
  await ui.waitFor(`!!${toggle}`)
  check(
    (await ui.ev(`${toggle}.textContent`)) === L('sessionTab.lost', { count: 1 }),
    'Session › En cours : le suivi perdu est dit « Suivi perdu »'
  )
  await ui.click(toggle)
  await ui.reveal(toggle)
  await shoot('323-session-suivi-perdu')
  const sessionTexts = [
    '[data-testid=session-finished-toggle]',
    '[data-testid=session-entry-duration]'
  ]
  await affirm(
    ui,
    '323-session-suivi-perdu-mesures',
    sessionTexts.map((selector) => probes.contrast(selector))
  )
  await auroraContrast(ui, '323-session-suivi-perdu', sessionTexts)
}

const providerModels = (names) =>
  names.map((n) => `opencode/${n.toLowerCase()}=opencode/${n}`).join(',')
const EXTRA_MODELS = providerModels(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'])
/** Dix modèles en tout (le seuil de la recherche) : la liste défile, sans recherche. */
const SCROLL_MODELS = providerModels([
  'Alpha',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel'
])
/** Plus de dix modèles en tout : la liste a sa recherche. */
const SEARCH_MODELS = providerModels([
  'Alpha',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel',
  'India',
  'Juliett',
  'Kilo',
  'Lima'
])
