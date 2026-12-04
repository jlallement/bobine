/**
 * Sortie d'outil gardée pour « Détails » (fiche 324, revue de l'incrément 3, m1) : elle passe par
 * l'IPC et s'affiche dans un `<pre>`. Sans dépendance : `simctl.ts` est aussi chargé par Node seul
 * (sondes, `simulator-smoke`).
 */

/** Plus grande sortie gardée. */
const OUTPUT_MAX = 64 * 1024

/** Au-delà de 64 Kio, la fin, depuis un début de ligne, après « … ». */
export function boundedOutput(text: string, max = OUTPUT_MAX): string {
  if (text.length <= max) return text
  const tail = text.slice(-max)
  const start = tail.indexOf('\n')
  return `…\n${start >= 0 && start < tail.length - 1 ? tail.slice(start + 1) : tail}`
}
