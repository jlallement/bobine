import { describe, expect, it, vi } from 'vitest'
import type { Run } from './run'
import { fixedEngine } from './engine'
import { FakeDriver } from './fake-driver'
import { SimulatorManager } from './simulator-manager'
import { SimulatorBoot } from './simulator-boot'
import { MACOS_FEATURES } from '../test-platform'
import type { SimulatorState } from '@shared/simulator'

/** Moteur du simulateur absent de cette version : touchers indisponibles, captures seules. */
function withoutEngine(): FakeDriver {
  const driver = new FakeDriver()
  driver.checkResult = { ok: false, problem: 'missing' }
  return driver
}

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
    /** `simctl bootstatus` ne dit jamais prêt ; `simctl boot` passe l'appareil à « Booted ». */
    neverReady?: boolean
    /** Nombre de prochains `simctl list devices` en erreur (CoreSimulatorService passager). */
    listErrors?: number
    /** UDID dont `simctl boot` échoue. */
    bootFails?: string[]
    /** Réponse de `simctl boot` (sortie d'erreur, code 149), comme celle d'un appareil `Booting`. */
    bootSays?: string
    /** Horloge (démarrages vus ailleurs) et délai de C12. */
    clock?: { t: number }
    timeoutMs?: number
    /** `simctl io screenshot` ne répond pas (simulateur qui ne dessine pas encore). */
    screenshotHangs?: boolean
    /** `simctl io screenshot` échoue aussitôt. */
    screenshotFails?: boolean
    /** Captures retenues : l'essai les termine (`release`). */
    screenshotHeld?: boolean
    /** Horloge monotone du gestionnaire (délai de nouvelle tentative). */
    monotonic?: { t: number }
    /** Programmateur des nouvelles tentatives de mesure (sinon `setTimeout`). */
    scheduleRetry?: (retry: () => void, ms: number) => void
  } = {}
) {
  const calls: string[] = []
  const emitted: SimulatorState[] = []
  const held: (() => void)[] = []
  const run: Run = async (file, args) => {
    calls.push([file, ...args].join(' '))
    if (file === 'xcode-select')
      return ok(`${options.developer ?? '/X/Xcode.app/Contents/Developer'}\n`)
    if (file !== 'xcrun') return { code: 1, stdout: Buffer.alloc(0), stderr: 'inattendu' }
    if (options.listFails) return { code: 1, stdout: Buffer.alloc(0), stderr: options.listFails }
    if (options.screenshotHangs && args[1] === 'io') return new Promise(() => {})
    if (options.screenshotFails && args[1] === 'io') {
      return { code: 1, stdout: Buffer.alloc(0), stderr: 'Timeout waiting for screen surfaces' }
    }
    if (options.screenshotHeld && args[1] === 'io') {
      await new Promise<void>((resolve) => held.push(resolve))
    }
    if (args[2] === 'runtimes') return ok(JSON.stringify({ runtimes: options.runtimes ?? [] }))
    if (args[1] === 'list' && options.listErrors) {
      options.listErrors--
      const stderr = 'CoreSimulatorService connection became invalid.'
      return { code: 1, stdout: Buffer.alloc(0), stderr }
    }
    if (args[1] === 'boot' && options.bootSays) {
      return { code: 149, stdout: Buffer.alloc(0), stderr: options.bootSays }
    }
    if (args[1] === 'boot' && options.bootFails?.includes(args[2] ?? '')) {
      return { code: 1, stdout: Buffer.alloc(0), stderr: 'Unable to boot device in current state.' }
    }
    if (options.neverReady && args[1] === 'boot') {
      for (const list of Object.values(options.devices ?? {}))
        for (const d of list) if (d.udid === args[2]) d.state = 'Booted'
      return ok()
    }
    if (options.neverReady && args[1] === 'bootstatus')
      return { code: 1, stdout: Buffer.alloc(0), stderr: 'Waiting on device' }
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
  const clock = options.clock
  const manager = new SimulatorManager({
    run,
    // Sans moteur utilisable : l'écran se mesure par capture, ce que ces essais suivent.
    engine: fixedEngine(withoutEngine()),
    resize: (_j, width, height) => ({
      data: '',
      width,
      height,
      sourceWidth: 1206,
      sourceHeight: 2622
    }),
    emitState: (state) => emitted.push(state),
    ...(options.monotonic ? { monotonic: () => options.monotonic?.t ?? 0 } : {}),
    ...(options.scheduleRetry ? { scheduleRetry: options.scheduleRetry } : {})
  })
  const boot = new SimulatorBoot({
    manager,
    run,
    xcrun: 'xcrun',
    home: '/Users/u',
    env: { BOBINE_XCODE_SEARCH: '/apps' },
    exists: (path) => path !== '/supprime/Contents/Developer',
    platform: options.platform ?? 'darwin',
    roundMs: 10,
    ...(clock ? { now: () => clock.t } : {}),
    ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
  })
  const release = () => held.splice(0).forEach((resolve) => resolve())
  return { boot, manager, calls, emitted, release }
}

/** Laisse les chaînes de promesses (relecture, mesure, prévenir l'onglet) aller au bout. */
const settle = async () => {
  for (let i = 0; i < 30; i++) await new Promise((resolve) => setImmediate(resolve))
}

/** Appareils du faux `simctl`, par runtime (état modifiable en cours d'essai). */
type DeviceList = Record<string, { udid: string; name: string; state?: string; type?: string }[]>

/** Change l'état d'un appareil du faux `simctl` (ouvert ou fermé ailleurs). */
const setState = (devices: DeviceList, udid: string, state: string) => {
  for (const list of Object.values(devices))
    for (const d of list) if (d.udid === udid) d.state = state
}

/** Dans l'ordre de `simctl` (celui d'Xcode, d'Apple), qui n'est pas l'ordre alphabétique. */
const DEVICES = {
  'iOS-18-6': [{ udid: 'OLD', name: 'iPhone 16' }],
  'iOS-26-5': [
    { udid: 'P17', name: 'iPhone 17' },
    { udid: 'PRO', name: 'iPhone 17 Pro' },
    { udid: 'MAX', name: 'iPhone 17 Pro Max' },
    { udid: 'AIR', name: 'iPhone Air' },
    { udid: 'E16', name: 'iPhone 16e' },
    {
      udid: 'PAD',
      name: 'iPad Pro 13-inch (M5)',
      type: 'com.apple.CoreSimulator.SimDeviceType.iPad-Pro'
    }
  ],
  'watchOS-12-0': [{ udid: 'WATCH', name: 'Apple Watch' }]
}

/** Le temps passe comme dans l'onglet ouvert : l'état est relu toutes les 3 s (C22). */
async function readUntil(
  manager: { state: (id: string) => Promise<unknown> },
  clock: { t: number },
  to: number
) {
  while (clock.t < to) {
    clock.t = Math.min(to, clock.t + 3000)
    await manager.state('c1')
  }
}

describe.skipIf(!MACOS_FEATURES)('démarrer un simulateur depuis le panneau (fiche 324)', () => {
  it('catalogue : iOS seulement, plus récent d’abord, dans l’ordre d’Xcode ; premier iPhone proposé (décision du 2026-12-04)', async () => {
    const { boot } = setup({ devices: DEVICES })
    const catalog = await boot.catalog('c1')
    expect(catalog.tools).toBe('ok')
    expect(catalog.devices.map((d) => [d.name, d.group, d.kind])).toEqual([
      ['iPhone 17', 'iOS 26.5', 'phone'],
      ['iPhone 17 Pro', 'iOS 26.5', 'phone'],
      ['iPhone 17 Pro Max', 'iOS 26.5', 'phone'],
      ['iPhone Air', 'iOS 26.5', 'phone'],
      ['iPhone 16e', 'iOS 26.5', 'phone'],
      ['iPad Pro 13-inch (M5)', 'iOS 26.5', 'tablet'],
      ['iPhone 16', 'iOS 18.6', 'phone']
    ])
    expect(catalog.preferred).toBe('P17')
  })

  it('premier iPhone d’Xcode proposé, même quand un iPad le précède ou qu’un autre est démarré', async () => {
    const { boot } = setup({
      devices: {
        'iOS-26-5': [
          { udid: 'PAD', name: 'iPad Air', type: 'com.apple.CoreSimulator.SimDeviceType.iPad-Air' },
          { udid: 'PRO', name: 'iPhone 17 Pro' },
          { udid: 'E16', name: 'iPhone 16e', state: 'Booted' }
        ]
      }
    })
    const catalog = await boot.catalog('c1')
    expect(catalog.devices.map((d) => d.id)).toEqual(['PAD', 'PRO', 'E16'])
    expect(catalog.preferred).toBe('PRO')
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

  it('`simctl list` en erreur : état « error » avec la dernière ligne utile et toute la sortie', async () => {
    const stderr =
      'An error was encountered processing the command (domain=com.apple.CoreSimulator.SimError, code=2):\nUnable to locate device set.'
    const { boot } = setup({ listFails: stderr })
    expect(await boot.catalog('c1')).toMatchObject({
      tools: 'error',
      said: 'Unable to locate device set.',
      detail: expect.stringContaining('code=2):\nUnable to locate device set.')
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

  it('Xcode pas choisi : l’état le dit (`toolsMissing`), pour que l’onglet relise le catalogue quand Xcode arrive (fiche 324, C22)', async () => {
    const missing = setup({ developer: '/Library/Developer/CommandLineTools' })
    expect((await missing.manager.state('c1')).toolsMissing).toBe(true)
    const ready = setup({ devices: DEVICES })
    expect((await ready.manager.state('c1')).toolsMissing).toBeUndefined()
  })

  it('le panneau démarre un autre appareil : l’échec du précédent est oublié pour la conversation (C13, C26)', async () => {
    const { boot } = setup({ devices: DEVICES, bootFails: ['P17'] })
    await boot.start('c1', 'P17', 'panel')
    expect(await boot.queue.wait('P17', 2000)).toBe('failed')
    expect(boot.view('c1')?.status).toBe('failed')
    await boot.start('c1', 'PRO', 'panel')
    expect(await boot.queue.wait('PRO', 2000)).toBe('ready')
    // Prêt : plus rien à montrer, et surtout pas l'ancien échec.
    expect(boot.view('c1')).toBeUndefined()
  })

  it('un démarrage depuis le panneau ou l’agent oublie l’appareil mémorisé (fiche 336)', async () => {
    const { boot, manager } = setup({ devices: DEVICES })
    const forgotten: string[] = []
    const forget = manager.forget.bind(manager)
    manager.forget = (udid) => (forgotten.push(udid), forget(udid))
    await boot.start('c1', 'PRO', 'panel')
    expect(await boot.queue.wait('PRO', 2000)).toBe('ready')
    expect(forgotten).toContain('PRO')
  })

  it('Xcode choisi puis supprimé : comme absent', async () => {
    const { boot } = setup({ developer: '/supprime/Contents/Developer' })
    expect((await boot.catalog('c1')).tools).toBe('no-xcode')
  })

  it('simulateur éteint ailleurs pendant le démarrage : échec, et une nouvelle demande relance (revue 324-1b, b2)', async () => {
    const pro: { udid: string; name: string; state?: string } = {
      udid: 'PRO',
      name: 'iPhone 17 Pro'
    }
    const devices = { 'iOS-26-5': [pro] }
    const { boot, calls } = setup({ devices, neverReady: true })
    const first = await boot.start('c1', 'PRO', 'agent')
    await vi.waitFor(() => expect(calls).toContain('xcrun simctl bootstatus PRO'))
    // Fermé dans Xcode (ou `simctl shutdown` ailleurs) : il repasse « Shutdown ».
    pro.state = 'Shutdown'
    expect(await boot.queue.wait('PRO', 5000)).toBe('failed')
    expect((await first?.done)?.outcome).toBe('failed')
    expect(boot.view('c1')?.reason?.key).toBe('deviceStart.reason.closed')
    const boots = () => calls.filter((c) => c === 'xcrun simctl boot PRO').length
    expect(boots()).toBe(1)
    await boot.start('c1', 'PRO', 'panel')
    await vi.waitFor(() => expect(boots()).toBe(2))
  })

  it('`simctl list` en erreur une fois pendant le démarrage : le démarrage continue (revue 324-inc2, M2)', async () => {
    const pro: { udid: string; name: string; state?: string } = {
      udid: 'PRO',
      name: 'iPhone 17 Pro'
    }
    const options = { devices: { 'iOS-26-5': [pro] }, neverReady: true, listErrors: 0 }
    const { boot, calls } = setup(options)
    await boot.start('c1', 'PRO', 'agent')
    await vi.waitFor(() => expect(calls).toContain('xcrun simctl bootstatus PRO'))
    options.listErrors = 1
    const lists = () => calls.filter((c) => c === 'xcrun simctl list devices available -j').length
    const before = lists()
    // L'erreur est rendue, puis une relecture réussie : l'appareil démarre toujours.
    await vi.waitFor(() => expect(lists()).toBeGreaterThanOrEqual(before + 2), { timeout: 5000 })
    expect(boot.view('c1')?.status).toBe('booting')
    options.neverReady = false
    expect(await boot.queue.wait('PRO', 5000)).toBe('ready')
  })

  it('démarrage vu ailleurs (Xcode, terminal) : « en train de démarrer », temps compté depuis que Bobine le voit (C10)', async () => {
    const clock = { t: 1000 }
    const pro: { udid: string; name: string; state?: string } = {
      udid: 'PRO',
      name: 'iPhone 17 Pro',
      state: 'Booting'
    }
    const { manager } = setup({ devices: { 'iOS-26-5': [pro] }, clock })
    // Aucun appareil choisi, aucun démarré : celui qui démarre ailleurs est montré.
    expect((await manager.state('c1')).boot).toEqual({
      id: 'PRO',
      name: 'iPhone 17 Pro',
      origin: 'outside',
      seenAt: 1000,
      status: 'booting',
      canStop: false
    })
    await readUntil(manager, clock, 9000)
    expect((await manager.state('c1')).boot?.seenAt).toBe(1000)
    // Démarré : plus rien d'« ailleurs » ; un nouveau démarrage repart de zéro.
    pro.state = 'Booted'
    expect((await manager.state('c1')).boot).toBeUndefined()
    pro.state = 'Booting'
    expect((await manager.state('c1')).boot?.seenAt).toBe(9000)
  })

  it('vu ailleurs au-delà du délai : « toujours pas prêt », jamais d’« Arrêter », « Attendre encore » relance le délai (C10, C12, décision du 2026-12-04)', async () => {
    const clock = { t: 0 }
    const pro: { udid: string; name: string; state?: string } = {
      udid: 'PRO',
      name: 'iPhone 17 Pro',
      state: 'Booting'
    }
    const { manager, boot, calls } = setup({
      devices: { 'iOS-26-5': [pro] },
      clock,
      timeoutMs: 60_000
    })
    manager.select('c1', 'PRO')
    expect((await manager.state('c1')).boot?.canStop).toBe(false)
    await readUntil(manager, clock, 61_000)
    expect((await manager.state('c1')).boot).toMatchObject({ status: 'timeout', canStop: false })
    // Bobine n'éteint jamais un démarrage qu'elle n'a pas lancé, même si on le lui demande.
    expect(await boot.stopBoot('c1', 'PRO')).toBe(false)
    expect(calls).not.toContain('xcrun simctl shutdown PRO')
    boot.waitMore('PRO')
    expect((await manager.state('c1')).boot).toMatchObject({ status: 'booting', seenAt: 0 })
  })

  it('vu ailleurs : un appareil déjà démarré pour la conversation l’emporte ; celui d’une autre conversation est « ailleurs » avec son vrai début (C10, C22)', async () => {
    const clock = { t: 5 }
    const pro = { udid: 'PRO', name: 'iPhone 17 Pro', state: 'Booting' }
    const devices = { 'iOS-26-5': [{ udid: 'P17', name: 'iPhone 17', state: 'Booted' }, pro] }
    const { manager, boot } = setup({ devices, clock, neverReady: true })
    expect((await manager.state('c1')).boot).toBeUndefined()
    // c2 démarre PRO depuis son panneau ; c1 l'a choisi : il le voit démarrer « ailleurs ».
    pro.state = 'Shutdown'
    await boot.start('c2', 'PRO', 'panel')
    manager.select('c1', 'PRO')
    await vi.waitFor(async () =>
      expect((await manager.state('c1')).boot).toMatchObject({
        id: 'PRO',
        origin: 'outside',
        status: 'booting',
        canStop: false
      })
    )
    await boot.stopBoot('c2', 'PRO')
  })

  it('« Démarrer » un simulateur déjà `Booting` (lancé dans Xcode) : le démarrage le rejoint, jamais un échec (revue 324-inc3, B2)', async () => {
    const booting = 'Unable to boot device in current state: Booting'
    const pro = { udid: 'PRO', name: 'iPhone 17 Pro', state: 'Booting' }
    const { boot, calls } = setup({ devices: { 'iOS-26-5': [pro] }, bootSays: booting })
    await boot.start('c1', 'PRO', 'panel')
    expect(await boot.queue.wait('PRO', 2000)).toBe('ready')
    expect(calls).not.toContain('xcrun simctl boot PRO')
    // L'état change entre la lecture et l'appel : la même réponse est tolérée.
    const race = setup({
      devices: { 'iOS-26-5': [{ udid: 'PRO', name: 'iPhone 17 Pro', state: 'Shutdown' }] },
      bootSays: booting
    })
    await race.boot.start('c1', 'PRO', 'panel')
    expect(await race.boot.queue.wait('PRO', 2000)).toBe('ready')
  })

  it('sortie de `simctl` énorme : bornée à 64 Kio, la fin gardée (revue 324-inc3, m1)', async () => {
    const huge = `${'ligne de bruit\n'.repeat(20_000)}Unable to locate device set.`
    const { boot } = setup({ listFails: huge })
    const catalog = await boot.catalog('c1')
    expect(catalog.detail?.length).toBeLessThanOrEqual(64 * 1024 + 2)
    expect(catalog.detail?.startsWith('…\n')).toBe(true)
    expect(catalog.said).toBe('Unable to locate device set.')
  })

  it('état relu pendant la fin d’un démarrage (« Booted », `bootstatus` pas prêt) : rendu tout de suite, sans capture (onglets, 2026-12-05)', async () => {
    const { boot, manager, calls } = setup({
      devices: structuredClone(DEVICES),
      neverReady: true,
      screenshotHangs: true
    })
    await boot.start('c1', 'PRO', 'panel')
    await vi.waitFor(() => expect(calls).toContain('xcrun simctl boot PRO'))
    // L'onglet revient : `getState` répond avec le démarrage en cours. La capture du faux `simctl`
    // ne répond jamais : si l'état la demandait, l'essai resterait bloqué (délai de Vitest).
    const state = await manager.state('c1')
    expect(state.boot).toMatchObject({ id: 'PRO', status: 'booting' })
    expect(state.screen).toBeNull()
    expect(calls.some((c) => c.includes('simctl io'))).toBe(false)
  })

  it('simulateur démarré ailleurs, « Booted » mais pas prêt : l’état répond tout de suite, l’écran se mesure en arrière-plan (revue 324-onglets, M2)', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const { manager, calls } = setup({ devices, screenshotHangs: true })
    manager.select('c1', 'PRO')
    // La capture ne répond jamais : si l'état l'attendait, l'essai resterait bloqué.
    const state = await manager.state('c1')
    expect(state.device?.udid).toBe('PRO')
    expect(state.screen).toBeNull()
    expect(state.boot).toBeUndefined()
    // Une seule mesure en cours, même relue plusieurs fois (relecture de 3 s de l'onglet).
    const captures = () => calls.filter((c) => c.includes('simctl io')).length
    await vi.waitFor(() => expect(captures()).toBe(1))
    await manager.state('c1')
    await manager.state('c1')
    await new Promise((resolve) => setImmediate(resolve))
    expect(captures()).toBe(1)
  })

  it('deux conversations sur le même appareil pendant la mesure : les deux reçoivent la taille (revue 324-onglets-2, M-A)', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const { manager, emitted, calls, release } = setup({ devices, screenshotHeld: true })
    manager.select('c1', 'PRO')
    manager.select('c2', 'PRO')
    await manager.state('c1')
    await vi.waitFor(() => expect(calls.filter((c) => c.includes('simctl io')).length).toBe(1))
    await manager.state('c2')
    release()
    await vi.waitFor(() => {
      const measured = (id: string) =>
        emitted.some((e) => e.conversationId === id && e.screen !== null)
      expect([measured('c1'), measured('c2')]).toEqual([true, true])
    })
    expect(calls.filter((c) => c.includes('simctl io')).length).toBe(1)
  })

  it('mesure ratée : retenue, l’onglet le sait ; pas de nouvelle tentative avant 5 s (horloge monotone), puis une (revue 324-onglets-2, M-A, m-1, m-2)', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const clock = { t: 1000 }
    const { manager, emitted, calls } = setup({ devices, screenshotFails: true, monotonic: clock })
    manager.select('c1', 'PRO')
    const captures = () => calls.filter((c) => c.includes('simctl io')).length
    await manager.state('c1')
    await vi.waitFor(() => expect(emitted.at(-1)?.screenUnreadable).toBe(true))
    expect(captures()).toBe(1)
    // Relu tout de suite (relecture de l'onglet) : l'échec est retenu, pas de nouvelle capture.
    clock.t += 4999
    expect((await manager.state('c1')).screenUnreadable).toBe(true)
    await new Promise((resolve) => setImmediate(resolve))
    expect(captures()).toBe(1)
    // Après le délai : une nouvelle tentative.
    clock.t += 1
    await manager.state('c1')
    await vi.waitFor(() => expect(captures()).toBe(2))
  })

  it('mesure ratée : le main la retente seul après le délai, sans relecture de l’onglet (revue 324-onglets-2, m-3)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      const devices: DeviceList = structuredClone(DEVICES)
      setState(devices, 'PRO', 'Booted')
      const clock = { t: 0 }
      const { manager, calls, emitted } = setup({
        devices,
        screenshotFails: true,
        monotonic: clock
      })
      manager.select('c1', 'PRO')
      const captures = () => calls.filter((c) => c.includes('simctl io')).length
      await manager.state('c1')
      // L'échec retenu (onglet prévenu), donc la nouvelle tentative programmée, avant d'avancer les
      // minuteurs : la capture lancée ne suffit pas, l'échec arrive après des E/S réelles (fiche 345).
      await vi.waitFor(() => expect(emitted.at(-1)?.screenUnreadable).toBe(true))
      expect(captures()).toBe(1)
      clock.t += 5000
      await vi.advanceTimersByTimeAsync(5000)
      await vi.waitFor(() => expect(captures()).toBe(2))
    } finally {
      vi.useRealTimers()
    }
  })

  it('mesure toujours ratée : 1 mesure et 3 nouvelles tentatives du main, puis plus aucune (revue 324-onglets-3, M-B)', async () => {
    // Sans minuteries factices : elles comptaient aussi celles des autres chemins (sondes de
    // démarrage encore en cours d'essais précédents…), selon l'ordre — instable en CI. Seules les
    // nouvelles tentatives de la mesure passent par `scheduleRetry`, que l'essai déclenche lui-même.
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const clock = { t: 0 }
    const retries: { retry: () => void; ms: number }[] = []
    const { manager, calls, emitted } = setup({
      devices,
      screenshotFails: true,
      monotonic: clock,
      scheduleRetry: (retry, ms) => retries.push({ retry, ms })
    })
    manager.select('c1', 'PRO')
    const captures = () => calls.filter((c) => c.includes('simctl io')).length
    await manager.state('c1')
    // Première mesure ratée : une nouvelle tentative est programmée, à 5 s.
    await vi.waitFor(() => expect(retries).toHaveLength(1))
    expect(retries[0]?.ms).toBe(5000)
    expect(captures()).toBe(1)
    for (const expected of [2, 3, 4]) {
      const before = emitted.length
      const next = retries.shift()
      clock.t += 5000
      next?.retry()
      // La tentative relit l'état (un état émis), mesure, échoue, puis prévient l'onglet (un
      // second) : l'échec est alors retenu et la tentative suivante programmée, ou non.
      await vi.waitFor(() => {
        expect(captures()).toBe(expected)
        expect(emitted.length).toBeGreaterThanOrEqual(before + 2)
      })
    }
    // Après la troisième tentative ratée : plus rien de programmé, donc plus aucune capture.
    expect(retries).toHaveLength(0)
    await settle()
    expect(retries).toHaveLength(0)
    expect(captures()).toBe(4)
  })

  it('nouvelle tentative programmée partie un peu avant l’échéance (4999,5 ms) : elle mesure quand même (revue 324-onglets-3, m-8)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      const devices: DeviceList = structuredClone(DEVICES)
      setState(devices, 'PRO', 'Booted')
      const clock = { t: 0 }
      const { manager, calls, emitted } = setup({
        devices,
        screenshotFails: true,
        monotonic: clock
      })
      manager.select('c1', 'PRO')
      const captures = () => calls.filter((c) => c.includes('simctl io')).length
      await manager.state('c1')
      // L'échec retenu (onglet prévenu), donc la nouvelle tentative programmée, avant d'avancer les
      // minuteurs : la capture lancée ne suffit pas, l'échec arrive après des E/S réelles (fiche 345).
      await vi.waitFor(() => expect(emitted.at(-1)?.screenUnreadable).toBe(true))
      expect(captures()).toBe(1)
      // Le minuteur de 5 s part alors que l'horloge monotone n'a avancé que de 4999,5 ms.
      clock.t += 4999.5
      await vi.advanceTimersByTimeAsync(5000)
      await vi.waitFor(() => expect(captures()).toBe(2))
      // Une relecture de l'onglet dans les 5 s reste retenue par la garde.
      clock.t += 100
      await manager.state('c1')
      await settle()
      expect(captures()).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('mesure ratée puis appareil arrêté et redémarré : l’échec est oublié, roue et nouvelle mesure aussitôt (revue 324-onglets-3, m-9)', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const clock = { t: 0 }
    const { manager, emitted, calls } = setup({ devices, screenshotFails: true, monotonic: clock })
    manager.select('c1', 'PRO')
    const captures = () => calls.filter((c) => c.includes('simctl io')).length
    await manager.state('c1')
    await vi.waitFor(() => expect(emitted.at(-1)?.screenUnreadable).toBe(true))
    expect(captures()).toBe(1)
    setState(devices, 'PRO', 'Shutdown')
    expect((await manager.state('c1')).screenUnreadable).toBeUndefined()
    // Redémarré dans les 5 s : pas de phrase d'échec d'avant, et une mesure part tout de suite.
    clock.t += 10
    setState(devices, 'PRO', 'Booted')
    expect((await manager.state('c1')).screenUnreadable).toBeUndefined()
    await vi.waitFor(() => expect(captures()).toBe(2))
  })

  it('écran mesuré en arrière-plan : l’onglet reçoit l’état avec sa taille, gardée ensuite', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const { manager, emitted } = setup({ devices })
    manager.select('c1', 'PRO')
    expect((await manager.state('c1')).screen).toBeNull()
    await vi.waitFor(() => expect(emitted.at(-1)?.screen).toEqual({ width: 402, height: 874 }))
    expect((await manager.state('c1')).screen).toEqual({ width: 402, height: 874 })
  })

  it('démarrage raté, puis l’appareil « Booted » (ouvert ailleurs) : son écran se mesure (revue 324-onglets, m1)', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    const { boot, manager, emitted } = setup({ devices, bootFails: ['PRO'] })
    await boot.start('c1', 'PRO', 'panel')
    await vi.waitFor(async () => expect((await manager.state('c1')).boot?.status).toBe('failed'))
    setState(devices, 'PRO', 'Booted')
    await manager.state('c1')
    await vi.waitFor(() => expect(emitted.some((e) => e.screen !== null)).toBe(true))
  })

  it('démarrage d’un autre appareil par la conversation, appareil choisi ensuite : son écran se mesure (revue 324-onglets, m1)', async () => {
    const devices: DeviceList = structuredClone(DEVICES)
    setState(devices, 'PRO', 'Booted')
    const { boot, manager, emitted, calls } = setup({ devices, neverReady: true })
    await boot.start('c1', 'P17', 'panel')
    await vi.waitFor(() => expect(calls).toContain('xcrun simctl boot P17'))
    // Le menu du nom choisit un appareil déjà démarré pendant que P17 démarre encore.
    manager.select('c1', 'PRO')
    const state = await manager.state('c1')
    expect(state.boot?.id).toBe('P17')
    await vi.waitFor(() =>
      expect(emitted.some((e) => e.device?.udid === 'PRO' && e.screen !== null)).toBe(true)
    )
  })

  it('hors macOS : jamais `xcode-select` (revue 324-1)', async () => {
    const { boot, calls } = setup({ platform: 'linux' })
    expect(await boot.toolsReady()).toBe(false)
    expect(calls).toEqual([])
  })
})
