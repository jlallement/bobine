/**
 * Fil regroupé pendant un tour (fiche 313) : un tour de 40 commandes (la 23e en échec), sous
 * plusieurs formes, rythmé pour la mesure (une commande ≈ 1 s au délai par défaut). Repris des
 * scénarios de l'analyse du 2026-12-01 ; chaque texte a son `messageId`, comme OpenCode 2.3, pour
 * que la phrase d'introduction ne se colle pas à la première narration.
 */
import type { Scenario, Step } from './scenario.mts'

const N = 40
const FAIL = 23

let said = 0
/** Une phrase de l'agent, message ACP à part. */
const say = (text: string): Step => ({ kind: 'text', text, messageId: `fil-msg-${++said}` })

/** Une commande ; `ticks` : sa durée en pas (20 : environ 1 s au délai par défaut). */
function command(i: number, ticks = 20): Step[] {
  const toolCallId = `fil_cmd_${i}`
  const commandText = `rg -n "useThread" src/module-${i} | head -20`
  const failed = i === FAIL
  return [
    {
      kind: 'update',
      update: {
        sessionUpdate: 'tool_call',
        toolCallId,
        title: commandText,
        kind: 'execute',
        status: 'in_progress',
        rawInput: { command: commandText, description: `Module ${i}` }
      }
    },
    { kind: 'pause', ticks },
    {
      kind: 'update',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId,
        status: failed ? 'failed' : 'completed',
        content: [
          {
            type: 'content',
            content: {
              type: 'text',
              text: failed
                ? `rg: src/module-${i}: No such file or directory\n`
                : `${i * 3} résultats\n`
            }
          }
        ]
      }
    },
    { kind: 'pause', ticks: Math.ceil(ticks / 4) }
  ]
}

/** Constat d'une ligne de 150 caractères : au-delà du seuil de narration (100), il reste dehors. */
const LONG_SENTENCE =
  'Le module 11 importe `useThread` depuis l’ancien chemin puis le réexporte sous un autre nom, ce qui explique les appels en double relevés dans le profil.'

/** Phrase d'une ligne de 95 caractères, sous le seuil : elle entre dans le groupe. */
const MID_SENTENCE =
  'Je regarde le module 13, qui réexporte `useThread` sous un autre nom depuis le dossier partagé.'

const intro = () => say('Je fais le tour des modules pour trouver les appels à `useThread`.')
const outro = () =>
  say(
    '## Bilan\n\n40 modules parcourus ; `src/module-23` n’existe pas. Les appels sont concentrés dans trois modules.'
  )

const range = (n: number, f: (i: number) => Step[], from = 1) =>
  Array.from({ length: n }, (_, k) => f(k + from)).flat()

/** Commande passée par une carte d'autorisation (règle 5). */
const authorized: Step[] = [
  {
    kind: 'update',
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: 'fil_rm',
      title: 'rm -rf src/module-9/.cache',
      kind: 'execute',
      status: 'pending',
      rawInput: { command: 'rm -rf src/module-9/.cache' }
    }
  },
  {
    kind: 'permission',
    toolCall: { toolCallId: 'fil_rm', title: 'rm -rf src/module-9/.cache', kind: 'execute' },
    options: [
      { optionId: 'allow', name: 'Autoriser une fois', kind: 'allow_once' },
      { optionId: 'reject', name: 'Refuser', kind: 'reject_once' }
    ],
    branches: {
      allow: [
        {
          kind: 'update',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 'fil_rm', status: 'completed' }
        }
      ],
      reject: [
        {
          kind: 'update',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 'fil_rm', status: 'failed' }
        }
      ]
    }
  }
]

/**
 * Phrase du module `i` dans `fil-g-50-melange` (troisième passe de revue de la 313) : courte, de
 * 95 caractères (entre), constat de plus de 100 caractères (dehors), deux phrases (dehors), annonce
 * « … : » (entre).
 */
function mixedSentence(i: number): string {
  switch (i % 10) {
    case 3:
      return `Let me check module ${i}:`
    case 5:
      return `Je regarde le module ${i}, qui réexporte useThread sous un autre nom depuis le dossier partagé.`
    case 7:
      return `Dans le module ${i}, useThread est appelé dans une boucle sans clé stable, ce qui relance l’abonnement à chaque rendu.`
    case 9:
      return `Tests verts. Je continue avec le module ${i}.`
    default:
      return `Je regarde le module ${i}.`
  }
}

/** Deux lectures du module `i`, lancées ensemble, finies l'une après l'autre (comme OpenCode). */
function parallelReads(i: number): Step[] {
  const ids = [`fil_par_${i}_a`, `fil_par_${i}_b`]
  const call = (id: string, path: string): Step => ({
    kind: 'update',
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: id,
      title: path,
      kind: 'read',
      status: 'in_progress',
      rawInput: { path }
    }
  })
  const done = (id: string): Step => ({
    kind: 'update',
    update: { sessionUpdate: 'tool_call_update', toolCallId: id, status: 'completed' }
  })
  const [a = '', b = ''] = ids
  return [
    call(a, `src/module-${i}/a.ts`),
    call(b, `src/module-${i}/b.ts`),
    { kind: 'pause', ticks: 15 },
    done(a),
    { kind: 'pause', ticks: 15 },
    done(b),
    { kind: 'pause', ticks: 5 }
  ]
}

export const filCommandesScenarios: Record<string, Scenario> = {
  'fil-f-court': {
    description: 'Fil regroupé : 8 commandes rapides, chacune précédée d’une phrase (parcours)',
    steps: [
      intro(),
      ...range(8, (i) => [say(`Je regarde le module ${i}.`), ...command(i, 2)]),
      say('Huit modules parcourus : rien à signaler.\n\nLes appels sont tous dans des effets.')
    ]
  },
  'fil-g-50-melange': {
    description:
      'Fil regroupé : 50 commandes ; phrases courtes, de 95 caractères, constats de plus de 100, deux phrases, « Let me check module N: » ; une en échec',
    steps: [intro(), ...range(50, (i) => [say(mixedSentence(i)), ...command(i, 12)]), outro()]
  },
  'fil-h-50-fin-sur-commandes': {
    description:
      'Fil regroupé : 50 commandes narrées, sans texte final (le tour finit sur une commande)',
    steps: [intro(), ...range(50, (i) => [say(`Je regarde le module ${i}.`), ...command(i, 12)])]
  },
  'fil-i-paralleles': {
    description:
      'Fil regroupé : 8 paires de lectures lancées ensemble (comme OpenCode), chacune annoncée',
    steps: [
      intro(),
      ...range(8, (i) => [say(`Je lis les deux fichiers du module ${i}.`), ...parallelReads(i)]),
      outro()
    ]
  },
  'fil-a-commandes-seules': {
    description: 'Fil regroupé : 40 commandes enchaînées sans texte entre elles (une en échec)',
    steps: [intro(), ...range(N, command), outro()]
  },
  'fil-b-commandes-texte': {
    description: 'Fil regroupé : 40 commandes, chacune précédée d’une phrase (« Je regarde… »)',
    steps: [
      intro(),
      ...range(N, (i) => [say(`Je regarde le module ${i}.`), ...command(i)]),
      outro()
    ]
  },
  'fil-c-commandes-reflexions': {
    description:
      'Fil regroupé : 40 commandes, chacune précédée d’une courte réflexion (comme OpenCode 2.3)',
    steps: [
      intro(),
      ...range(N, (i) => [
        { kind: 'thought', text: `Il faut vérifier le module ${i}.` } as Step,
        ...command(i)
      ]),
      outro()
    ]
  },
  'fil-d-rafales': {
    description: 'Fil regroupé : rafales de 5 commandes séparées par une phrase',
    steps: [
      intro(),
      ...range(N, (i) => [
        ...(i % 5 === 1 ? [say(`Je passe aux modules suivants (${i}–${i + 4}).`)] : []),
        ...command(i)
      ]),
      outro()
    ]
  },
  'fil-e-autorisation': {
    description:
      'Fil regroupé : commandes narrées, un texte long, une commande à autoriser, une question en texte',
    steps: [
      intro(),
      ...range(4, (i) => [say(`Je regarde le module ${i}.`), ...command(i)]),
      // Texte long (plus de 200 caractères) : il reste dehors et coupe le groupe.
      say(
        'Les modules 1 à 4 appellent tous `useThread` depuis un effet, sans tableau de dépendances : chaque rendu relance l’abonnement, ce qui explique les rendus en rafale vus dans le profil. Je continue avec les suivants.'
      ),
      ...range(4, (i) => [say(`Je regarde le module ${i}.`), ...command(i)], 5),
      // Phrase qui précède une carte : elle reste dehors (règle 3).
      say('Le module 9 garde un cache périmé : je le supprime.'),
      ...authorized,
      ...range(2, (i) => [say(`Je regarde le module ${i}.`), ...command(i)], 10),
      // Constat de 150 caractères : plus de 100 caractères, il reste lisible dans le fil et ferme le
      // groupe (seuil tranché, fiche 313).
      say(LONG_SENTENCE),
      say('Je regarde le module 12.'),
      ...command(12),
      // Phrase de 95 caractères : dans le groupe, tronquée sur sa ligne à 760 px, entière en
      // infobulle.
      say(MID_SENTENCE),
      ...command(13),
      // Question en texte : elle reste dehors (règle 3).
      say('Faut-il aussi parcourir les modules de test ?'),
      ...command(14),
      ...command(15),
      outro()
    ]
  }
}
