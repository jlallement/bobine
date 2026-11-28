import { describe, expect, it, vi } from 'vitest'
import type { ConversationSummary } from '@shared/agent'
import { relaunchDiscussionsOnToggle } from './relaunch'

const summary = (id: string, over: Partial<ConversationSummary>) =>
  ({ id, status: 'ready', space: 'discussion', ...over }) as ConversationSummary

function setup() {
  const prefs = { officeSkills: false }
  const listeners: (() => void)[] = []
  const restart = vi.fn(async () => undefined)
  const conversations = [
    summary('a-repos', {}),
    summary('b-travail', { status: 'busy' }),
    summary('c-endormie', { status: 'stopped' }),
    summary('d-code', { space: undefined }),
    summary('e-demarre', { status: 'starting' })
  ]
  relaunchDiscussionsOnToggle({
    settings: { onChange: (l) => listeners.push(l), preferences: () => prefs },
    conversations: { state: () => ({ conversations, activeId: 'a-repos' }), restart }
  })
  const change = (on?: boolean) => {
    if (on !== undefined) prefs.officeSkills = on
    for (const l of listeners) l()
  }
  return { change, restart }
}

describe('interrupteur des skills Office changé (fiche 296, R3b)', () => {
  it('relance seulement les agents de discussion vivants et au repos, une fois par changement', () => {
    const { change, restart } = setup()
    change() // autre réglage : rien
    expect(restart).not.toHaveBeenCalled()
    change(true)
    expect(restart.mock.calls).toEqual([['a-repos']])
    change(true) // rien de neuf
    expect(restart).toHaveBeenCalledTimes(1)
    change(false)
    expect(restart).toHaveBeenCalledTimes(2)
  })
})
