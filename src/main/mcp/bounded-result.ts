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

/** Ligne mise à la place du milieu retiré (pour l'agent : en anglais, ADR-0014). */
export const cutNotice = (lines: number, chars: number): string =>
  `[… Bobine cut this output here: ${lines} more line(s), ${chars} character(s) not shown. Ask for less (fewer lines, a smaller max_chars, a narrower search) to see them.]`

const newlines = (text: string): number => {
  let count = 0
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) count++
  return count
}

/**
 * `text` ramené à `budget` caractères environ : son début et sa fin, coupés à une fin de ligne
 * quand il y en a une, et la ligne qui dit ce qui manque entre les deux.
 */
export function cutMiddle(text: string, budget: number): string {
  if (text.length <= budget) return text
  const half = Math.max(0, Math.floor(budget / 2))
  // Une fin de ligne proche de la coupe (dans son dernier quart) : coupé là, des lignes entières ;
  // sinon (une ligne géante, du JSON minifié), au caractère.
  const near = Math.floor(half / 4)
  let headEnd = half
  const lastBreak = text.lastIndexOf('\n', half - 1)
  if (lastBreak >= 0 && half - (lastBreak + 1) <= near) headEnd = lastBreak + 1
  let tailStart = text.length - half
  const nextBreak = text.indexOf('\n', tailStart - 1)
  if (nextBreak !== -1 && nextBreak + 1 - tailStart <= near && nextBreak + 1 < text.length)
    tailStart = nextBreak + 1
  if (tailStart < headEnd) tailStart = headEnd
  const omitted = text.slice(headEnd, tailStart)
  const lines = newlines(omitted) + (omitted.endsWith('\n') || omitted === '' ? 0 : 1)
  const head = text.slice(0, headEnd)
  return `${head}${head.endsWith('\n') || head === '' ? '' : '\n'}${cutNotice(lines, omitted.length)}\n${text.slice(tailStart)}`
}

/**
 * Résultat d'un outil dont le texte tient dans `max` : les parties texte gardent leur ordre et se
 * partagent le budget, la première d'abord ; celle qui le dépasse est coupée au milieu, les
 * suivantes (rares) aussi, au plus court. Sous la limite, le résultat est rendu tel quel.
 */
export function boundedResult<T extends { content: ToolContent[] }>(
  result: T,
  max = RESULT_MAX_CHARS
): T {
  const total = result.content.reduce((sum, c) => sum + (c.type === 'text' ? c.text.length : 0), 0)
  if (total <= max) return result
  let left = max
  const content = result.content.map((part): ToolContent => {
    if (part.type !== 'text') return part
    const kept = cutMiddle(part.text, left)
    left = Math.max(0, left - kept.length)
    return kept === part.text ? part : { ...part, text: kept }
  })
  return { ...result, content }
}
