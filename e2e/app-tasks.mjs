import { cpus } from 'node:os'
import { check } from './lib.mjs'

/**
 * Tâches de l'app pendant une étape e2e (fiche 345) : `perf` et la liste git à 497 fichiers
 * (`git-liste.mjs`). Deux sortes de budgets, chacun aux seuils d'avant :
 * - en durée réelle : ce que l'utilisateur attend, attente comprise (un `execFileSync` dans le
 *   main, un processus enfant attendu, un `git status` plus lent). Les suites qui en ont tournent
 *   seules (`alone` du catalogue) ; si la machine reste surchargée par d'autres travaux pendant la
 *   mesure (cœurs occupés à 90 % et plus), elle n'a pas de sens : rouge, « non mesuré : machine surchargée », jamais sauté ni vert ;
 * - en temps processeur de l'app (trace de Chromium) : un rendu ou un calcul sans borne, lisible
 *   même sous charge.
 * Et un garde-fou : aucune tâche du main longue de plus que le budget avec moins de 10 % de
 * processeur (un blocage synchrone : le main attend, toutes les fenêtres sont figées).
 */

/** Part des cœurs occupés au-delà de laquelle la machine est surchargée pendant une mesure. */
const OVERLOADED = 0.9

/** Temps cumulés de tous les cœurs (ms) : occupés et au repos. */
function coreTimes() {
  let busy = 0
  let idle = 0
  for (const { times } of cpus()) {
    busy += times.user + times.nice + times.sys + times.irq
    idle += times.idle
  }
  return { busy, idle }
}

/**
 * Occupation de la machine **pendant** la mesure : part des cœurs occupés (par tout le monde, l'app
 * comprise) entre le début et la fin. Au-delà de 90 %, d'autres travaux se disputent tous les cœurs :
 * la durée réelle de l'app s'étire sans défaut d'elle. Pas `loadavg` : sa moyenne sur 1 min compte
 * ce qui précède la mesure (le `pnpm build` d'avant la suite le faisait dépasser le nombre de
 * cœurs, mesures pourtant normales, fiche 345).
 */
function machineDuring(start) {
  const end = coreTimes()
  const busy = end.busy - start.busy
  const total = busy + end.idle - start.idle
  const share = total > 0 ? busy / total : 0
  return { busy: share >= OVERLOADED, said: `cœurs occupés à ${Math.round(share * 100)} %` }
}

/**
 * Budget en durée réelle. Sur une machine surchargée, il n'est pas mesuré : un échec qui le dit,
 * quelle que soit la valeur (ni saut ni vert), à refaire seul, au calme.
 */
export function wallBudget(ok, label, tasks) {
  if (tasks.machine.busy) {
    check(
      false,
      `${label} — non mesuré : machine surchargée (${tasks.machine.said}), à refaire au calme`
    )
  } else check(ok, label)
}

/**
 * Budget en temps processeur. Sur ce Mac, même lui s'étire sous forte charge (cœurs d'efficacité,
 * mémoire) : un dépassement sur une machine surchargée le dit, et reste un échec.
 */
export function cpuBudget(ok, label, tasks) {
  check(
    ok,
    !ok && tasks.machine.busy
      ? `${label} — machine surchargée (${tasks.machine.said}) : à refaire au calme`
      : label
  )
}

/** Garde-fou de blocage synchrone du main, pour une mesure de budget `ms` (voir l'en-tête). */
export function noSyncBlock(tasks, ms, label) {
  const blocks = tasks.mainBlocks.filter((b) => b.ms > ms)
  wallBudget(
    blocks.length === 0,
    `${label} : aucun blocage synchrone du main > ${ms} ms${blocks.length ? ` (${JSON.stringify(blocks)})` : ''}`,
    tasks
  )
}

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
 *   processus principal (IPC, conversations), le travail fait pendant la mesure. Il compte aussi
 *   le sondage de l'essai (`waitFor` : un `Runtime.evaluate` toutes les 100 ms,
 *   quelques dixièmes de ms chacun) : un bruit de quelques ms par seconde d'attente, loin des
 *   budgets, et qui ne masque rien (il ajoute, jamais ne retire) ;
 * - `wall` : durée réelle des tâches longues de la page (`PerformanceObserver`), pour le journal ;
 * - `mainBlocks` : tâches du main d'au moins 50 ms passées à moins de 10 % sur le processeur
 *   (`{ ms, cpu }`), de la plus longue à la plus courte ;
 * - `machine` : occupation des cœurs pendant la mesure (`busy`, `said`).
 * Chromium omet le temps processeur des tâches de quelques microsecondes : elles comptent alors
 * pour leur durée réelle (plus longue, jamais plus courte). Sans tâche de ces deux fils dans la
 * trace, elle lève : un budget jamais mesuré n'est pas un budget tenu.
 */
export async function watchTasks(ui) {
  await observeLongTasks(ui)
  const stop = await ui.trace(['toplevel', 'blink.user_timing', '__metadata'])
  const cores = coreTimes()
  return async () => {
    const machine = machineDuring(cores)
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
    const mainBlocks = main
      .filter((e) => typeof e.tdur === 'number' && e.dur >= 50_000 && e.tdur < e.dur / 10)
      .map((e) => ({ ms: Math.round(e.dur / 1000), cpu: Math.round(e.tdur / 1000) }))
      .sort((a, b) => b.ms - a.ms)
    return { cpu, spent, wall: await longTasks(ui), mainBlocks, machine }
  }
}

/** Les deux mesures d'une tâche, pour le journal de la suite. */
export const said = ({ cpu, wall }) =>
  `processeur ${JSON.stringify(cpu.slice(0, 12))}, durée réelle ${JSON.stringify(wall.slice(0, 12))}`
