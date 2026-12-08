import { describe, expect, it, vi } from 'vitest'
import type { SimulatorDriverId } from '@shared/simulator'
import { driverContractSuite } from './driver-contract.testing'
import { DriverRegistry, type DriverAvailability } from './drivers'
import { FakeDriver } from './fake-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'

/** Registre et choix du moteur (fiche 336), avec le faux moteur. */

driverContractSuite('faux moteur', () => {
  const driver = new FakeDriver()
  return {
    driver,
    udid: 'FAUX-1',
    touches: () => driver.touches,
    failNextDown: () => void (driver.failNextDown = true)
  }
})

driverContractSuite('faux moteur lent (déplacements fondus)', () => {
  const driver = new FakeDriver()
  driver.touchDelayMs = 5
  return {
    driver,
    udid: 'FAUX-1',
    touches: () => driver.touches,
    failNextDown: () => void (driver.failNextDown = true)
  }
})

const registry = (native: DriverAvailability = { available: false, reason: 'notYet' }) => {
  const axe = new FakeDriver('axe', '/vendor/axe')
  const nativeDriver = new FakeDriver('native')
  const created: SimulatorDriverId[] = []
  const r = new DriverRegistry()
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
    const { r, axe, nativeDriver, created, setNative } = registry()
    expect(r.resolve('native')).toBe(axe)
    setNative({ available: true })
    expect(r.resolve('native')).toBe(nativeDriver)
    expect(r.resolve('native')).toBe(nativeDriver)
    expect(r.resolve('axe')).toBe(axe)
    expect(created).toEqual(['axe', 'native'])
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
    expect(nativeDriver.calls).toContain('forget FAUX-1')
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
