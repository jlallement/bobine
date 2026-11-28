/**
 * Revue adverse, cinquième passage (fiche 295) : un nouvel hôte d'agent commence par « démarrage »,
 * qui ferme un tour resté ouvert par l'ancien (affirmé dans `agent-turns.ts`, non essayé : le
 * mutant qui l'ignore survivait).
 */
import { describe, expect, it, vi } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { agentTurnsForBrowser } from './agent-turns'

const status = (s: string) => ({ type: 'status', snapshot: { status: s } }) as unknown as AgentEvent

describe('tour resté ouvert, agent relancé', () => {
  it('« démarrage » du nouvel hôte ferme le tour ; son premier « répond » en ouvre un neuf', () => {
    let running = false
    const target = {
      beginAgentTurn: vi.fn(() => void (running = true)),
      agentTurnRunning: () => running,
      endAgentTurn: vi.fn(async () => void (running = false))
    }
    const turns = agentTurnsForBrowser(target)
    turns.event({ conversationId: 'c', event: status('busy') })
    expect(target.beginAgentTurn).toHaveBeenCalledTimes(1)
    // L'ancien hôte disparaît sans rien dire ; le nouveau démarre.
    turns.event({ conversationId: 'c', event: status('starting') })
    expect(target.endAgentTurn).toHaveBeenCalledTimes(1)
    turns.event({ conversationId: 'c', event: status('busy') })
    expect(target.beginAgentTurn).toHaveBeenCalledTimes(2)
  })
})
