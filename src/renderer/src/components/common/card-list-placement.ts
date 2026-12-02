/**
 * Où ouvrir la liste des modèles depuis la carte d'un modèle refusé (spec v5 de la fiche 323) :
 * - sous le bouton si au moins 4 lignes y tiennent ;
 * - sinon au-dessus de la carte (son bord bas 8 px au-dessus du haut de la carte), si 4 lignes y
 *   tiennent : elle couvre le fil, jamais la carte ;
 * - sinon le côté le plus grand (au moins 3 lignes quand c'est possible ; sinon, défilement).
 * Toujours 12 px du bord de la fenêtre.
 */

/** Hauteur d'une ligne de modèle (`.menu-item` de la liste), en px. */
export const LIST_ROW = 36
/** En-tête de la liste (« Modèle ») et ses marges, en px. */
export const LIST_HEAD = 44
/** Écart entre la liste et ce qu'elle longe (bouton, carte), en px. */
export const LIST_GAP = 8
/** Marge au bord de la fenêtre, en px. */
export const LIST_EDGE = 12

export type CardListSide = 'below' | 'above'

export function cardListPlacement(box: {
  /** Bas du bouton qui ouvre la liste (px depuis le haut de la fenêtre). */
  triggerBottom: number
  /** Haut de la carte (px depuis le haut de la fenêtre). */
  cardTop: number
  /** Hauteur de la fenêtre (px). */
  viewport: number
}): CardListSide {
  const below = box.viewport - box.triggerBottom - LIST_GAP - LIST_EDGE
  const above = box.cardTop - LIST_GAP - LIST_EDGE
  const four = LIST_HEAD + 4 * LIST_ROW
  if (below >= four) return 'below'
  if (above >= four) return 'above'
  return above > below ? 'above' : 'below'
}
