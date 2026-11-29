import { useEffect, useRef, useState } from 'react'
import { SpoolMark } from '../common/SpoolMark'

/** Durée du geste de fin (CSS `spool-settle`), et la marge au-delà de laquelle il est retiré. */
export const SETTLE_MS = 360
const SETTLE_GRACE_MS = 240

/** L'utilisateur a demandé de réduire les animations (macOS, Windows, GNOME). */
export const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Fin d'un tour vue dans cette conversation (fiche 306) : l'agent travaillait au rendu d'avant et
 * il est de nouveau prêt. Un numéro qui change à chaque fin (le geste repart), `null` sinon. Rien
 * en changeant de conversation (ce n'est pas une fin de tour), ni pour une erreur, un agent arrêté
 * ou une action demandée (pas une fin calme), ni avec « Réduire les animations ».
 */
export function useTurnSettle(conversationId: string | null | undefined, status?: string) {
  const busy = status === 'busy'
  const previous = useRef({ conversationId, busy })
  const [settle, setSettle] = useState<number | null>(null)
  useEffect(() => {
    const before = previous.current
    previous.current = { conversationId, busy }
    if (before.conversationId !== conversationId || status !== 'ready') {
      setSettle(null)
      return
    }
    if (before.busy && !reducedMotion()) setSettle((n) => (n ?? 0) + 1)
  }, [conversationId, busy, status])
  return { settle, done: () => setSettle(null) }
}

/**
 * La bobine qui se pose à la fin d'un tour (fiche 306) : à la place de l'indicateur, dans le flux
 * (mêmes marges : rien ne dépasse du bas du fil, qui reste « en bas »), décorative
 * (`aria-hidden`), retirée à la fin de son animation — ou peu après, si l'animation ne se joue pas
 * (fenêtre cachée).
 */
export function SpoolSettle({ onDone }: { onDone: () => void }) {
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    const timer = setTimeout(() => done.current(), SETTLE_MS + SETTLE_GRACE_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div
      className="working-settle"
      aria-hidden
      data-testid="working-settle"
      onAnimationEnd={(event) => {
        if (event.animationName === 'spool-settle') done.current()
      }}
    >
      <SpoolMark size={16} motion="settle" className="working-icon" />
    </div>
  )
}
