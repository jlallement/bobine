/**
 * Mise en page « compacte » d'un diff (vue Git, fiche 312, incrément 2b) : les lignes retirées et
 * ajoutées d'un bloc de même taille alternent par paires (revue UX, 8) ; chaque ligne garde son
 * rang d'origine, pour copier dans l'ordre de git. Pur.
 */
import type { DiffRow } from './diff'
import { MAX_PAIRS, onlyLayoutChanges } from './intraline'

export interface ShownRow {
  row: DiffRow
  /** Rang dans `computeDiff(...).rows` : l'ordre de git. */
  orig: number
  /** Rang affiché de la ligne d'en face (paire retirée / ajoutée), s'il y en a une. */
  partner?: number
  /** La paire est dans la borne `MAX_PAIRS` : surlignée dans la ligne. */
  highlight?: boolean
}

export interface CompactLayout {
  rows: ShownRow[]
  /** Paires d'en face (pour le surlignage), bornées à `MAX_PAIRS`. */
  pairs: number
  /** Plus de paires que la borne : les suivantes ne sont pas surlignées. */
  tooMany: boolean
  /** Seules les fins de ligne, ou seulement des blancs, changent (dit en tête du diff). */
  layoutOnly?: 'crlf' | 'blanks'
}

export function compactLayout(rows: readonly DiffRow[]): CompactLayout {
  const out: ShownRow[] = []
  const texts: [string, string][] = []
  let allPaired = true
  let pairs = 0
  let i = 0
  while (i < rows.length) {
    const row = rows[i] as DiffRow
    if (row.type !== 'del') {
      if (row.type === 'add') allPaired = false
      out.push({ row, orig: i++ })
      continue
    }
    let d = i
    while (rows[d]?.type === 'del') d++
    let a = d
    while (rows[a]?.type === 'add') a++
    const dels = d - i
    const adds = a - d
    if (dels === adds) {
      for (let k = 0; k < dels; k++) {
        const at = out.length
        const del = rows[i + k] as DiffRow
        const add = rows[d + k] as DiffRow
        const highlight = pairs < MAX_PAIRS
        out.push({ row: del, orig: i + k, partner: at + 1, highlight })
        out.push({ row: add, orig: d + k, partner: at, highlight })
        if (del.type !== 'skip' && add.type !== 'skip') texts.push([del.text, add.text])
        pairs++
      }
    } else {
      allPaired = false
      for (let k = i; k < a; k++) out.push({ row: rows[k] as DiffRow, orig: k })
    }
    i = a
  }
  const layoutOnly = allPaired ? onlyLayoutChanges(texts) : undefined
  return {
    rows: out,
    pairs: Math.min(pairs, MAX_PAIRS),
    tooMany: pairs > MAX_PAIRS,
    ...(layoutOnly ? { layoutOnly } : {})
  }
}

/** Indentation d'une ligne, en caractères (tabulation : 4), pour le retrait suspendu. */
export function indentOf(text: string): number {
  let n = 0
  for (const c of text) {
    if (c === ' ') n++
    else if (c === '\t') n += 4 - (n % 4)
    else break
  }
  return n
}

/** Le texte copié d'une sélection de lignes : l'ordre de git, avec les signes (revue UX, 8 et 9). */
export function copiedText(rows: readonly ShownRow[]): string {
  return [...rows]
    .sort((a, b) => a.orig - b.orig)
    .filter((r) => r.row.type !== 'skip')
    .map((r) => {
      const row = r.row
      if (row.type === 'skip') return ''
      return `${row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '}${row.text}`
    })
    .join('\n')
}
