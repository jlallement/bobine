import { useLayoutEffect, type RefObject } from 'react'

/**
 * Décalage et complément qui posent une boîte sur des pixels de l'écran (revue UI de la fiche
 * 311) : son haut arrondi au pixel d'écran le plus proche, sa hauteur complétée jusqu'au pixel
 * d'écran suivant. Calculés sur la place sans correction (`top - dy`, `height - pad`) : appliqués
 * de nouveau, ils ne bougent plus (pas d'oscillation).
 */
export function pixelSnap(
  box: { top: number; height: number },
  current: { dy: number; pad: number },
  dpr: number
): { dy: number; pad: number } {
  const unit = 1 / (dpr > 0 ? dpr : 1)
  const top = box.top - current.dy
  const height = box.height - current.pad
  const round = (value: number) => Math.round(value * 1000) / 1000
  const dy = round(Math.round(top / unit) * unit - top)
  const pad = round(Math.ceil(height / unit - 1e-6) * unit - height)
  return { dy: Object.is(dy, -0) ? 0 : dy, pad }
}

/**
 * Pose la zone de saisie sur des pixels entiers de l'écran : centrée dans l'accueil ou posée en bas
 * du fil, son haut et sa hauteur tombaient sur des fractions (319,61 ; 88,5), et son liseré à
 * l'accent bavait sur un écran ×1. `--snap-y` la décale (propriété `translate`, sans rien changer
 * à la mise en page), `--snap-pad` complète sa marge du bas. Recalculé quand la zone, la page ou
 * la fenêtre change de taille, et quand l'écran change de densité.
 */
export function usePixelSnap(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let current = { dy: 0, pad: 0 }
    let frame = 0
    const place = () => {
      frame = 0
      if (!el.isConnected) return
      const box = el.getBoundingClientRect()
      if (box.height === 0) return
      const next = pixelSnap(box, current, window.devicePixelRatio || 1)
      if (next.dy === current.dy && next.pad === current.pad) return
      current = next
      el.style.setProperty('--snap-y', `${next.dy}px`)
      el.style.setProperty('--snap-pad', `${next.pad}px`)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place)
    }
    place()
    const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedule)
    // La place de la zone dépend de la page autour d'elle (accueil centré, saisie posée en bas).
    for (let node: HTMLElement | null = el; node; node = node.parentElement) sizes?.observe(node)
    window.addEventListener('resize', schedule)
    // Fenêtre passée sur un écran d'une autre densité, même taille en points (seconde revue UI) :
    // ni `resize` ni l'observateur ne le voient. La requête suit la densité du moment ; elle est
    // réarmée sur la nouvelle à chaque changement.
    let density: MediaQueryList | undefined
    const watchDensity = () => {
      density?.removeEventListener('change', onDensity)
      density = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
      density?.addEventListener('change', onDensity)
    }
    function onDensity() {
      watchDensity()
      schedule()
    }
    watchDensity()
    return () => {
      sizes?.disconnect()
      window.removeEventListener('resize', schedule)
      density?.removeEventListener('change', onDensity)
      cancelAnimationFrame(frame)
    }
  }, [ref])
}
