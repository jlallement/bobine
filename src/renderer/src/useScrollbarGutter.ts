import { useLayoutEffect } from 'react'
import { setIfChanged } from './useThreadDockInset'

/**
 * Largeur de la barre de défilement du fil, posée sur son volet (`--thread-scrollbar`, fiche 294).
 *
 * Le fil défile dans `.scroll` ; la zone de saisie, les avis du profil et le reste centré sur la
 * colonne sont hors de cette zone. Avec des barres classiques (souris sous macOS, Windows, Linux),
 * la barre prend de la place : le fil se centre sur une largeur plus petite que la saisie, qui se
 * retrouve décalée de la moitié de la barre. Le CSS ne connaît pas la largeur de la barre d'un
 * autre élément : elle est mesurée ici (largeur de la zone moins sa largeur utile, bords nuls), et
 * les colonnes hors de la zone retranchent la même gouttière (`styles.css`). Avec des barres
 * superposées, elle vaut 0. `scrollbar-gutter: stable` la garde constante, que le fil défile ou non.
 */
/**
 * Place laissée au bord droit du fil pour une barre superposée (px) : son pouce, élargi au survol
 * sous macOS, tient dans cette largeur. La zone de saisie flotte sur le bas du fil (fiche 308) et
 * s'arrête avant elle ; le fil garde la même marge, pour rester aligné sur la saisie.
 */
export const OVERLAY_BAR_PX = 16

export function useScrollbarGutter(scroller: { readonly current: HTMLElement | null }) {
  useLayoutEffect(() => {
    const el = scroller.current
    const pane = el?.parentElement
    if (!el || !pane) return
    const apply = () => {
      const gutter = el.offsetWidth - el.clientWidth
      setIfChanged(pane, '--thread-scrollbar', `${gutter}px`)
      // Barres superposées : place laissée au pouce, que la saisie flottante ne couvre pas.
      setIfChanged(pane, '--thread-overlay-bar', `${gutter > 0 ? 0 : OVERLAY_BAR_PX}px`)
    }
    apply()
    // La largeur utile change avec la fenêtre, et avec le style des barres (réglage du système).
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply)
    resize?.observe(el)
    return () => {
      resize?.disconnect()
      pane.style.removeProperty('--thread-scrollbar')
      pane.style.removeProperty('--thread-overlay-bar')
    }
  }, [scroller])
}
