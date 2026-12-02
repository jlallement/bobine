import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { AttentionTracker, type KeptUnseen } from './attention'

/** Marques « Réponse à lire » gardées dans le profil (chasse 1.4, n° 5). */
function tracker(saved: { value: KeptUnseen }, known = (id: string) => id !== 'supprimee') {
  return new AttentionTracker({
    isFocused: () => false,
    shownIds: () => [],
    describe: (id) => (known(id) ? { title: id, agent: 'Agent' } : undefined),
    enabled: () => false,
    notify: () => {},
    withdraw: () => {},
    now: () => 42,
    emit: () => {},
    kept: { load: () => saved.value, save: (value) => (saved.value = value) }
  })
}

const turnEnd: AgentEvent = { type: 'turn-end', stopReason: 'end_turn' }
const turnError: AgentEvent = { type: 'turn-error', message: 'Panne' }

describe('réponses à lire gardées d’un lancement à l’autre', () => {
  it('une réponse et une erreur non vues survivent à la relance ; une demande, non', () => {
    const saved = { value: {} as KeptUnseen }
    const before = tracker(saved)
    before.onEvent('a', turnEnd)
    before.onEvent('b', turnError)
    before.onEvent('c', {
      type: 'permission-request',
      requestId: 'r',
      toolCall: { toolCallId: 't', title: 'Écrire' },
      options: []
    })
    expect(before.state()).toEqual({ a: 'done', b: 'error', c: 'request' })

    const after = tracker(saved)
    expect(after.state()).toEqual({ a: 'done', b: 'error' })
    expect(after.details()['a']).toEqual({ reason: 'done', since: 42 })
  })

  it('vue, effacée par un nouveau message ou supprimée : plus gardée', () => {
    const saved = { value: {} as KeptUnseen }
    const before = tracker(saved)
    before.onEvent('a', turnEnd)
    before.onEvent('b', turnEnd)
    before.onEvent('supprimee', turnEnd)
    before.onEvent('a', { type: 'user-message', text: 'Suite' } as AgentEvent)
    before.forget('b')
    expect(Object.keys(saved.value)).toEqual(['supprimee'])
    // Conversation disparue entre deux lancements : rien.
    expect(tracker(saved).state()).toEqual({})
  })

  it('fichier abîmé : rien de gardé, pas d’erreur', () => {
    const saved = {
      value: { a: { reason: 'permission', since: 1 }, b: 'x' } as unknown as KeptUnseen
    }
    expect(tracker(saved).state()).toEqual({})
  })
})
