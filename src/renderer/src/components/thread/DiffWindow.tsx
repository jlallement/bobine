import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DiffRow } from '@shared/diff'

/** Au-delà de ces rangées affichées (« Afficher tout »), seules celles près de l'écran sont rendues. */
export const WINDOW_FROM = 1000
/** Rangées par bloc : un bloc est rendu entier, ou remplacé par un vide de sa hauteur. */
export const WINDOW_BLOCK = 200
/** Marge autour de la partie visible, en pixels, rendue d'avance pour un défilement sans blanc. */
const MARGIN = 1500
/** Hauteur d'une rangée avant toute mesure. */
const ROW_GUESS = 18

/**
 * La partie de l'écran où l'élément peut se voir : la fenêtre, coupée par chaque ancêtre qui coupe
 * son contenu (la liste du panneau, le fil, le tableau du diff s'il défile lui-même).
 */
function viewOf(el: Element | null): { top: number; bottom: number } {
  let top = 0
  let bottom = window.innerHeight
  for (let at = el?.parentElement ?? null; at; at = at.parentElement) {
    if (getComputedStyle(at).overflowY === 'visible') continue
    const rect = at.getBoundingClientRect()
    top = Math.max(top, rect.top)
    bottom = Math.min(bottom, rect.bottom)
  }
  return { top, bottom }
}

/**
 * Les rangées d'un long diff, rendues par fenêtre (chasse 1.4, F14) : par blocs de
 * `WINDOW_BLOCK`, ceux qui sont à l'écran ou près de lui ; les autres sont un vide de leur hauteur
 * (mesurée une fois rendus, sinon estimée), si bien que la barre de défilement et la position ne
 * bougent pas. Un bloc qui porte une rangée à garder (ligne demandée, remarque en cours) reste
 * rendu. Les nœuds du DOM restent quelques milliers, quelle que soit la taille du diff.
 */
export function WindowedRows({
  rows,
  offset,
  columns,
  renderRow,
  keep,
  enabled
}: {
  /** Sans fenêtre (diff court, recherche dans le fil) : tout est rendu, sans repère. */
  enabled: boolean
  rows: readonly DiffRow[]
  offset: number
  columns: number
  renderRow: (row: DiffRow, index: number) => ReactNode[]
  /** Rangée à garder rendue, où qu'elle soit. */
  keep?: ((row: DiffRow) => boolean) | undefined
}) {
  const blocks = Math.ceil(rows.length / WINDOW_BLOCK)
  const marks = useRef<(HTMLTableRowElement | null)[]>([])
  const end = useRef<HTMLTableRowElement>(null)
  const [heights, setHeights] = useState<ReadonlyMap<number, number>>(new Map())
  // Avant la première mesure : les premiers blocs, ceux qu'on voyait avant « Afficher tout ».
  const [live, setLive] = useState<ReadonlySet<number>>(
    () => new Set(Array.from({ length: WINDOW_FROM / WINDOW_BLOCK }, (_, i) => i))
  )

  useEffect(() => {
    if (!enabled) return
    let frame = 0
    const compute = () => {
      frame = 0
      // Hauteur des blocs rendus : leur vide prendra exactement leur place.
      const found = new Map<number, number>()
      for (const [i, top] of marks.current.entries()) {
        const next = marks.current[i + 1] ?? end.current
        if (!top || !next || top.nextElementSibling?.classList.contains('diff-window-gap')) continue
        const height = next.getBoundingClientRect().top - top.getBoundingClientRect().top
        if (height > 0) found.set(i, height)
      }
      if (found.size > 0)
        setHeights((before) =>
          [...found].every(([i, h]) => Math.abs((before.get(i) ?? -1) - h) < 1)
            ? before
            : new Map([...before, ...found])
        )
      const view = viewOf(end.current)
      const next = new Set<number>()
      const focused = document.activeElement
      for (let i = 0; i < blocks; i++) {
        const mark = marks.current[i]
        const after = marks.current[i + 1] ?? end.current
        const top = mark?.getBoundingClientRect().top ?? 0
        const bottom = after?.getBoundingClientRect().top ?? top
        // Le bloc qui a le focus reste rendu : défilé hors de vue, il ne le perd pas (I5).
        const holdsFocus =
          !!focused &&
          !!mark &&
          !!after &&
          !!(mark.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          !!(after.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_PRECEDING)
        if (holdsFocus || (bottom >= view.top - MARGIN && top <= view.bottom + MARGIN)) next.add(i)
      }
      setLive((before) =>
        before.size === next.size && [...next].every((i) => before.has(i)) ? before : next
      )
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(compute)
    }
    compute()
    // Tout défilement (capturé) : celui du panneau, du fil, de la fenêtre.
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    }
  }, [blocks, enabled])

  if (!enabled) return <>{rows.flatMap((row, i) => renderRow(row, offset + i))}</>
  const measured = [...heights.entries()]
  const perRow =
    measured.length > 0
      ? measured.reduce((n, [, h]) => n + h, 0) / (measured.length * WINDOW_BLOCK)
      : ROW_GUESS
  const out: ReactNode[] = []
  for (let i = 0; i < blocks; i++) {
    const from = i * WINDOW_BLOCK
    const part = rows.slice(from, from + WINDOW_BLOCK)
    out.push(
      <tr
        key={`mark-${i}`}
        ref={(el) => {
          marks.current[i] = el
        }}
        className="diff-window-mark"
        data-block={i}
        aria-hidden
      />
    )
    if (live.has(i) || (keep && part.some(keep))) {
      out.push(...part.flatMap((row, k) => renderRow(row, offset + from + k)))
    } else {
      const height = heights.get(i) ?? part.length * perRow
      out.push(
        <tr key={`gap-${i}`} className="diff-window-gap" aria-hidden data-testid="diff-window-gap">
          <td colSpan={columns} style={{ height }} />
        </tr>
      )
    }
  }
  out.push(<tr key="end" ref={end} className="diff-window-mark" aria-hidden />)
  return <>{out}</>
}
