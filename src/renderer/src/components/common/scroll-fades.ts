import { useEffect, useState, type RefObject } from 'react'

/**
 * Fondus d'une liste qui défile (spec v5 de la fiche 323, point 9) : en haut seulement une fois
 * défilée, en bas seulement s'il reste des lignes (1 px de tolérance, arrondis de Chromium).
 */
export function scrollFades(box: {
  scrollTop: number
  clientHeight: number
  scrollHeight: number
}): { top: boolean; bottom: boolean } {
  return {
    top: box.scrollTop > 1,
    bottom: box.scrollTop + box.clientHeight < box.scrollHeight - 1
  }
}

/** Les fondus de `list`, tenus à jour au défilement et quand la liste change de taille. */
export function useScrollFades(list: RefObject<HTMLElement | null>): {
  fades: { top: boolean; bottom: boolean }
  onScroll: () => void
} {
  const [fades, setFades] = useState({ top: false, bottom: false })
  const measure = (box: HTMLElement) => {
    const next = scrollFades(box)
    setFades((was) => (was.top === next.top && was.bottom === next.bottom ? was : next))
  }
  const onScroll = () => {
    if (list.current) measure(list.current)
  }
  useEffect(() => {
    const box = list.current
    if (!box || typeof ResizeObserver === 'undefined') return
    // Le premier rappel de l'observateur mesure aussi la liste à l'ouverture.
    const observer = new ResizeObserver(() => measure(box))
    observer.observe(box)
    return () => observer.disconnect()
  }, [list])
  return { fades, onScroll }
}
