/**
 * Focus des cartes qui attendent l'utilisateur (fiche 304) : plan à valider, questions de l'agent,
 * travaux proposés, demande d'autorisation.
 *
 * Une carte qui arrive ne prend plus le focus à quelqu'un : seulement s'il est libre (sur la page)
 * ou déjà dans la carte. Avant, elle le prenait d'office, même pendant qu'on écrivait dans la
 * saisie : l'Entrée ou le chiffre suivant répondait à la carte (plan accepté, travaux lancés) à la
 * place de l'utilisateur. Pour y aller au clavier : un clic, ou Maj+Tab depuis la saisie
 * (`focusAwaitingCard`).
 */

/** Attribut posé par une carte tant qu'elle attend une réponse. */
export const AWAITING_ATTR = 'data-awaiting'

/** Le focus est-il libre pour `card` : sur la page, ou déjà dans la carte ? */
export function focusIsFree(card: HTMLElement | null): boolean {
  if (!card) return false
  const doc = card.ownerDocument
  const active = doc.activeElement
  return !active || active === doc.body || active === doc.documentElement || card.contains(active)
}

/** Donne le focus à `card` s'il est libre (voir `focusIsFree`) ; dit s'il l'a pris. */
export function takeFreeFocus(card: HTMLElement | null): boolean {
  if (!card || !focusIsFree(card)) return false
  card.focus({ preventScroll: true })
  return true
}

/** Élément qui défile avec le fil, à côté de la saisie `from` (même vue : fil principal ou côte à côte). */
function threadNear(from: HTMLElement): HTMLElement | null {
  for (let el = from.parentElement; el; el = el.parentElement) {
    const scroll = el.querySelector<HTMLElement>(':scope > .scroll')
    if (scroll) return scroll
  }
  return null
}

/**
 * Où va le focus pour répondre à la dernière carte du fil qui attend (la carte si elle se
 * focalise, sinon son premier bouton de réponse, à défaut son premier bouton) ; `null` : aucune.
 */
export function awaitingCardTarget(from: HTMLElement): HTMLElement | null {
  const cards = threadNear(from)?.querySelectorAll<HTMLElement>(`[${AWAITING_ATTR}]`)
  const card = cards?.[cards.length - 1]
  if (!card) return null
  return card.hasAttribute('tabindex')
    ? card
    : (card.querySelector<HTMLElement>('.pc-actions button:not([disabled])') ??
        card.querySelector<HTMLElement>('button:not([disabled])'))
}

/** Maj+Tab depuis la saisie : le focus à la carte qui attend (`awaitingCardTarget`). */
export function focusAwaitingCard(from: HTMLElement): boolean {
  const target = awaitingCardTarget(from)
  if (!target) return false
  target.scrollIntoView?.({ block: 'nearest' })
  target.focus({ preventScroll: true })
  return true
}
