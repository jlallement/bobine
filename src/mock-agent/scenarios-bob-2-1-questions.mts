/**
 * Question de suivi de Bob 2.1.0 (fiche 352), relevée le 2026-12-10 avec `bob acp` (client de
 * relevé qui annonce `elicitation: { form, url }`, sans `ask_user`) ; trace :
 * `src/main/agent/__traces__/bob-2.1.0/question-de-suivi-elicitation.ndjson`.
 *
 * - `tool_call` « Asking follow up » (`kind: other`, `pending`), `rawInput` = `{ question,
 *   suggestion_a, suggestion_b }`, puis `tool_call_update` `in_progress` ;
 * - aussitôt, `elicitation/create` `mode: form`, **sans `toolCallId`** ni demande d'autorisation :
 *   `message` = la question, `answer` (`oneOf` de `{ const, title }`, titre « Answer ») et `other`
 *   (texte libre, « Or type your own answer ») ;
 * - accepté : `tool_call_update` `completed`, « Agent asked: …\n\nUser replied: … » (contenu et
 *   `rawOutput.result`) ; le modèle continue dans le même tour.
 *
 * Bob a reçu `{ answer: "zsh", other: "zsh" }` : laquelle des deux il garde quand elles diffèrent
 * n'est pas relevé ; l'agent factice prend le texte libre s'il est donné.
 */
import type { Scenario } from './scenario.mts'

const CALL = 'tooluse_bob_follow_up'
const QUESTION = 'Quel shell utilisez-vous ?'

const replied = (content: Record<string, unknown>): string => {
  const other = typeof content['other'] === 'string' ? content['other'].trim() : ''
  return other || String(content['answer'] ?? '')
}

export const bob21QuestionScenarios: Record<string, Scenario> = {
  'question-bob-2-1': {
    description:
      'Comme Bob 2.1.0 (relevé réel) : « Asking follow up », puis élicitation sans toolCallId (answer + other), réponse rendue au modèle',
    steps: [
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: CALL,
          title: 'Asking follow up',
          kind: 'other',
          rawInput: { question: QUESTION, suggestion_a: 'bash', suggestion_b: 'zsh' },
          locations: [],
          status: 'pending'
        }
      },
      {
        kind: 'update',
        update: { sessionUpdate: 'tool_call_update', toolCallId: CALL, status: 'in_progress' }
      },
      {
        kind: 'elicitation',
        message: QUESTION,
        schema: {
          type: 'object',
          properties: {
            answer: {
              type: 'string',
              title: 'Answer',
              oneOf: [
                { const: 'bash', title: 'bash' },
                { const: 'zsh', title: 'zsh' }
              ]
            },
            other: { type: 'string', title: 'Or type your own answer' }
          }
        } as never,
        onAccept: (content) => {
          const answer = replied(content)
          const result = `Agent asked: ${QUESTION}\n\nUser replied: ${answer}`
          return [
            {
              kind: 'update',
              update: {
                sessionUpdate: 'tool_call_update',
                toolCallId: CALL,
                rawOutput: { result },
                content: [{ type: 'content', content: { type: 'text', text: result } }],
                status: 'completed'
              }
            },
            { kind: 'text', text: `Vous utilisez **${answer}**.` }
          ]
        },
        onDecline: [{ kind: 'text', text: 'Pas de réponse : je continue sans.' }]
      }
    ]
  }
}
