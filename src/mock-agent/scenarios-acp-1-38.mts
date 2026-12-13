/**
 * Schéma ACP 1.38 (SDK 2.15, fiche 356) : `session/rewind` et la mise à jour `session_rewound`,
 * instables. Un agent ne doit envoyer `session_rewound` qu'à un client qui annonce la capacité
 * `session.rewind` (et `session.cursors`), ce que l'app ne fait pas. Ce scénario joue un agent qui
 * l'envoie quand même, en plein tour : l'app l'ignore, ne retire rien du fil et finit le tour.
 * Aucune trace réelle : ni Bob ni OpenCode n'envoient cette mise à jour à ce jour ; la forme est
 * celle du schéma.
 */
import type { Scenario } from './scenario.mts'

/** Texte de l'agent avant la mise à jour : il doit rester dans le fil. */
export const BEFORE_REWOUND = 'Texte avant le retour en arrière.'
/** Texte de fin du tour. */
export const AFTER_REWOUND = 'Réponse après les nouveautés du schéma 1.38.'

export const acp138Scenarios: Record<string, Scenario> = {
  'acp-1-38': {
    description:
      'Schéma ACP 1.38 (fiche 356) : en plein tour, session_rewound non demandé (l’app n’annonce pas session.rewind) ; ignoré, rien n’est retiré du fil, le tour finit normalement',
    steps: [
      { kind: 'text', text: BEFORE_REWOUND },
      {
        kind: 'update',
        update: { sessionUpdate: 'session_rewound', cursorId: 'curseur-factice' }
      },
      { kind: 'text', text: AFTER_REWOUND }
    ]
  }
}
