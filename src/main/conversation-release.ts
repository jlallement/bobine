/**
 * Ce qu'une conversation laisse derrière elle quand elle est supprimée, archivée ou évincée
 * (fiche 043) : ses pages du navigateur intégré, ses terminaux, et ce que le simulateur retient
 * d'elle (fiche 346). Sorti de `index.ts` (taille
 * bornée, fiche 089).
 */
import type { ConversationManagerOptions } from './conversations/manager'

interface Releasable {
  terminals: { closeConversation: (id: string) => void }
  browser: { close: (id: string) => void }
  browserTools: { forget: (id: string) => void }
  simulator: { forgetConversation: (id: string) => void }
}

export function conversationRelease({
  terminals,
  browser,
  browserTools,
  simulator
}: Releasable): Pick<ConversationManagerOptions, 'onDeleted' | 'onReleased'> {
  return {
    onDeleted: (id) => {
      terminals.closeConversation(id)
      browser.close(id)
      browserTools.forget(id)
      simulator.forgetConversation(id)
    },
    // Archivée : ses pages et ses terminaux sont fermés. Évincée (agent arrêté pour faire de la
    // place, à l'insu de l'utilisateur) : seulement ses pages ; ses shells, où quelque chose peut
    // tourner, restent (fiche 043).
    onReleased: (id, reason) => {
      browser.close(id)
      browserTools.forget(id)
      if (reason === 'archived') {
        terminals.closeConversation(id)
        simulator.forgetConversation(id)
      }
    }
  }
}
