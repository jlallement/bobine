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
    // Très long fil : aussi en sombre (les gestes après la reprise, fiche 319).
    if (scheme === 'dark') return await hugeThread(scheme)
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
 * pas tout le fil (fiche 193), dans un budget de temps. Puis, à chaque relance (la position est
 * reposée avant de quitter), le geste qui suit, chronométré dans la page depuis l'appui ou la
 * touche : envoi (fiche 127), bas de la tranche atteint à la main (pas de défilement seul),
 * « Aller en bas », Fin, et le sommaire vers un message plus bas suivi d'un envoi ou de « Aller en
 * bas ».
 */
async function hugeThread(scheme) {
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-319-huge-'))
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-319-huge-ws-'))
  seedProfile(userData, workspace, [{ title: HUGE, items: longThreadItems(HUGE_TURNS) }])
  let hugeAt = OFFSET
  const steps = []
  /** Quitter le fil sur « Question 10 » (il se rend en remontant), sa place réelle retenue. */
  const leaveNearTop = async (ui) => {
    await scrollTo(ui, { id: HUGE_TARGET })
    // Tout près du haut, le message ne se pose pas toujours à `OFFSET` : sa place réelle.
    hugeAt = await ui.ev(offsetOf(HUGE_TARGET))
  }
  /** Une relance : la reprise vérifiée, le geste, puis la position reposée pour la suivante. */
  const relaunch = (label, gesture, scenario = 'demo') =>
    withApp(
      scheme,
      async (ui) => {
        await restoredHuge(ui, label, hugeAt)
        await gesture(ui)
        if (steps.length < GESTURES - 1) {
          await ui.ready()
          await leaveNearTop(ui)
        }
        steps.push(label)
      },
      userData,
      scenario,
      FREE
    )
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await open(ui, HUGE)
        // Panneau fermé (retenu) : le sommaire a sa place à côté du fil.
        await ui.closePanel()
        await ui.waitFor(`${gap} >= 0 && ${gap} < 60`)
        await leaveNearTop(ui)
      },
      userData
    )
    // Relire, puis répondre tout de suite, sans changer de conversation (fiche 127).
    await relaunch('envoi', sendAndTime, 'streaming-texte')
    // Au bas de la tranche à la main : la flèche reste, rien ne défile seul ; puis « Aller en bas ».
    await relaunch('bas de la tranche', async (ui) => {
      await settleRestore(ui)
      const before = await ui.ev(rendered)
      // Un saut au bas de la tranche (poignée de la barre de défilement tirée en bas).
      const at = await ui.ev(
        `(() => { const s = ${SCROLLER}; s.scrollTop = s.scrollHeight; return s.scrollHeight - s.scrollTop - s.clientHeight < 60 ? s.scrollTop : -1 })()`
      )
      await ui.frames()
      check(
        at >= 0 && (await ui.ev(`!!${ui.$('scroll-to-bottom')}`)),
        '5 000 éléments : au bas de la tranche rendue, la flèche reste (pas le bas du fil)'
      )
      await sleep(2000)
      const after = { count: await ui.ev(rendered), top: await ui.ev(`${SCROLLER}.scrollTop`) }
      check(
        after.count <= before + 2 * PAGE + 2 && Math.abs(after.top - at) < 5,
        `5 000 éléments : 2 s au bas de la tranche, rien ne défile seul (${before} → ${after.count} entrées, ${at} → ${after.top} px)`
      )
      await ui.shot('319-7-bas-de-la-tranche')
      await bottomAndTime(
        ui,
        'Aller en bas',
        () => ui.click(ui.$('scroll-to-bottom')),
        'pointerdown'
      )
    })
    // Fin, le fil ayant le clavier : comme « Aller en bas ».
    await relaunch('Fin', async (ui) => {
      await settleRestore(ui)
      await ui.ev(`(document.activeElement?.blur(), true)`)
      await bottomAndTime(ui, 'Fin', () => ui.press('End'), 'keydown')
    })
    // Sommaire vers un message plus bas que la tranche, puis envoi.
    await relaunch(
      'sommaire puis envoi',
      async (ui) => {
        await outlineTo(ui, OUTLINE_TARGET)
        await sendAndTime(ui)
        await ui.shot('319-8-sommaire-puis-envoi')
      },
      'streaming-texte'
    )
    // Sommaire vers un message plus bas que la tranche, puis « Aller en bas ».
    await relaunch('sommaire puis aller en bas', async (ui) => {
      await outlineTo(ui, OUTLINE_TARGET)
      await bottomAndTime(
        ui,
        'Aller en bas après le sommaire',
        () => ui.click(ui.$('scroll-to-bottom')),
        'pointerdown'
      )
      // Le même message de nouveau dans le sommaire : il revient à l'écran (contre-revue).
      const shown = `(() => { const t = ${itemAt(OUTLINE_TARGET)}; const s = ${SCROLLER}; if (!t || !s) return false; const r = t.getBoundingClientRect(), b = s.getBoundingClientRect(); return r.top >= b.top - 2 && r.top < b.bottom })()`
      await startClock(ui, { shown }, 'click')
      await ui.ev(
        `([...document.querySelectorAll('[data-testid=outline-item]')][${(OUTLINE_TARGET - 1) / 4}].click(), true)`
      )
      const took = await readClock(ui, ['shown'])
      check(
        took.shown < 1000 && (await ui.ev(rendered)) <= HUGE_MAX_RENDERED,
        `le même message de nouveau dans le sommaire : à l’écran en ${took.shown} ms, ${await ui.ev(rendered)} entrées`
      )
    })
  } finally {
    rmSync(userData, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  }
}

/** Gestes du très long fil, une relance chacun. */
const GESTURES = 5
/** Une page du fil (`PAGE_ENTRIES` de `useEntryWindow`). */
const PAGE = 120
/** « Question 600 » : loin sous la tranche de la reprise (sur « Question 10 »). */
const OUTLINE_TARGET = 600 * 4 + 1
const rendered = `document.querySelector('[data-testid=thread]').children.length`
const LAST_HUGE = itemAt(HUGE_TURNS * 4 - 3)

/** La reprise : à sa place, une tranche rendue, dans le budget. */
async function restoredHuge(ui, label, at) {
  await ui.waitFor(`Math.abs(${offsetOf(HUGE_TARGET)} - ${at}) <= 2`, 20000)
  const now = await ui.ev(`performance.now()`)
  const count = await ui.ev(rendered)
  console.log(`    ${label} : reprise en ${Math.round(now)} ms, ${count} entrées rendues`)
  check(
    count <= HUGE_MAX_RENDERED && now <= HUGE_BUDGET_MS,
    `5 000 éléments (${label}) : une tranche (${count} ≤ ${HUGE_MAX_RENDERED}), à sa place en ${Math.round(now)} ms (≤ ${HUGE_BUDGET_MS})`
  )
}

/**
 * La position du lancement est posée puis tenue quelques images (un défilement par programme y
 * serait défait) : un vrai geste (molette nulle) la rend à l'utilisateur.
 */
async function settleRestore(ui) {
  const box = await ui.ev(
    `(() => { const b = ${SCROLLER}.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
  )
  await ui.wheel(box, 0, -10)
  await sleep(500)
}

/** Sommaire vers un message plus bas que la tranche rendue : une tranche autour de lui. */
async function outlineTo(ui, id) {
  await ui.waitFor(`document.querySelectorAll('[data-testid=outline-item]').length > 600`)
  check(!(await ui.ev(`!!${itemAt(id)}`)), 'sommaire : le message visé est plus bas que la tranche')
  await ui.ev(
    `([...document.querySelectorAll('[data-testid=outline-item]')][${(id - 1) / 4}].click(), true)`
  )
  await ui.waitFor(`!!${itemAt(id)}`)
  await sleep(600)
  check(
    (await ui.ev(rendered)) <= HUGE_MAX_RENDERED,
    `sommaire vers un message plus bas : une tranche autour de lui (${await ui.ev(rendered)} entrées)`
  )
}

/** Envoi chronométré depuis la touche Entrée : bulle à l'écran et bas atteint. */
async function sendAndTime(ui) {
  await ui.ready()
  await ui.ev(`${ui.$('composer-input')}.focus()`)
  await ui.type('Réponse après relecture')
  const bubble = `(() => { const s = ${SCROLLER}; const m = [...document.querySelectorAll('.msg-user')].at(-1); if (!s || !m || !m.innerText.includes('Réponse après relecture')) return false; const r = m.getBoundingClientRect(), b = s.getBoundingClientRect(); return r.top >= b.top && r.top < b.bottom })()`
  await startClock(ui, { bubble, bottom: `${gap} < 60` }, 'keydown')
  await ui.enter()
  const took = await readClock(ui, ['bubble', 'bottom'])
  check(
    took.bubble < 1000 && took.bottom < 1000,
    `5 000 éléments, envoi : bulle à l’écran en ${took.bubble} ms, bas en ${took.bottom} ms (< 1 000, depuis Entrée)`
  )
}

/** Le bas demandé (bouton, touche), chronométré depuis l'appui : dernier message, en bas. */
async function bottomAndTime(ui, label, act, from) {
  await startClock(ui, { bottom: `!!${LAST_HUGE} && ${gap} < 60` }, from)
  await act()
  const took = await readClock(ui, ['bottom'])
  check(
    took.bottom < 1000,
    `5 000 éléments : ${label} au dernier message en ${took.bottom} ms (< 1 000, depuis l’appui)`
  )
  await sleep(500)
  check(
    (await ui.ev(gap)) < 60 && !(await ui.ev(`!!${ui.$('scroll-to-bottom')}`)),
    `5 000 éléments : ${label}, en bas il y reste, sans flèche`
  )
}

/**
 * Chronomètre dans la page, à chaque image : le temps (ms) où chaque condition devient vraie,
 * depuis le geste (`from` : premier `pointerdown` ou `keydown`, écouté en capture), sans le temps
 * que l'aide des essais met à viser.
 */
async function startClock(ui, conditions, from) {
  const checks = Object.entries(conditions)
    .map(
      ([name, expr]) =>
        `if (window.__clock.${name} === undefined && (${expr})) window.__clock.${name} = Math.round(performance.now() - t0)`
    )
    .join('; ')
  await ui.ev(
    `(() => { window.__clock = {}; let t0 = null; const start = performance.now(); addEventListener(${JSON.stringify(from)}, () => { if (t0 === null) t0 = performance.now() }, { capture: true, once: true }); const tick = () => { try { if (t0 !== null) { ${checks} } } catch {} if (performance.now() - start < 30000) requestAnimationFrame(tick) }; requestAnimationFrame(tick); return true })()`
  )
}

async function readClock(ui, names) {
  await ui.waitFor(`${JSON.stringify(names)}.every((n) => window.__clock[n] !== undefined)`, 20000)
  return ui.ev('window.__clock')
}
