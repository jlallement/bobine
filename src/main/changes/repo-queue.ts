import { realpath } from 'node:fs/promises'
import { resolve } from 'node:path'

/**
 * File d'attente par dépôt (fiche 301) : les fusions d'un même dépôt passent l'une après l'autre.
 * Deux fusions simultanées dans une base non extraite lisaient la même tête, et la seconde effaçait
 * la première. Une action qui échoue n'arrête pas les suivantes.
 */
export class RepoQueue {
  private readonly tails = new Map<string, Promise<void>>()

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
    const previous = this.tails.get(key) ?? Promise.resolve()
    const next = previous.then(action, action)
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
 * La file de l'app (fiche 316, intégration de la 312) : fusions, commits, poussées **et**
 * suppressions (nettoyage, suppression d'une conversation, « Puis nettoyer », abandon d'une fusion,
 * côté choisi d'un conflit, orphelins) d'un même dépôt, l'une après l'autre ; partagée par
 * `WorktreeCycle` et `Worktrees`.
 */
export const repoQueue = new RepoQueue()
