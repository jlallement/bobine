/**
 * Demande d'ouvrir le sélecteur de modèle de la saisie (revue UI de la fiche 314) : le bouton
 * d'un avis de modèle ouvre la puce elle-même, ancrée dans la saisie, plutôt qu'une liste à lui.
 * Un compteur : chaque demande le change, la saisie l'écoute.
 */
import { useSyncExternalStore } from 'react'

let requests = 0
let origin: HTMLElement | null = null
const listeners = new Set<() => void>()

/**
 * Ouvre le sélecteur de modèle de la saisie ; `from` : l'élément qui le demande (bouton d'un avis),
 * où le focus revient si la liste est fermée sans choix (revue UI v3).
 */
export function requestModelMenu(from?: HTMLElement | null): void {
  requests += 1
  origin = from ?? null
  for (const listener of listeners) listener()
}

/** L'élément qui a demandé la dernière ouverture, s'il est encore là. */
export function modelMenuOrigin(): HTMLElement | null {
  return origin?.isConnected ? origin : null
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
