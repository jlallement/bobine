import { useCallback, useRef } from 'react'

/**
 * Suggestions de l'accueil (fiche 311, 14 ; revue UI) : quatre suggestions qui ne tiennent pas sur
 * une ligne passent en deux colonnes (2 × 2) plutôt qu'en 3 + 1. Décidé sur le contenu, pas sur un
 * seuil : en rangée, la dernière est-elle passée à la ligne ? Vaut pour toutes les langues et
 * toutes les tailles de texte. Mesuré à chaque changement de largeur, dans le rappel de
 * l'observateur (avant l'affichage : rien ne clignote). Cinq suggestions (premier lancement)
 * restent en rangée (3 + 2).
 */
export function suggestionGrid(el: HTMLElement): boolean {
  const chips = [...el.children].filter(
    (c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('suggestion')
  )
  if (chips.length !== 4) return false
  delete el.dataset['grid']
  const top = chips[0]?.offsetTop ?? 0
  return chips.some((chip) => chip.offsetTop !== top)
}

/** Pose `data-grid` sur la rangée quand ses quatre suggestions ne tiennent pas sur une ligne. */
export function placeSuggestions(el: HTMLElement): void {
  if (suggestionGrid(el)) el.dataset['grid'] = ''
}

/** Référence à poser sur la rangée des suggestions : la suit en largeur. */
export function useSuggestionGrid(): (el: HTMLElement | null) => void {
  const stop = useRef<(() => void) | null>(null)
  return useCallback((el: HTMLElement | null) => {
    stop.current?.()
    stop.current = null
    if (!el) return
    placeSuggestions(el)
    let width = el.clientWidth
    const sizes =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            if (el.clientWidth === width) return
            width = el.clientWidth
            placeSuggestions(el)
          })
    sizes?.observe(el)
    // Textes changés (langue, suggestion du premier lancement) : la place change sans la largeur.
    const texts =
      typeof MutationObserver === 'undefined'
        ? undefined
        : new MutationObserver(() => placeSuggestions(el))
    texts?.observe(el, { childList: true, characterData: true, subtree: true })
    stop.current = () => {
      sizes?.disconnect()
      texts?.disconnect()
    }
  }, [])
}
