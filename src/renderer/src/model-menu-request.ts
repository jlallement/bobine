/**
 * Demande d'ouvrir le sélecteur de modèle de la saisie (revue UI de la fiche 314) : le bouton
 * d'un avis de modèle ouvre la puce elle-même, ancrée dans la saisie, plutôt qu'une liste à lui.
 * Un compteur : chaque demande le change, la saisie l'écoute.
 */
import { useSyncExternalStore } from 'react'

let requests = 0
const listeners = new Set<() => void>()

/** Ouvre le sélecteur de modèle de la saisie. */
export function requestModelMenu(): void {
  requests += 1
  for (const listener of listeners) listener()
}

/** Écoute les demandes ; rend de quoi arrêter. */
export function onModelMenuRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Nombre de demandes faites : il change à chaque demande. */
export function useModelMenuRequests(): number {
  return useSyncExternalStore(onModelMenuRequest, () => requests)
}
