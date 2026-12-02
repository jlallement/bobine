import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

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

/**
 * Hauteur à donner à une liste qui ne tient pas (revue v5 de la fiche 323) : une demi-ligne
 * dépasse sous le dernier modèle entier, pour qu'on devine la suite. `natural` est la hauteur que
 * la liste aurait sans coupe ; `rows` les lignes (haut et hauteur, dans le contenu de la liste).
 * `undefined` : tout tient, ou rien à couper.
 */
export function halfRowCut(box: {
  natural: number
  scrollHeight: number
  rows: { top: number; height: number }[]
}): number | undefined {
  if (box.scrollHeight <= box.natural + 1) return undefined
  const next = box.rows.findIndex((r) => r.top + r.height > box.natural + 0.5)
  if (next < 0) return undefined
  const half = (r: { top: number; height: number }) => r.top + r.height / 2
  const row = box.rows[next]
  if (row && half(row) <= box.natural) return half(row)
  const last = box.rows[next - 1]
  return last ? half(last) : undefined
}

/**
 * Coupe `box` à mi-ligne s'il ne tient pas : mesurée sans coupe, puis coupée. `fixedMenu` : le
 * menu à hauteur fixe (recherche) suit la coupe. Vrai si une coupe a été posée.
 */
function applyHalfRowCut(box: HTMLElement, fixedMenu: boolean): boolean {
  box.style.maxHeight = ''
  const menu = fixedMenu ? box.closest<HTMLElement>('.model-menu') : null
  if (menu) menu.style.height = ''
  const natural = box.clientHeight
  const rows = [...box.querySelectorAll<HTMLElement>('[role=option]')].map((o) => ({
    top: o.offsetTop,
    height: o.offsetHeight
  }))
  const at = halfRowCut({ natural, scrollHeight: box.scrollHeight, rows })
  if (at === undefined) return false
  box.style.maxHeight = `${at}px`
  if (menu) menu.style.height = `${menu.offsetHeight - (natural - at)}px`
  return true
}

/**
 * Coupe la liste à mi-ligne quand elle ne tient pas (un seul réglage pour tout `ModelPopover`),
 * de nouveau quand la place change. `fixedMenu` : menu à hauteur fixe (recherche) : coupé une
 * fois à l'ouverture, pour que la frappe ne le fasse pas changer de taille.
 */
export function useHalfRowCut(list: RefObject<HTMLElement | null>, fixedMenu: boolean): void {
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    let done = false
    const cut = () => {
      if (fixedMenu && done) return
      done = applyHalfRowCut(box, fixedMenu)
    }
    cut()
    if (typeof ResizeObserver === 'undefined') return
    // La place donnée au menu change : on recoupe. Recouper à l'identique ne change plus la
    // taille, l'observateur s'arrête là.
    const observer = new ResizeObserver(cut)
    observer.observe(box.parentElement ?? box)
    window.addEventListener('resize', cut)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', cut)
    }
  }, [list, fixedMenu])
}
