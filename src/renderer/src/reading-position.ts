/**
 * Position de lecture retenue d'un lancement à l'autre (fiche 319) : la conversation affichée, et
 * où on en était dans son fil — en bas (suivi du bas, fiche 050), ou l'élément du fil en haut de
 * la zone visible et son décalage. Avec elle, le dernier élément du fil à ce moment : ce qui est
 * arrivé depuis se signale sur la flèche « Aller en bas ». Stockage local du renderer, comme l'état
 * du panneau (`bobine.panel`) : une commodité ; absent, illisible ou d'une autre conversation, le
 * fil s'ouvre en bas, comme avant.
 */

export const READING_KEY = 'bobine.reading'

/**
 * Décalage relu au plus (px, en valeur absolue) : un repère est le message le plus proche du haut
 * de la zone, à quelques écrans au plus (une longue réponse entre deux messages) ; au-delà, la
 * valeur est abîmée et le fil s'ouvre en bas.
 */
export const MAX_OFFSET = 20_000

/** Où on lisait : en bas du fil, ou l'élément `itemId` à `offset` px du haut de la zone visible. */
export type ReadingPosition = { conversation: string; lastItemId?: number } & (
  { bottom: true } | { bottom: false; itemId: number; offset: number }
)

const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1

/** Position relue du stockage : seulement si elle a la forme attendue et des valeurs plausibles. */
export function parseReading(raw: string | null): ReadingPosition | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const r = value as Record<string, unknown>
  const conversation = r['conversation']
  if (typeof conversation !== 'string' || !conversation) return null
  const lastItemId = r['lastItemId']
  const last = isId(lastItemId) ? { lastItemId } : {}
  if (r['bottom'] === true) return { conversation, bottom: true, ...last }
  const itemId = r['itemId']
  const offset = r['offset']
  if (!isId(itemId) || typeof offset !== 'number' || !Number.isFinite(offset)) return null
  if (Math.abs(offset) > MAX_OFFSET) return null
  return { conversation, bottom: false, itemId, offset: Math.round(offset), ...last }
}

export function loadReading(): ReadingPosition | null {
  try {
    return parseReading(localStorage.getItem(READING_KEY))
  } catch {
    return null
  }
}

export function saveReading(position: ReadingPosition): void {
  try {
    localStorage.setItem(READING_KEY, JSON.stringify(position))
  } catch {
    // Stockage indisponible : le fil s'ouvrira en bas au prochain lancement.
  }
}

/**
 * Élément du fil qui sert de repère (messages de l'utilisateur, cartes : ce qui porte
 * `data-item-id`) : celui dont le haut est le plus près du haut de la zone visible, au-dessus ou
 * en dessous, et la distance entre les deux (négative s'il commence au-dessus). Le plus près, pour
 * que la position tienne même si la mise en page a un peu changé (fenêtre d'une autre largeur) ;
 * au milieu d'une longue réponse, c'est souvent le message qui l'a demandée, plus haut. `null` :
 * aucun élément rendu.
 */
export function readingAnchor(scroller: HTMLElement): { itemId: number; offset: number } | null {
  const top = scroller.getBoundingClientRect().top
  let best: { itemId: number; offset: number } | null = null
  for (const node of scroller.querySelectorAll<HTMLElement>('[data-item-id]')) {
    const itemId = Number(node.dataset['itemId'])
    if (!Number.isInteger(itemId)) continue
    const offset = Math.round(node.getBoundingClientRect().top - top)
    if (!best || Math.abs(offset) < Math.abs(best.offset)) best = { itemId, offset }
    // Dans l'ordre du fil : passé le haut de la zone, les suivants sont plus loin.
    if (offset > 0) break
  }
  return best
}

/** Ce qu'il faut retenir du fil affiché : en bas s'il suit le bas, sinon son repère. */
export function readingOf(
  conversation: string,
  scroller: HTMLElement | null,
  atBottom: boolean,
  lastItemId?: number
): ReadingPosition {
  const last = lastItemId ? { lastItemId } : {}
  const anchor = !atBottom && scroller ? readingAnchor(scroller) : null
  return anchor
    ? { conversation, bottom: false, ...anchor, ...last }
    : { conversation, bottom: true, ...last }
}

/**
 * Ce qu'il faut faire, au lancement, de la position retenue pour la première conversation
 * affichée : `wait` tant que son fil n'est pas arrivé, `restore` vers l'élément retenu s'il est
 * dans le fil, sinon `none` (autre conversation, retenue en bas, élément disparu : le fil s'ouvre
 * en bas, comme avant).
 */
export function launchRestore(
  saved: ReadingPosition | null,
  shown: { conversation: string | null; itemIds: readonly number[] }
): { kind: 'wait' } | { kind: 'none' } | { kind: 'restore'; itemId: number; offset: number } {
  if (shown.conversation === null) return { kind: 'wait' }
  if (!saved || saved.bottom || saved.conversation !== shown.conversation) return { kind: 'none' }
  if (shown.itemIds.length === 0) return { kind: 'wait' }
  if (!shown.itemIds.includes(saved.itemId)) return { kind: 'none' }
  return { kind: 'restore', itemId: saved.itemId, offset: saved.offset }
}
