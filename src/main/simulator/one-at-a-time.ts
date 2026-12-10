/**
 * Une action à la fois par clé (fiche 349) : sert au collage dans le simulateur, où `pbcopy`,
 * relecture et ⌘V d'une saisie doivent passer d'un bloc par appareil. Une action qui échoue
 * n'arrête pas les suivantes.
 */
export class OneAtATime {
  private readonly tails = new Map<string, Promise<void>>()

  async run<T>(key: string, action: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve()
    const mine = previous.then(action)
    const settled = mine.then(
      () => {},
      () => {}
    )
    this.tails.set(key, settled)
    try {
      return await mine
    } finally {
      if (this.tails.get(key) === settled) this.tails.delete(key)
    }
  }
}
