import { useCallback, useEffect, useRef, useState } from 'react'

/** Durée du retour « Copié » (fiches 185, 306) : la même partout. */
export const COPY_FEEDBACK_MS = 1500

export type CopyState = 'idle' | 'done' | 'failed'

/**
 * Retour d'une copie (fiche 306) : `done` (coche) ou `failed` pendant `COPY_FEEDBACK_MS`, puis
 * `idle`. Chaque copie réarme le délai, même si le retour est encore là ; une copie partie avant
 * le démontage ne touche plus à rien après lui.
 */
export function useCopyFeedback(ms: number = COPY_FEEDBACK_MS) {
  const [feedback, setFeedback] = useState<{ state: CopyState; at: number }>({
    state: 'idle',
    at: 0
  })
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (feedback.state === 'idle') return
    const timer = setTimeout(() => setFeedback({ state: 'idle', at: 0 }), ms)
    return () => clearTimeout(timer)
  }, [feedback, ms])
  /** Copie ; la promesse dit si elle a réussi (fiche 307 : qui en dit plus, comme Office). */
  const copy = useCallback((text: string): Promise<boolean> => {
    let written: Promise<void>
    try {
      written = navigator.clipboard.writeText(text)
    } catch (error: unknown) {
      // Presse-papiers absent (page sans permission) : un échec dit, pas une exception.
      written = Promise.reject(error)
    }
    return written.then(
      () => {
        if (mounted.current) setFeedback({ state: 'done', at: Date.now() })
        return true
      },
      () => {
        if (mounted.current) setFeedback({ state: 'failed', at: Date.now() })
        return false
      }
    )
  }, [])
  return { state: feedback.state, copy }
}
