/**
 * File d'attente par dépôt (fiche 301) : les fusions d'un même dépôt passent l'une après l'autre.
 * Deux fusions simultanées dans une base non extraite lisaient la même tête, et la seconde effaçait
 * la première. Une action qui échoue n'arrête pas les suivantes.
 */
export class RepoQueue {
  private readonly tails = new Map<string, Promise<void>>()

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
