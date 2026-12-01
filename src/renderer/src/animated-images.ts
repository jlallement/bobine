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

/** Formats d'image qui peuvent être animés. */
const ANIMATED = new Set(['image/gif', 'image/webp', 'image/apng'])
export const mayBeAnimated = (mimeType: string): boolean => ANIMATED.has(mimeType.toLowerCase())

/**
 * Source à montrer en vignette : la première image figée quand le système demande des images
 * animées en pause ; l'original sinon, ou tant que l'image figée n'est pas prête. Le grand format
 * (choix de l'utilisateur) joue l'animation.
 */
export function useStillSource(src: string, mimeType: string): { src: string; still: boolean } {
  const paused = useAnimatedImagesPaused()
  const wanted = paused && mayBeAnimated(mimeType)
  const [still, setStill] = useState<{ for: string; src: string | null } | null>(null)
  useEffect(() => {
    if (!wanted) return
    let live = true
    void firstFrame(src).then((frame) => live && setStill({ for: src, src: frame }))
    return () => {
      live = false
    }
  }, [src, wanted])
  const frame = wanted && still?.for === src ? still.src : null
  return frame ? { src: frame, still: true } : { src, still: false }
}
