/**
 * Lecture de l'écran par l'aide native (fiche 340, ADR-0090) : vérification de sa réponse et choix
 * de l'élément à toucher par libellé. Sans processus ni appareil : essayé tel quel.
 */
import { SCREEN_NOTE, type Frame, type Point, type UiElement } from '../driver.ts'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const optionalText = (value: unknown) =>
  value === undefined || value === null || typeof value === 'string'

/** Un élément de l'aide, vérifié champ par champ ; `undefined` s'il n'a pas la forme attendue. */
function uiElement(value: unknown, depth: number): UiElement | undefined {
  if (!isRecord(value) || depth > 60) return undefined
  const { type, role, AXLabel, AXValue, AXUniqueId, enabled, frame, children } = value
  if (![type, role, AXLabel, AXValue, AXUniqueId].every(optionalText)) return undefined
  if (enabled !== undefined && typeof enabled !== 'boolean') return undefined
  const element: UiElement = {
    type: (type as string | null | undefined) ?? null,
    role: (role as string | null | undefined) ?? null,
    AXLabel: (AXLabel as string | null | undefined) ?? null,
    AXValue: (AXValue as string | null | undefined) ?? null,
    AXUniqueId: (AXUniqueId as string | null | undefined) ?? null
  }
  if (enabled !== undefined) element.enabled = enabled
  if (frame !== undefined) {
    if (!isRecord(frame)) return undefined
    const { x, y, width, height } = frame
    if (![x, y, width, height].every((n) => typeof n === 'number' && Number.isFinite(n)))
      return undefined
    element.frame = { x, y, width, height } as Frame
  }
  if (children !== undefined) {
    if (!Array.isArray(children)) return undefined
    const parsed = children.map((child) => uiElement(child, depth + 1))
    if (parsed.some((child) => !child)) return undefined
    element.children = parsed as UiElement[]
  }
  return element
}

/** L'écran rendu par l'aide (`describe`) ; `undefined` s'il n'a pas la forme attendue. */
export function uiElements(value: unknown): UiElement[] | undefined {
  if (!Array.isArray(value)) return undefined
  const elements = value.map((element) => uiElement(element, 0))
  return elements.some((element) => !element) ? undefined : (elements as UiElement[])
}

/**
 * Ajoute une note pour l'agent à l'écran lu (arbre tronqué, lecture par AXe…) : un élément
 * `SCREEN_NOTE`, sans cadre, en tête des enfants de la racine (montré sans référence à toucher).
 */
export function withNote(roots: readonly UiElement[], note: string): UiElement[] {
  const marker: UiElement = { type: SCREEN_NOTE, AXLabel: note }
  const [root, ...rest] = roots
  if (!root) return [marker]
  return [{ ...root, children: [marker, ...(root.children ?? [])] }, ...rest]
}

/** Ce que donne un libellé sur l'écran lu. */
export type LabelTarget =
  | { kind: 'visible'; point: Point }
  | { kind: 'absent' }
  | { kind: 'offscreen' }
  | { kind: 'ambiguous'; count: number }

const centerOf = (frame: Frame): Point => ({
  x: frame.x + frame.width / 2,
  y: frame.y + frame.height / 2
})

const inside = (point: Point, area: Frame) =>
  point.x >= area.x &&
  point.y >= area.y &&
  point.x <= area.x + area.width &&
  point.y <= area.y + area.height

/**
 * L'élément à toucher pour `label` (libellé exact, taille non nulle) : seuls comptent ceux dont le
 * centre est dans le cadre de la racine (l'écran). Aucun visible : `offscreen` s'il y en a hors
 * écran, sinon `absent` ; plusieurs visibles : `ambiguous`, sans deviner (fiche 340).
 */
export function labelTarget(roots: readonly UiElement[], label: string): LabelTarget {
  const screen = roots[0]?.frame
  let offscreen = false
  const visible: Point[] = []
  const walk = (element: UiElement) => {
    const frame = element.frame
    if (element.AXLabel === label && frame && frame.width > 0 && frame.height > 0) {
      const center = centerOf(frame)
      if (screen && inside(center, screen)) visible.push(center)
      else offscreen = true
    }
    for (const child of element.children ?? []) walk(child)
  }
  roots.forEach(walk)
  const [only] = visible
  if (visible.length > 1) return { kind: 'ambiguous', count: visible.length }
  if (only) return { kind: 'visible', point: only }
  return offscreen ? { kind: 'offscreen' } : { kind: 'absent' }
}

/** Le refus à rendre à l'agent pour un libellé qui ne désigne pas un seul élément visible. */
export function labelRefusal(label: string, target: Exclude<LabelTarget, { kind: 'visible' }>) {
  switch (target.kind) {
    case 'absent':
      return `No element labelled "${label}" on the simulator screen. Call ios_describe to see the labels, or tap by x/y.`
    case 'offscreen':
      return `The element labelled "${label}" is off screen. Scroll (ios_swipe) to bring it into view, then try again.`
    case 'ambiguous':
      return `${target.count} visible elements are labelled "${label}": Bobine does not guess which one. Call ios_describe and tap the right one with ios_tap (its ref or x/y).`
  }
}
