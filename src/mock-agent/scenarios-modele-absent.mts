/**
 * Modèle courant absent de la liste annoncée (fiche 314) : OpenCode configuré au travail sans ses
 * modèles gratuits, avec un seul fournisseur interne, a pris `gpt-5.6` au `session/new`, modèle que
 * la passerelle ne connaît pas. Aucune trace réelle : la forme est celle des réglages d'OpenCode
 * (liste plate « fournisseur/Nom »), la valeur courante hors de la liste.
 */
import type { Scenario } from './scenario.mts'

/** Seuls modèles du fournisseur interne. */
const INTERNAL = [
  { value: 'interne/llama-4-70b', name: 'Interne/Llama 4 70B' },
  { value: 'interne/qwen3-32b', name: 'Interne/Qwen3 32B' }
]

/** Modèle pris par l'agent, que sa liste n'a pas. */
export const ABSENT_MODEL = 'openai/gpt-5.6'

export const missingModelScenarios: Record<string, Scenario> = {
  'modele-courant-absent': {
    description:
      'Modèle courant absent des options au session/new (fiche 314) : l’agent prend openai/gpt-5.6, sa liste n’a que deux modèles interne/… ; l’app le dit, la puce est « à choisir », rien ne part avant un choix',
    session: { models: { options: INTERNAL, start: ABSENT_MODEL } },
    steps: [{ kind: 'text', text: 'Réponse du modèle choisi.' }]
  },
  'modele-courant-absent-corrige': {
    description:
      'Modèle courant absent au session/new, puis l’agent passe de lui-même, hors tour, à un modèle de sa liste (config_option_update 1,5 s après, fiche 314) : l’avis est retiré, le message part',
    session: { models: { options: INTERNAL, start: ABSENT_MODEL, correctAfterMs: 1500 } },
    steps: [{ kind: 'text', text: 'Réponse du modèle choisi.' }]
  },
  'modele-liste-vide': {
    description:
      'Réglage du modèle sans aucun modèle proposé (fiche 314, revue) : rien n’est « à choisir », rien ne bloque, le message part',
    session: { models: { options: [], start: ABSENT_MODEL } },
    steps: [{ kind: 'text', text: 'Réponse malgré une liste vide.' }]
  },
  'modele-courant-absent-apres-maj': {
    description:
      'Modèle courant valable au session/new, puis un config_option_update en plein tour annonce openai/gpt-5.6, absent des options (fiche 314) : le message suivant attend un choix',
    session: { models: { options: INTERNAL, start: INTERNAL[0]?.value ?? '' } },
    steps: [
      {
        kind: 'update',
        update: {
          sessionUpdate: 'config_option_update',
          configOptions: [
            {
              id: 'model',
              name: 'Modèle',
              category: 'model',
              type: 'select',
              currentValue: ABSENT_MODEL,
              options: INTERNAL
            }
          ]
        }
      },
      { kind: 'text', text: 'Réponse du premier tour.' }
    ]
  },
  'modele-courant-absent-apres-maj-lent': {
    description:
      'Comme modele-courant-absent-apres-maj, mais le tour dure encore 250 pas après l’avis (liste avant relecture, I6) : son bouton est grisé pendant ce temps. Modèle courant valable au session/new, puis un config_option_update en plein tour annonce openai/gpt-5.6, absent des options (fiche 314) : le message suivant attend un choix',
    session: { models: { options: INTERNAL, start: INTERNAL[0]?.value ?? '' } },
    steps: [
      {
        kind: 'update',
        update: {
          sessionUpdate: 'config_option_update',
          configOptions: [
            {
              id: 'model',
              name: 'Modèle',
              category: 'model',
              type: 'select',
              currentValue: ABSENT_MODEL,
              options: INTERNAL
            }
          ]
        }
      },
      { kind: 'pause', ticks: 250 },
      { kind: 'text', text: 'Réponse du premier tour.' }
    ]
  },
  'modele-absent-apres-connexion': {
    description:
      'Connexion expirée au premier message (refusé au tour, D10), puis la session rouverte après la connexion annonce openai/gpt-5.6, absent des options (chasse 1.4, M1 de la fiche 314) : le message refusé attend le choix d’un modèle avant d’être renvoyé (seul interne/qwen3-32b est encore proposé)',
    session: {
      expiredLogin: 'terminal',
      models: {
        options: INTERNAL,
        start: INTERNAL[0]?.value ?? '',
        afterLogin: ABSENT_MODEL,
        // Le fournisseur reconnecté ne propose plus le modèle de la conversation : l'app ne peut
        // pas le remettre, le modèle reste à choisir (contre-revue de la chasse 1.4).
        afterLoginOptions: INTERNAL.slice(1)
      }
    },
    steps: [{ kind: 'login-required' }, { kind: 'text', text: 'Reconnecté, modèle choisi.' }]
  },
  'modele-absent-question': {
    description:
      'Un config_option_update annonce openai/gpt-5.6, absent des options, puis l’agent pose une question ask_user (fiche 314, revue finale) : la réponse donnée après l’abandon de l’appel attend dans la file le choix du modèle',
    session: { models: { options: INTERNAL, start: INTERNAL[0]?.value ?? '' } },
    steps: [
      {
        kind: 'update',
        update: {
          sessionUpdate: 'config_option_update',
          configOptions: [
            {
              id: 'model',
              name: 'Modèle',
              category: 'model',
              type: 'select',
              currentValue: ABSENT_MODEL,
              options: INTERNAL
            }
          ]
        }
      },
      {
        kind: 'ask-user',
        args: { question: 'Quel shell ?', options: [{ label: 'zsh' }], multiSelect: false },
        onResult: (text) => [{ kind: 'text', text: `Résultat de l’outil : ${text}` }]
      }
    ]
  }
}
