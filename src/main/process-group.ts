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
 * Arrête un processus lancé par l'app et son groupe. Déjà sorti : ce qui reste de son groupe est
 * arrêté (fiche 195), sans jamais viser son pid seul. Processus seul (pas un groupe) : arrêt par
 * son handle, dont le SIGKILL différé ne part que s'il n'est pas sorti.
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
    if (child.pid !== undefined) terminateLeftovers(child.pid, graceMs)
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
