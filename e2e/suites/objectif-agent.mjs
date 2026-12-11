import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, check, withApp } from '../lib.mjs'

/**
 * Objectif de session de l'agent (fiche 351), contre l'agent factice qui rejoue les traces réelles
 * d'OpenCode 2.5.1 (`/goal`) :
 * - `objectif-2-5` : posé (bandeau « Objectif en cours » sous le titre, hors du fil), en pause (la
 *   raison de l'agent à la place de l'objectif), repris (tour 1/50), « Détails » déplié, fenêtre
 *   étroite (chevron seul), effacé (plus de bandeau) ; chaque changement annoncé ;
 * - `objectif-atteint-2-5` : atteint, le bandeau part, une ligne « Objectif atteint » reste dans le
 *   fil, avec l'avis du relecteur ; l'app relancée, la ligne est encore là, sans bandeau.
 * Captures `351-*`.
 */
export async function goalBannerSuite(scheme) {
  console.log(`\n— Objectif de l’agent (${scheme})`)
  await withApp(scheme, lifecycle, undefined, 'objectif-2-5')
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-objectif-'))
  try {
    await withApp(scheme, achieved, userData, 'objectif-atteint-2-5')
    await withApp(scheme, achievedAfterRelaunch, userData, 'objectif-atteint-2-5')
  } finally {
    rmSync(userData, { recursive: true, force: true })
  }
}

const OBJECTIVE = 'Corriger les trois essais d’import CSV qui échouent sous Windows'
const REVIEWER = 'The write tool created done.txt at the project root'
const banner = `document.querySelector('[data-testid=session-goal]')`
const announced = `document.querySelector('[data-testid=session-goal-status]')?.textContent`
const achievedLine = `[...document.querySelectorAll('.scroll .notice-success')].find((n) => n.innerText.includes(${JSON.stringify(OBJECTIVE)}))`

async function lifecycle(ui) {
  await ui.ready()
  check(!(await ui.ev(`!!${banner}`)), 'pas d’objectif : pas de bandeau')

  // `/goal` en premier message, le cas réel : la commande de l'agent part seule, sans le contexte de
  // session de Bobine, qu'OpenCode 2.5.1 prendrait dans l'objectif (fiche 351). Posé : le tour finit
  // aussitôt, l'objectif arrive après, hors tour.
  await ui.send(`/goal ${OBJECTIVE}`)
  await ui.waitFor(`${banner}?.dataset.status === 'active'`, 10000)
  const objective = await ui.ev(
    `document.querySelector('[data-testid=session-goal-text]').innerText`
  )
  check(
    objective === OBJECTIVE,
    `objectif tel que tapé, sans contexte de l’app (${JSON.stringify(objective.slice(0, 120))})`
  )
  const active = await ui.ev(`(() => {
    const b = ${banner}
    const header = document.querySelector('.main-header').getBoundingClientRect()
    const thread = document.querySelector('.main > .scroll')?.getBoundingClientRect()
    const box = b.getBoundingClientRect()
    return {
      text: b.innerText,
      region: b.getAttribute('role') + ':' + b.getAttribute('aria-label'),
      icon: !!b.querySelector('.goal-state svg'),
      underHeader: box.top >= header.bottom - 1,
      aboveThread: !thread || box.bottom <= thread.top + 1,
      inThread: !!b.closest('.scroll')
    }
  })()`)
  check(
    active.text.includes(L('sessionGoal.active')) &&
      active.text.includes(OBJECTIVE) &&
      active.icon &&
      active.region === `region:${L('sessionGoal.region')}`,
    `en cours : icône, « ${L('sessionGoal.active')} », l’objectif (${JSON.stringify(active)})`
  )
  check(
    active.underHeader && active.aboveThread && !active.inThread,
    `bandeau sous le titre, au-dessus du fil, hors du fil (${JSON.stringify(active)})`
  )
  await ui.waitFor(`${announced} === ${JSON.stringify(L('sessionGoal.announceActive'))}`)
  await ui.shot('351-en-cours')

  // En pause : la raison de l'agent remplace l'objectif ; annoncé.
  await ui.send('/goal pause')
  await ui.waitFor(`${banner}?.dataset.status === 'paused'`, 10000)
  const paused = await ui.ev(
    `({ text: ${banner}.innerText, reason: ${banner}.querySelector('.goal-text [lang=en]')?.textContent })`
  )
  check(
    paused.text.includes(L('sessionGoal.paused')) && paused.reason === 'Paused by the user',
    `en pause : « ${L('sessionGoal.paused')} », la raison en anglais (${JSON.stringify(paused)})`
  )
  await ui.waitFor(
    `${announced} === ${JSON.stringify(L('sessionGoal.announcePaused', { reason: 'Paused by the user' }))}`
  )
  await ui.shot('351-en-pause')

  // Repris : un tour de plus ; « Détails » déplie l'objectif entier et les tours.
  await ui.send('/goal resume')
  await ui.waitFor(`${banner}?.dataset.status === 'active'`, 10000)
  await ui.waitFor(
    `${banner}.innerText.includes(${JSON.stringify(L('sessionGoal.turn', { n: 1, max: 50 }))})`
  )
  await ui.click(`document.querySelector('[data-testid=session-goal-toggle]')`)
  await ui.waitFor(`!document.querySelector('[data-testid=session-goal-detail]').hidden`)
  const open = await ui.ev(`({
    expanded: document.querySelector('[data-testid=session-goal-toggle]').getAttribute('aria-expanded'),
    detail: document.querySelector('[data-testid=session-goal-detail]').innerText
  })`)
  check(
    open.expanded === 'true' &&
      open.detail.includes(OBJECTIVE) &&
      open.detail.includes(L('sessionGoal.turnsValue', { n: 1, max: 50 })),
    `déplié : objectif entier, « ${L('sessionGoal.turns')} » (${JSON.stringify(open)})`
  )
  await ui.shot('351-deplie')
  await ui.click(`document.querySelector('[data-testid=session-goal-toggle]')`)
  await ui.waitFor(`document.querySelector('[data-testid=session-goal-detail]').hidden`)

  // Fenêtre étroite : l'état garde son mot, « Détails » ne garde que son chevron (nom inchangé).
  await ui.viewport(760)
  await ui.waitFor(
    `document.querySelector('[data-testid=session-goal-toggle]')?.classList.contains('icon-only')`
  )
  const narrow = await ui.ev(`(() => {
    const b = ${banner}
    const toggle = document.querySelector('[data-testid=session-goal-toggle]')
    return {
      label: toggle.getAttribute('aria-label'),
      state: b.querySelector('.goal-state').innerText,
      overflow: document.documentElement.scrollWidth > innerWidth || b.scrollWidth > b.clientWidth + 1
    }
  })()`)
  check(
    narrow.label === L('sessionGoal.details') &&
      narrow.state.includes(L('sessionGoal.active')) &&
      !narrow.overflow,
    `fenêtre étroite : chevron seul nommé « ${L('sessionGoal.details')} », rien ne déborde (${JSON.stringify(narrow)})`
  )
  await ui.shot('351-etroite')
  await ui.viewport(0)

  // Effacé : plus de bandeau ; annoncé.
  await ui.send('/goal clear')
  await ui.waitFor(`!${banner}`, 10000)
  await ui.waitFor(`${announced} === ${JSON.stringify(L('sessionGoal.announceCleared'))}`)
  check(true, 'effacé : le bandeau part, « Objectif effacé » annoncé')
}

async function achieved(ui) {
  await ui.ready()
  await ui.send(`/goal ${OBJECTIVE}`)
  await ui.waitFor(`${banner}?.dataset.status === 'active'`, 10000)
  // Atteint 1,5 s après : le bandeau part, la ligne reste dans le fil.
  await ui.waitFor(`!${banner} && !!${achievedLine}`, 15000)
  const line = await ui.ev(`${achievedLine}.innerText`)
  check(
    line.includes(L('sessionGoal.announceAchieved')) && line.includes(REVIEWER),
    `atteint : ligne « ${L('sessionGoal.announceAchieved')} » avec l’avis du relecteur (${JSON.stringify(line)})`
  )
  await ui.waitFor(`${announced} === ${JSON.stringify(L('sessionGoal.announceAchieved'))}`)
  await ui.shot('351-atteint')
}

async function achievedAfterRelaunch(ui) {
  await ui.ready()
  // Relancée sur une conversation neuve : on rouvre la précédente depuis Récents.
  await ui.waitFor(`!!document.querySelector('[data-testid=history-item] .history-open')`)
  await ui.click(`document.querySelector('[data-testid=history-item] .history-open')`)
  await ui.waitFor(`!!${achievedLine}`, 15000)
  check(!(await ui.ev(`!!${banner}`)), 'relancée : la ligne « atteint » est là, pas de bandeau')
}
