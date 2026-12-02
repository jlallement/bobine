import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Largeur sous laquelle l'origine d'une branche ne dit plus rien d'utile dans l'en-tête : au moins
 * « ↳ depuis « /sce… » » (revue UI de la chasse 1.4, v3).
 */
export const ORIGIN_MIN = 120

/**
 * L'origine se montre si elle a, à sa place, sa largeur naturelle ou au moins `min` (coupée avec
 * « … », le titre complet reste dans l'infobulle de « · branche »).
 */
export function originFits(width: number, natural: number, min = ORIGIN_MIN): boolean {
  return width + 0.5 >= Math.min(natural, min)
}

/**
 * Origine d'une branche montrée selon la place réellement disponible dans l'en-tête, mesurée à
 * chaque changement de taille : remise d'abord, mesurée à sa place, cachée si elle n'y tient pas
 * (même avant l'affichage : aucun clignotement).
 */
export function useOriginFit<T extends HTMLElement>(label: string) {
  const ref = useRef<T>(null)
  const [hidden, setHidden] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    const header = el?.parentElement
    if (!el || !header) return
    const measure = () => {
      el.removeAttribute('data-hidden')
      const fits = originFits(el.getBoundingClientRect().width, el.scrollWidth)
      if (!fits) el.setAttribute('data-hidden', '')
      setHidden(!fits)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const resize = new ResizeObserver(measure)
    resize.observe(header)
    return () => resize.disconnect()
  }, [label])
  return { ref, hidden }
}
