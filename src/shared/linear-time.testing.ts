/**
 * Essais de durée sans seuil fragile (fiche 318, chasse 1.4) : un gel se voit à la **croissance**
 * du temps, pas à sa valeur sur une machine chargée. On mesure la même lecture sur une entrée
 * quatre fois plus longue : linéaire, le temps est multiplié par 4 environ ; quadratique, par 16.
 * Seuil : 8. Un plafond absolu large (500 ms) attrape en plus un vrai gel.
 */

/** Au-delà, la lecture n'est plus linéaire. */
export const MAX_GROWTH = 8

/** Plafond absolu de la plus longue entrée, pour un gel franc. */
export const MAX_MS = 500

export interface Growth {
  /** Temps de la longue entrée divisé par celui de la courte (le meilleur des essais). */
  ratio: number
  /** Meilleur temps de la longue entrée, en millisecondes. */
  largeMs: number
}

/** Meilleur temps de `runs` lectures (la machine peut être chargée par d'autres processus). */
function best(run: () => unknown, runs: number): number {
  let fastest = Infinity
  for (let n = 0; n < runs; n++) {
    const started = performance.now()
    run()
    fastest = Math.min(fastest, performance.now() - started)
  }
  return fastest
}

/**
 * Croissance du temps de `run` entre `build(small)` et `build(large)` (4 et 16 Ko par défaut).
 * Mesures alternées, meilleur de sept chacune, jusqu'à trois tentatives : une machine chargée ne
 * fait qu'allonger les deux. Une longue entrée lue en moins de 2 ms ne peut rien cacher de
 * quadratique (16 Ko au carré, c'est des centaines de millions d'opérations) : croissance 1.
 */
export function growth(
  build: (size: number) => string,
  run: (input: string) => unknown,
  [small, large]: [number, number] = [4 * 1024, 16 * 1024]
): Growth {
  const short = build(small)
  const long = build(large)
  // Première lecture (compilation à la volée) hors mesure.
  run(short)
  run(long)
  let ratio = Infinity
  let largeMs = Infinity
  for (let attempt = 0; attempt < 3 && ratio >= MAX_GROWTH; attempt++) {
    const shortMs = best(() => run(short), 7)
    const longMs = best(() => run(long), 7)
    largeMs = Math.min(largeMs, longMs)
    ratio = Math.min(ratio, longMs < 2 ? 1 : longMs / Math.max(shortMs, 0.05))
  }
  return { ratio, largeMs }
}

/** `chunk` répété jusqu'à `size` caractères, après `prefix`. */
export const repeated =
  (chunk: string, prefix = '') =>
  (size: number): string =>
    (prefix + chunk.repeat(Math.ceil(size / chunk.length))).slice(0, size)
