import { useCallback, useLayoutEffect, useRef } from 'react'

/**
 * Zone de saisie qui grandit avec le texte (jusqu'au maximum du CSS), et curseur posé à l'endroit
 * voulu une fois le nouveau texte affiché (sorti de `Composer`, fiche 089). Rend la référence de la
 * zone et de quoi demander une position de curseur pour le prochain texte.
 *
 * La hauteur est celle du CSS seul (`field-sizing: content`, `.composer textarea`) : elle suit le
 * texte, l'invite (zone vide), la largeur (fiche 167) et la taille du texte (fiche 294) sans aucun
 * calcul ici. Avant, `height: auto` puis la lecture de `scrollHeight` changeaient la taille de la
 * zone de saisie au milieu du rendu, donc celle du fil : toute la mise en page du fil était refaite,
 * plusieurs fois par fin de tour (400 à 500 ms d'un seul tenant sur un fil de 5 000 éléments, e2e
 * `perf`, chasse 1.4). La zone ne doit plus jamais forcer la mise en page du fil (essai de la règle).
 */
export function useTextareaLayout(text: string) {
  const textarea = useRef<HTMLTextAreaElement>(null)
  const pendingCaret = useRef<number | null>(null)
  // Message repris de l'historique (fiche 227) : le champ remonte en haut (↑) ou descend (↓).
  const pendingScroll = useRef<'top' | 'bottom' | null>(null)
  useLayoutEffect(() => {
    const el = textarea.current
    if (!el) return
    if (pendingCaret.current !== null) {
      el.setSelectionRange(pendingCaret.current, pendingCaret.current)
      pendingCaret.current = null
    }
    if (pendingScroll.current) {
      el.scrollTop = pendingScroll.current === 'top' ? 0 : el.scrollHeight
      pendingScroll.current = null
    }
  }, [text])
  const placeCaret = useCallback((caret: number, scroll?: 'top' | 'bottom') => {
    pendingCaret.current = caret
    pendingScroll.current = scroll ?? null
  }, [])
  return { textarea, placeCaret }
}
