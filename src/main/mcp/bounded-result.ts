/**
 * Ce qu'un outil de l'app renvoie à l'agent, borné (fiche 334) : chaque outil plafonne déjà ce
 * qu'il lit (lignes, `max_chars`), mais pas toujours en caractères (une ligne de journal géante,
 * du JSON minifié), et rien ne bornait l'ensemble. Au-delà de `RESULT_MAX_CHARS` de texte par
 * appel, le début et la fin sont gardés (la fin d'une commande ou d'un journal est ce qui compte,
 * le début d'une page aussi) et le milieu est remplacé par une ligne qui dit, pour l'agent, combien
 * de lignes et de caractères manquent : jamais de perte silencieuse. Les images ne sont pas
 * touchées (leurs outils les réduisent déjà). Pur : pas d'Electron.
 */
import type { ToolContent } from './tools'

/** Texte rendu à l'agent par appel, au plus (toutes les parties texte ensemble). */
export const RESULT_MAX_CHARS = 128 * 1024

/**
 * Ligne mise à la place du milieu retiré (pour l'agent : en anglais, ADR-0014). `lines` : fins de
 * ligne retirées ; une coupe dans une même ligne n'en retire aucune et ne le prétend pas.
 */
export const cutNotice = (lines: number, chars: number): string =>
  `[… Bobine cut this output here: ${lines > 0 ? `${lines} more line(s), ` : ''}${chars} character(s) not shown. Ask for less (fewer lines, a smaller max_chars, a narrower search) to see them.]`

const newlines = (text: string): number => {
  let count = 0
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) count++
  return count
}

/** Une coupe à `at` sépare-t-elle les deux moitiés d'une paire de substitution (emoji…) ? */
const splitsPair = (text: string, at: number): boolean => {
  const before = text.charCodeAt(at - 1)
  const after = text.charCodeAt(at)
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff
}

/** Caractères de texte d'un contenu d'outil (parties texte). */
export const textLength = (content: readonly ToolContent[]): number =>
  content.reduce((sum, c) => sum + (c.type === 'text' ? c.text.length : 0), 0)

/**
 * `text` ramené à `budget` caractères environ : son début et sa fin, coupés à une fin de ligne
 * quand il y en a une, jamais au milieu d'une paire de substitution, et la ligne qui dit ce qui
 * manque entre les deux. Rendu tel quel si la coupe ne le raccourcirait pas (l'avis plus long que
 * ce qu'il cache).
 */
export function cutMiddle(text: string, budget: number): string {
  if (text.length <= budget) return text
  const half = Math.max(0, Math.floor(budget / 2))
  // Une fin de ligne proche de la coupe (dans son dernier quart) : coupé là, des lignes entières ;
  // sinon (une ligne géante, du JSON minifié), au caractère.
  const near = Math.floor(half / 4)
  let headEnd = half
  const lastBreak = half > 0 ? text.lastIndexOf('\n', half - 1) : -1
  if (lastBreak >= 0 && half - (lastBreak + 1) <= near) headEnd = lastBreak + 1
  let tailStart = text.length - half
  const nextBreak = text.indexOf('\n', tailStart - 1)
  if (nextBreak !== -1 && nextBreak + 1 - tailStart <= near && nextBreak + 1 < text.length)
    tailStart = nextBreak + 1
  if (splitsPair(text, headEnd)) headEnd--
  if (splitsPair(text, tailStart)) tailStart++
  if (tailStart < headEnd) tailStart = headEnd
  const omitted = text.slice(headEnd, tailStart)
  const head = text.slice(0, headEnd)
  const cut = `${head}${head.endsWith('\n') || head === '' ? '' : '\n'}${cutNotice(newlines(omitted), omitted.length)}\n${text.slice(tailStart)}`
  return cut.length < text.length ? cut : text
}

/**
 * Résultat d'un outil dont le texte tient dans `max` : les parties texte gardent leur ordre et se
 * partagent le budget à parts égales, les plus courtes d'abord — une petite partie (l'erreur finale
 * d'un outil) reste entière, la plus longue est coupée au milieu. Sous la limite, le résultat est
 * rendu tel quel.
 */
export function boundedResult<T extends { content: ToolContent[] }>(
  result: T,
  max = RESULT_MAX_CHARS
): T {
  if (textLength(result.content) <= max) return result
  const texts = result.content.flatMap((c, index) => (c.type === 'text' ? [{ index, c }] : []))
  const budgets = new Map<number, number>()
  let left = max
  const byLength = [...texts].sort((a, b) => a.c.text.length - b.c.text.length)
  byLength.forEach(({ index, c }, rank) => {
    const share = Math.min(c.text.length, Math.floor(left / (byLength.length - rank)))
    budgets.set(index, share)
    left -= share
  })
  const content = result.content.map((part, index): ToolContent => {
    if (part.type !== 'text') return part
    const kept = cutMiddle(part.text, budgets.get(index) ?? 0)
    return kept === part.text ? part : { ...part, text: kept }
  })
  return { ...result, content }
}
