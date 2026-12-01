/**
 * Narration d'un tour (fiche 313) : ce qui peut entrer dans un groupe d'outils (fiche 047) sans
 * rien cacher d'important. Une réflexion, ou une phrase de l'agent courte et sans structure :
 * « Je regarde le module 22. ». Tout le reste (texte long, liste, titre, bloc de code, citation,
 * tableau, question) reste dans le fil. La place dans le fil (entre deux outils, jamais la réponse
 * du tour) est décidée par `groupTools`.
 */
import type { TranscriptItem } from './transcript'

export type NarrationItem = Extract<TranscriptItem, { kind: 'agent' | 'thought' }>

/** Longueur au plus d'une phrase de narration (caractères, espaces au bord retirés). */
export const NARRATION_MAX = 200

/**
 * Début de ligne qui fait d'un texte autre chose qu'une phrase (Markdown) : titre, liste à puces
 * ou numérotée, citation, tableau, bloc de code, règle, image, HTML.
 */
const STRUCTURE = /^(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||```|~~~|-{3,}|\*{3,}|_{3,}|!\[|<[a-zA-Z/])/

/** Le texte, code en ligne (`…`) retiré : un `?` dans du code n'est pas une question. */
const withoutInlineCode = (text: string) => text.replace(/`[^`]*`/g, '')

/**
 * Caractères sans trace à l'écran : espaces (Unicode), espaces de largeur nulle, joints, marque
 * d'ordre des octets.
 */
const INVISIBLE = /[\s\u200b-\u200d\u2060\ufeff\u00ad]/gu

/** Un texte vide, ou fait seulement d'espaces et de caractères invisibles (revue de la 313, 5). */
export const isBlankText = (text: string): boolean => text.replace(INVISIBLE, '').length === 0

/** Une phrase de l'agent assez courte et simple pour entrer dans un groupe (règle 1). */
export function isShortSentence(text: string): boolean {
  // Longueur vue avant toute copie : une longue réponse n'est pas recopiée à chaque rendu.
  if (text.length > NARRATION_MAX * 2) return false
  const line = text.trim()
  if (line.length > NARRATION_MAX || isBlankText(line)) return false
  // Une seule ligne : aucun retour à la ligne, même `\r` ou séparateur Unicode.
  if (/[\r\n\u2028\u2029]/.test(line)) return false
  if (STRUCTURE.test(line)) return false
  const prose = withoutInlineCode(line)
  // Annonce de ce qui suit (« Voici le plan : ») : elle reste lisible avec ce qu'elle annonce.
  if (/[:\uFF1A]$/.test(prose.trimEnd())) return false
  // Question : aucun point d'interrogation hors du code (latin, pleine chasse, arabe, grec).
  return !/[?\uFF1F\u061F\u037E]/.test(prose)
}

/** Réflexion, ou phrase courte de l'agent (règle 1 de la fiche 313). */
export function isNarration(item: TranscriptItem): item is NarrationItem {
  if (item.kind === 'thought') return !isBlankText(item.text)
  return item.kind === 'agent' && isShortSentence(item.text)
}

/**
 * Texte ou réflexion vide (revue de la 313, 5) : transparent dans un groupe, ni coupure ni ligne
 * vide.
 */
export function isBlankNarration(item: TranscriptItem): item is NarrationItem {
  return (item.kind === 'agent' || item.kind === 'thought') && isBlankText(item.text)
}

/**
 * La phrase sans sa mise en forme Markdown en ligne, pour la ligne d'un groupe (règle 2) et la
 * recherche dans le fil (règle 6) : code (`…`), gras, italique, barré, liens (`[texte](adresse)`).
 */
export function plainSentence(text: string): string {
  return text
    .trim()
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(^|[^\w*])[*_](?=\S)([^*_]+?)(?<=\S)[*_](?![\w*])/g, '$1$2')
}
