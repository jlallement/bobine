import { describe, expect, it } from 'vitest'
import { conversationRelease } from './conversation-release'

/** Ce qu'une conversation laisse derrière elle (fiches 043 et 346) : appels relevés par cible. */
function setup() {
  const calls: string[] = []
  const hooks = conversationRelease({
    terminals: { closeConversation: (id) => calls.push(`terminals ${id}`) },
    browser: { close: (id) => calls.push(`browser ${id}`) },
    browserTools: { forget: (id) => calls.push(`browserTools ${id}`) },
    simulator: { forgetConversation: (id) => calls.push(`simulator ${id}`) }
  })
  return { calls, hooks }
}

describe('conversationRelease', () => {
  it('supprimée : le simulateur l’oublie aussi', () => {
    const { calls, hooks } = setup()
    hooks.onDeleted?.('c1')
    expect(calls).toContain('simulator c1')
    expect(calls).toContain('terminals c1')
  })

  it('archivée : le simulateur l’oublie, ses terminaux sont fermés', () => {
    const { calls, hooks } = setup()
    hooks.onReleased?.('c1', 'archived')
    expect(calls).toEqual(['browser c1', 'browserTools c1', 'terminals c1', 'simulator c1'])
  })

  it('évincée (agent arrêté pour faire de la place) : ni ses terminaux ni le simulateur', () => {
    const { calls, hooks } = setup()
    hooks.onReleased?.('c1', 'evicted')
    expect(calls).toEqual(['browser c1', 'browserTools c1'])
  })
})
