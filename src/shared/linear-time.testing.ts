/**
 * Essais de durée sans seuil fragile (fiche 318, chasse 1.4) : un gel se voit à la **croissance**
 * du temps, pas à sa valeur sur une machine chargée. On mesure la même lecture sur une entrée
 * quatre fois plus longue : linéaire, le temps est multiplié par 4 environ ; quadratique, par 16.
 * Seuil : 10. Un plafond absolu large (500 ms) attrape en plus un vrai gel.
 */

/**
 * Au-delà, la lecture n'est plus linéaire. Mesuré : 3 à 7 pour les lectures de la fiche 318 sur
 * une machine très chargée (mémoire et ramasse-miettes ajoutent un peu), 16 pour une lecture
 * quadratique. Pour dépasser 10, un terme quadratique doit déjà l'emporter à 4 Ko ; l'entrée étant
 * bornée à 16 Ko, un terme plus petit ne fige rien (le plafond absolu le vérifie).
 */
export const MAX_GROWTH = 10

/** Plafond absolu de la plus longue entrée, pour un gel franc. */
export const MAX_MS = 500

export interface Growth {
  /** Temps de la longue entrée divisé par celui de la courte (le meilleur des essais). */
  ratio: number
  /** Meilleur temps de la longue entrée, en millisecondes. */
  largeMs: number
}

/** Durée visée d'une mesure (pour chaque taille) : assez longue pour lisser l'ordonnanceur. */
const SAMPLE_MS = 20

/** Mesures de chaque taille par tentative, alternées. */
const SAMPLES = 7

/** Durée de `reps` lectures enchaînées. */
function sample(run: () => unknown, reps: number): number {
  const started = performance.now()
  for (let r = 0; r < reps; r++) run()
  return performance.now() - started
}

/**
 * Croissance du temps de `run` entre `build(small)` et `build(large)` (4 et 16 Ko par défaut).
 * Mesures de même durée pour les deux tailles (une vingtaine de millisecondes) : la longue entrée
 * lue `reps` fois, la courte `reps × large / small` fois. Sur une machine chargée, une fenêtre
 * courte a plus de chances d'échapper aux interruptions qu'une longue : à durée égale, la charge
 * pèse pareil sur les deux. Mesures alternées, le meilleur de sept pour chacune, jusqu'à trois
 * tentatives. Si la lecture était quadratique, la courte fenêtre serait plus courte : le biais ne
 * peut que grossir la croissance, jamais cacher un gel. Une longue entrée lue en moins de 2 ms
 * ne peut rien cacher de quadratique (16 Ko au carré, des centaines de millions d'opérations).
 */
export function growth(
  build: (size: number) => string,
  run: (input: string) => unknown,
  [small, large]: [number, number] = [4 * 1024, 16 * 1024]
): Growth {
  const short = build(small)
  const long = build(large)
  // Première lecture (compilation à la volée) hors mesure ; puis le rythme de la longue.
  run(short)
  run(long)
  const once = Math.min(
    sample(() => run(long), 1),
    sample(() => run(long), 1)
  )
  const reps = Math.min(200, Math.max(1, Math.ceil(SAMPLE_MS / Math.max(once, 0.01))))
  const shortReps = reps * Math.max(1, Math.round(large / small))
  let ratio = Infinity
  let largeMs = Infinity
  for (let attempt = 0; attempt < 3 && ratio >= MAX_GROWTH; attempt++) {
    let shortMs = Infinity
    let longMs = Infinity
    for (let n = 0; n < SAMPLES; n++) {
      shortMs = Math.min(shortMs, sample(() => run(short), shortReps) / shortReps)
      longMs = Math.min(longMs, sample(() => run(long), reps) / reps)
    }
    largeMs = Math.min(largeMs, longMs)
    ratio = Math.min(ratio, longMs < 2 ? 1 : longMs / Math.max(shortMs, 0.001))
  }
  return { ratio, largeMs }
}

/** `chunk` répété jusqu'à `size` caractères, après `prefix`. */
export const repeated =
  (chunk: string, prefix = '') =>
  (size: number): string =>
    (prefix + chunk.repeat(Math.ceil(size / chunk.length))).slice(0, size)
