/**
 * Ancienne fusion des filles (fiches 120, 264), retirée par la fiche 329 (ADR-0085) : Bobine ne
 * fusionne plus. Les anciens fils gardent leurs éléments `children-merge` ; relus au rejeu, ils
 * s'affichent comme une ligne inerte. Seul ce que cette ligne dit est typé ici : le reste de
 * l'ancien format est ignoré.
 */
import type { TranscriptItem, TranscriptState } from './transcript'

export interface LegacyChildrenMerge {
  /** Une fusion : l'élément qui la porte est remplacé à chaque étape, pas ajouté. */
  runId: string
  /** Branche de base. */
  base?: string
  rows: { childId: string; title: string; state: string }[]
}

/** Branches entrées dans la base (fusionnées, ou déjà à jour). */
export const legacyMergedCount = (merge: Pick<LegacyChildrenMerge, 'rows'>): number =>
  merge.rows.filter((r) => r.state === 'merged' || r.state === 'up-to-date').length

/** Élément `children-merge` relu : un seul par fusion (même `runId`), remplacé à chaque étape. */
export function reduceLegacyMerge(
  state: TranscriptState,
  /** Relu d'un ancien fil : peut manquer ou être d'un autre format (jamais de confiance). */
  merge: LegacyChildrenMerge | undefined
): TranscriptState {
  // Un ancien évènement sans `merge` (ou abîmé) n'ouvre pas moins la conversation : ignoré.
  if (typeof merge !== 'object' || merge === null) return state
  const index = state.items.findLastIndex(
    (i) => i.kind === 'children-merge' && i.runId === merge.runId
  )
  const current = state.items[index]
  const rows = Array.isArray(merge.rows)
    ? merge.rows.filter((row) => typeof row === 'object' && row !== null)
    : []
  if (!current) {
    const item: TranscriptItem = { ...merge, rows, kind: 'children-merge', id: state.nextId }
    return { ...state, items: [...state.items, item], nextId: state.nextId + 1 }
  }
  const items = state.items.slice()
  items[index] = { ...merge, rows, kind: 'children-merge', id: current.id }
  return { ...state, items }
}
