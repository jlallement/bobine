/**
 * Tours de l'agent pour le navigateur intégré (fiches 129, 295) : un tour tourne tant que l'agent
 * de la conversation « répond » (statut `busy`) ; à sa fin (terminé, en erreur, annulé, ou statut
 * qui quitte « répond » sans fin de tour : connexion perdue, connexion à refaire), ce que l'agent a
 * essayé (`browser_resize`) s'efface, le réglage de l'utilisateur revient, et un appel d'outil
 * arrivé en retard est refusé.
 *
 * Une conversation a un seul agent, donc un seul tour à la fois : ses sous-agents (ceux qu'il lance
 * dans le flux de ses outils) travaillent dans ce tour ; une conversation fille (travaux, tour de
 * table) a son propre identifiant, son propre navigateur et ses propres tours.
 */
import type { AgentEvent } from '@shared/agent'

export interface AgentTurnsTarget {
  beginAgentTurn(conversationId: string): void
  agentTurnRunning(conversationId: string): boolean
  endAgentTurn(conversationId: string): Promise<void>
}

/** Abonné aux évènements des conversations (`ConversationManager.subscribe`). */
export function agentTurnsForBrowser(browser: AgentTurnsTarget): {
  event: (payload: { conversationId: string; event: AgentEvent }) => void
} {
  return {
    event: ({ conversationId, event }) => {
      if (event.type === 'status') {
        if (event.snapshot.status === 'busy') browser.beginAgentTurn(conversationId)
        else if (browser.agentTurnRunning(conversationId)) {
          void browser.endAgentTurn(conversationId).catch(() => {})
        }
      } else if (event.type === 'turn-end' || event.type === 'turn-error') {
        void browser.endAgentTurn(conversationId).catch(() => {})
      }
    }
  }
}
