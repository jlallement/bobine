/**
 * Changement dans la ligne (fiche 312, incrément 2b) : entre une ligne retirée et la ligne ajoutée
 * qui lui fait face, les jetons qui diffèrent. Jetons : mots, suites de blancs, suites de
 * ponctuation (`!==` est un jeton, revue UX, 7). Borné : lignes de `MAX_PAIR_CHARS` caractères au
 * plus, plus longue sous-suite commune sur `MAX_PAIR_TOKENS` jetons de chaque côté ; au-delà de
 * `MAX_CHANGED_SHARE` de la ligne changée, rien n'est surligné (la ligne entière l'est déjà). Pur.
 */

/** Au-delà, une paire n'est pas surlignée (la ligne reste colorée en entier). */
export const MAX_PAIR_CHARS = 2000
/** Jetons comparés au plus de chaque côté (coût : produit des deux). */
export const MAX_PAIR_TOKENS = 400
/** Paires surlignées au plus par fichier. */
export const MAX_PAIRS = 5000
/** Part changée au-delà de laquelle on ne surligne pas : la ligne n'a rien gardé. */
export const MAX_CHANGED_SHARE = 0.6

export interface IntraSpan {
  text: string
  changed: boolean
}

export type IntraResult =
  | { a: IntraSpan[]; b: IntraSpan[] }
  /** Pourquoi rien n'est surligné : trop long, ou presque tout a changé. */
  | { skipped: 'long' | 'unrelated' }

/** Opérations faites (cases du tableau de la sous-suite commune) : pour l'essai de coût. */
export const intralineCost = { ops: 0 }

const TOKEN = /[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]+/gu

export function tokenize(line: string): string[] {
  return line.match(TOKEN) ?? []
}

/** Les jetons de `a` et `b` qui diffèrent, ou pourquoi on ne surligne pas. */
export function intraline(a: string, b: string): IntraResult {
  if (a.length > MAX_PAIR_CHARS || b.length > MAX_PAIR_CHARS) return { skipped: 'long' }
  const ta = tokenize(a)
  const tb = tokenize(b)
  // Début et fin communs d'abord : le cas courant (un mot changé) coûte peu.
  let start = 0
  while (start < ta.length && start < tb.length && ta[start] === tb[start]) start++
  let endA = ta.length
  let endB = tb.length
  while (endA > start && endB > start && ta[endA - 1] === tb[endB - 1]) {
    endA--
    endB--
  }
  const one = splitLongToken(ta, tb, start, endA, endB)
  if (one) return one
  const midA = ta.slice(start, endA)
  const midB = tb.slice(start, endB)
  const longest = Math.max(a.length, b.length, 1)
  // Coupe tôt (revue UX, 7) : même en gardant tous les jetons communs aux deux sacs, trop changerait.
  const sure = Math.max(shareOf(midA), shareOf(midB)) - atMostKept(midA, midB)
  if (sure / longest > MAX_CHANGED_SHARE) {
    return { skipped: 'unrelated' }
  }
  let keepA: boolean[]
  let keepB: boolean[]
  if (midA.length > MAX_PAIR_TOKENS || midB.length > MAX_PAIR_TOKENS) {
    keepA = midA.map(() => false)
    keepB = midB.map(() => false)
  } else {
    ;[keepA, keepB] = common(midA, midB)
  }
  const changedA = midA.reduce((n, t, i) => n + (keepA[i] ? 0 : t.length), 0)
  const changedB = midB.reduce((n, t, i) => n + (keepB[i] ? 0 : t.length), 0)
  if (Math.max(changedA, changedB) / longest > MAX_CHANGED_SHARE) return { skipped: 'unrelated' }
  return {
    a: spans(ta, start, midA, keepA),
    b: spans(tb, start, midB, keepB)
  }
}

/** Au-delà, un mot seul remplacé par un autre est comparé caractère par caractère (empreinte). */
export const LONG_TOKEN = 16

/**
 * Un seul long jeton changé de chaque côté (empreinte d'un lockfile, identifiant généré) : seuls
 * les caractères qui diffèrent sont surlignés, pas les 40 du mot.
 */
function splitLongToken(
  ta: readonly string[],
  tb: readonly string[],
  start: number,
  endA: number,
  endB: number
): IntraResult | undefined {
  if (endA - start !== 1 || endB - start !== 1) return undefined
  const x = ta[start] as string
  const y = tb[start] as string
  if (Math.min(x.length, y.length) < LONG_TOKEN) return undefined
  let p = 0
  while (p < x.length && p < y.length && x[p] === y[p]) p++
  let q = 0
  while (q < x.length - p && q < y.length - p && x[x.length - 1 - q] === y[y.length - 1 - q]) q++
  const pieces = (tokens: readonly string[], t: string, end: number) => [
    ...tokens.slice(0, start),
    t.slice(0, p),
    t.slice(p, t.length - q),
    t.slice(t.length - q),
    ...tokens.slice(end)
  ]
  const a = pieces(ta, x, endA)
  const b = pieces(tb, y, endB)
  return {
    a: spans(a, start + 1, [a[start + 1] as string], [false]),
    b: spans(b, start + 1, [b[start + 1] as string], [false])
  }
}

/** Caractères d'une suite de jetons. */
const shareOf = (tokens: readonly string[]): number => tokens.reduce((n, t) => n + t.length, 0)

/** Borne haute des caractères gardés : jetons communs aux deux sacs, sans tenir compte de l'ordre. */
function atMostKept(a: readonly string[], b: readonly string[]): number {
  const count = new Map<string, number>()
  for (const t of b) count.set(t, (count.get(t) ?? 0) + 1)
  let kept = 0
  for (const t of a) {
    const left = count.get(t) ?? 0
    if (left > 0) {
      count.set(t, left - 1)
      kept += t.length
    }
  }
  return kept
}

/** Jetons gardés de part et d'autre (plus longue sous-suite commune, programmation dynamique). */
function common(a: readonly string[], b: readonly string[]): [boolean[], boolean[]] {
  const n = a.length
  const m = b.length
  const keepA = new Array<boolean>(n).fill(false)
  const keepB = new Array<boolean>(m).fill(false)
  if (n === 0 || m === 0) return [keepA, keepB]
  const table: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    const row = table[i] as Uint16Array
    const below = table[i + 1] as Uint16Array
    for (let j = m - 1; j >= 0; j--) {
      row[j] = a[i] === b[j] ? (below[j + 1] ?? 0) + 1 : Math.max(below[j] ?? 0, row[j + 1] ?? 0)
    }
  }
  intralineCost.ops += n * m
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      keepA[i++] = true
      keepB[j++] = true
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) i++
    else j++
  }
  return [keepA, keepB]
}

/** Les morceaux d'une ligne : début commun, milieu (gardé ou changé), fin commune. */
function spans(
  tokens: readonly string[],
  start: number,
  mid: readonly string[],
  keep: readonly boolean[]
): IntraSpan[] {
  const out: IntraSpan[] = []
  const push = (text: string, changed: boolean) => {
    if (!text) return
    const last = out.at(-1)
    if (last && last.changed === changed) last.text += text
    else out.push({ text, changed })
  }
  push(tokens.slice(0, start).join(''), false)
  mid.forEach((t, i) => push(t, !keep[i]))
  push(tokens.slice(start + mid.length).join(''), false)
  // Rien de changé de ce côté (ajout ou retrait pur en face) : l'emplacement est marqué.
  if (!out.some((s) => s.changed)) {
    const at = tokens.slice(0, start).join('').length
    const text = out.map((s) => s.text).join('')
    return [
      ...(at > 0 ? [{ text: text.slice(0, at), changed: false }] : []),
      { text: '', changed: true },
      ...(at < text.length ? [{ text: text.slice(at), changed: false }] : [])
    ]
  }
  return out
}

/** Blancs rendus visibles dans un morceau changé : `·` pour l'espace, `→` pour la tabulation. */
export const visibleBlanks = (text: string): string =>
  /^\s+$/.test(text) ? text.replace(/ /g, '·').replace(/\t/g, '→') : text

/**
 * Seules les fins de ligne, ou seulement des blancs, changent entre ces paires (revue UX, 8) :
 * `crlf` si chaque paire ne diffère que par un `\r` final, `blanks` si elle ne diffère que par des
 * blancs, sinon rien.
 */
export function onlyLayoutChanges(
  pairs: readonly (readonly [string, string])[]
): 'crlf' | 'blanks' | undefined {
  if (pairs.length === 0) return undefined
  const crlf = pairs.every(([a, b]) => a !== b && a.replace(/\r$/, '') === b.replace(/\r$/, ''))
  if (crlf) return 'crlf'
  const strip = (s: string) => s.replace(/\s+/g, '')
  return pairs.every(([a, b]) => strip(a) === strip(b)) ? 'blanks' : undefined
}
