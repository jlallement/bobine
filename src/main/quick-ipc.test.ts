/**
 * Canaux de la fenêtre rapide (fiches 062, 306), sortis de `ipc.ts` à l'intégration des lots de la
 * chasse 1.3 (296 + 301 + 306 dépassaient sa taille bornée) : même comportement, branchés par
 * `createHandlers` comme avant.
 */
import { describe, expect, it, vi } from 'vitest'
import { createHandlers } from './ipc'
import { quickHandlers, type QuickIpcDeps } from './quick-ipc'

type Deps = Parameters<typeof createHandlers>[0]

function fakeQuick() {
  return {
    info: () => ({ agentLabel: 'A', workspace: '/p' }) as ReturnType<QuickIpcDeps['info']>,
    send: vi.fn<QuickIpcDeps['send']>(async () => {}),
    hide: vi.fn<() => void>(),
    resize: vi.fn<(height: number) => void>(),
    show: vi.fn<() => void>()
  }
}

const viaApp = (quick: QuickIpcDeps | undefined) =>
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

describe('canaux de la fenêtre rapide', () => {
  it('createHandlers branche les cinq canaux du module', () => {
    const app = viaApp(fakeQuick())
    for (const channel of Object.keys(quickHandlers(fakeQuick()))) {
      expect(typeof (app as Record<string, unknown>)[channel]).toBe('function')
    }
    expect(Object.keys(quickHandlers(undefined)).sort()).toEqual([
      'quick:hide',
      'quick:info',
      'quick:resize',
      'quick:send',
      'quick:show'
    ])
  })

  it('info, hide, resize, show : passent à la fenêtre rapide', async () => {
    const quick = fakeQuick()
    const h = viaApp(quick)
    expect(await h['quick:info']()).toEqual({ agentLabel: 'A', workspace: '/p' })
    await h['quick:hide']()
    await h['quick:resize'](240)
    await h['quick:show']()
    expect(quick.hide).toHaveBeenCalledTimes(1)
    expect(quick.resize).toHaveBeenCalledWith(240)
    expect(quick.show).toHaveBeenCalledTimes(1)
  })

  it('send : texte envoyé ; vide sans pièce jointe ou non textuel, refusé sans rien envoyer', async () => {
    const quick = fakeQuick()
    const h = viaApp(quick)
    await h['quick:send']('bonjour', [])
    expect(quick.send).toHaveBeenCalledWith('bonjour', [])
    await expect(async () => h['quick:send']('   ', [])).rejects.toThrow()
    await expect(async () => h['quick:send'](42 as unknown as string, [])).rejects.toThrow()
    expect(quick.send).toHaveBeenCalledTimes(1)
  })

  it('resize : hauteur non finie ou non numérique refusée', () => {
    const quick = fakeQuick()
    const h = viaApp(quick)
    expect(() => h['quick:resize'](Number.NaN)).toThrow()
    expect(() => h['quick:resize'](Infinity)).toThrow()
    expect(() => h['quick:resize']('10' as unknown as number)).toThrow()
    expect(quick.resize).not.toHaveBeenCalled()
  })

  it('sans fenêtre rapide : chaque canal refuse', async () => {
    const h = viaApp(undefined)
    expect(() => h['quick:info']()).toThrow()
    expect(() => h['quick:hide']()).toThrow()
    expect(() => h['quick:resize'](10)).toThrow()
    expect(() => h['quick:show']()).toThrow()
    await expect(async () => h['quick:send']('x', [])).rejects.toThrow()
  })

  it('show absent (fenêtre rapide d’avant la fiche 306) : refusé', () => {
    const { show: _show, ...old } = fakeQuick()
    expect(() => viaApp(old)['quick:show']()).toThrow()
  })
})
