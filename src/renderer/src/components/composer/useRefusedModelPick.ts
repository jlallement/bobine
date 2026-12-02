import { useState } from 'react'
import type { AgentBlocker, ControlValue, SessionControl } from '@shared/agent'

/**
 * Modèle refusé au message (quota épuisé, modèle indisponible : fiches 259, 267) : la puce de
 * modèle de la saisie reste utilisable (chasse 1.4, F5), comme « Choisir un autre modèle » de la
 * carte, et le choix renvoie le message. Des outils avaient déjà tourné pour lui : le choix attend
 * « Relancer », une seule question, posée en pied de carte (`pending`), d'où qu'il vienne.
 */
export function useRefusedModelPick(
  blocker: AgentBlocker | undefined,
  modelControl: SessionControl | undefined,
  onSetControl: (id: string, value: ControlValue) => void
): {
  /** La carte est celle d'un modèle refusé au message : la puce peut en choisir un autre. */
  refused: boolean
  pending: string | undefined
  setPending: (value: string | undefined) => void
  /** Choix fait par la puce. */
  pick: (id: string, value: ControlValue) => void
} {
  // Le choix en attente vaut pour cette carte seulement : une autre carte repart sans question.
  const [state, setState] = useState<{ for: AgentBlocker | undefined; value?: string }>({
    for: blocker
  })
  const pending = state.for === blocker ? state.value : undefined
  const setPending = (value: string | undefined) =>
    setState(value === undefined ? { for: blocker } : { for: blocker, value })
  const refused =
    blocker?.kind === 'auth' && blocker.atTurn === true && !!blocker.model && !!modelControl
  const pick = (id: string, value: ControlValue) => {
    const ask =
      refused &&
      blocker?.kind === 'auth' &&
      blocker.toolsRan === true &&
      id === modelControl?.id &&
      typeof value === 'string'
    if (ask) setPending(value)
    else onSetControl(id, value)
  }
  return { refused, pending, setPending, pick }
}
