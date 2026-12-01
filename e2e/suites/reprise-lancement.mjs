import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MAIN_PORT, check, mainProcess, sleep, withApp } from '../lib.mjs'
import { longThreadItems, seedProfile } from '../perf-fixtures.mjs'

const LONG = 'Long fil 319'
const SHORT = 'Petite conversation 319'
const HUGE = 'Très long fil 319'
/** Tours du long fil : 900 entrées rendues, bien plus que les 120 du premier rendu (fiche 193). */
const TURNS = 300
/** « Question 60 » : loin au-dessus de ce qui est rendu à l'ouverture. */
const TARGET = 60 * 4 + 1
/** Place voulue du message visé sous le haut de la zone qui défile (px). */
const OFFSET = 140
/** Autre place, posée juste avant de quitter (sans attendre l'écriture différée). */
const QUICK_OFFSET = 260
/** Très long fil : 1 250 tours, 5 000 éléments ; repris sur « Question 10 », tout près du haut. */
const HUGE_TURNS = 1250
const HUGE_TARGET = 10 * 4 + 1
/** Reprise du très long fil, du chargement de la page au message à sa place (ms). */
const HUGE_BUDGET_MS = 5000
/** Entrées rendues au plus à la reprise : une tranche, pas tout le fil (fiche 193). */
const HUGE_MAX_RENDERED = 400

const SCROLLER = `document.querySelector('.scroll.page-scroll')`
const itemAt = (id) => `document.querySelector('[data-item-id="${id}"]')`
const target = itemAt(TARGET)
/** Haut d'un message sous le haut de la zone qui défile ; `null` s'il n'est pas rendu. */
const offsetOf = (id) =>
  `(() => { const t = ${itemAt(id)}; const s = ${SCROLLER}; return t && s ? Math.round(t.getBoundingClientRect().top - s.getBoundingClientRect().top) : null })()`
const targetOffset = offsetOf(TARGET)
const gap = `(() => { const s = ${SCROLLER}; return s ? Math.max(0, s.scrollHeight - s.scrollTop - s.clientHeight) : -1 })()`
const items = `[...document.querySelectorAll('[data-testid=history-item]')]`
const row = (title) =>
  `${items}.find((i) => i.querySelector('.label')?.innerText === ${JSON.stringify(title)})`
const activeTab = `document.querySelector('.side-panel-tab.active')?.dataset.tab ?? null`
const tabOrder = `[...document.querySelectorAll('.side-panel-tab[data-tab]')].map((t) => t.dataset.tab).join(',')`
const panelWidth = `Math.round(document.querySelector('[data-testid=side-panel]')?.getBoundingClientRect().width ?? 0)`
const errors = `document.querySelectorAll('.notice-error').length`
const news = `!!document.querySelector('[data-testid=scroll-news]')`
/** Ordre des onglets du panneau en quittant, comparé à la relance. */
let orderAtQuit = ''

/** Agent factice proposé, pas imposé (`BOBINE_MOCK_AGENT`, profiles.ts) : rien ne gagne sur la reprise. */
const FREE = { BOBINE_AGENT_PROFILE: '', BOBINE_WORKSPACE: '', BOBINE_MOCK_AGENT: '1' }

/**
 * Reprendre où on en était au lancement (fiche 319) : la conversation rouverte (fiche 243) revient
 * à sa position de lecture, même loin dans un long fil ouvert par la fin (fiche 193), avec le
 * panneau de droite tel qu'on l'a laissé (onglet, ordre des onglets, largeur, fermé). Le suivi du
 * bas (fiches 050, 124, 250) n'est pas dérangé : en bas, on reste en bas ; une autre conversation
 * s'ouvre en bas. Rien ne gêne `bobine <dossier>` (fiche 158), un agent qui ne démarre pas, une
 * fenêtre redimensionnée, un dossier disparu (avis) ou une conversation supprimée.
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
    await hugeThread(scheme)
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

/**
 * Remonte le fil jusqu'au message `id` (rendu page par page, fiche 193) et le pose à `offset` px du
 * haut ; `wait` : jusqu'à l'écriture de la position (250 ms après le défilement).
 */
async function scrollTo(ui, { id = TARGET, offset = OFFSET, wait = true } = {}) {
  for (let i = 0; i < 60 && !(await ui.ev(`!!${itemAt(id)}`)); i++) {
    await ui.ev(`(${SCROLLER}.scrollTop = 0, true)`)
    await ui.frames()
  }
  await ui.ev(
    `(() => { const s = ${SCROLLER}; s.scrollTop += ${itemAt(id)}.getBoundingClientRect().top - s.getBoundingClientRect().top - ${offset}; return true })()`
  )
  if (wait) await sleep(700)
}

async function leaveMidThread(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await open(ui, LONG)
      await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
      await scrollTo(ui)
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
      await scrollTo(ui)
      const at = await ui.ev(targetOffset)
      check(
        Math.abs(at - OFFSET) <= 2 && (await ui.ev(`!!${ui.$('scroll-to-bottom')}`)),
        `avant de quitter : « Question 60 » à ${at} px du haut, loin du bas`
      )
      orderAtQuit = await ui.ev(tabOrder)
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
        (await ui.ev(tabOrder)) === orderAtQuit,
        `relance : onglets dans le même ordre (${orderAtQuit})`
      )
      check(
        (await ui.ev(`!!${ui.$('scroll-to-bottom')}`)) && (await ui.ev(news)),
        'relance : la flèche « Aller en bas » et sa pastille (avis de la relance plus bas)'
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
        (await ui.ev(gap)) < 60 && !(await ui.ev(news)),
        'retour sur le long fil : en bas (pas ramené à la position du lancement), sans pastille'
      )
      // Message envoyé : en bas, et le suivi du bas continue (fiche 127).
      await ui.send('/scenario streaming-texte')
      await ui.ready()
      check((await ui.ev(gap)) < 60, 'message envoyé : le fil suit le bas')
      await ui.closePanel()
      // Sommaire (fiche 173) vers le premier message, pas rendu : puis une autre conversation et
      // retour, en bas (l'« aller à » ne vaut que pour la visite où on l'a demandé).
      await ui.waitFor(`!!document.querySelector('[data-testid=outline-item]')`)
      await ui.ev(`(document.querySelector('[data-testid=outline-item]').click(), true)`)
      await ui.waitFor(`!!${itemAt(1)} && ${gap} > 1000`)
      await open(ui, SHORT)
      await open(ui, LONG)
      await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
      await sleep(500)
      check((await ui.ev(gap)) < 60, 'sommaire puis retour : en bas, pas au message du sommaire')
      // Fenêtre plus petite, puis la position posée juste avant de quitter (sans attendre).
      const main = await mainProcess()
      await main.evaluate(
        `(() => { const { BrowserWindow } = require('electron'); BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('#')).setSize(1100, 760); return true })()`
      )
      main.close()
      await ui.waitFor(`innerWidth <= 1100`)
      await ui.closePanel()
      await scrollTo(ui, { offset: QUICK_OFFSET, wait: false })
    },
    userData,
    'demo',
    FREE,
    [`--inspect=${MAIN_PORT}`]
  )
}

/**
 * Agent qui ne démarre pas, fenêtre redimensionnée, position posée juste avant de quitter : la
 * conversation rouverte revient à cette position, panneau fermé comme on l'a laissé.
 */
async function relaunchAgentRefused(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.waitFor(`${row(LONG)}?.classList.contains('active') && !!${target}`, 20000)
      await ui.waitFor(`Math.abs(${targetOffset} - ${QUICK_OFFSET}) <= 2`, 5000)
      check(
        (await ui.ev(`innerWidth`)) <= 1100 && !(await ui.ev(`!!${ui.$('side-panel')}`)),
        `fenêtre redimensionnée (${await ui.ev('innerWidth')} px), quittée sans attendre : « Question 60 » à ${QUICK_OFFSET} px, panneau fermé`
      )
      check(
        !!(await ui.ev(`!!${ui.$('restart')}`)),
        'agent qui ne démarre pas : la position reprise quand même, refus expliqué, « Relancer »'
      )
      await ui.shot('319-3-agent-refuse')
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
        (await ui.ev(`${ui.$('welcome')}?.innerText ?? ''`)).includes(folder.split('/').at(-1)),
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

/** Dossier de la conversation disparu : l'accueil, un avis qui la nomme ; elle reste dans l'historique. */
async function relaunchFolderGone(scheme, userData) {
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      const notice = `[...document.querySelectorAll('.notice-warning')].map((n) => n.innerText).join(' ')`
      await ui.waitFor(`${notice}.includes(${JSON.stringify(SHORT)})`, 20000)
      check(
        !(await ui.ev(`${row(SHORT)}.classList.contains('active')`)) &&
          (await ui.ev(errors)) === 0 &&
          (await ui.ev(notice)).includes('bob-e2e-319-autre-'),
        'dossier disparu : nouvelle conversation, un avis qui nomme la conversation et son dossier'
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

/**
 * Très long fil (5 000 éléments) repris tout près du haut : une tranche autour du message rendue,
 * pas tout le fil (fiche 193), dans un budget de temps ; la suite se rend en descendant.
 */
async function hugeThread(scheme) {
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-319-huge-'))
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-319-huge-ws-'))
  seedProfile(userData, workspace, [{ title: HUGE, items: longThreadItems(HUGE_TURNS) }])
  const rendered = `document.querySelector('[data-testid=thread]').children.length`
  let hugeAt = OFFSET
  /** Quitter le fil sur « Question 10 » (il se rend en remontant), sa place réelle retenue. */
  const leaveNearTop = async (ui) => {
    await scrollTo(ui, { id: HUGE_TARGET })
    // Tout près du haut, le message ne se pose pas toujours à `OFFSET` : sa place réelle.
    hugeAt = await ui.ev(offsetOf(HUGE_TARGET))
  }
  /** La reprise : à sa place, une tranche rendue, dans le budget. */
  const restored = async (ui, label) => {
    await ui.waitFor(`Math.abs(${offsetOf(HUGE_TARGET)} - ${hugeAt}) <= 2`, 20000)
    const at = await ui.ev(`performance.now()`)
    const count = await ui.ev(rendered)
    console.log(`    ${label} : reprise en ${Math.round(at)} ms, ${count} entrées rendues`)
    check(
      count <= HUGE_MAX_RENDERED && at <= HUGE_BUDGET_MS,
      `5 000 éléments (${label}) : une tranche (${count} ≤ ${HUGE_MAX_RENDERED}), à sa place en ${Math.round(at)} ms (≤ ${HUGE_BUDGET_MS})`
    )
  }
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await open(ui, HUGE)
        await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
        await leaveNearTop(ui)
      },
      userData
    )
    // Relire, puis répondre tout de suite, sans changer de conversation (fiche 127) : la bulle
    // envoyée à l'écran et le bas atteint en moins d'une seconde.
    await withApp(
      scheme,
      async (ui) => {
        await restored(ui, 'envoi')
        await ui.ready()
        await ui.ev(`${ui.$('composer-input')}.focus()`)
        await ui.type('Réponse après relecture')
        const bubble = `(() => { const s = ${SCROLLER}; const m = [...document.querySelectorAll('.msg-user')].at(-1); if (!s || !m || !m.innerText.includes('Réponse après relecture')) return false; const r = m.getBoundingClientRect(), b = s.getBoundingClientRect(); return r.top >= b.top && r.top < b.bottom })()`
        await startClock(ui, { bubble, bottom: `${gap} < 60` })
        await ui.enter()
        const took = await readClock(ui, ['bubble', 'bottom'])
        check(
          took.bubble < 1000 && took.bottom < 1000,
          `5 000 éléments, envoi juste après la reprise : bulle à l’écran en ${took.bubble} ms, bas en ${took.bottom} ms (< 1 000)`
        )
        await ui.ready()
        await leaveNearTop(ui)
      },
      userData,
      'streaming-texte',
      FREE
    )
    // « Aller en bas » juste après la reprise : en bas en moins d'une seconde, la flèche reste tant
    // qu'on n'y est pas (le bas de la tranche n'est pas le bas du fil).
    await withApp(
      scheme,
      async (ui) => {
        await restored(ui, 'aller en bas')
        await ui.ev(`(${SCROLLER}.scrollTop = ${SCROLLER}.scrollHeight, true)`)
        await ui.frames()
        check(
          await ui.ev(`!!${ui.$('scroll-to-bottom')}`),
          '5 000 éléments : au bas de la tranche rendue, la flèche reste (pas le bas du fil)'
        )
        const last = itemAt(HUGE_TURNS * 4 - 3)
        await startClock(ui, { bottom: `!!${last} && ${gap} < 60` })
        await ui.click(ui.$('scroll-to-bottom'))
        const took = await readClock(ui, ['bottom'])
        check(
          took.bottom < 1000,
          `5 000 éléments : « Aller en bas » au dernier message en ${took.bottom} ms (< 1 000)`
        )
        await sleep(500)
        check(
          (await ui.ev(gap)) < 60 && !(await ui.ev(`!!${ui.$('scroll-to-bottom')}`)),
          '5 000 éléments : en bas, il y reste, sans flèche'
        )
      },
      userData,
      'demo',
      FREE
    )
  } finally {
    rmSync(userData, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  }
}

/**
 * Chronomètre dans la page, à chaque image : le temps (ms) où chaque condition devient vraie,
 * depuis maintenant (sans l'aller-retour du protocole DevTools).
 */
async function startClock(ui, conditions) {
  const checks = Object.entries(conditions)
    .map(
      ([name, expr]) =>
        `if (window.__clock.${name} === undefined && (${expr})) window.__clock.${name} = Math.round(performance.now() - t0)`
    )
    .join('; ')
  await ui.ev(
    `(() => { window.__clock = {}; const t0 = performance.now(); const tick = () => { try { ${checks} } catch {} if (performance.now() - t0 < 20000) requestAnimationFrame(tick) }; requestAnimationFrame(tick); return true })()`
  )
}

async function readClock(ui, names) {
  await ui.waitFor(`${JSON.stringify(names)}.every((n) => window.__clock[n] !== undefined)`, 20000)
  return ui.ev('window.__clock')
}
