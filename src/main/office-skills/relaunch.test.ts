import { describe, expect, it, vi } from 'vitest'
import type { AgentEvent, ConversationSummary } from '@shared/agent'
import { relaunchDiscussionsOnToggle } from './relaunch'

const summary = (id: string, over: Partial<ConversationSummary>) =>
  ({
    id,
    status: 'ready',
    space: 'discussion',
    workspace: `/d/${id}`,
    ...over
  }) as ConversationSummary

function setup(conversations: ConversationSummary[], follows: Record<string, boolean | undefined>) {
  const listeners: (() => void)[] = []
  let onEvent: ((p: { conversationId: string; event: AgentEvent }) => void) | undefined
  const restart = vi.fn(async () => undefined)
  relaunchDiscussionsOnToggle({
    settings: { onChange: (l) => listeners.push(l) },
    conversations: {
      state: () => ({ conversations, activeId: 'a' }),
      restart,
      subscribe: (l) => {
        onEvent = l.event
      }
    },
    skills: { followsSetting: (folder) => follows[folder] }
  })
  const changed = () => listeners.forEach((l) => l())
  const ready = (id: string) =>
    onEvent?.({
      conversationId: id,
      event: { type: 'status', snapshot: { status: 'ready' } } as unknown as AgentEvent
    })
  return { changed, ready, restart }
}

describe('le réglage des skills Office et les discussions se rejoignent (fiche 296, R3b)', () => {
  it('réglage changé : relance seulement les discussions prêtes dont le lancement a l’autre valeur', () => {
    const { changed, restart } = setup(
      [
        summary('a-ecart', {}),
        summary('b-suit', {}),
        summary('c-jamais', {}),
        summary('d-travail', { status: 'busy' }),
        summary('e-demarre', { status: 'starting' }),
        summary('f-endormie', { status: 'stopped' }),
        summary('g-code', { space: undefined })
      ],
      {
        '/d/a-ecart': false,
        '/d/b-suit': true,
        '/d/d-travail': false,
        '/d/e-demarre': false,
        '/d/f-endormie': false,
        '/d/g-code': false
      }
    )
    changed()
    // `onlyIfIdle` : l'hôte refuse aussi s'il prépare un message.
    expect(restart.mock.calls).toEqual([['a-ecart', true]])
  })

  it('agent qui démarrait ou travaillait : rattrapé quand il redevient prêt, pas avant', () => {
    const conversations = [summary('x', { status: 'starting' })]
    const follows: Record<string, boolean> = { '/d/x': false }
    const { changed, ready, restart } = setup(conversations, follows)
    changed()
    expect(restart).not.toHaveBeenCalled()
    conversations[0] = summary('x', {})
    ready('x')
    expect(restart.mock.calls).toEqual([['x', true]])
  })

  it('une seule relance à la fois ; une fois relancé, il suit le réglage : plus rien', async () => {
    const follows: Record<string, boolean> = { '/d/x': false }
    const { changed, ready, restart } = setup([summary('x', {})], follows)
    changed()
    changed()
    expect(restart).toHaveBeenCalledTimes(1)
    await Promise.resolve()
    await Promise.resolve()
    follows['/d/x'] = true
    ready('x')
    expect(restart).toHaveBeenCalledTimes(1)
  })
})
