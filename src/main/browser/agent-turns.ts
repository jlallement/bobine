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

/**
 * Abonné aux évènements des conversations (`ConversationManager.subscribe`).
 *
 * Un tour ne commence que sur un statut « répond » qui **suit** un autre statut (ou le premier
 * relevé) : `agent-host.ts` réémet l'instantané « répond » dans le `finally` de `runTurn`, après
 * `turn-end` et avant que `afterTurn` passe « prêt » (`TurnQuiet.calm`, fiche 194) ; ce « répond »
 * réémis n'ouvre rien (revue du troisième passage : sinon un tour fantôme, qui resterait ouvert si
 * la connexion était coupée à cet instant). Une nouvelle tentative (fiche 142) reste « répond » :
 * même tour ; « Réessayer » ou un renvoi après connexion (« prêt » ou « action requise » puis
 * « répond »), la file d'attente (« prêt » puis « répond ») : un nouveau tour. Agent changé ou
 * relancé : le nouvel `AgentHost` commence toujours par « démarrage » (`start` :
 * `setStatus('starting')`), et ce que l'ancien émet après son remplacement n'est plus transmis
 * (`ConversationManager` : `conversation.host === host`) ; le « démarrage » ferme donc un tour resté
 * ouvert, et le premier « répond » du nouvel hôte en ouvre un.
 */
export function agentTurnsForBrowser(browser: AgentTurnsTarget): {
  event: (payload: { conversationId: string; event: AgentEvent }) => void
  deleted: (conversationId: string) => void
} {
  const last = new Map<string, string>()
  return {
    event: ({ conversationId, event }) => {
      if (event.type === 'status') {
        const status = event.snapshot.status
        const before = last.get(conversationId)
        last.set(conversationId, status)
        if (status === 'busy') {
          if (before !== 'busy') browser.beginAgentTurn(conversationId)
        } else if (browser.agentTurnRunning(conversationId)) {
          void browser.endAgentTurn(conversationId).catch(() => {})
        }
      } else if (event.type === 'turn-end' || event.type === 'turn-error') {
        void browser.endAgentTurn(conversationId).catch(() => {})
      }
    },
    // Conversation supprimée : rien d'elle ne reste ici.
    deleted: (conversationId) => void last.delete(conversationId)
  }
}
