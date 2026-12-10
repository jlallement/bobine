/**
 * Lancer et arrêter un arbre de processus, quel que soit le système (fiches 138, 229 ; ADR-0050).
 * Sous macOS et Linux : groupes de processus (`process-group.ts`), exactement comme avant. Sous
 * Windows : objets de tâche (`process-tree-windows.ts`). `index.ts` choisit une fois
 * (`configureProcessTrees`) ; sans configuration (essais, sondes), le comportement Unix. Chaque
 * processus lancé passe par `startProcess` : propre groupe ou propre job, noté au registre
 * `agents.pids`. N'importe pas `electron`.
 */
import type { ChildProcess, SpawnOptions } from 'node:child_process'
import { launchProgram, type LaunchPlan } from './process-launch'
import { noteExit, settleStoppedGroups, stopGroup, stoppingGroups } from './process-group'
import { stopTrackedChildren, trackChild } from './process-registry'
import type { WindowsTrees } from './process-tree-windows'

let windows: WindowsTrees | undefined

/** Windows : arbres par objets de tâche ; `undefined` : groupes Unix. */
export function configureProcessTrees(trees: WindowsTrees | undefined): void {
  windows = trees
}

/** Arbres de Windows en service (Diagnostic, journal). */
export function windowsTrees(): WindowsTrees | undefined {
  return windows
}

/**
 * Lance `command args` (`launchProgram` : `.cmd`, `PATHEXT`, pas de console) dans son propre
 * groupe ou son propre job, et le note au registre. `shellCommand` : ligne de shell de
 * l'utilisateur. `tracked` : commande notée au registre, si l'appelant en notait une autre
 * (inchangée depuis la fiche 138).
 */
export function startProcess(
  command: string,
  args: readonly string[],
  options: SpawnOptions,
  shellCommand = false,
  tracked?: string[]
): { child: ChildProcess; plan: LaunchPlan } {
  const launched = launchProgram(command, args, options, shellCommand)
  // Tout de suite après `spawn` : un petit-enfant lancé avant serait hors du job.
  windows?.adopt(launched.child)
  // Avant tout écouteur de l'appelant : un arrêt dans son `exit` voit l'heure de sortie.
  noteExit(launched.child)
  // Noté pour être arrêté au prochain démarrage si le main plante (fiche 138).
  trackChild(
    launched.child,
    tracked ?? (shellCommand ? [launched.plan.file, ...launched.plan.args] : [command, ...args])
  )
  return launched
}

/** Arrête un processus lancé par l'app et tout son arbre (fiche 138). */
export function stopTree(child: ChildProcess, graceMs?: number): void {
  if (windows) windows.stop(child, graceMs)
  else stopGroup(child, graceMs)
}

/**
 * Arrêt de l'arbre une seule fois : à la demande (la fonction rendue), ou dès la sortie du chef.
 * Ce qui reste de son groupe ne se vise que dans la seconde qui suit sa sortie
 * (`LEFTOVERS_WINDOW_MS`, process-group.ts) : un appelant qui n'arrête l'arbre qu'après une
 * attente (fin de la sortie, délai, fin d'un film) le manquerait sans cet arrêt à la sortie.
 */
export function treeStopper(child: ChildProcess, graceMs?: number): () => void {
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    stopTree(child, graceMs)
  }
  child.once('exit', stop)
  return stop
}

/**
 * Délai laissé à un agent pour finir de lui-même (fermeture de sa session comprise) une fois
 * l'arrêt demandé (fiche 353). Relevé sur Bob 2.1.0 : 1,7 à 2,9 s pour fermer une session ou
 * sortir à la fin de son entrée, 4 à 8 s avec un hook `SessionEnd` d'une seconde ; 10 s est aussi
 * le délai par défaut d'un hook d'après IBM. Passé ce délai, l'arrêt habituel (SIGTERM, puis
 * SIGKILL 3 s plus tard). Un agent qui sort plus tôt n'attend rien.
 */
export const GENTLE_EXIT_MS = 10_000

/** Arbres en arrêt progressif : leur fin est attendue en quittant, comme les autres arrêts. */
const ending = new Map<ChildProcess, Promise<void>>()

/**
 * Arrêt progressif d'un agent (fiche 353), dans cet ordre : `before` (la fermeture de la session,
 * si l'agent l'annonce), fin de son entrée standard, au plus `waitMs` en tout pour qu'il sorte de
 * lui-même, puis `stopTree` (signal au groupe ; ce qui reste du groupe après une sortie propre est
 * arrêté aussi, fiche 195). Jamais bloquant : le délai court dès l'appel, `before` compris.
 */
export function endTreeGently(
  child: ChildProcess,
  options: { before?: () => Promise<unknown>; waitMs?: number } = {}
): Promise<void> {
  const running = () => child.exitCode === null && child.signalCode === null
  if (!running() || ending.has(child)) {
    if (!ending.has(child)) stopTree(child)
    return ending.get(child) ?? Promise.resolve()
  }
  const waitMs = options.waitMs ?? GENTLE_EXIT_MS
  const ended = new Promise<void>((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      ending.delete(child)
      stopTree(child)
      resolve()
    }
    const timer = setTimeout(finish, waitMs)
    child.once('exit', finish)
    const closeInput = () => {
      if (done || !child.stdin || child.stdin.destroyed) return
      // Écriture tardive après la fin (message en route) : sans écouteur, une erreur non gérée.
      child.stdin.on('error', () => {})
      child.stdin.end()
    }
    void (options.before?.() ?? Promise.resolve()).catch(() => {}).finally(closeInput)
  })
  ending.set(child, ended)
  return ended
}

/** Des arbres sont en cours d'arrêt (en quittant, `will-quit` les attend). */
export function treesStopping(): boolean {
  return ending.size > 0 || (windows ? windows.stopping() > 0 : stoppingGroups().length > 0)
}

/**
 * En quittant : attend les arrêts progressifs (chacun borné, fiche 353), puis les arbres en cours
 * d'arrêt, et arrête de force ceux qui restent.
 */
export async function settleStoppedTrees(): Promise<number> {
  await Promise.all(ending.values())
  return windows ? windows.settle() : settleStoppedGroups()
}

/** En quittant (fiche 208) : ce qu'aucun arrêt n'a visé. */
export function stopRemainingTrees(): number {
  return windows ? windows.stopAll() : stopTrackedChildren()
}
