import { useEffect, type RefObject } from 'react'

/** Attribut posé sur le volet : `on` quand la zone de la page affichée peut défiler (fondus). */
export const TOP_FADE_ATTR = 'data-page-fades'

/**
 * Fondu sous la barre de titre (fiches 049, 270, 310) : une animation liée au défilement de la zone
 * de la page affichée (`.main > .page-scroll`, ligne de temps `--thread`). Chromium garde l'état
 * d'une telle animation quand sa ligne de temps devient inactive (zone qui ne défile pas : Tâches
 * planifiées courte, conversation courte) ou change de source (discussion → Mon activité, une image
 * avec l'ancien état) : le fondu restait plein, au repos, sur la page suivante (rc.2, e2e
 * `degrade-haut`).
 *
 * Le volet dit donc si les fondus ont lieu d'être (`data-page-fades="on"`) : seulement quand une
 * zone de page existe et peut défiler. Sinon, pas d'animation (CSS), donc pas de fondu (celui du
 * haut, et celui du bas du fil, sur la même ligne de temps). Quand la zone change
 * (autre page), l'animation est retirée puis recréée dans la même tâche, style relu entre les deux :
 * elle repart de zéro sur la nouvelle zone, sans l'état de l'ancienne.
 */
export function useTopFade(main: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const pane = main.current
    if (!pane) return
    let current: Element | null = null
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => update())
    const header = () => pane.querySelector(':scope > .main-header')
    const set = (on: boolean) => {
      const value = on ? 'on' : 'off'
      if (pane.getAttribute(TOP_FADE_ATTR) !== value) pane.setAttribute(TOP_FADE_ATTR, value)
    }
    function update() {
      const scroller = pane?.querySelector<HTMLElement>(':scope > .page-scroll') ?? null
      if (scroller !== current) {
        // Autre page : l'animation est retirée (style relu), puis recréée si la zone défile.
        set(false)
        const h = header()
        if (h) void getComputedStyle(h, '::after').animationName
        resize?.disconnect()
        current = scroller
        if (scroller) {
          resize?.observe(scroller)
          if (scroller.firstElementChild) resize?.observe(scroller.firstElementChild)
        }
      }
      set(!!scroller && scroller.scrollHeight > scroller.clientHeight + 1)
    }
    update()
    // Page remplacée dans le volet (fil, Mon activité, Tâches planifiées, accueil).
    const pages =
      typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => update())
    pages?.observe(pane, { childList: true })
    return () => {
      pages?.disconnect()
      resize?.disconnect()
      pane.removeAttribute(TOP_FADE_ATTR)
    }
  }, [main])
}
