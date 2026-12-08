import { describe, expect, it } from 'vitest'
import { DriverRegistry } from './drivers'
import { FakeDriver } from './fake-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'

/** Appareil démarré mémorisé (fiche 336) : plus de `simctl list` avant chaque geste. */

function bench() {
  const devices = [
    { udid: 'A', name: 'iPhone A', state: 'Booted' },
    { udid: 'B', name: 'iPhone B', state: 'Shutdown' }
  ]
  const calls: string[] = []
  const run: Run = async (_file, args) => {
    calls.push(args.slice(0, 2).join(' '))
    const list = {
      devices: {
        'com.apple.CoreSimulator.SimRuntime.iOS-26-5': devices.map((d) => ({
          ...d,
          isAvailable: true
        }))
      }
    }
    return {
      code: 0,
      stdout: Buffer.from(args[1] === 'list' ? JSON.stringify(list) : ''),
      stderr: ''
    }
  }
  const driver = new FakeDriver('axe')
  const drivers = new DriverRegistry()
  drivers.register({
    id: 'axe',
    beta: false,
    availability: () => ({ available: true }),
    create: () => driver
  })
  let now = 0
  const manager = new SimulatorManager({
    run,
    axeBinary: undefined,
    drivers,
    monotonic: () => now,
    resize: (_jpeg, width, height) => ({
      data: '',
      width,
      height,
      sourceWidth: 1,
      sourceHeight: 1
    }),
    emitState: () => {}
  })
  // L'onglet relit l'état après chaque geste (`changed`) ; ici, seuls les gestes comptent.
  manager.changed = () => {}
  const lists = () => calls.filter((c) => c === 'simctl list').length
  const set = (udid: string, state: string) => {
    for (const d of devices) if (d.udid === udid) d.state = state
  }
  return {
    manager,
    driver,
    set,
    lists,
    advance: (ms: number) => (now += ms),
    settle: () => new Promise((r) => setTimeout(r, 0))
  }
}

describe('appareil démarré mémorisé (fiche 336)', () => {
  it('un seul `simctl list` pour une suite de gestes', async () => {
    const b = bench()
    await b.manager.tap('c1', { x: 1, y: 1 })
    await b.manager.tap('c1', { x: 2, y: 2 })
    await b.manager.swipe('c1', { x: 1, y: 1 }, { x: 1, y: 50 }, 0.2)
    await b.manager.button('c1', 'home')
    expect(b.lists()).toBe(1)
    expect(b.driver.calls.filter((c) => !c.startsWith('check') && !c.startsWith('forget'))).toEqual(
      ['tap 1,1', 'tap 2,2', 'swipe 1,1 1,50 0.2', 'button home']
    )
  })

  it('arrêt par Bobine : oublié, et le geste suivant dit de démarrer l’appareil', async () => {
    const b = bench()
    await b.manager.tap('c1', { x: 1, y: 1 })
    b.set('A', 'Shutdown')
    await b.manager.simctl.shutdown('A')
    expect(b.driver.calls).toContain('forget A')
    await expect(b.manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow(
      'No booted simulator. Call ios_devices then ios_boot first.'
    )
  })

  it('arrêté ailleurs (Xcode) : l’échec du moteur fait relire, et l’erreur dit quoi faire', async () => {
    const b = bench()
    await b.manager.tap('c1', { x: 1, y: 1 })
    b.set('A', 'Shutdown')
    b.driver.tap = async () => {
      throw new Error('AXe tap : device not booted')
    }
    await expect(b.manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow('No booted simulator')
  })

  it('échec du moteur sur un appareil toujours démarré : l’erreur du moteur, geste non rejoué', async () => {
    const b = bench()
    await b.manager.tap('c1', { x: 1, y: 1 })
    let tries = 0
    b.driver.tap = async () => {
      tries++
      throw new Error('AXe tap : boom')
    }
    await expect(b.manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow('AXe tap : boom')
    expect(tries).toBe(1)
  })

  it('changement d’appareil : le nouveau sert tout de suite', async () => {
    const b = bench()
    await b.manager.tap('c1', { x: 1, y: 1 })
    b.set('B', 'Booted')
    b.manager.select('c1', 'B')
    expect((await b.manager.bootedDevice('c1')).udid).toBe('B')
  })

  it('une liste lue avant un arrêt ne remémorise pas l’appareil arrêté', async () => {
    const b = bench()
    await b.manager.bootedDevice('c1')
    // L'état relu commence (liste « démarré »), l'arrêt arrive avant sa réponse.
    const reading = b.manager.state('c1')
    b.set('A', 'Shutdown')
    await b.manager.simctl.shutdown('A')
    await reading
    await expect(b.manager.bootedDevice('c1')).rejects.toThrow('No booted simulator')
  })

  it('l’état relu oublie un appareil arrêté hors de Bobine', async () => {
    const b = bench()
    await b.manager.bootedDevice('c1')
    b.set('A', 'Shutdown')
    await b.manager.state('c1')
    await expect(b.manager.bootedDevice('c1')).rejects.toThrow('No booted simulator')
  })

  it('filet : au-delà de 60 s, relu', async () => {
    const b = bench()
    await b.manager.bootedDevice('c1')
    const before = b.lists()
    b.advance(59_000)
    await b.manager.bootedDevice('c1')
    expect(b.lists()).toBe(before)
    b.advance(2_000)
    await b.manager.bootedDevice('c1')
    expect(b.lists()).toBe(before + 1)
  })
})
