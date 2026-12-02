import { useSyncExternalStore } from 'react'
import type { AgentBlocker, ControlValue, SessionControl } from '@shared/agent'

/**
 * Modèle choisi qui attend « Relancer », par conversation : partagé par la puce de la saisie, celle
 * de l'onglet Session et la carte, pour qu'une seule question soit posée, au pied de la carte. Il
 * ne vaut que pour la carte où il a été choisi (`card` : la carte, telle quelle).
 */
const pendings = new Map<string, { card: string; value: string }>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function setPendingOf(conversation: string, card: string, value: string | undefined): void {
  if (value === undefined) pendings.delete(conversation)
  else pendings.set(conversation, { card, value })
  for (const listener of listeners) listener()
}

/** Le modèle en attente de « Relancer » pour cette conversation (essais). */
export function pendingRefusedModel(conversation: string): string | undefined {
  return pendings.get(conversation)?.value
}

/**
 * Modèle refusé au message (quota épuisé, modèle indisponible : fiches 259, 267) : les puces de
 * modèle restent utilisables (chasse 1.4, F5), comme « Choisir un autre modèle » de la carte, et
 * le choix renvoie le message. Des outils avaient déjà tourné pour lui : le choix attend
 * « Relancer », une seule question, posée en pied de carte (`pending`), d'où qu'il vienne.
 */
export function useRefusedModelPick(
  blocker: AgentBlocker | undefined,
  modelControl: SessionControl | undefined,
  onSetControl: (id: string, value: ControlValue) => void,
  conversation = ''
): {
  /** La carte est celle d'un modèle refusé au message : la puce peut en choisir un autre. */
  refused: boolean
  pending: string | undefined
  setPending: (value: string | undefined) => void
  /** Choix fait par une puce. */
  pick: (id: string, value: ControlValue) => void
} {
  const card = blocker ? JSON.stringify(blocker) : ''
  const stored = useSyncExternalStore(subscribe, () => pendings.get(conversation))
  const pending = stored && stored.card === card ? stored.value : undefined
  const setPending = (value: string | undefined) => setPendingOf(conversation, card, value)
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
