/**
 * Nouveautés stables du schéma ACP 1.36 (SDK 2.13, fiche 348) qu'un agent peut envoyer sans que
 * l'app les demande : la notification `auth/status_update` (état de connexion, hors session) et la
 * catégorie de réglage `speed`. Aucune trace réelle : ni Bob ni OpenCode ne les envoient à ce jour ;
 * la forme est celle du schéma. L'app ignore la notification et montre le réglage comme tout
 * réglage de catégorie inconnue (nom donné par l'agent).
 */
import type { Scenario } from './scenario.mts'

/** Nom du réglage de vitesse, tel que l'agent le donne. */
export const SPEED_CONTROL_NAME = 'Vitesse'

export const acp136Scenarios: Record<string, Scenario> = {
  'acp-1-36': {
    description:
      'Schéma ACP 1.36 (fiche 348) : en plein tour, auth/status_update (connecté, un compte) puis un réglage de catégorie speed ; le tour finit normalement, le réglage est proposé sous le nom de l’agent',
    steps: [
      {
        kind: 'auth-status',
        state: 'authenticated',
        accounts: [{ label: 'Compte factice', active: true }]
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'config_option_update',
          configOptions: [
            {
              id: 'speed',
              name: SPEED_CONTROL_NAME,
              category: 'speed',
              type: 'select',
              currentValue: 'normal',
              options: [
                { value: 'normal', name: 'Normale' },
                { value: 'fast', name: 'Rapide' }
              ]
            }
          ]
        }
      },
      { kind: 'text', text: 'Réponse après les nouveautés du schéma 1.36.' }
    ]
  }
}
