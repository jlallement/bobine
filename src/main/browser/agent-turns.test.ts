/** Tours de l'agent vus par le navigateur (fiche 295, revue du second passage). */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { agentTurnsForBrowser } from './agent-turns'

function target() {
  const running = new Set<string>()
  const calls: string[] = []
  return {
    calls,
    browser: {
      beginAgentTurn: (id: string) => {
        calls.push(`begin ${id}`)
        running.add(id)
      },
      agentTurnRunning: (id: string) => running.has(id),
      endAgentTurn: async (id: string) => {
        calls.push(`end ${id}`)
        running.delete(id)
      }
    }
  }
}

const status = (value: string) =>
  ({ type: 'status', snapshot: { status: value } }) as unknown as AgentEvent

describe('tours de l’agent pour le navigateur', () => {
  it('« répond » ouvre le tour ; fin, erreur, annulation le ferment', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    const send = (event: AgentEvent) => subscriber.event({ conversationId: 'c1', event })
    send(status('busy'))
    send({ type: 'turn-end', stopReason: 'end_turn', at: 1 } as AgentEvent)
    send(status('ready'))
    send(status('busy'))
    send({ type: 'turn-error', message: 'x' } as AgentEvent)
    send(status('busy'))
    send({ type: 'turn-end', stopReason: 'cancelled', at: 2 } as AgentEvent)
    expect(calls).toEqual(['begin c1', 'end c1', 'begin c1', 'end c1', 'begin c1', 'end c1'])
  })

  it('statut qui quitte « répond » sans fin de tour (connexion perdue, à refaire) : le tour finit', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    subscriber.event({ conversationId: 'c1', event: status('busy') })
    subscriber.event({ conversationId: 'c1', event: status('needs-action') })
    subscriber.event({ conversationId: 'c1', event: status('exited') })
    expect(calls).toEqual(['begin c1', 'end c1'])
  })

  it('chaque conversation a ses tours', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    subscriber.event({ conversationId: 'c1', event: status('busy') })
    subscriber.event({ conversationId: 'c2', event: status('ready') })
    expect(browser.agentTurnRunning('c1')).toBe(true)
    expect(calls).toEqual(['begin c1'])
  })
})
