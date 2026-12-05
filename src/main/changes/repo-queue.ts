import { realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import { appNotice } from '../app-notices'

/**
 * File d'attente par dépôt (fiche 301) : les écritures git d'un même dépôt (commits, création et
 * retrait de worktrees) passent l'une après l'autre. Une action qui échoue n'arrête pas les
 * suivantes.
 */

/** Au-delà, une action qui attend sa place le dit (revue finale C de la 316). */
const WAIT_NOTICE_MS = 3_000

export class RepoQueue {
  private readonly tails = new Map<string, Promise<void>>()

  /**
   * `waiting` : appelé quand une action attend sa place plus de `WAIT_NOTICE_MS` ; l'app le dit en
   * haut de la fenêtre.
   */
  private readonly waiting: () => void
  private readonly waitMs: number

  constructor(waiting: () => void = () => {}, waitMs = WAIT_NOTICE_MS) {
    this.waiting = waiting
    this.waitMs = waitMs
  }

  /** Dans la file du dépôt de `cwd` : la clé est son dossier git commun (worktrees compris). */
  async inRepo<T>(
    git: (args: string[]) => Promise<{ stdout: Buffer }>,
    cwd: string,
    action: () => Promise<T>
  ): Promise<T> {
    const common = (await git(['rev-parse', '--git-common-dir'])).stdout.toString('utf8').trim()
    const dir = resolve(cwd, common || cwd)
    // Clé : le chemin réel (lien résolu, casse du disque), sinon deux écritures du même dépôt
    // auraient deux files (contre-revue v3).
    const key = await realpath(dir).catch(() => dir)
    return this.run(key, action)
  }

  run<T>(key: string, action: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key)
    // Une place à attendre : si elle tarde, c'est dit (une seule fois par attente).
    const timer = previous ? setTimeout(() => this.waiting(), this.waitMs) : undefined
    timer?.unref?.()
    const start = () => {
      clearTimeout(timer)
      return action()
    }
    const next = (previous ?? Promise.resolve()).then(start, start)
    const settled = next.then(
      () => {},
      () => {}
    )
    this.tails.set(key, settled)
    void settled.then(() => {
      if (this.tails.get(key) === settled) this.tails.delete(key)
    })
    return next
  }

  /** Dépôts dont une action est en cours ou attend (essais). */
  get size(): number {
    return this.tails.size
  }
}

/**
 * La file de l'app (fiches 316, 329) : commits et suppressions (d'une conversation avec son
 * worktree) d'un même dépôt, l'une après l'autre ; partagée par `WorktreeCycle` et `Worktrees`.
 */
export const repoQueue = new RepoQueue(() => appNotice({ key: 'repoQueue.waitingOther' }))
