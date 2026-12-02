import { describe, expect, it } from 'vitest'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import { SimulatorBoot } from './simulator-boot'
import { MACOS_FEATURES } from '../test-platform'

const ok = (out = '') => ({ code: 0, stdout: Buffer.from(out), stderr: '' })

const RUNTIME = (name: string, platform = 'iOS') => ({
  identifier: `com.apple.CoreSimulator.SimRuntime.${name.replace(/[ .]/g, '-')}`,
  platform,
  name,
  isAvailable: true
})

/**
 * Faux `xcode-select` et `xcrun` : `developer` vide = rien de choisi ; `devices` par runtime ;
 * `listFails` : `simctl list` en erreur (licence, CoreSimulator…). Chaque appel est noté.
 */
function setup(
  options: {
    developer?: string
    devices?: Record<string, { udid: string; name: string; state?: string; type?: string }[]>
    runtimes?: ReturnType<typeof RUNTIME>[]
    listFails?: string
    platform?: NodeJS.Platform
  } = {}
) {
  const calls: string[] = []
  const run: Run = async (file, args) => {
    calls.push([file, ...args].join(' '))
    if (file === 'xcode-select')
      return ok(`${options.developer ?? '/X/Xcode.app/Contents/Developer'}\n`)
    if (file !== 'xcrun') return { code: 1, stdout: Buffer.alloc(0), stderr: 'inattendu' }
    if (options.listFails) return { code: 1, stdout: Buffer.alloc(0), stderr: options.listFails }
    if (args[2] === 'runtimes') return ok(JSON.stringify({ runtimes: options.runtimes ?? [] }))
    const devices = Object.fromEntries(
      Object.entries(options.devices ?? {}).map(([runtime, list]) => [
        `com.apple.CoreSimulator.SimRuntime.${runtime}`,
        list.map((d) => ({
          udid: d.udid,
          name: d.name,
          state: d.state ?? 'Shutdown',
          isAvailable: true,
          ...(d.type ? { deviceTypeIdentifier: d.type } : {})
        }))
      ])
    )
    return ok(JSON.stringify({ devices }))
  }
  const manager = new SimulatorManager({
    run,
    axeBinary: undefined,
    resize: (_j, width, height) => ({ data: '', width, height, sourceWidth: 1, sourceHeight: 1 }),
    emitState: () => {}
  })
  const boot = new SimulatorBoot({
    manager,
    run,
    xcrun: 'xcrun',
    home: '/Users/u',
    env: { BOBINE_XCODE_SEARCH: '/apps' },
    exists: (path) => path !== '/supprime/Contents/Developer',
    platform: options.platform ?? 'darwin'
  })
  return { boot, manager, calls }
}

const DEVICES = {
  'iOS-18-6': [{ udid: 'OLD', name: 'iPhone 16' }],
  'iOS-26-5': [
    {
      udid: 'PAD',
      name: 'iPad Pro 13-inch (M5)',
      type: 'com.apple.CoreSimulator.SimDeviceType.iPad-Pro'
    },
    { udid: 'PRO', name: 'iPhone 17 Pro' },
    { udid: 'P17', name: 'iPhone 17' }
  ],
  'watchOS-12-0': [{ udid: 'WATCH', name: 'Apple Watch' }]
}

describe.skipIf(!MACOS_FEATURES)('démarrer un simulateur depuis le panneau (fiche 324)', () => {
  it('catalogue : iOS seulement, plus récent d’abord, iPhone puis iPad, premier iPhone proposé', async () => {
    const { boot } = setup({ devices: DEVICES })
    const catalog = await boot.catalog('c1')
    expect(catalog.tools).toBe('ok')
    expect(catalog.devices.map((d) => [d.name, d.group, d.kind])).toEqual([
      ['iPhone 17', 'iOS 26.5', 'phone'],
      ['iPhone 17 Pro', 'iOS 26.5', 'phone'],
      ['iPad Pro 13-inch (M5)', 'iOS 26.5', 'tablet'],
      ['iPhone 16', 'iOS 18.6', 'phone']
    ])
    expect(catalog.preferred).toBe('P17')
  })

  it('proposé d’office : l’appareil de la conversation, sinon le dernier démarré depuis le panneau', async () => {
    const { boot, manager } = setup({ devices: DEVICES })
    await boot.start('c2', 'OLD', 'panel')
    expect((await boot.catalog('c1')).preferred).toBe('OLD')
    manager.select('c1', 'PRO')
    expect((await boot.catalog('c1')).preferred).toBe('PRO')
  })

  it('plateforme iOS absente, ou présente sans simulateur', async () => {
    expect((await setup({ devices: {}, runtimes: [] }).boot.catalog('c1')).tools).toBe(
      'no-ios-platform'
    )
    expect(
      (await setup({ devices: {}, runtimes: [RUNTIME('iOS 26.5')] }).boot.catalog('c1')).tools
    ).toBe('no-simulator')
  })

  it('`simctl list` en erreur : état « error » avec la dernière ligne et la sortie', async () => {
    const { boot } = setup({ listFails: 'xcrun: error: unable to find utility "simctl"\nfin' })
    expect(await boot.catalog('c1')).toMatchObject({
      tools: 'error',
      said: expect.stringContaining('fin')
    })
  })

  it('Xcode pas choisi : catalogue sans `xcrun`, panneau refusé, état sans `xcrun` (C16)', async () => {
    const { boot, manager, calls } = setup({ developer: '/Library/Developer/CommandLineTools' })
    expect((await boot.catalog('c1')).tools).toBe('no-xcode')
    expect(await boot.start('c1', 'P17', 'panel')).toBeUndefined()
    const state = await manager.state('c1')
    expect(state.device).toBeNull()
    expect(calls.filter((c) => c.startsWith('xcrun'))).toEqual([])
  })

  it('Xcode choisi puis supprimé : comme absent', async () => {
    const { boot } = setup({ developer: '/supprime/Contents/Developer' })
    expect((await boot.catalog('c1')).tools).toBe('no-xcode')
  })

  it('hors macOS : jamais `xcode-select` (revue 324-1)', async () => {
    const { boot, calls } = setup({ platform: 'linux' })
    expect(await boot.toolsReady()).toBe(false)
    expect(calls).toEqual([])
  })
})
