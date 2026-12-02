/**
 * Sous-agent d'OpenCode 2.3.0 déplacé dans un worktree (chasse 1.4 du 2026-12-02, F1). Rejoue
 * l'essai réel isolé du même jour (`opencode acp`, HOME jetable, `opencode/flint-40b-free`) :
 *
 * - le parent lance un sous-agent `general` (outil `subagent`, rendu aussitôt « en arrière-plan ») ;
 * - le sous-agent appelle `tools.opencode.session_move({ directory })` par `execute` (« Code
 *   Mode ») ; relayé dans le flux du parent (`_meta["opencode/child-session"]`), l'appel finit
 *   `completed` avec le texte `{"sessionID":…,"directory":…}` et `rawOutput.metadata.toolCalls:
 *   [{ tool: "opencode.session_move", status: "completed", input: { directory } }]` ;
 * - sa session appartient dès lors à ce dossier : `session/load` avec le dossier du parent est
 *   refusé (`-32602` « Invalid params: session … does not belong to cwd: … », `data: { sessionId,
 *   cwd }`), avec le dossier annoncé il rejoue tout (`session/list` le liste aussi à ce dossier).
 *
 * Le worktree réel était hors du projet ; ici `{cwd}-essai-a`, voisin du dossier de la session.
 * `sous-agent-deplace-sans-annonce` : le même, sans l'appel relayé (ce que voyait la 1.4 avant le
 * correctif) : la relecture est refusée à chaque fois.
 */
import type { SessionUpdate } from '../shared/acp-sdk.mts'
import type { Scenario, Step } from './scenario.mts'

const PARENT = 'ses_parent'
const SESSION = 'ses_mock_deplace'
const CARD = 'call_deplace'
const DESCRIPTION = 'Travail dans le worktree essai-a'
const DIRECTORY = '{cwd}-essai-a'
const PROMPT = `Utilise session_move pour déplacer ta session dans ${DIRECTORY}, crée a.txt contenant « A » et committe.`
const ANSWER = 'Mission accomplie : session dans le worktree essai-a, a.txt créé, commit fb3da0c.'
/** Fin du sous-agent après le lancement (remplacé par `--arriere-plan-ms`). */
const AFTER_MS = 3000

const MOVE_CODE = `const res = await tools.opencode.session_move({\n  directory: "${DIRECTORY}"\n});\nreturn res;`

/** L'appel `execute` qui déplace la session, tel que relevé (sans la marque du sous-agent). */
const move = (status: 'pending' | 'in_progress' | 'completed'): SessionUpdate =>
  status === 'pending'
    ? {
        sessionUpdate: 'tool_call',
        toolCallId: `${SESSION}:call_move`,
        title: `${DESCRIPTION}: execute`,
        kind: 'other',
        status: 'pending',
        locations: [],
        rawInput: {}
      }
    : status === 'in_progress'
      ? {
          sessionUpdate: 'tool_call_update',
          toolCallId: `${SESSION}:call_move`,
          title: `${DESCRIPTION}: execute`,
          kind: 'other',
          status: 'in_progress',
          locations: [],
          rawInput: { code: MOVE_CODE }
        }
      : {
          sessionUpdate: 'tool_call_update',
          toolCallId: `${SESSION}:call_move`,
          status: 'completed',
          content: [
            {
              type: 'content',
              content: {
                type: 'text',
                text: JSON.stringify({ sessionID: SESSION, directory: DIRECTORY })
              }
            }
          ],
          locations: [],
          rawOutput: {
            metadata: {
              toolCalls: [
                {
                  tool: 'opencode.session_move',
                  status: 'completed',
                  input: { directory: DIRECTORY }
                }
              ],
              truncated: false
            }
          }
        }

const prompt: SessionUpdate = {
  sessionUpdate: 'user_message_chunk',
  content: { type: 'text', text: `You are a subagent spawned by another session.\n${PROMPT}` }
}

/** Sa session rejouée : sans le préfixe ni la marque (comme `session/load` de l'essai). */
const replayed = (update: SessionUpdate): SessionUpdate =>
  'toolCallId' in update
    ? ({ ...update, toolCallId: 'call_move', title: 'execute' } as SessionUpdate)
    : update

function steps(announced: boolean): Step[] {
  return [
    {
      kind: 'update',
      update: {
        sessionUpdate: 'tool_call',
        toolCallId: CARD,
        title: 'subagent',
        kind: 'think',
        status: 'pending',
        rawInput: {}
      }
    },
    {
      kind: 'update',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: CARD,
        title: 'subagent',
        kind: 'think',
        status: 'in_progress',
        rawInput: { agent: 'general', description: DESCRIPTION, prompt: PROMPT }
      }
    },
    {
      kind: 'update',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: CARD,
        status: 'completed',
        content: [
          {
            type: 'content',
            content: {
              type: 'text',
              text: `The subagent is working in the background (sessionID: ${SESSION}). You will receive a <subagent> message when it goes idle, and again after each later round of work.\nDO NOT sleep, poll, proactively check on its progress, or duplicate this subagent's work.`
            }
          }
        ],
        rawOutput: { metadata: { sessionID: SESSION, status: 'running', truncated: false } }
      }
    },
    {
      kind: 'child-session',
      sessionId: SESSION,
      cwd: DIRECTORY,
      history: [prompt, replayed(move('pending'))],
      later: {
        afterMs: AFTER_MS,
        history: [
          prompt,
          replayed(move('pending')),
          replayed(move('completed')),
          { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: ANSWER } }
        ]
      }
    },
    ...(announced
      ? [
          {
            kind: 'opencode-child' as const,
            child: { id: SESSION, parentId: PARENT, title: DESCRIPTION },
            steps: [
              { kind: 'update' as const, update: move('pending') },
              { kind: 'update' as const, update: move('in_progress') },
              { kind: 'update' as const, update: move('completed') }
            ]
          }
        ]
      : []),
    {
      kind: 'text',
      text: 'J’ai lancé un sous-agent dans le worktree essai-a ; je te résume dès qu’il a fini.'
    }
  ]
}

export const openCodeMovedSubagentScenarios: Record<string, Scenario> = {
  'sous-agent-deplace': {
    description:
      'OpenCode 2.3.0, chasse 1.4 F1 (essai réel du 2026-12-02) : sous-agent en arrière-plan qui déplace sa session dans un worktree (session_move par execute, relayé) ; session/load avec le dossier du parent refusé (-32602 « does not belong to cwd »), avec le dossier annoncé rejoué jusqu’à sa réponse',
    session: { loadInOwnCwd: true },
    steps: steps(true)
  },
  'sous-agent-deplace-sans-annonce': {
    description:
      'Comme sous-agent-deplace, sans l’appel session_move relayé : la relecture avec le dossier du parent est refusée à chaque fois (le suivi doit s’arrêter, borné, chasse 1.4 F1)',
    session: { loadInOwnCwd: true },
    steps: steps(false)
  }
}
