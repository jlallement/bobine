/**
 * « Essayer » de l'astuce du jour sur la fenêtre rapide (fiche 306) : le canal `quick:show` ouvre
 * la fenêtre rapide, comme le raccourci global ; sans fenêtre rapide, une erreur claire. Permis en
 * lecture seule (n'écrit rien dans le profil).
 */
import { describe, expect, it, vi } from 'vitest'
import { createHandlers } from './ipc'
import { quickEntryDeps } from './quick-entry-deps'
import { READ_ONLY_SAFE } from './read-only-guard'

type Deps = Parameters<typeof createHandlers>[0]

const handlersWith = (quick: Deps['quick']) =>
  createHandlers({
    conversations: {
      subscribe: () => () => {},
      state: () => ({ conversations: [], activeId: '' })
    },
    settings: {},
    commands: { project: async () => [] },
    changes: {},
    ...(quick ? { quick } : {})
  } as unknown as Deps)

describe('quick:show (fiche 306)', () => {
  it('ouvre la fenêtre rapide, une fois par appel', async () => {
    const show = vi.fn()
    const handlers = handlersWith({
      info: () => ({ agentLabel: 'A', workspace: '/p' }),
      send: async () => {},
      hide: () => {},
      show,
      resize: () => {}
    })
    await handlers['quick:show']()
    await handlers['quick:show']()
    expect(show).toHaveBeenCalledTimes(2)
  })

  it('sans fenêtre rapide (ou sans `show`) : refusé avec un message, rien ne casse', async () => {
    expect(() => handlersWith(undefined)['quick:show']()).toThrow()
    const old = handlersWith({
      info: () => ({ agentLabel: 'A', workspace: '/p' }),
      send: async () => {},
      hide: () => {},
      resize: () => {}
    })
    expect(() => old['quick:show']()).toThrow()
  })

  it('les dépendances de la fenêtre rapide passent `show` à la fenêtre, sans rien cacher', () => {
    const quickEntry = { hide: vi.fn(), resize: vi.fn(), show: vi.fn() }
    const deps = quickEntryDeps({
      conversations: {} as never,
      quickEntry,
      focusMainWindow: () => {},
      broadcast: () => {}
    })
    deps.show()
    expect(quickEntry.show).toHaveBeenCalledTimes(1)
    expect(quickEntry.hide).not.toHaveBeenCalled()
  })

  it('permis dans un profil en lecture seule', () => {
    expect(READ_ONLY_SAFE).toContain('quick:show')
  })
})
