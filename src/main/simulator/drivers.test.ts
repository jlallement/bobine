import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ToolContext } from '../mcp/tools'
import type { SimulatorDriverId, SimulatorState } from '@shared/simulator'
import { driverContractSuite } from './driver-contract.testing'
import { AVAILABILITY_TTL_MS, DriverRegistry, type DriverAvailability } from './drivers'
import { FakeDriver } from './fake-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import { simulatorToolsModule } from './simulator-tools'
import { XcodeBuilds } from './xcode'

/** Registre et choix du moteur (fiche 336), avec le faux moteur. */

driverContractSuite('faux moteur', () => {
  const driver = new FakeDriver()
  return {
    driver,
    udid: 'FAUX-1',
    touches: () => driver.touches,
    failNextDown: () => void (driver.failNextDown = true),
    keys: () => driver.strokes
  }
})

driverContractSuite('faux moteur lent (déplacements fondus)', () => {
  const driver = new FakeDriver()
  driver.touchDelayMs = 5
  return {
    driver,
    udid: 'FAUX-1',
    touches: () => driver.touches,
    failNextDown: () => void (driver.failNextDown = true),
    keys: () => driver.strokes
  }
})

const registry = (native: DriverAvailability = { available: false, reason: 'notYet' }) => {
  const axe = new FakeDriver('axe', '/vendor/axe')
  const nativeDriver = new FakeDriver('native')
  const created: SimulatorDriverId[] = []
  const clock = { t: 0 }
  const r = new DriverRegistry(() => clock.t)
  r.register({
    id: 'axe',
    beta: false,
    availability: () => ({ available: true }),
    create: () => (created.push('axe'), axe)
  })
  let nativeAvailability = native
  r.register({
    id: 'native',
    beta: true,
    availability: () => nativeAvailability,
    create: () => (created.push('native'), nativeDriver)
  })
  return {
    r,
    axe,
    nativeDriver,
    created,
    clock,
    setNative: (a: DriverAvailability) => (nativeAvailability = a)
  }
}

describe('DriverRegistry', () => {
  it('liste les moteurs dans l’ordre du réglage, avec leur raison', () => {
    const { r } = registry()
    expect(r.list()).toEqual([
      { id: 'axe', beta: false, available: true },
      { id: 'native', beta: true, available: false, reason: 'notYet' }
    ])
  })

  it('un moteur non inscrit est « pas encore » disponible', () => {
    const r = new DriverRegistry()
    expect(r.list().find((d) => d.id === 'native')).toEqual({
      id: 'native',
      beta: true,
      available: false,
      reason: 'notYet'
    })
  })

  it('le choix indisponible retombe sur AXe ; disponible, il sert ; créé une fois', () => {
    const { r, axe, nativeDriver, created, setNative, clock } = registry()
    expect(r.resolve('native')).toBe(axe)
    setNative({ available: true })
    // Disponibilité gardée 10 s pour les gestes ; relue ensuite.
    expect(r.resolve('native')).toBe(axe)
    clock.t += AVAILABILITY_TTL_MS
    expect(r.resolve('native')).toBe(nativeDriver)
    expect(r.resolve('native')).toBe(nativeDriver)
    expect(r.resolve('axe')).toBe(axe)
    expect(created).toEqual(['axe', 'native'])
  })

  it('les Réglages relisent la disponibilité ; les gestes suivent aussitôt', () => {
    const { r, nativeDriver, setNative, axe } = registry()
    expect(r.resolve('native')).toBe(axe)
    setNative({ available: true })
    expect(r.list().find((d) => d.id === 'native')?.available).toBe(true)
    expect(r.resolve('native')).toBe(nativeDriver)
  })

  it('sans AXe inscrit, le repli est une erreur claire', () => {
    expect(() => new DriverRegistry().resolve('native')).toThrow(/No axe simulator driver/)
  })

  it('disposeAll arrête chaque moteur créé', () => {
    const { r, axe, setNative, nativeDriver } = registry()
    setNative({ available: true })
    r.resolve('axe')
    r.resolve('native')
    r.disposeAll()
    expect([axe.disposed, nativeDriver.disposed]).toEqual([1, 1])
  })
})

const booted = JSON.stringify({
  devices: {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
      { udid: 'FAUX-1', name: 'iPhone', state: 'Booted', isAvailable: true }
    ]
  }
})

const fakeRun: Run = vi.fn(async (_file: string, args: string[]) => ({
  code: 0,
  stdout: Buffer.from(args.includes('list') ? booted : ''),
  stderr: ''
}))

const managerWith = (choice: { current: SimulatorDriverId }) => {
  const reg = registry({ available: true })
  const manager = new SimulatorManager({
    run: fakeRun,
    axeBinary: undefined,
    drivers: reg.r,
    driverChoice: () => choice.current,
    resize: (_jpeg, width, height) => ({
      data: '',
      width,
      height,
      sourceWidth: 1206,
      sourceHeight: 2622
    }),
    encodeBgra: () => Buffer.from('jpeg'),
    emitState: () => {}
  })
  return { manager, ...reg }
}

describe('SimulatorManager et moteurs', () => {
  it('les gestes vont au moteur choisi, relu à chaque usage', async () => {
    const choice = { current: 'axe' as SimulatorDriverId }
    const { manager, axe, nativeDriver } = managerWith(choice)
    await manager.tap('c1', { x: 1, y: 2 })
    choice.current = 'native'
    await manager.tap('c1', { x: 3, y: 4 })
    expect(axe.calls).toContain('tap 1,2')
    expect(nativeDriver.calls).toContain('tap 3,4')
    // Changer de moteur arrête ce que l'ancien avait lancé.
    expect(axe.disposed).toBe(1)
  })

  it('l’état dit le moteur en service et son doigt en direct', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager } = managerWith(choice)
    const state = await manager.state('c1')
    expect(state.driver).toBe('native')
    expect(state.touch).toBe(true)
    expect(state.liveTouch).toBe(true)
    // Le moteur lit l'écran lui-même : pas de moteur de lecture dans l'état.
    expect('accessibilityBy' in state).toBe(false)
  })

  it('lecture de l’écran déléguée : l’état dit par quel moteur', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, nativeDriver } = managerWith(choice)
    nativeDriver.accessibilityBy = 'axe'
    expect((await manager.state('c1')).accessibilityBy).toBe('axe')
  })

  it('un moteur qui ne répond pas : l’agent reçoit son explication', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, nativeDriver } = managerWith(choice)
    nativeDriver.checkResult = { ok: false, problem: 'unavailable' }
    await expect(manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow('Fake driver: unavailable')
  })

  it('le flux d’un moteur s’arrête quand un autre est choisi', async () => {
    const choice = { current: 'axe' as SimulatorDriverId }
    const { manager, axe } = managerWith(choice)
    const frames: Buffer[] = []
    expect(
      await manager.startStream(
        'c1',
        (jpeg) => frames.push(jpeg),
        () => {}
      )
    ).toBe(true)
    axe.emitFrame(Buffer.from('a'))
    choice.current = 'native'
    await manager.tap('c1', { x: 1, y: 1 })
    axe.emitFrame(Buffer.from('b'))
    expect(frames.map(String)).toEqual(['a'])
    expect(axe.videos[0]?.stopped).toBe(true)
  })

  it('moteur changé dans les Réglages : bascule tout de suite, flux repris, onglet prévenu (fiche 337)', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, axe, nativeDriver } = managerWith(choice)
    nativeDriver.accessibilityBy = 'axe'
    const frames: string[] = []
    const ends: string[] = []
    await manager.startStream(
      'c1',
      (jpeg) => frames.push(String(jpeg)),
      (reason) => ends.push(reason)
    )
    nativeDriver.emitFrame(Buffer.from('natif'))
    const states: SimulatorState[] = []
    manager.changed = (id) => void manager.state(id).then((s) => states.push(s))
    choice.current = 'axe'
    await manager.driverChanged()
    await vi.waitFor(() => expect(states.length).toBeGreaterThan(0))
    // L'ancien moteur a tout arrêté, sans attendre le geste suivant.
    expect(nativeDriver.disposed).toBe(1)
    expect(nativeDriver.videos[0]?.stopped).toBe(true)
    // Le flux de l'onglet continue avec AXe, sans fin annoncée.
    axe.emitFrame(Buffer.from('axe'))
    expect(frames).toEqual(['natif', 'axe'])
    expect(ends).toEqual([])
    // L'état relu ne dit plus « Lecture de l'écran : AXe ».
    const last = states.at(-1)
    expect(last?.driver).toBe('axe')
    expect(last && 'accessibilityBy' in last).toBe(false)
  })

  it('moteur changé sans onglet qui filme : bascule seule', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, nativeDriver } = managerWith(choice)
    await manager.tap('c1', { x: 1, y: 1 })
    choice.current = 'axe'
    await manager.driverChanged()
    expect(nativeDriver.disposed).toBe(1)
  })

  it('doigt en direct : appui, déplacement, relâchement au moteur ; l’onglet prévenu à la fin', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, nativeDriver } = managerWith(choice)
    await manager.touch('c1', 'down', { x: 10, y: 10 })
    await manager.touch('c1', 'move', { x: 10, y: 60 })
    await manager.touch('c1', 'up', { x: 10, y: 60 })
    expect(nativeDriver.touches).toEqual(['down 10,10', 'move 10,60', 'up 10,60'])
  })

  it('doigt en direct refusé par un moteur qui ne le permet pas', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, nativeDriver } = managerWith(choice)
    nativeDriver.liveTouch = false
    await expect(manager.touch('c1', 'down', { x: 1, y: 1 })).rejects.toThrow('Live touch')
    expect((await manager.state('c1')).liveTouch).toBeUndefined()
  })

  it('appui raté : l’appareil est oublié (relu au geste suivant)', async () => {
    const choice = { current: 'native' as SimulatorDriverId }
    const { manager, nativeDriver } = managerWith(choice)
    nativeDriver.failNextDown = true
    await expect(manager.touch('c1', 'down', { x: 1, y: 1 })).rejects.toThrow('touch down failed')
    // Seul l'appareil mémorisé s'oublie (relu au geste suivant) ; le moteur n'oublie rien.
    expect(nativeDriver.calls).not.toContain('forget FAUX-1')
    const lists = () =>
      vi.mocked(fakeRun).mock.calls.filter(([, args]) => args.includes('list')).length
    manager.changed = () => {} // l'onglet relirait aussi la liste
    const before = lists()
    await manager.tap('c1', { x: 1, y: 1 })
    expect(lists()).toBe(before + 1)
  })

  it('capture : image du flux prise après le geste, sinon simctl', async () => {
    const choice = { current: 'axe' as SimulatorDriverId }
    const { manager, axe } = managerWith(choice)
    await manager.describe('c1', 10_000) // taille de l'écran connue
    manager.simctl.screenshot = async () => Buffer.from('capture simctl')
    expect((await manager.screenshot('c1')).source).toBe('simctl')
    await manager.startStream(
      'c1',
      () => {},
      () => {}
    )
    const ticker = setInterval(() => axe.emitFrame(Buffer.from('frame')), 10)
    try {
      await new Promise((r) => setTimeout(r, 80))
      expect((await manager.screenshot('c1')).source).toBe('stream')
      await manager.tap('c1', { x: 1, y: 1 })
      const shot = await manager.screenshot('c1')
      expect(shot.source).toBe('stream')
      expect([shot.width, shot.height]).toEqual([402, 874])
      clearInterval(ticker)
      // Plus d'image après le geste : capture ordinaire, jamais l'image d'avant.
      await manager.tap('c1', { x: 2, y: 2 })
      expect((await manager.screenshot('c1')).source).toBe('simctl')
    } finally {
      clearInterval(ticker)
    }
  })
})

/** Outils de l'agent branchés sur un gestionnaire au faux moteur. */
function toolsOf(manager: SimulatorManager) {
  const module = simulatorToolsModule({
    manager,
    builds: new XcodeBuilds(mkdtempSync(join(tmpdir(), 'dd-'))),
    run: fakeRun,
    budgetMs: 200,
    imageCodec: {
      bitmap: () => ({ width: 1, height: 1, data: new Uint8Array(4) }),
      jpeg: () => Buffer.from('p')
    }
  })
  const context: ToolContext = {
    workspace: mkdtempSync(join(tmpdir(), 'ios-')),
    conversationId: 'c1',
    ask: vi.fn(async () => ['Compiler']),
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: () => {}
  }
  const tools = module.tools(context)
  return (name: string, args: unknown = {}) =>
    tools.find((t) => t.definition.name === name)?.call(args)
}

describe('capture du flux et actions qui changent l’écran (revue 336, M4)', () => {
  for (const [tool, args] of [
    ['ios_launch', { bundle_id: 'com.demo.app' }],
    ['ios_open_url', { url: 'demo://accueil' }]
  ] as const) {
    it(`après ${tool}, jamais l’image du flux d’avant`, async () => {
      const choice = { current: 'axe' as SimulatorDriverId }
      const { manager, axe } = managerWith(choice)
      manager.changed = () => {}
      await manager.describe('c1', 10_000)
      manager.simctl.screenshot = async () => Buffer.from('capture simctl')
      await manager.startStream(
        'c1',
        () => {},
        () => {}
      )
      const ticker = setInterval(() => axe.emitFrame(Buffer.from('frame')), 10)
      try {
        await new Promise((r) => setTimeout(r, 60))
        expect((await manager.screenshot('c1')).source).toBe('stream')
      } finally {
        clearInterval(ticker)
      }
      // Le flux se tait (écran pas encore redessiné) : la capture ne sert pas l'image d'avant.
      await toolsOf(manager)(tool, args)
      expect((await manager.screenshot('c1')).source).toBe('simctl')
    })
  }

  it('ios_launch sur un appareil mémorisé mais arrêté ailleurs : « ios_boot »', async () => {
    const choice = { current: 'axe' as SimulatorDriverId }
    const { manager } = managerWith(choice)
    manager.changed = () => {}
    await manager.tap('c1', { x: 1, y: 1 })
    manager.simctl.devices = async () => [
      { udid: 'FAUX-1', name: 'iPhone', state: 'Shutdown', runtime: 'iOS 26.5', deviceType: '' }
    ]
    manager.simctl.launch = async () => {
      throw new Error('simctl launch : Unable to lookup in current state: Shutdown')
    }
    await expect(toolsOf(manager)('ios_launch', { bundle_id: 'com.demo.app' })).rejects.toThrow(
      'ios_boot first'
    )
  })
})
