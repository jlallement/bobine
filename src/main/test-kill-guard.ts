/**
 * Garde-fou des essais (projet « node », macOS et Linux) : aucun signal destructif ne part vers un
 * processus que les essais n'ont pas lancé. Relevé du 2026-12-07 (fiche 138) : un SIGKILL différé
 * au pid seul, tiré par un minuteur après la sortie du processus visé, atteignait un vrai processus
 * de la machine ; deux `./scripts/verify` sont morts en « Killed: 9 ».
 *
 * `process.kill` est enveloppé une fois par worker. Un signal autre que 0 vers une cible vivante
 * n'est envoyé que si elle est à nous :
 * - un processus lancé par ce worker (`ChildProcess`), pas encore sorti ; ou son groupe ;
 * - sinon, d'après `ps`, chaque processus visé descend de ce worker, ou appartient au groupe d'un
 *   processus lancé par ce worker ;
 * - ou un pid permis par l'essai lui-même (`allowKill`) : un petit-enfant devenu orphelin.
 * Autrement le signal n'est pas envoyé (erreur ESRCH, comme pour un processus parti) et l'essai
 * en cours échoue en le disant (`takeViolations`, lu par `test-setup.ts`). Une cible déjà absente
 * passe : l'envoi échoue sans effet.
 */
import { ChildProcess, execFileSync } from 'node:child_process'

interface GuardState {
  spawned: Map<number, ChildProcess>
  allowed: Set<number>
  violations: string[]
}

const KEY = Symbol.for('bobine.testKillGuard')

/** Délai après la sortie d'un processus lancé avant de l'oublier (arrêt des restes, SIGKILL). */
const FORGET_AFTER_MS = 5000
type Guarded = typeof process & { [KEY]?: GuardState }

/** État du garde-fou de ce worker (installé par `installKillGuard`). */
function state(): GuardState | undefined {
  return (process as Guarded)[KEY]
}

/** Permet à l'essai d'arrêter ce pid (petit-enfant qu'il a fait lancer, devenu orphelin). */
export function allowKill(pid: number): void {
  state()?.allowed.add(pid)
}

/** Signaux refusés depuis le dernier appel (et oubliés). */
export function takeViolations(): string[] {
  const guard = state()
  return guard ? guard.violations.splice(0) : []
}

interface PsRow {
  pid: number
  ppid: number
  pgid: number
}

function psRows(): PsRow[] {
  return execFileSync('ps', ['-A', '-o', 'pid=,ppid=,pgid='], { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
    .filter((cols) => cols.length === 3 && cols.every(Number.isInteger))
    .map(([pid = 0, ppid = 0, pgid = 0]) => ({ pid, ppid, pgid }))
}

/** Ce processus descend-il de `root` (chaîne des parents dans `rows`) ? */
function descendsFrom(pid: number, root: number, rows: Map<number, PsRow>): boolean {
  for (let cur = rows.get(pid), hops = 0; cur && hops < 64; cur = rows.get(cur.ppid), hops++) {
    if (cur.ppid === root) return true
    if (cur.ppid <= 1) return false
  }
  return false
}

const running = (child: ChildProcess) => child.exitCode === null && child.signalCode === null

/** La cible (pid, ou groupe si négative) est-elle à nous ? */
export function ours(target: number, guard: GuardState, rows: () => PsRow[] = psRows): boolean {
  const id = Math.abs(target)
  if (id === 0 || id === process.pid) return false
  if (guard.allowed.has(id)) return true
  const child = guard.spawned.get(id)
  // Sorti : son numéro a pu être repris ; son groupe, lui, reste vérifié par `ps` plus bas.
  if (child && target > 0) return running(child)
  if (child && running(child)) return true
  const table = rows()
  const byPid = new Map(table.map((row) => [row.pid, row]))
  const members =
    target > 0 ? table.filter((r) => r.pid === id) : table.filter((r) => r.pgid === id)
  return members.every(
    (row) =>
      descendsFrom(row.pid, process.pid, byPid) ||
      guard.allowed.has(row.pid) ||
      (guard.spawned.has(row.pgid) && row.pgid !== process.pid)
  )
}

/** Installe le garde-fou dans ce worker (une fois ; les fichiers d'essai suivants le gardent). */
export function installKillGuard(): void {
  const guarded = process as Guarded
  if (guarded[KEY] || process.platform === 'win32') return
  const guard: GuardState = { spawned: new Map(), allowed: new Set(), violations: [] }
  const realSetTimeout = globalThis.setTimeout
  // Refus restés sans essai pour échouer (après le dernier fichier du worker) : dits, pas perdus.
  process.once('exit', () => {
    if (guard.violations.length > 0) {
      process.stderr.write(
        `Garde-fou des essais, signal(s) refusé(s) :\n${guard.violations.join('\n')}\n`
      )
    }
  })
  guarded[KEY] = guard

  // `ChildProcess.prototype.spawn` : appelé par `spawn`, `execFile`, `exec` et `fork` ; interne à
  // Node, absent de ses types.
  const proto = ChildProcess.prototype as unknown as {
    spawn: (this: ChildProcess, ...args: unknown[]) => unknown
  }
  const spawn = proto.spawn
  proto.spawn = function (this: ChildProcess, ...args: unknown[]) {
    const result = spawn.apply(this, args)
    const pid = this.pid
    if (pid !== undefined) {
      guard.spawned.set(pid, this)
      // Oublié après sa sortie, une fois passés l'arrêt de ce qui reste de son groupe et son
      // SIGKILL différé (3 s) ; vrai minuteur, que les fausses horloges des essais ne figent pas.
      this.once('exit', () => {
        realSetTimeout(() => {
          if (guard.spawned.get(pid) === this) guard.spawned.delete(pid)
        }, FORGET_AFTER_MS).unref()
      })
    }
    return result
  }

  const kill = process.kill.bind(process)
  process.kill = (pid: number, signal?: string | number): true => {
    if (signal === 0) return kill(pid, 0)
    try {
      kill(pid, 0)
    } catch {
      return kill(pid, signal ?? 'SIGTERM') // Déjà absent : l'envoi échoue sans effet.
    }
    if (ours(pid, guard)) return kill(pid, signal ?? 'SIGTERM')
    const stack = new Error().stack?.split('\n').slice(2, 6).join(' | ') ?? ''
    guard.violations.push(`process.kill(${pid}, ${String(signal ?? 'SIGTERM')}) : ${stack}`)
    throw Object.assign(new Error(`kill ESRCH (refusé par le garde-fou des essais)`), {
      code: 'ESRCH'
    })
  }
}
