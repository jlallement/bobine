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
    // Comme `afterTurn` : « prêt » après un tour en échec, avant le suivant.
    send(status('ready'))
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

  /*
   * Ordre réel des évènements d'`agent-host.ts` (relevé dans le code, 2026-11-28) : `prompt` émet
   * `setStatus('busy')` (« répond ») puis `user-message` ; `runTurn` émet `turn-end` dans son `try`,
   * puis, dans `finally`, `quiet.calm()` réémet l'instantané « répond » (`changed` :
   * `this.is('busy') && this.emitSnapshot()`, si un bandeau de silence était là) ; enfin
   * `afterTurn` passe « prêt » (`setStatus('ready')`), sauf connexion coupée.
   */
  it('« répond » réémis après la fin du tour : aucun tour fantôme, même si « prêt » ne vient pas', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    const send = (event: AgentEvent) => subscriber.event({ conversationId: 'c1', event })
    send(status('busy'))
    send({ type: 'user-message', text: 'x', at: 0 } as unknown as AgentEvent)
    send({ type: 'turn-end', stopReason: 'end_turn', at: 1 } as AgentEvent)
    send(status('busy')) // `quiet.calm()` dans le `finally` de `runTurn`
    expect(browser.agentTurnRunning('c1')).toBe(false)
    send(status('ready')) // `afterTurn`
    expect(calls).toEqual(['begin c1', 'end c1'])
    // File d'attente : « prêt » puis « répond » ouvre le tour suivant.
    send(status('busy'))
    expect(calls).toEqual(['begin c1', 'end c1', 'begin c1'])
  })

  it('nouvelle tentative (fiche 142) : « répond » sans fin de tour, même tour', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    const send = (event: AgentEvent) => subscriber.event({ conversationId: 'c1', event })
    send(status('busy'))
    send({ type: 'attempt-failed' } as AgentEvent)
    send(status('busy')) // `retry.changed` réémet l'instantané
    send(status('busy'))
    expect(calls).toEqual(['begin c1'])
  })

  it('connexion à refaire puis renvoi : un nouveau tour ; « Réessayer » après une erreur aussi', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    const send = (event: AgentEvent) => subscriber.event({ conversationId: 'c1', event })
    send(status('busy'))
    send(status('needs-action')) // `turnFailed` : connexion refusée, pas de `turn-error`
    send(status('busy')) // `resendBlocked`
    send({ type: 'turn-error', message: 'x' } as AgentEvent)
    send(status('busy')) // réémis avant « prêt »
    send(status('ready'))
    send(status('busy')) // `resendTurn` (« Réessayer »)
    expect(calls).toEqual(['begin c1', 'end c1', 'begin c1', 'end c1', 'begin c1'])
  })

  it('agent relancé en plein tour : « démarrage » du nouvel hôte ferme, son « répond » ouvre', () => {
    // `restart` : l'ancien hôte n'est plus transmis (son « au repos » est perdu), le nouveau émet
    // `setStatus('starting')` dans `start`, puis « prêt », puis « répond » au prochain message.
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    const send = (event: AgentEvent) => subscriber.event({ conversationId: 'c1', event })
    send(status('busy'))
    send(status('starting'))
    send(status('ready'))
    send(status('busy'))
    expect(calls).toEqual(['begin c1', 'end c1', 'begin c1'])
  })

  it('conversation supprimée puis même identifiant : son premier « répond » ouvre un tour', () => {
    const { browser, calls } = target()
    const subscriber = agentTurnsForBrowser(browser)
    subscriber.event({ conversationId: 'c1', event: status('busy') })
    void browser.endAgentTurn('c1')
    subscriber.deleted('c1')
    subscriber.event({ conversationId: 'c1', event: status('busy') })
    expect(calls).toEqual(['begin c1', 'end c1', 'begin c1'])
  })
})
