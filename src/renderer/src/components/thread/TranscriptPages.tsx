import { isValidElement, memo, type ReactElement, type ReactNode } from 'react'
import { sameFoot, type ReplyFootState } from './TurnSummary'

/**
 * Fil découpé en pages mémoïsées (fiche 349, reste de la fiche 347). À chaque morceau d'une
 * réponse, `Transcript` refait ses éléments ; React visitait alors chacune des milliers d'entrées
 * mémoïsées d'un long fil entièrement rendu, et remontait de chacune jusqu'à la racine pour la
 * propagation des contextes (≈ 6 ms par rendu). Ici, une page dont les éléments n'ont pas changé
 * s'arrête d'un bloc : seules les pages touchées (d'ordinaire la dernière) refont leur rendu.
 *
 * Aucun élément du DOM n'est ajouté : une page rend ses entrées telles quelles (fragment), dans le
 * même ordre. Une entrée reste dans sa page tant que son premier élément du fil ne change pas
 * (page tirée de son identifiant, pas de sa position) : masquer ou insérer un élément plus haut ne
 * la fait pas changer de page, donc ne la remonte pas (état gardé : dépliée, sortie ouverte…).
 */

/** Largeur d'une page, en identifiants d'éléments du fil. */
export const PAGE_SPAN = 64

export interface Page<T> {
  key: string
  entries: T[]
}

/**
 * Entrées consécutives regroupées par page (identifiant de leur premier élément ÷ `PAGE_SPAN`).
 * Les identifiants croissent le long du fil ; si une page revenait plus loin, elle aurait une clé
 * à elle (`<page>.<n>`), jamais une clé en double.
 */
export function paginate<T>(entries: readonly T[], id: (entry: T) => number): Page<T>[] {
  const pages: Page<T>[] = []
  const seen = new Map<number, number>()
  let current: { bucket: number; page: Page<T> } | undefined
  for (const entry of entries) {
    const bucket = Math.floor(id(entry) / PAGE_SPAN)
    if (!current || current.bucket !== bucket) {
      const n = seen.get(bucket) ?? 0
      seen.set(bucket, n + 1)
      current = { bucket, page: { key: n === 0 ? `${bucket}` : `${bucket}.${n}`, entries: [] } }
      pages.push(current.page)
    }
    current.page.entries.push(entry)
  }
  return pages
}

/**
 * Deux rendus identiques ? Même composant, même clé, mêmes props (comparées comme les éléments
 * mémoïsés du fil, fiche 047 : par identité, le pied d'une réponse par sa valeur, fiche 261), et
 * enfants identiques. Dans le doute, différents : la page refait son rendu.
 */
export function sameNode(a: ReactNode, b: ReactNode): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((node: ReactNode, i) => sameNode(node, b[i] as ReactNode))
    )
  }
  if (!isValidElement(a) || !isValidElement(b)) return false
  return a.type === b.type && a.key === b.key && sameProps(a, b)
}

function sameProps(a: ReactElement, b: ReactElement): boolean {
  const x = a.props as Record<string, unknown>
  const y = b.props as Record<string, unknown>
  const keys = new Set([...Object.keys(x), ...Object.keys(y)])
  for (const key of keys) {
    if (!(key in x) || !(key in y)) return false
    const same =
      key === 'children'
        ? sameNode(x[key] as ReactNode, y[key] as ReactNode)
        : key === 'foot'
          ? sameFoot(x[key] as ReplyFootState | undefined, y[key] as ReplyFootState | undefined)
          : Object.is(x[key], y[key])
    if (!same) return false
  }
  return true
}

/** Une page du fil : ses entrées, sans enveloppe ; refait son rendu seulement si l'une change. */
export const TranscriptPage = memo(
  function TranscriptPage({ rows }: { rows: ReactNode[] }) {
    return <>{rows}</>
  },
  (a, b) => sameNode(a.rows, b.rows)
)
