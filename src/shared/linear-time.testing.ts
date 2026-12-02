/**
 * Essais de durée sans seuil fragile (fiche 318, chasse 1.4) : un gel se voit à la **croissance**
 * du temps, pas à sa valeur sur une machine chargée. On mesure la même lecture sur une entrée
 * quatre fois plus longue : linéaire, le temps est multiplié par 4 environ ; quadratique, par 16.
 * Seuil : 10. Un plafond absolu large (500 ms) attrape en plus un vrai gel.
 *
 * Le temps mesuré est le **temps processeur du fil d'exécution** (`process.threadCpuUsage`), pas
 * le temps écoulé : quand la machine est chargée, le fil attend sans que ce temps compte. Avec le
 * temps écoulé, une interruption tombée sur une seule taille faussait le rapport dans les deux
 * sens (une lecture quadratique mesurée × 5,6 sous une charge de 58).
 */

/**
 * Au-delà, la lecture n'est plus linéaire. Mesuré en temps processeur sous une charge de 49 (douze
 * `yes` en parallèle) : 3,5 à 5,6 pour les lectures de la fiche 318, 15,5 pour une lecture
 * quadratique. Pour dépasser 10, un terme quadratique doit déjà l'emporter à 4 Ko ; l'entrée étant
 * bornée à 16 Ko, un terme plus petit ne fige rien (le plafond absolu le vérifie).
 */
export const MAX_GROWTH = 10

/** Plafond absolu de la plus longue entrée, pour un gel franc. */
export const MAX_MS = 500

export interface Growth {
  /** Temps de la longue entrée divisé par celui de la courte (minimum des mesures de chacune). */
  ratio: number
  /** Temps processeur d'une lecture de la longue entrée (minimum), en millisecondes. */
  largeMs: number
}

/** Temps processeur visé d'une mesure de la courte entrée. */
const SAMPLE_MS = 5

/** Mesures de chaque taille, intercalées (courte, longue, courte…). */
const SAMPLES = 9

/** `process` de Node, lu sans ses types : `src/shared` est aussi vérifié pour le renderer. */
const node = (
  globalThis as { process?: { threadCpuUsage?: () => { user: number; system: number } } }
).process

/** Temps processeur de ce fil, en millisecondes (essais sous Node 24 et plus seulement). */
function cpuMs(): number {
  const usage = node?.threadCpuUsage?.()
  if (!usage) throw new Error('process.threadCpuUsage indisponible : essais de durée sous Node')
  return (usage.user + usage.system) / 1000
}

/** Temps processeur de `reps` lectures enchaînées. */
function sample(run: () => unknown, reps: number): number {
  const started = cpuMs()
  for (let r = 0; r < reps; r++) run()
  return cpuMs() - started
}

/**
 * Croissance du temps processeur de `run` entre `build(small)` et `build(large)` (4 et 16 Ko par
 * défaut) : le même nombre de lectures enchaînées pour chaque taille, assez pour que la courte
 * dure quelques millisecondes ; neuf mesures de chaque taille, intercalées, le minimum de chacune.
 * Une longue entrée lue en moins de 2 ms ne peut rien cacher de quadratique (16 Ko au carré, des
 * centaines de millions d'opérations) : croissance 1.
 */
export function growth(
  build: (size: number) => string,
  run: (input: string) => unknown,
  [small, large]: [number, number] = [4 * 1024, 16 * 1024]
): Growth {
  const short = build(small)
  const long = build(large)
  // Premières lectures (compilation à la volée) hors mesure ; puis le rythme de la courte.
  run(long)
  run(short)
  const once = Math.min(
    sample(() => run(short), 1),
    sample(() => run(short), 1)
  )
  const reps = Math.min(1000, Math.max(1, Math.ceil(SAMPLE_MS / Math.max(once, 0.01))))
  let shortMs = Infinity
  let longMs = Infinity
  for (let n = 0; n < SAMPLES; n++) {
    shortMs = Math.min(shortMs, sample(() => run(short), reps) / reps)
    longMs = Math.min(longMs, sample(() => run(long), reps) / reps)
  }
  const ratio = longMs < 2 ? 1 : longMs / Math.max(shortMs, 0.001)
  return { ratio, largeMs: longMs }
}

/** `chunk` répété jusqu'à `size` caractères, après `prefix`. */
export const repeated =
  (chunk: string, prefix = '') =>
  (size: number): string =>
    (prefix + chunk.repeat(Math.ceil(size / chunk.length))).slice(0, size)
