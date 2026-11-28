/**
 * Interrupteur des skills Office changé (fiche 296) : les agents de discussion vivants et au repos
 * sont relancés (« Relancer », même session), pour que leur prochain message ait — ou n'ait plus —
 * les skills. Relevé R3b (OpenCode 2.3.0, 2026-11-28) : des skills posés après le lancement de
 * l'agent ne sont pas chargés (« Unable to load skill xlsx ») ; la pose se fait donc avant chaque
 * lancement. Un agent au travail n'est jamais interrompu : il les aura à son prochain lancement.
 */
import type { ConversationsState } from '@shared/agent'
import { log } from '../log'

export interface ToggleDeps {
  settings: {
    onChange: (listener: () => void) => unknown
    preferences: () => { officeSkills: boolean }
  }
  conversations: {
    state: () => ConversationsState
    restart: (id: string) => Promise<void>
  }
}

export function relaunchDiscussionsOnToggle({ settings, conversations }: ToggleDeps): void {
  let last = settings.preferences().officeSkills
  settings.onChange(() => {
    const now = settings.preferences().officeSkills
    if (now === last) return
    last = now
    for (const c of conversations.state().conversations) {
      // Seulement un agent vivant et au repos : ni endormi (il le sera au réveil), ni au travail.
      if (c.space !== 'discussion' || c.status !== 'ready') continue
      conversations.restart(c.id).catch((error: unknown) => {
        log.warn(`Skills Office : relance de la discussion ${c.id.slice(0, 8)} impossible :`, error)
      })
    }
  })
}
