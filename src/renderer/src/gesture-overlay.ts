/**
 * Géométrie du calque du pointeur (fiche 341, variante A « Pastille ») : fonctions pures, testées.
 * Les positions arrivent en points de l'appareil et repartent en px d'écran ; rayons, traits et
 * étiquette restent en px, quel que soit le zoom.
 */
import { LONG_PRESS_MS, type Point } from './screen-gestures'

/** Diamètre du doigt : 40 pt de l'appareil à l'échelle affichée, borné entre 20 et 36 px. */
export const FINGER_PT = 40
export const FINGER_MIN_PX = 20
export const FINGER_MAX_PX = 36
/** Un clic dure moins : l'anneau de l'appui long n'apparaît qu'ensuite. */
export const HOLD_SHOW_MS = 150
/** Trace relâchée (et balayage à la molette) : montrée ce temps, en s'effaçant. */
export const RELEASED_MS = 600
/** Geste de l'agent : montré ce temps (les 600 dernières ms en s'effaçant). */
export const AGENT_MS = 1500
/** Appui : rayon du disque, en part du rayon du doigt. */
export const PRESS_RATIO = 0.55

/** Rayon du doigt en px pour `scale` px par point. */
export function fingerRadius(scale: number): number {
  const diameter = Math.min(FINGER_MAX_PX, Math.max(FINGER_MIN_PX, FINGER_PT * scale))
  return diameter / 2
}

/** Point de l'appareil → px d'écran. */
export function toPx(point: Point, scale: number): Point {
  return { x: point.x * scale, y: point.y * scale }
}

/**
 * Avancement de l'anneau d'appui long (0 à 1), `null` tant qu'il ne doit pas paraître. Il se
 * complète au seuil de l'appui long (`LONG_PRESS_MS`).
 */
export function holdProgress(elapsedMs: number): number | null {
  if (elapsedMs < HOLD_SHOW_MS) return null
  return Math.min(1, elapsedMs / LONG_PRESS_MS)
}

const round = (n: number) => Math.round(n * 10) / 10

/** Arc de cercle partant du haut, sens horaire, fraction `p` (0 à 1, exclu : cercle entier). */
export function arcPath(center: Point, r: number, p: number): string {
  const a = Math.min(p, 0.9999) * 2 * Math.PI
  const end = { x: center.x + r * Math.sin(a), y: center.y - r * Math.cos(a) }
  return `M ${round(center.x)} ${round(center.y - r)} A ${round(r)} ${round(r)} 0 ${p > 0.5 ? 1 : 0} 1 ${round(end.x)} ${round(end.y)}`
}

/** Points d'une polyligne SVG. */
export function polyline(points: Point[]): string {
  return points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ')
}

/** Pointe de flèche (deux branches) au bout de `from → to`, longueur `size` px. */
export function arrowHead(from: Point, to: Point, size: number): Point[] {
  const a = Math.atan2(to.y - from.y, to.x - from.x)
  const branch = (d: number) => ({
    x: to.x - size * Math.cos(a + d),
    y: to.y - size * Math.sin(a + d)
  })
  return [branch(0.55), to, branch(-0.55)]
}

/**
 * Étiquette « Agent » : du côté le moins chargé (à gauche dans la moitié droite de l'écran),
 * écartée de `gap` px du point, gardée dans la hauteur de l'écran.
 */
export function labelPlacement(
  at: Point,
  gap: number,
  size: { width: number; height: number }
): { x: number; y: number; side: 'left' | 'right' } {
  const side = at.x > size.width / 2 ? 'left' : 'right'
  const margin = 12
  return {
    x: side === 'left' ? at.x - gap - 6 : at.x + gap + 6,
    y: Math.min(size.height - margin, Math.max(margin, at.y)),
    side
  }
}
