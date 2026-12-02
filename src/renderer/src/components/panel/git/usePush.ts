import { useCallback, useEffect, useRef, useState } from 'react'
import { pushAction, type PushState } from '@shared/git-push'
import { ipcErrorText } from '../../../ipc-errors'
import type { PushStep } from './PushRow'

export const IDLE: PushStep = { status: 'idle' }

/**
 * « Pousser » et « Publier » de la vue Git (fiche 312, ADR-0081) : l'état de la branche, relu avec
 * une génération (une réponse plus ancienne n'écrase jamais une plus récente, revue B, 11), et le
 * dernier geste. `key` : ce qui, en changeant, fait relire (liste, branche, début ou fin de tour,
 * « Actualiser »), pas chaque relecture de la liste pendant un tour ; le retour sur la fenêtre aussi.
 */
export function usePush(conversationId: string, enabled: boolean, key: string) {
  const [pushState, setPushState] = useState<PushState | null>(null)
  const [step, setStep] = useState<PushStep>(IDLE)
  const reads = useRef(0)
  const readPush = useCallback(() => {
    if (!enabled) return
    const mine = ++reads.current
    const keep = (next: PushState | null) => {
      if (reads.current !== mine) return
      setPushState(next)
      // Un commit arrivé d'ailleurs après un succès : « Pousser » revient (revue B, 5).
      setStep((now) => (now.status === 'done' && pushAction(next).kind !== 'none' ? IDLE : now))
    }
    window.api.changes
      .pushState?.(conversationId)
      .then(keep)
      .catch(() => keep(null))
  }, [conversationId, enabled])
  useEffect(() => readPush(), [readPush, key])
  // Retour sur la fenêtre : la configuration a pu changer au terminal (septième revue, C5).
  useEffect(() => {
    window.addEventListener('focus', readPush)
    return () => window.removeEventListener('focus', readPush)
  }, [readPush])

  /** Pousse (ou publie) ; `onPushed` après un succès. Ne lève jamais. */
  const push = async (publish: boolean, confirmed: boolean, onPushed: () => void) => {
    const action = pushAction(pushState)
    const upstream =
      action.kind === 'push'
        ? action.upstream
        : action.kind === 'publish'
          ? `${action.remote}/${action.branch}`
          : ''
    setStep({ status: 'busy', upstream })
    try {
      const outcome =
        publish && action.kind === 'publish'
          ? await window.api.changes.publish(conversationId, {
              remote: action.remote,
              branch: action.branch,
              confirmed
            })
          : await window.api.changes.push(conversationId)
      if (outcome.ok) {
        setStep({ status: 'done', outcome })
        onPushed()
      } else setStep({ status: 'refused', outcome, publish })
    } catch (e: unknown) {
      setStep({ status: 'error', message: ipcErrorText(e) })
    } finally {
      readPush()
    }
  }
  return { pushState, step, setStep, readPush, push }
}
