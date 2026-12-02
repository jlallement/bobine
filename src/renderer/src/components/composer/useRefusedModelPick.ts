import type { AgentBlocker, ControlValue, SessionControl, SetControlOptions } from '@shared/agent'

/**
 * Modèle refusé au message (quota épuisé, modèle indisponible : fiches 259, 267) : les puces de
 * modèle restent utilisables (chasse 1.4, F5). Choisir un autre modèle n'est pas un accord pour
 * renvoyer le message (revue UI 323) : le choix part en `choiceOnly`, et le main ne renvoie
 * d'office que pour un modèle indisponible sans outil passé ; sinon la carte reste, avec
 * « Réessayer » (et sa question « les relancer ? » si des outils avaient tourné).
 */
export function useRefusedModelPick(
  blocker: AgentBlocker | undefined,
  modelControl: SessionControl | undefined,
  onSetControl: (id: string, value: ControlValue, options?: SetControlOptions) => void
): {
  /** La carte est celle d'un modèle refusé au message : la puce peut en choisir un autre. */
  refused: boolean
  /** Choix fait par une puce. */
  pick: (id: string, value: ControlValue) => void
} {
  const refused =
    blocker?.kind === 'auth' && blocker.atTurn === true && !!blocker.model && !!modelControl
  const pick = (id: string, value: ControlValue) => {
    if (refused && id === modelControl?.id) onSetControl(id, value, { choiceOnly: true })
    else onSetControl(id, value)
  }
  return { refused, pick }
}
