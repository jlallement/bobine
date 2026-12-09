/**
 * Tâches de l'app pendant une étape e2e, en temps processeur (fiche 345) : `perf` et la liste
 * git à 497 fichiers (`git-liste.mjs`). La durée réelle s'étire avec la charge du reste de la
 * machine ; le temps processeur des tâches de l'app, beaucoup moins.
 */

/** Observe les tâches longues à partir de maintenant ; `longTasks()` les rend (ms, arrondies). */
export const observeLongTasks = (ui) =>
  ui.ev(
    `(() => { window.__perfLong = []; window.__perfObs?.disconnect(); window.__perfObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perfLong.push(Math.round(e.duration)) }); window.__perfObs.observe({ type: 'longtask' }); return true })()`
  )
export const longTasks = (ui) => ui.ev(`window.__perfLong.slice()`)
export const max = (list) => Math.max(0, ...list)

/** Repère posé dans la trace par la page : son fil principal (pid, tid). */
const PAGE_MARK = 'bobine-perf-fil-de-la-page'

/** Tâches de premier niveau d'un fil (les tâches imbriquées comptent dans leur parente). */
function topTasks(events, pid, tid) {
  const tasks = events
    .filter((e) => e.ph === 'X' && e.cat === 'toplevel' && e.pid === pid && e.tid === tid)
    .sort((a, b) => a.ts - b.ts)
  const top = []
  for (const task of tasks) {
    const last = top.at(-1)
    if (!last || task.ts >= last.ts + last.dur) top.push(task)
  }
  return top
}

/**
 * Tâches de l'app à partir de maintenant. La fonction rendue arrête la mesure et rend, en ms :
 * - `cpu` : temps processeur des tâches du fil principal de la page d'au moins 50 ms, de la plus
 *   longue à la plus courte ;
 * - `spent` : temps processeur de toutes les tâches du fil principal de la page et de celui du
 *   processus principal (IPC, conversations), le travail fait pendant la mesure ;
 * - `wall` : durée réelle des tâches longues de la page (`PerformanceObserver`), pour le journal.
 * Chromium omet le temps processeur des tâches de quelques microsecondes : elles comptent alors
 * pour leur durée réelle (plus longue, jamais plus courte). Sans tâche de ces deux fils dans la
 * trace, elle lève : un budget jamais mesuré n'est pas un budget tenu.
 */
export async function watchTasks(ui) {
  await observeLongTasks(ui)
  const stop = await ui.trace(['toplevel', 'blink.user_timing', '__metadata'])
  return async () => {
    await ui.ev(`(performance.mark(${JSON.stringify(PAGE_MARK)}), true)`)
    const events = await stop()
    const mark = events.find((e) => e.name === PAGE_MARK)
    const browser = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrBrowserMain')
    const page = mark ? topTasks(events, mark.pid, mark.tid) : []
    const main = browser ? topTasks(events, browser.pid, browser.tid) : []
    if (page.length === 0 || main.length === 0) {
      throw new Error('trace de Chromium sans tâche de la page ou du main')
    }
    const ms = (e) => (typeof e.tdur === 'number' ? e.tdur : e.dur) / 1000
    const cpu = page
      .map((e) => Math.round(ms(e)))
      .filter((v) => v >= 50)
      .sort((a, b) => b - a)
    const spent = Math.round([...page, ...main].reduce((sum, e) => sum + ms(e), 0))
    return { cpu, spent, wall: await longTasks(ui) }
  }
}

/** Les deux mesures d'une tâche, pour le journal de la suite. */
export const said = ({ cpu, wall }) =>
  `processeur ${JSON.stringify(cpu.slice(0, 12))}, durée réelle ${JSON.stringify(wall.slice(0, 12))}`
