/**
 * Un tour en cours écrit-il dans ce dossier ? (fiche 287) Avant « Committer puis fusionner », le
 * main refuse tant qu'un agent travaille dans le dossier principal du dépôt : sinon le commit part,
 * l'agent écrit encore, et la fusion est refusée juste après (commit partiel, recette Bricole).
 */
import type { AttentionState } from '@shared/attention'
import type { ConversationSummary } from '@shared/agent'
import { childState } from '@shared/children'
import { refusedModel } from '@shared/model-refused'
import { join } from 'node:path'
import { isInside } from '../agent/write-area'
import { WORKTREES_DIR } from './worktrees'

type Listed = Pick<
  ConversationSummary,
  'id' | 'title' | 'workspace' | 'status' | 'turnStopped' | 'branch' | 'archived' | 'modelRefused'
>

/**
 * Son agent travaille (tour en cours) ou attend un accord : son dossier peut encore bouger. Un
 * message refusé (quota épuisé, modèle indisponible) a fini son tour : la carte attend un autre
 * modèle, rien n'écrit (chasse 1.4, F5 : « … écrit encore » à tort).
 */
export function inTurn(conversation: Listed, attention: AttentionState = {}): boolean {
  if (refusedModel(conversation)) return false
  // Recette 1.4 de la 316 : `needs-action`, c'est un blocage (modèle refusé, quota, connexion) ;
  // sans demande d'accord en attente, l'agent ne tourne plus et n'écrit rien dans le dossier.
  const request = attention[conversation.id] === 'request'
  if (conversation.status === 'needs-action' && !request) return false
  const state = childState(conversation, attention[conversation.id])
  return state === 'running' || state === 'waiting'
}

/**
 * Première conversation dont le tour écrit dans `root` (dossier de travail d'un dépôt : le dossier
 * principal, ou le worktree d'une mère elle-même en worktree, fiche 300) : non archivée, son
 * dossier dans `root` mais pas dans un worktree créé dessous (`.worktrees/`, un autre dossier), au
 * travail. Un agent qui démarre (`starting`, session rechargée au redémarrage de l'app) n'écrit
 * rien : ce n'est pas un tour (fiche 289, rc.2 ; fiche 300, e2e `filles-fusion`).
 */
export function turnInFolder<C extends Listed>(
  conversations: readonly C[],
  root: string,
  attention: AttentionState = {}
): C | undefined {
  const nested = join(root, WORKTREES_DIR)
  return conversations.find(
    (c) =>
      !c.archived &&
      !!c.workspace &&
      c.status !== 'starting' &&
      isInside(root, c.workspace) &&
      !isInside(nested, c.workspace) &&
      inTurn(c, attention)
  )
}
