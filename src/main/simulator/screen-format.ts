/**
 * Écran du simulateur mis en forme pour l'agent (fiches 008, 273) : `ios_describe` et la mesure de
 * l'écran. Sorti d'`axe.ts` quand AXe a été retiré (fiche 344) ; rien n'y dépend du moteur.
 */
import { SCREEN_NOTE, type UiElement } from './driver'

const clean = (value: unknown, max = 100): string => {
  const text = (typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/**
 * Types d'un champ où l'on tape du texte. Jamais `SecureTextField` : un champ de mot de passe
 * vide n'est pas montré à l'agent (fiche 273).
 */
export const TEXT_INPUTS: ReadonlySet<string> = new Set([
  'TextField',
  'SearchField',
  'TextArea',
  'TextView'
])

/**
 * Marque d'un champ de saisie vide et sans nom (fiche 273) ; ce qui va à l'agent n'est pas traduit.
 */
export const EMPTY_INPUT = '(vide)'

/**
 * Écran mis en forme pour l'agent : une ligne par élément nommé, avec une référence `ref_N` (le
 * centre de son cadre, en points). Les textes répétant le libellé de leur parent sont omis. Un
 * champ de saisie vide et sans nom (la recherche de Réglages sous iOS 27) est montré quand même,
 * « TextField (vide) », pour que l'agent puisse le toucher avant d'écrire (fiche 273).
 */
export function formatScreen(
  roots: readonly UiElement[],
  maxChars: number,
  refFor: (center: { x: number; y: number }) => string
): { lines: string[]; truncated: boolean; screen: { width: number; height: number } | null } {
  const lines: string[] = []
  let size = 0
  let truncated = false
  const rootFrame = roots[0]?.frame
  const walk = (el: UiElement, depth: number, covered: string) => {
    if (truncated) return
    if (el.type === SCREEN_NOTE) {
      const note = `${'  '.repeat(depth)}[${clean(el.AXLabel, 400)}]`
      size += note.length + 1
      if (size > maxChars) {
        truncated = true
        return
      }
      lines.push(note)
      return
    }
    const type = clean(el.type) || clean(el.role).replace(/^AX/, '') || 'Element'
    const label = clean(el.AXLabel ?? el.title)
    const value = clean(el.AXValue, 60)
    let childDepth = depth
    let childCovered = covered
    const redundant = type === 'StaticText' && !!label && covered.includes(label)
    const named = !!(label || value) && type !== 'Application'
    const emptyInput =
      !named && TEXT_INPUTS.has(type) && !!el.frame && el.frame.width > 0 && el.frame.height > 0
    if ((named || emptyInput) && !redundant && el.frame) {
      const { x, y, width, height } = el.frame
      const center = { x: Math.round(x + width / 2), y: Math.round(y + height / 2) }
      let line = `${'  '.repeat(depth)}- ${type}`
      if (label) line += ` "${label.replace(/"/g, "'")}"`
      if (emptyInput) line += ` ${EMPTY_INPUT}`
      if (value && value !== label) line += ` valeur="${value}"`
      if (el.AXUniqueId) line += ` id=${clean(el.AXUniqueId, 60)}`
      if (el.enabled === false) line += ' (désactivé)'
      line += ` [${refFor(center)}]`
      size += line.length + 1
      if (size > maxChars) {
        truncated = true
        return
      }
      lines.push(line)
      childDepth = depth + 1
      if (label) childCovered = label
    }
    for (const child of el.children ?? []) walk(child, childDepth, childCovered)
  }
  for (const root of roots) walk(root, 0, '')
  return {
    lines,
    truncated,
    screen: rootFrame
      ? { width: Math.round(rootFrame.width), height: Math.round(rootFrame.height) }
      : null
  }
}

/** Écran mis en lignes, avec les références `ref_N` de ses éléments (leur centre, en points). */
export function formatWithRefs(roots: readonly UiElement[], maxChars: number) {
  const refs = new Map<string, { x: number; y: number }>()
  const formatted = formatScreen(roots, maxChars, (center) => {
    const ref = `ref_${refs.size + 1}`
    refs.set(ref, center)
    return ref
  })
  return { formatted, refs }
}
