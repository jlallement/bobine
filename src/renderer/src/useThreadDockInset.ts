import { useLayoutEffect, type RefObject } from 'react'

/** Variable CSS posée sur le volet de la conversation : hauteur de la zone de saisie (px). */
export const DOCK_HEIGHT_VAR = '--thread-dock-height'

/**
 * Hauteur de la zone de saisie, posée sur le volet (`--thread-dock-height`, chasse 1.3).
 *
 * La zone de saisie flotte au-dessus du bas du fil, comme dans Claude Desktop : le fil défile
 * dessous, et sa barre de défilement descend jusqu'en bas de la fenêtre. La fin du fil doit rester
 * entièrement atteignable au-dessus d'elle : la colonne du fil réserve en bas cette hauteur
 * (`styles.css`), et ce qui amène un élément à l'écran la compte (`scroll-padding-bottom`). Elle
 * change avec la saisie (plusieurs lignes, pièces jointes, plan épinglé, carte d'aparté, repère des
 * travaux) : mesurée à chaque changement de taille, avant l'image (le suivi du bas du fil, qui
 * observe la colonne, rattrape le bas s'il y était).
 */
export function useThreadDockInset(
  dock: RefObject<HTMLElement | null>,
  scroller: { readonly current: HTMLElement | null }
) {
  useLayoutEffect(() => {
    const el = dock.current
    const pane = scroller.current?.parentElement
    if (!el || !pane) return
    // Écrite seulement si elle change (fiche 347) : la variable est héritée par tout le fil, et
    // chaque écriture du style en ligne du volet en faisait recalculer le style (≈ 140 ms sur un fil
    // de 5 000 éléments), même à valeur égale.
    const apply = () => setIfChanged(pane, DOCK_HEIGHT_VAR, `${el.offsetHeight}px`)
    apply()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply)
    resize?.observe(el)
    return () => {
      resize?.disconnect()
      pane.style.removeProperty(DOCK_HEIGHT_VAR)
    }
  }, [dock, scroller])
}

/** Pose une variable CSS sur `el` seulement si sa valeur change (fiche 347). */
export function setIfChanged(el: HTMLElement, name: string, value: string): void {
  if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value)
}

/**
 * Hauteur du bas du fil cachée par la zone de saisie (px, 0 sans elle) : ce qui est dessous n'est
 * pas « à l'écran ». Lue sur le volet du fil, où `useThreadDockInset` la pose (style en ligne).
 */
export function threadBottomInset(scroller: Element | null): number {
  const pane = scroller?.parentElement
  if (!pane) return 0
  const value = Number.parseFloat(
    (pane as HTMLElement).style?.getPropertyValue(DOCK_HEIGHT_VAR) ?? ''
  )
  return Number.isFinite(value) && value > 0 ? value : 0
}
