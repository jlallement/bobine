/**
 * Issue de la dernière action de la barre du worktree (fiche 189, verdict UX et relecture) : **une
 * seule** valeur, erreur ou note, remplacée par chaque action et effacée par « Actualiser ».
 * Elle appartient au worktree où l'action est partie (`identity` : conversation, dossier,
 * branche) : une réponse arrivée après un changement de worktree n'est jamais affichée.
 */
import type { WorktreeCycleView } from '@shared/worktree-cycle'

export type Outcome<N> = { kind: 'error'; text: string } | { kind: 'note'; note: N }

export interface StoredOutcome<N> {
  identity: string
  /** Compteur de « Actualiser » quand l'issue a été posée : un clic ensuite l'efface. */
  reset: number
  value: Outcome<N>
}

/** Le worktree d'une conversation : ce à quoi une issue appartient. */
export function identityKey(
  conversationId: string,
  info: Pick<WorktreeCycleView, 'path' | 'branch'>
): string {
  return JSON.stringify([conversationId, info.path, info.branch])
}

/** L'issue à afficher pour ce worktree, ou rien. */
export function shownOutcome<N>(
  stored: StoredOutcome<N> | null,
  identity: string,
  reset: number
): Outcome<N> | null {
  if (!stored || stored.identity !== identity || stored.reset !== reset) return null
  return stored.value
}
