import { useEffect, useState } from 'react'
import { firstFrame } from './first-frame'

/**
 * Images animées en pause (fiche 321, Ac4) : réglage « Lire automatiquement les images animées »
 * de macOS, lu par le main et suivi en direct. Faux tant qu'il n'est pas lu, et quand le preload
 * ne le donne pas (essais de composants, fenêtres qui ne l'exposent pas).
 */
export function useAnimatedImagesPaused(): boolean {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    const app = (window.api as Partial<Window['api']> | undefined)?.app
    if (!app?.animatedImagesPaused) return
    let live = true
    void app
      .animatedImagesPaused()
      .then((value) => live && setPaused(value))
      .catch(() => {})
    const off = app.onAnimatedImages?.((value) => setPaused(value))
    return () => {
      live = false
      off?.()
    }
  }, [])
  return paused
}

/** Formats d'image qui peuvent être animés, par type ou par extension du nom de fichier. */
const ANIMATED = new Set(['image/gif', 'image/webp', 'image/apng'])
const ANIMATED_NAME = /\.(gif|webp|apng)$/i
export const mayBeAnimated = (mimeTypeOrName: string): boolean =>
  ANIMATED.has(mimeTypeOrName.toLowerCase()) || ANIMATED_NAME.test(mimeTypeOrName)

/**
 * Source à montrer : la première image figée quand le système demande des images animées en
 * pause, l'original sinon, ou quand `play` (l'utilisateur a choisi de la voir jouer). Tant que
 * l'image figée se prépare, `pending` : la place est gardée, rien ne joue à l'écran (`opacity: 0` ;
 * l'image reste dans l'arbre d'accessibilité, avec son nom).
 * Image qui ne se fige pas (décodage, canevas refusé) : l'original.
 */
export function useStillSource(
  src: string,
  mimeTypeOrName: string,
  play = false
): { src: string; still: boolean; pending: boolean } {
  const paused = useAnimatedImagesPaused()
  const wanted = paused && !play && mayBeAnimated(mimeTypeOrName)
  const [still, setStill] = useState<{ for: string; src: string | null } | null>(null)
  useEffect(() => {
    if (!wanted) return
    let live = true
    void firstFrame(src).then((frame) => live && setStill({ for: src, src: frame }))
    return () => {
      live = false
    }
  }, [src, wanted])
  if (!wanted) return { src, still: false, pending: false }
  if (still?.for !== src) return { src, still: false, pending: true }
  return still.src
    ? { src: still.src, still: true, pending: false }
    : { src, still: false, pending: false }
}

/** Style d'une image dont la version figée se prépare : sa place, sans rien montrer qui joue. */
export const pendingStyle = (pending: boolean) => (pending ? ({ opacity: 0 } as const) : undefined)
