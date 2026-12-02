/**
 * Tournures de zsh (shell par défaut de macOS) qui lancent du code (chasse 1.4, T3, puis contre-
 * revue C2 et C3) : qualificatifs de glob `e` et `+` (`*(e:cmd:)`, `*(+fonction)`), drapeau `e`
 * d'une expansion (`${(e)…}`). Lecture des qualificatifs et des drapeaux un à un, arguments
 * délimités compris (`*(P:x:e:cmd:)`, `${(j.).e)…}`) : un `e` caché dans l'argument d'un autre ne
 * passe plus, un `e` qui n'est qu'un argument (`${(s:e:)x}`) n'est plus pris pour le drapeau.
 *
 * Chaque lecture est bornée (`LIMIT` caractères) : au-delà, le passage est douteux. La lecture
 * d'une commande reste linéaire.
 */

/** Caractères lus au plus pour une liste de qualificatifs ou de drapeaux. */
const LIMIT = 256

/** Caractères après lesquels un mot commence (blancs, métacaractères du shell). */
const WORD_START = ' \t\n\r;&|()<>`'

/** Délimiteurs appariés des arguments (`P[x]`, `j{,}`) ; sinon le même caractère ferme. */
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '<': '>' }

/**
 * Fin (après le délimiteur fermant) de l'argument délimité qui commence en `at` (le délimiteur
 * ouvrant), ou `undefined` s'il ne se ferme pas avant `end`.
 */
function delimited(text: string, at: number, end: number): number | undefined {
  const open = text[at]
  if (open === undefined || at >= end) return undefined
  const close = PAIRS[open] ?? open
  const found = text.indexOf(close, at + 1)
  return found === -1 || found >= end ? undefined : found + 1
}

/**
 * Parenthèse fermante (hors guillemets) d'une liste de qualificatifs ouverte en `open`, ou
 * `'none'` si ce n'est pas une liste de qualificatifs (un `|` ou un `(` hors guillemets : motif
 * de groupe, `@(a|b)`, `+(src|test)`), ou `'limit'` au-delà de la borne.
 */
function qualifierClose(text: string, open: number): number | 'none' | 'limit' {
  let quote: string | undefined
  const stop = Math.min(text.length, open + 1 + LIMIT)
  for (let j = open + 1; j < stop; j++) {
    const c = text[j] ?? ''
    if (quote) {
      if (c === quote) quote = undefined
      else if (c === '\\' && quote === '"') j++
      continue
    }
    if (c === '\\') j++
    else if (c === "'" || c === '"') quote = c
    else if (c === ')') return j
    else if (c === '|' || c === '(') return 'none'
  }
  return stop === text.length ? 'none' : 'limit'
}

/** Saute un nombre éventuellement précédé d'une unité et d'un signe (`Lk+3`, `mh-2`, `Y5`). */
function number(text: string, at: number): number {
  let k = at
  if ('kKmMpPgGtTwhs'.includes(text[k] ?? ' ')) k++
  if ('+-'.includes(text[k] ?? ' ')) k++
  while (/\d/.test(text[k] ?? '')) k++
  return k
}

/**
 * Le `(` en `open`, collé à un mot, ouvre en zsh une liste de qualificatifs de glob qui lance du
 * code (`e`, `+`) : fin du passage à citer. Sinon `undefined`. Un mot fait seulement de `!` ou
 * `@` (`!(node_modules)`) est un motif sans fichier : rien n'y est lancé.
 */
export function zshQualifierCode(text: string, open: number): number | undefined {
  const before = text[open - 1] ?? ''
  if ((before === '!' || before === '@') && WORD_START.includes(text[open - 2] ?? ' ')) {
    return undefined
  }
  const close = qualifierClose(text, open)
  if (close === 'none') return undefined
  if (close === 'limit') return Math.min(text.length, open + 1 + LIMIT)
  for (let k = open + 1; k < close;) {
    const c = text[k] ?? ''
    const next = text[k + 1] ?? ''
    if (c === 'e' || c === '+') return close + 1
    // Modificateurs (`:e`, `:t`) : plus aucun qualificatif après eux.
    if (c === ':') return undefined
    let after: number | undefined = k + 1
    if (c === '#' && next === 'q') after = k + 2
    else if (c === 'o' || c === 'O') after = k + 2
    else if ('LamcY'.includes(c)) after = number(text, k + 1)
    else if (c === 'P') after = delimited(text, k + 1, close)
    else if ('ugf'.includes(c)) {
      after = /[\d=+-]/.test(next)
        ? number(text, k + 1 + (/[=+-]/.test(next) ? 1 : 0))
        : delimited(text, k + 1, close)
    }
    // Argument qui ne se ferme pas avant la parenthèse : illisible, donc douteux.
    if (after === undefined) return close + 1
    k = after
  }
  return undefined
}

/**
 * `${(drapeaux)…}` dont le `(` est en `open` : fin des drapeaux si l'un d'eux est `e` (évalue la
 * valeur), sinon `undefined`. Les arguments délimités (`j`, `s`, `Z`, `I`, `g`, `_` ; `l`, `r`
 * jusqu'à trois) sont sautés.
 */
export function zshFlagsCode(text: string, open: number): number | undefined {
  const stop = Math.min(text.length, open + 1 + LIMIT)
  for (let k = open + 1; k < stop;) {
    const c = text[k] ?? ''
    if (c === ')') return undefined
    if (c === 'e') return k + 1
    let after: number | undefined = k + 1
    if ('jsZIg_lr'.includes(c)) {
      const delimiter = text[k + 1]
      after = delimited(text, k + 1, stop)
      // `l:5::x::y:` : arguments suivants, même délimiteur.
      while (after !== undefined && 'lr'.includes(c) && text[after] === delimiter) {
        after = delimited(text, after, stop)
      }
    }
    if (after === undefined) return Math.min(text.length, k + 1)
    k = after
  }
  return stop === text.length ? undefined : stop
}
