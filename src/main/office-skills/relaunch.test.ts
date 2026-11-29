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

function setup(
  conversations: ConversationSummary[],
  follows: Record<string, boolean | undefined>,
  restartable: (id: string) => boolean = () => true
) {
  const listeners: (() => void)[] = []
  let onEvent: ((p: { conversationId: string; event: AgentEvent }) => void) | undefined
  const restart = vi.fn(async () => undefined)
  relaunchDiscussionsOnToggle({
    settings: { onChange: (l) => listeners.push(l) },
    conversations: {
      state: () => ({ conversations, activeId: 'a' }),
      restart,
      restartable,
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
  const emit = (id: string, event: AgentEvent) => onEvent?.({ conversationId: id, event })
  return { changed, ready, restart, emit }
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
    // Seulement celles que l'hôte dit relançables (`restartable`).
    expect(restart.mock.calls).toEqual([['a-ecart']])
  })

  it('agent qui démarrait ou travaillait : rattrapé quand il redevient prêt, pas avant', () => {
    const conversations = [summary('x', { status: 'starting' })]
    const follows: Record<string, boolean> = { '/d/x': false }
    const { changed, ready, restart } = setup(conversations, follows)
    changed()
    expect(restart).not.toHaveBeenCalled()
    conversations[0] = summary('x', {})
    ready('x')
    expect(restart.mock.calls).toEqual([['x']])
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

  it('pas au repos (fin de tour pas finie, file à envoyer) : rien lancé ni compté en cours ; le « prêt » suivant relance', () => {
    let quiet = false
    const { changed, ready, restart } = setup([summary('x', {})], { '/d/x': false }, () => quiet)
    changed()
    ready('x')
    expect(restart).not.toHaveBeenCalled()
    // Fin de tour finie, file partie : le « prêt » redit, tout de suite (rien d'asynchrone entre).
    quiet = true
    ready('x')
    expect(restart.mock.calls).toEqual([['x']])
  })

  it('sous-agent encore au travail après le tour : rattrapé quand ce travail retombe (chasse 1.3)', () => {
    let quiet = false
    const { changed, ready, emit, restart } = setup(
      [summary('x', {})],
      { '/d/x': false },
      () => quiet
    )
    changed()
    ready('x')
    emit('x', { type: 'background-work', active: true })
    expect(restart).not.toHaveBeenCalled()
    // Le travail retombe : l'hôte redevient relançable, sans nouveau « prêt ».
    quiet = true
    emit('x', { type: 'background-work', active: false, at: 1 })
    expect(restart.mock.calls).toEqual([['x']])
  })

  it('travail qui reprend, ou autre évènement : jamais de relance hors du « prêt » et de la retombée', () => {
    const { emit, restart } = setup([summary('x', {})], { '/d/x': false })
    emit('x', { type: 'background-work', active: true })
    emit('x', { type: 'turn-end' } as unknown as AgentEvent)
    emit('x', { type: 'status', snapshot: { status: 'busy' } } as unknown as AgentEvent)
    expect(restart).not.toHaveBeenCalled()
  })

  it('retombée d’une autre conversation, ou dans une conversation qui suit le réglage : rien', () => {
    const { emit, restart } = setup([summary('x', {}), summary('y', {})], {
      '/d/x': true,
      '/d/y': false
    })
    emit('x', { type: 'background-work', active: false })
    expect(restart).not.toHaveBeenCalled()
    emit('y', { type: 'background-work', active: false })
    expect(restart.mock.calls).toEqual([['y']])
  })

  it('retombée pendant une relance déjà en cours : une seule relance', () => {
    const { changed, emit, restart } = setup([summary('x', {})], { '/d/x': false })
    changed()
    emit('x', { type: 'background-work', active: false })
    expect(restart).toHaveBeenCalledTimes(1)
  })
})
