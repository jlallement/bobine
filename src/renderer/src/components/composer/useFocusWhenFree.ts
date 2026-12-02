import { useEffect, type RefObject } from 'react'

/**
 * Focus initial de l'accueil (revue de la fiche 321) : la saisie a `autoFocus`, mais elle est
 * grisée tant que l'agent démarre (`disabled`), et le focus restait alors sur la page (`BODY`).
 * Dès qu'elle est libre, elle prend le focus s'il n'est nulle part ; jamais s'il est ailleurs
 * (une carte, un menu, un dialogue).
 */
export function useFocusWhenFree(
  textarea: RefObject<HTMLTextAreaElement | null>,
  wanted: boolean
): void {
  useEffect(() => {
    if (!wanted) return
    const active = document.activeElement
    if (active && active !== document.body) return
    textarea.current?.focus({ preventScroll: true })
  }, [textarea, wanted])
}
