import { describe, expect, it, vi } from 'vitest'
import {
  deviceHandlers,
  type AndroidController,
  type DeviceBootController,
  type SimulatorController
} from './device-ipc'
import { ANDROID_STUDIO_PAGE, openDeviceTarget, XCODE_APP_STORE } from './device-open'
import { TurnRefused } from './simulator/driver'
import { SIMULATOR_TURN_REFUSED } from '@shared/simulator'

const bootController = (): DeviceBootController => ({
  catalog: vi.fn(async () => ({ tools: 'ok' as const, devices: [], canOpenIde: true })),
  boot: vi.fn(async () => true),
  stopBoot: vi.fn(async () => true),
  waitMore: vi.fn(),
  select: vi.fn(async () => true),
  shutdown: vi.fn(async () => true)
})

function setup(withSimulatorBoot = true) {
  const simulatorBoot = bootController()
  const androidBoot = bootController()
  const open = vi.fn(async () => {})
  const handlers = deviceHandlers(
    { ...(withSimulatorBoot ? { boot: simulatorBoot } : {}) } as unknown as SimulatorController,
    { boot: androidBoot } as unknown as AndroidController,
    open
  )
  const call = (channel: string, ...args: unknown[]) =>
    (handlers as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[channel]?.(
      ...args
    )
  return { call, simulatorBoot, androidBoot, open }
}

describe('canaux du démarrage depuis le panneau (fiche 324)', () => {
  it('relaie conversation et appareil, vérifiés', async () => {
    const t = setup()
    await t.call('simulator:boot', 'c1', 'U1')
    expect(t.simulatorBoot.boot).toHaveBeenCalledWith('c1', 'U1')
    await t.call('android:stopBoot', 'c1', 'Pixel')
    expect(t.androidBoot.stopBoot).toHaveBeenCalledWith('c1', 'Pixel')
    await t.call('android:waitMore', 'Pixel')
    expect(t.androidBoot.waitMore).toHaveBeenCalledWith('Pixel')
    await t.call('simulator:shutdown', 'c1', 'U1')
    expect(t.simulatorBoot.shutdown).toHaveBeenCalledWith('c1', 'U1')
    await expect(t.call('simulator:boot', 'c1', '')).rejects.toThrow('device')
    await expect(t.call('android:select', 42, 'x')).rejects.toThrow('id')
  })

  it('hors macOS (pas de démarrage iOS) : canaux du simulateur refusés', async () => {
    const t = setup(false)
    await expect(t.call('simulator:catalog', 'c1')).rejects.toThrow('Indisponible')
    await expect(t.call('android:catalog', 'c1')).resolves.toMatchObject({ tools: 'ok' })
  })

  it('ouvrir : seulement les quatre cibles nommées', async () => {
    const t = setup()
    await t.call('device:open', 'appStoreXcode')
    expect(t.open).toHaveBeenCalledWith('appStoreXcode')
    await expect(t.call('device:open', 'https://exemple.test')).rejects.toThrow('target')
  })

  it('pages ouvertes : App Store pour Xcode, site d’Android Studio ; rien installé', async () => {
    const openers = {
      openPath: vi.fn(async () => ''),
      openExternal: vi.fn(async () => {}),
      launch: vi.fn()
    }
    await openDeviceTarget('appStoreXcode', openers)
    await openDeviceTarget('androidStudioPage', openers)
    expect(openers.openExternal.mock.calls).toEqual([[XCODE_APP_STORE], [ANDROID_STUDIO_PAGE]])
    expect(openers.openPath).not.toHaveBeenCalled()
  })
})

describe('doigt en direct et moteurs (fiche 336)', () => {
  const handlers = (simulator: Partial<SimulatorController>) => {
    const h = deviceHandlers(
      simulator as SimulatorController,
      {} as unknown as AndroidController
    ) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>
    return (channel: string, ...args: unknown[]) => h[channel]?.(...args)
  }

  it('touch : phase et point vérifiés, puis relayés', async () => {
    const touch = vi.fn(async () => {})
    const call = handlers({ touch })
    await call('simulator:touch', 'c1', 'down', 10.5, 20)
    expect(touch).toHaveBeenCalledWith('c1', 'down', { x: 10.5, y: 20 })
    await expect(call('simulator:touch', 'c1', 'drag', 1, 1)).rejects.toThrow('phase')
    await expect(call('simulator:touch', 'c1', 'move', Number.NaN, 1)).rejects.toThrow('point')
    await expect(call('simulator:touch', '', 'up', 1, 1)).rejects.toThrow('id')
  })

  it('touch sans moteur qui le permet : refusé ; moteurs absents : liste vide', async () => {
    const call = handlers({})
    await expect(call('simulator:touch', 'c1', 'down', 1, 1)).rejects.toThrow('Indisponible')
    await expect(call('simulator:drivers')).resolves.toEqual({ drivers: [], auto: 'axe' })
  })
})

describe('rotation et posture : refus rendus au panneau par leur raison (fiche 343, m5)', () => {
  it('refus connu : raison seule (le panneau la traduit) ; autre erreur : telle quelle', async () => {
    const simulator = {
      rotate: vi.fn(async () => {
        throw new TurnRefused('recording', 'A video recording is in progress…')
      }),
      posture: vi.fn(async () => {
        throw new Error('helper crashed')
      })
    } as unknown as SimulatorController
    const handlers = deviceHandlers(
      simulator,
      { boot: bootController() } as unknown as AndroidController,
      vi.fn(async () => {})
    ) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>
    await expect(handlers['simulator:rotate']?.('c1', 'left')).rejects.toThrow(
      `${SIMULATOR_TURN_REFUSED}:recording`
    )
    await expect(handlers['simulator:posture']?.('c1', 'open')).rejects.toThrow('helper crashed')
  })
})
