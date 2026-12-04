/**
 * Lignes très longues d'un diff (code minifié, chasse 1.4, F13) : plutôt qu'une ligne de 90 Ko dans
 * un panneau de 300 px, un extrait centré sur le passage changé, repéré par le début et la fin
 * communs avec la ligne d'en face. Pur : le renderer s'en sert, les essais aussi.
 */
import type { DiffRow } from './diff'

/** Au-delà, une ligne est montrée par extrait. */
export const LONG_LINE = 1000
/** Caractères gardés de chaque côté du passage changé. */
export const EXCERPT_CONTEXT = 60
/** Passage changé montré au plus (le reste : « Afficher la ligne entière »). */
export const EXCERPT_CHANGE = 200

export interface Excerpt {
  /** Du texte coupé avant / après. */
  head: boolean
  tail: boolean
  before: string
  changed: string
  after: string
}

/** Extrait de `line` autour de ce qui diffère de `other` ; sans ligne d'en face, son début. */
export function excerpt(line: string, other?: string): Excerpt {
  if (other === undefined) {
    const shown = line.slice(0, EXCERPT_CONTEXT + EXCERPT_CHANGE)
    return { head: false, tail: shown.length < line.length, before: shown, changed: '', after: '' }
  }
  let start = 0
  const max = Math.min(line.length, other.length)
  while (start < max && line[start] === other[start]) start++
  let end = line.length
  let otherEnd = other.length
  while (end > start && otherEnd > start && line[end - 1] === other[otherEnd - 1]) {
    end--
    otherEnd--
  }
  const from = Math.max(0, start - EXCERPT_CONTEXT)
  const cut = Math.min(end, start + EXCERPT_CHANGE)
  const to = cut < end ? cut : Math.min(line.length, end + EXCERPT_CONTEXT)
  return {
    head: from > 0,
    tail: to < line.length,
    before: line.slice(from, start),
    changed: line.slice(start, cut),
    after: cut < end ? '' : line.slice(end, to)
  }
}

/**
 * Ligne d'en face de chaque longue ligne retirée ou ajoutée : dans une suite de retraits suivie
 * d'autant d'ajouts, la k-ième retirée face à la k-ième ajoutée. Clé : le rang dans `rows`.
 */
export function partners(rows: readonly DiffRow[]): Map<number, string> {
  const found = new Map<number, string>()
  let i = 0
  while (i < rows.length) {
    if (rows[i]?.type !== 'del') {
      i++
      continue
    }
    let d = i
    while (rows[d]?.type === 'del') d++
    let a = d
    while (rows[a]?.type === 'add') a++
    const dels = d - i
    if (a - d === dels) {
      for (let k = 0; k < dels; k++) {
        const del = rows[i + k]
        const add = rows[d + k]
        if (!del || !add || del.type === 'skip' || add.type === 'skip') continue
        if (del.text.length <= LONG_LINE && add.text.length <= LONG_LINE) continue
        found.set(i + k, add.text)
        found.set(d + k, del.text)
      }
    }
    i = a
  }
  return found
}
