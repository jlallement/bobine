/**
 * `CdpTab.emulate` (fiche 295) : la taille est notée dès que Chromium l'a prise. Si le tactile
 * échoue ensuite, l'état dit la taille vraiment posée (celle des clics × `scale`), pas l'ancienne ;
 * si la taille est refusée, rien n'est noté.
 */
import { describe, expect, it, vi } from 'vitest'
import type { WebContents } from 'electron'

vi.mock('electron', () => ({ nativeImage: {} }))

const { CdpTab } = await import('./cdp-tab')

function contents(refuse: string[]) {
  const commands: string[] = []
  const fake = {
    on: vi.fn(),
    loadURL: vi.fn(async () => {}),
    debugger: {
      isAttached: () => true,
      attach: () => {},
      on: vi.fn(),
      sendCommand: vi.fn(async (method: string) => {
        commands.push(method)
        if (refuse.includes(method)) throw new Error(`refused: ${method}`)
        return {}
      })
    }
  }
  return { contents: fake as unknown as WebContents, commands }
}

const IPHONE = { width: 390, height: 844, mobile: true, scale: 0.8 }

describe('taille posée par le CDP (fiche 295)', () => {
  it('tactile refusé après la taille : la taille posée est notée', async () => {
    const { contents: page } = contents(['Emulation.setTouchEmulationEnabled'])
    const tab = new CdpTab(page)
    await expect(tab.emulate(IPHONE)).rejects.toThrow('refused')
    expect(tab.emulation).toEqual(IPHONE)
  })

  it('taille refusée : rien de noté, le tactile n’est pas demandé', async () => {
    const { contents: page, commands } = contents(['Emulation.setDeviceMetricsOverride'])
    const tab = new CdpTab(page)
    await expect(tab.emulate(IPHONE)).rejects.toThrow('refused')
    expect(tab.emulation).toBeUndefined()
    expect(commands).not.toContain('Emulation.setTouchEmulationEnabled')
  })

  it('retour à la largeur du panneau : noté dès l’effacement, même si le tactile échoue', async () => {
    const { contents: page } = contents(['Emulation.setTouchEmulationEnabled'])
    const tab = new CdpTab(page)
    tab.emulation = IPHONE
    await expect(tab.emulate(undefined)).rejects.toThrow('refused')
    expect(tab.emulation).toBeUndefined()
  })

  it('effacement refusé : la taille reste notée', async () => {
    const { contents: page } = contents(['Emulation.clearDeviceMetricsOverride'])
    const tab = new CdpTab(page)
    tab.emulation = IPHONE
    await expect(tab.emulate(undefined)).rejects.toThrow('refused')
    expect(tab.emulation).toEqual(IPHONE)
  })
})

/** Page simulée qui garde ses écouteurs (évènements d'Electron et du débogueur). */
function listening() {
  const on: Record<string, ((...args: unknown[]) => void)[]> = {}
  const dbg: Record<string, ((...args: unknown[]) => void)[]> = {}
  const fake = {
    on: (event: string, listener: (...args: unknown[]) => void) => {
      ;(on[event] ??= []).push(listener)
      return fake
    },
    loadURL: vi.fn(async () => {}),
    debugger: {
      isAttached: () => true,
      attach: () => {},
      on: (event: string, listener: (...args: unknown[]) => void) => {
        ;(dbg[event] ??= []).push(listener)
      },
      sendCommand: vi.fn(async () => ({}))
    }
  }
  const fire = (event: string, ...args: unknown[]) => {
    for (const listener of on[event] ?? []) listener(...args)
  }
  const fireDebugger = (event: string, ...args: unknown[]) => {
    for (const listener of dbg[event] ?? []) listener(...args)
  }
  return { contents: fake as unknown as WebContents, fire, fireDebugger }
}

describe('l’hôte n’est prévenu que d’un vrai changement (fiche 295, revue du second passage)', () => {
  it('la même taille, le même tactile, le même thème reposés : `onTaken` ne vient pas', async () => {
    const { contents: page } = contents([])
    const tab = new CdpTab(page)
    const taken = vi.fn()
    tab.onTaken = taken
    await tab.emulate(IPHONE)
    // Taille, puis tactile : deux prises neuves.
    expect(taken).toHaveBeenCalledTimes(2)
    await tab.emulate(IPHONE)
    await tab.emulate({ ...IPHONE })
    expect(taken).toHaveBeenCalledTimes(2)
    await tab.setColorScheme('dark')
    await tab.setColorScheme('dark')
    expect(taken).toHaveBeenCalledTimes(3)
    await tab.emulate(undefined)
    await tab.emulate(undefined)
    expect(taken).toHaveBeenCalledTimes(5)
    await tab.setColorScheme(undefined)
    await tab.setColorScheme(undefined)
    expect(taken).toHaveBeenCalledTimes(6)
  })
})

describe('boîte de la page oubliée quand elle ne peut plus bloquer (fiche 295, revue du second passage)', () => {
  it.each([
    ['page plantée', 'render-process-gone'],
    ['nouveau document dans la frame principale', 'did-navigate'],
    ['débogueur détaché', 'detach']
  ])(
    '%s : la boîte est oubliée, sans réponse inventée ; les commandes repartent',
    async (_, event) => {
      const { contents: page, fire, fireDebugger } = listening()
      const tab = new CdpTab(page)
      await tab.whenReady()
      const changes: unknown[] = []
      tab.dialogs.onChange = (dialog) => changes.push(dialog)
      fireDebugger('message', {}, 'Page.javascriptDialogOpening', { type: 'alert', message: 'x' })
      expect(tab.dialogs.current).toEqual({ type: 'alert', message: 'x' })
      await expect(tab.emulate(IPHONE)).rejects.toThrow('alert')
      if (event === 'detach') fireDebugger('detach', {}, 'target closed')
      else fire(event, {}, 'http://127.0.0.1/autre')
      expect(tab.dialogs.current).toBeUndefined()
      expect(changes).toEqual([{ type: 'alert', message: 'x' }, undefined])
      expect(tab.dialogs.takeAnswers()).toEqual([])
      await tab.emulate(IPHONE)
      expect(tab.emulation).toEqual(IPHONE)
      // Sans boîte ouverte : rien à oublier, personne n'est prévenu.
      if (event === 'detach') fireDebugger('detach', {}, 'target closed')
      else fire(event, {}, 'http://127.0.0.1/autre')
      expect(changes).toHaveLength(2)
    }
  )
})

describe('dimensions prises par Chromium (`metricsTaken`, revue du quatrième passage)', () => {
  it('comptées à chaque taille, type d’écran, réduction ou effacement neufs ; jamais pour le thème', async () => {
    const { contents: page } = contents([])
    const tab = new CdpTab(page)
    await tab.emulate(IPHONE)
    expect(tab.metricsTaken).toBe(1)
    await tab.emulate(IPHONE)
    await tab.setColorScheme('dark')
    expect(tab.metricsTaken).toBe(1)
    await tab.emulate({ ...IPHONE, mobile: false })
    expect(tab.metricsTaken).toBe(2)
    await tab.emulate({ ...IPHONE, mobile: false, scale: 0.7 })
    expect(tab.metricsTaken).toBe(3)
    await tab.emulate(undefined)
    expect(tab.metricsTaken).toBe(4)
  })
})
