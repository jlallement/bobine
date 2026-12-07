/**
 * Arrêt d'un groupe de processus (fiche 138) : SIGTERM, puis SIGKILL au bout de 3 s. Les agents,
 * les sondes MCP et les serveurs de développement sont lancés dans leur propre groupe (`detached`) :
 * le groupe emporte toute la chaîne (ex. `npx` → adaptateur → agent). N'importe pas `electron`.
 */
import type { ChildProcess } from 'node:child_process'

/** Délai laissé à un processus pour s'arrêter de lui-même avant le SIGKILL. */
export const STOP_GRACE_MS = 3000

/**
 * Groupes qui ont reçu SIGTERM et attendent leur SIGKILL (fiche 195). Le minuteur est `unref` : en
 * quittant, le main sortirait avant lui, et un agent qui ignore SIGTERM survivrait. `will-quit`
 * attend donc `settleStoppedGroups`.
 */
const stopping = new Set<number>()

/**
 * Le groupe (ou, à défaut, le processus) a-t-il encore un membre vivant ? Sondage par le signal 0,
 * sans effet sur personne. Aucun signal destructif ne part jamais au pid seul dans ce module : un
 * processus sorti rend son numéro, que le système peut donner à un autre processus (tué à sa place).
 */
export function groupAlive(pid: number): boolean {
  try {
    process.kill(-pid, 0)
    return true
  } catch {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false // Déjà arrêté.
    }
  }
}

/** Signal au groupe seulement, sans repli sur le processus seul. */
function signalOnlyGroup(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(-pid, signal)
    return true
  } catch {
    return false
  }
}

/**
 * SIGTERM au groupe, puis SIGKILL au groupe après `graceMs` ; au groupe seulement, jamais au pid
 * seul. Le SIGKILL part même si le chef est déjà sorti : ses descendants restent dans le groupe, et
 * l'identifiant d'un groupe n'est pas réattribué tant qu'un membre vit ; s'il n'en reste aucun,
 * l'envoi échoue sans effet. Rend `false` (rien envoyé, rien programmé) s'il n'y a pas de groupe.
 *
 * Sert aussi aux restes d'un groupe dont le chef est sorti (agent tué par `kill -9`, fiche 195) et
 * aux groupes du lancement précédent (fiche 138), vérifiés par `ps` avant l'arrêt.
 */
export function terminateGroup(pgid: number, graceMs = STOP_GRACE_MS): boolean {
  if (!signalOnlyGroup(pgid, 'SIGTERM')) return false
  stopping.add(pgid)
  setTimeout(() => {
    stopping.delete(pgid)
    signalOnlyGroup(pgid, 'SIGKILL')
  }, graceMs).unref()
  return true
}

/** Ce qui reste du groupe d'un chef sorti : même arrêt, au groupe seulement (fiche 195). */
export const terminateLeftovers = terminateGroup

/** Groupes arrêtés dont un membre vit encore (essais, journal). */
export function stoppingGroups(): number[] {
  return [...stopping].filter((pid) => signalOnlyGroup(pid, 0))
}

/**
 * Attend au plus `waitMs` que les groupes arrêtés soient vides, puis envoie SIGKILL à ceux qui
 * vivent encore. Rend le nombre de groupes tués ainsi. Immédiat s'il n'y a rien à attendre.
 */
export async function settleStoppedGroups(waitMs = 1500, stepMs = 50): Promise<number> {
  const deadline = Date.now() + waitMs
  while (stoppingGroups().length > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, stepMs))
  }
  const alive = stoppingGroups()
  for (const pid of alive) signalOnlyGroup(pid, 'SIGKILL')
  stopping.clear()
  return alive.length
}

/**
 * Fenêtre après la sortie d'un chef de groupe pendant laquelle ce qui reste de son groupe est
 * encore arrêté par `stopGroup` (fiche 195 : l'hôte d'agent le fait dans son écouteur `exit`).
 * Passé ce délai, le groupe a pu se vider et son numéro être repris par un autre programme (tout
 * processus lancé par un shell à contrôle de tâches devient chef de son groupe) : plus jamais visé.
 * Les restes plus tardifs sont arrêtés en quittant (`stopTrackedChildren`) ou au démarrage suivant
 * (`reapOrphans`), après vérification par `ps` (registre, fiche 138). Les pid sont attribués à la
 * suite sous macOS et Linux : un numéro n'est repris qu'après un tour complet, jamais en 1 s.
 */
export const LEFTOVERS_WINDOW_MS = 1000

/** Heure de sortie des processus notés par `noteExit`. */
const exitedAt = new WeakMap<ChildProcess, number>()

/**
 * Note l'heure de sortie d'un processus lancé par l'app (`startProcess`). À appeler tout de suite
 * après `spawn` : l'écouteur passe avant ceux de l'appelant, qui peuvent appeler `stopGroup`.
 */
export function noteExit(child: ChildProcess): void {
  child.once('exit', () => exitedAt.set(child, Date.now()))
}

/** Sorti il y a moins de `LEFTOVERS_WINDOW_MS` ; heure inconnue : non (rien n'est visé). */
function exitedRecently(child: ChildProcess): boolean {
  const at = exitedAt.get(child)
  return at !== undefined && Date.now() - at <= LEFTOVERS_WINDOW_MS
}

/**
 * Arrête un processus lancé par l'app et son groupe. Sorti à l'instant (`LEFTOVERS_WINDOW_MS`) :
 * ce qui reste de son groupe est arrêté (fiche 195), sans jamais viser son pid seul ; sorti depuis
 * plus longtemps, ou heure de sortie inconnue : rien. Processus seul (pas un groupe) : arrêt par
 * son handle, dont le SIGKILL différé ne part que s'il n'est pas sorti.
 *
 * Risque restant, accepté : le SIGKILL au groupe 3 s après le SIGTERM part même si le groupe s'est
 * vidé entre-temps ; il faudrait que son numéro soit repris dans ces 3 s (tour complet des pid).
 */
export function stopGroup(
  child: ChildProcess,
  graceMs = STOP_GRACE_MS,
  platform: NodeJS.Platform = process.platform
): void {
  if (platform === 'win32') {
    stopByHandle(child, graceMs)
    return
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    if (child.pid !== undefined && exitedRecently(child)) terminateLeftovers(child.pid, graceMs)
    return
  }
  if (child.pid === undefined) child.kill()
  // Pas un groupe (lancé sans `detached`) : par son handle, jamais par son numéro.
  else if (!terminateGroup(child.pid, graceMs)) stopByHandle(child, graceMs)
}

/**
 * Arrêt par le handle du processus lancé (`child.kill`), qui ne vise jamais un autre processus ;
 * rien s'il est déjà sorti. Sous Windows sans objets de tâche (essais, sondes, scripts :
 * `process-tree.ts` n'est configuré que par l'app ; fiche 229, lot 7a) : ni groupes ni signaux, et
 * `process.kill(pid)` tue **ce numéro**, que Windows réattribue très vite (le plus petit libre). Le SIGKILL différé d'un processus déjà
 * sorti tuait ainsi un autre processus (relevé : processus de vitest morts avec le code 1). Sous
 * macOS et Linux, même chose pour un processus lancé hors de son propre groupe.
 */
function stopByHandle(child: ChildProcess, graceMs: number): void {
  const running = () => child.exitCode === null && child.signalCode === null
  if (!running()) return
  child.kill('SIGTERM')
  setTimeout(() => {
    if (running()) child.kill('SIGKILL')
  }, graceMs).unref()
}
