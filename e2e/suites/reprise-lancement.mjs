import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check, sleep, withApp } from '../lib.mjs'
import { longThreadItems, seedProfile } from '../perf-fixtures.mjs'

const LONG = 'Long fil 319'
const SHORT = 'Petite conversation 319'
/** Tours du long fil : 900 entrées rendues, bien plus que les 120 du premier rendu (fiche 193). */
const TURNS = 300
/** « Question 60 » : loin au-dessus de ce qui est rendu à l'ouverture. */
const TARGET = 60 * 4 + 1
/** Place voulue du message visé sous le haut de la zone qui défile (px). */
const OFFSET = 140

const SCROLLER = `document.querySelector('.scroll.page-scroll')`
const target = `document.querySelector('[data-item-id="${TARGET}"]')`
/** Haut du message visé sous le haut de la zone qui défile ; `null` s'il n'est pas rendu. */
const targetOffset = `(() => { const t = ${target}; const s = ${SCROLLER}; return t && s ? Math.round(t.getBoundingClientRect().top - s.getBoundingClientRect().top) : null })()`
const gap = `(() => { const s = ${SCROLLER}; return s ? s.scrollHeight - s.scrollTop - s.clientHeight : -1 })()`
const items = `[...document.querySelectorAll('[data-testid=history-item]')]`
const row = (title) =>
  `${items}.find((i) => i.querySelector('.label')?.innerText === ${JSON.stringify(title)})`
const activeTab = `document.querySelector('.side-panel-tab.active')?.dataset.tab ?? null`
const panelWidth = `Math.round(document.querySelector('[data-testid=side-panel]')?.getBoundingClientRect().width ?? 0)`
const errors = `document.querySelectorAll('.notice-error').length`

/** Agent factice proposé, pas imposé (`BOBINE_MOCK_AGENT`, profiles.ts) : rien ne gagne sur la reprise. */
const FREE = { BOBINE_AGENT_PROFILE: '', BOBINE_WORKSPACE: '', BOBINE_MOCK_AGENT: '1' }

/**
 * Reprendre où on en était au lancement (fiche 319) : la conversation rouverte (fiche 243) revient
 * à sa position de lecture, même loin dans un long fil ouvert par la fin (fiche 193), avec le
 * panneau de droite tel qu'on l'a laissé (onglet, largeur, fermé). Le suivi du bas (fiches 050,
 * 124, 250) n'est pas dérangé : en bas, on reste en bas ; une autre conversation s'ouvre en bas.
 * Rien ne gêne `bobine <dossier>` (fiche 158), un agent qui ne démarre pas, un dossier disparu ou
 * une conversation supprimée (repli sur l'accueil, sans erreur).
 */
export async function repriseLancementSuite(scheme) {
  console.log(`\n— Reprendre où on en était au lancement (${scheme})`)
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-319-'))
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-319-ws-'))
  const other = mkdtempSync(join(tmpdir(), 'bob-e2e-319-autre-'))
  const asked = mkdtempSync(join(tmpdir(), 'bob-e2e-319-demande-'))
  const [, shortId] = seedProfile(userData, workspace, [
    { title: LONG, items: longThreadItems(TURNS) },
    {
      title: SHORT,
      items: [
        { kind: 'user', text: 'Une petite question', at: Date.UTC(2026, 10, 2), id: 1 },
        { kind: 'agent', text: 'Une petite réponse.', at: Date.UTC(2026, 10, 2), id: 2 }
      ]
    }
  ])
  // La petite conversation dans un autre dossier : il disparaîtra entre deux lancements.
  const index = join(userData, 'conversations', 'index.json')
  const records = JSON.parse(readFileSync(index, 'utf8'))
  for (const r of records) if (r.id === shortId) r.workspace = other
  writeFileSync(index, JSON.stringify(records))
  try {
    await leaveMidThread(scheme, userData)
    await relaunchRestored(scheme, userData)
    if (scheme === 'dark') return
    await relaunchAgentRefused(scheme, userData)
    await relaunchWithFolder(scheme, userData, asked)
    rmSync(other, { recursive: true, force: true })
    await relaunchFolderGone(scheme, userData)
    await relaunchDeleted(scheme, userData)
  } finally {
    for (const dir of [userData, workspace, other, asked]) {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

/** Ouvre une conversation de la barre latérale et attend son fil. */
async function open(ui, title) {
  await ui.waitFor(`!!${row(title)}`)
  await ui.click(`${row(title)}.querySelector('.history-open')`)
  await ui.waitFor(`${row(title)}?.classList.contains('active') && !!${SCROLLER}`)
}

/** Remonte le long fil jusqu'au message visé (rendu page par page, fiche 193), à `OFFSET` px du haut. */
async function scrollToTarget(ui) {
  for (let i = 0; i < 40 && !(await ui.ev(`!!${target}`)); i++) {
    await ui.ev(`(${SCROLLER}.scrollTop = 0, true)`)
    await ui.frames()
  }
  await ui.ev(
    `(() => { const s = ${SCROLLER}; s.scrollTop += ${target}.getBoundingClientRect().top - s.getBoundingClientRect().top - ${OFFSET}; return true })()`
  )
  // Défilement calmé : la position est écrite (250 ms).
  await sleep(700)
}

async function leaveMidThread(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await open(ui, LONG)
      await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
      await scrollToTarget(ui)
      // Panneau : onglet « Tâches », élargi à la main (fiche 226).
      if (!(await ui.ev(`!!${ui.$('side-panel')}`))) await ui.click(ui.$('panel-toggle'))
      await ui.waitFor(`!!${ui.$('side-panel')}`)
      await ui.click(ui.$('panel-more'))
      await ui.waitFor(`!!${ui.$('panel-more-menu')}`)
      await ui.click(`${ui.$('panel-more-menu')}.querySelector('[data-tab=tasks]')`)
      await ui.waitFor(`${activeTab} === 'tasks'`)
      await ui.waitFor(`${ui.$('side-panel')}.getAnimations().length === 0`)
      const handle = await ui.ev(
        `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
      )
      await ui.drag(handle, { x: handle.x - 100, y: handle.y })
      await ui.waitFor(`${panelWidth} >= 410`)
      // Le panneau élargi a pu déplacer le fil : on revient au message visé.
      await scrollToTarget(ui)
      const at = await ui.ev(targetOffset)
      check(
        Math.abs(at - OFFSET) <= 2 && (await ui.ev(`!!${ui.$('scroll-to-bottom')}`)),
        `avant de quitter : « Question 60 » à ${at} px du haut, loin du bas`
      )
      await ui.shot('319-1-avant-de-quitter')
    },
    userData
  )
}

async function relaunchRestored(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await ui.waitFor(`${row(LONG)}?.classList.contains('active') && !!${target}`, 20000)
      await ui.waitFor(`Math.abs(${targetOffset} - ${OFFSET}) <= 2`, 5000)
      check(true, `relance : le long fil rouvert sur « Question 60 », à sa place (${OFFSET} px)`)
      check(
        (await ui.ev(activeTab)) === 'tasks' && Math.abs((await ui.ev(panelWidth)) - 420) <= 2,
        `relance : panneau sur « Tâches », à la largeur tirée (${await ui.ev(panelWidth)} px)`
      )
      check(
        await ui.ev(`!!${ui.$('scroll-to-bottom')}`),
        'relance : la flèche « Aller en bas » dit que la suite est plus bas'
      )
      await ui.shot('319-2-apres-relance')
      // Rien ne la ramène en bas ensuite (agent repris, fil qui se met en page).
      await sleep(1500)
      const later = await ui.ev(targetOffset)
      check(Math.abs(later - OFFSET) <= 2, `relance : la position tient (${later} px)`)
      if (scheme === 'dark') return
      // Une autre conversation puis retour : elle s'ouvre en bas, comme toujours.
      await open(ui, SHORT)
      await open(ui, LONG)
      await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
      await sleep(500)
      check(
        (await ui.ev(gap)) < 60,
        'retour sur le long fil : en bas (pas ramené à la position du lancement)'
      )
      // Message envoyé : en bas, et le suivi du bas continue (fiche 127).
      await ui.send('/scenario streaming-texte')
      await ui.ready()
      check((await ui.ev(gap)) < 60, 'message envoyé : le fil suit le bas')
      await ui.closePanel()
    },
    userData,
    'demo',
    FREE
  )
}

/** Agent qui ne démarre pas : la conversation rouverte s'affiche quand même, en bas, panneau fermé. */
async function relaunchAgentRefused(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.waitFor(`${row(LONG)}?.classList.contains('active') && !!${SCROLLER}`, 20000)
      await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
      await sleep(500)
      check(
        (await ui.ev(gap)) < 60 && !(await ui.ev(`!!${ui.$('side-panel')}`)),
        'agent qui ne démarre pas : la conversation rouverte en bas, le panneau fermé comme laissé'
      )
      check(
        !!(await ui.ev(`!!${ui.$('restart')}`)),
        'agent qui ne démarre pas : refus expliqué, « Relancer » proposé'
      )
      await ui.shot('319-3-agent-refuse')
      await scrollToTarget(ui)
    },
    userData,
    'version-trop-ancienne',
    FREE,
    [],
    { startError: true }
  )
}

/** `bobine <dossier>` (fiche 158) : la conversation demandée gagne, sans saut de la reprise. */
async function relaunchWithFolder(scheme, userData, folder) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await ui.waitFor(`!!${ui.$('welcome')} && !${row(LONG)}?.classList.contains('active')`, 20000)
      check(
        (await ui.ev(`${ui.$('composer-bar')}?.innerText ?? ''`)).includes(
          folder.split('/').at(-1)
        ),
        '`bobine <dossier>` : nouvelle conversation dans le dossier demandé'
      )
      await ui.shot('319-4-bobine-dossier')
      // Le long fil, choisi ensuite : en bas (la reprise ne vaut qu'au lancement).
      await open(ui, LONG)
      await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
      await sleep(500)
      check((await ui.ev(gap)) < 60, '`bobine <dossier>` : le long fil choisi ensuite, en bas')
      await open(ui, SHORT)
    },
    userData,
    'demo',
    FREE,
    ['--', folder]
  )
}

/** Dossier de la conversation disparu : l'accueil, sans erreur ; la conversation reste dans l'historique. */
async function relaunchFolderGone(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await ui.waitFor(`!!${ui.$('welcome')} && !!${row(SHORT)}`, 20000)
      check(
        !(await ui.ev(`${row(SHORT)}.classList.contains('active')`)) && (await ui.ev(errors)) === 0,
        'dossier disparu : l’accueil, sans erreur ; la conversation reste dans l’historique'
      )
      await ui.shot('319-5-dossier-disparu')
      // Le long fil, puis supprimé pendant qu'il est affiché.
      await open(ui, LONG)
      await ui.click(`${row(LONG)}.querySelector('[data-testid=history-more]')`)
      await ui.waitFor(`!!${ui.$('history-delete')}`)
      await ui.click(ui.$('history-delete'))
      await ui.waitFor(`!!${ui.$('delete-dialog')}`)
      await ui.click(ui.$('delete-confirm'))
      await ui.waitFor(`!${row(LONG)}`)
    },
    userData,
    'demo',
    FREE
  )
}

/** Conversation supprimée : l'accueil, sans erreur. */
async function relaunchDeleted(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await ui.waitFor(`!!${ui.$('welcome')}`, 20000)
      check(
        !(await ui.ev(`!!${row(LONG)}`)) && (await ui.ev(errors)) === 0,
        'conversation supprimée : l’accueil, sans erreur'
      )
      await ui.shot('319-6-supprimee')
    },
    userData,
    'demo',
    FREE
  )
}
