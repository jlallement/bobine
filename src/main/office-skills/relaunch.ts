/**
 * Le réglage des skills Office et l'état réel des discussions se rejoignent (fiche 296) : un agent
 * de discussion vivant, au repos (prêt, aucun message en préparation), dont le dernier lancement a
 * suivi l'autre valeur du réglage est relancé (« Relancer », même session) — pour que son prochain
 * message ait, ou n'ait plus, les skills. Relevé R3b (OpenCode 2.3.0, 2026-11-28) : des skills
 * posés après le lancement de l'agent ne sont pas chargés ; la pose se fait donc avant chaque
 * lancement.
 *
 * Quand : à chaque changement du réglage, et chaque fois qu'un agent de discussion redevient prêt
 * (fin de son démarrage ou d'un tour). Un agent qui démarre, travaille ou prépare un message n'est
 * jamais interrompu : il est rattrapé quand il redevient prêt (deux bascules rapides comprises).
 * Messages en file à la fin d'un tour : ils partent d'abord ; la relance attend le « prêt » suivant.
 * Sous-agent encore au travail en arrière-plan après le tour (OpenCode, fiche 255) : la relance
 * attend que ce travail retombe (évènement `background-work`), jamais elle ne l'arrête.
 * Pas de boucle : une relance prépare l'agent avec le réglage du moment, qui suit alors.
 */
import type { AgentEvent, ConversationsState } from '@shared/agent'
import { log } from '../log'

export interface ToggleDeps {
  settings: { onChange: (listener: () => void) => unknown }
  conversations: {
    state: () => ConversationsState
    restart: (id: string) => Promise<void>
    /**
     * Relance sans rien perdre : agent prêt, aucun message en préparation, fin de tour finie, file
     * d'attente vide (elle part d'abord, fiche 043), aucun travail après le tour (fiche 255). Lue
     * juste avant `restart`, sans rien entre.
     */
    restartable: (id: string) => boolean
    subscribe: (listeners: {
      event?: (payload: { conversationId: string; event: AgentEvent }) => void
    }) => unknown
  }
  skills: { followsSetting: (folder: string) => boolean | undefined }
}

export function relaunchDiscussionsOnToggle({ settings, conversations, skills }: ToggleDeps): void {
  /** Relances en cours : une seule à la fois par conversation. */
  const relaunching = new Set<string>()
  const reconcile = (only?: string) => {
    for (const c of conversations.state().conversations) {
      if (only !== undefined && c.id !== only) continue
      if (c.space !== 'discussion' || c.status !== 'ready' || relaunching.has(c.id)) continue
      if (skills.followsSetting(c.workspace) !== false) continue
      // Pas au repos (fin de tour pas finie, file à envoyer…) : rien de compté comme en cours ;
      // le « prêt » suivant (redit en fin de tour, fiche 296) le rattrape.
      if (!conversations.restartable(c.id)) continue
      relaunching.add(c.id)
      conversations
        .restart(c.id)
        .catch((error: unknown) => {
          log.warn(
            `Skills Office : relance de la discussion ${c.id.slice(0, 8)} impossible :`,
            error
          )
        })
        .finally(() => relaunching.delete(c.id))
    }
  }
  settings.onChange(() => reconcile())
  conversations.subscribe({
    event: ({ conversationId, event }) => {
      if (event.type === 'status' && event.snapshot.status === 'ready') reconcile(conversationId)
      // Travail après le tour retombé (sous-agent en arrière-plan fini, fiche 255) : l'agent,
      // resté « prêt » pendant ce travail, devient relançable sans nouveau « prêt ».
      if (event.type === 'background-work' && !event.active) reconcile(conversationId)
    }
  })
}
