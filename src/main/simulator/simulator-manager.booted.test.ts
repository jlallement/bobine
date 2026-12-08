import { describe, expect, it } from 'vitest'
import { DriverRegistry } from './drivers'
import { FakeDriver } from './fake-driver'
import { KeyboardLayouts } from './keyboard-layout'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'

/** Appareil démarré mémorisé (fiche 336) : plus de `simctl list` avant chaque geste. */

function bench(options: { listDelays?: number[]; keyboard?: KeyboardLayouts } = {}) {
  const listDelays = [...(options.listDelays ?? [])]
  const devices = [
    { udid: 'A', name: 'iPhone A', state: 'Booted' },
    { udid: 'B', name: 'iPhone B', state: 'Shutdown' }
  ]
  const calls: string[] = []
  const run: Run = async (_file, args) => {
    calls.push(args.slice(0, 2).join(' '))
    const delay = args[1] === 'list' ? listDelays.shift() : undefined
    if (delay) await new Promise((r) => setTimeout(r, delay))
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
  let availabilityCalls = 0
  const drivers = new DriverRegistry()
  drivers.register({
    id: 'axe',
    availability: () => (availabilityCalls++, { available: true }),
    create: () => driver
  })
  let now = 0
  const manager = new SimulatorManager({
    run,
    axeBinary: undefined,
    drivers,
    ...(options.keyboard ? { keyboard: options.keyboard } : {}),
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
  let changes = 0
  manager.changed = () => void changes++
  const lists = () => calls.filter((c) => c === 'simctl list').length
  const set = (udid: string, state: string) => {
    for (const d of devices) if (d.udid === udid) d.state = state
  }
  return {
    manager,
    driver,
    set,
    lists,
    changes: () => changes,
    availability: () => availabilityCalls,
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

  it('un geste de l’agent raté pendant un glisser ne laisse pas le doigt posé (revue 336, M1)', async () => {
    const b = bench()
    await b.manager.touch('c1', 'down', { x: 5, y: 5 })
    b.driver.tapLabel = async () => {
      throw new Error('AXe tap : no element labelled "OK"')
    }
    await expect(b.manager.tapLabel('c1', 'OK')).rejects.toThrow('no element')
    await b.manager.touch('c1', 'move', { x: 5, y: 40 })
    await b.manager.touch('c1', 'up', { x: 5, y: 40 })
    expect(b.driver.touches).toEqual(['down 5,5', 'move 5,40', 'up 5,40'])
  })

  it('relâchement arrivé avant l’appui, appareil non mémorisé : l’ordre est gardé (revue 336, M2)', async () => {
    // La liste lue pour l'appui tarde ; celle du relâchement non.
    const b = bench({ listDelays: [20, 0, 0] })
    await Promise.all([
      b.manager.touch('c1', 'down', { x: 1, y: 1 }),
      b.manager.touch('c1', 'move', { x: 1, y: 30 }),
      b.manager.touch('c1', 'up', { x: 1, y: 30 })
    ])
    expect(b.driver.touches).toEqual(['down 1,1', 'move 1,30', 'up 1,30'])
  })

  it('capture sur un appareil mémorisé mais arrêté ailleurs : « ios_boot », pas l’erreur de simctl', async () => {
    const b = bench()
    await b.manager.tap('c1', { x: 1, y: 1 })
    b.set('A', 'Shutdown')
    b.manager.simctl.screenshot = async () => {
      throw new Error('simctl io : Unable to lookup in current state: Shutdown')
    }
    await expect(b.manager.screenshot('c1')).rejects.toThrow('Call ios_devices then ios_boot first')
  })

  it('le moteur choisi n’est pas réévalué à chaque déplacement du doigt', async () => {
    const b = bench()
    await b.manager.touch('c1', 'down', { x: 1, y: 1 })
    const before = b.availability()
    for (let y = 2; y < 12; y++) await b.manager.touch('c1', 'move', { x: 1, y })
    await b.manager.touch('c1', 'up', { x: 1, y: 12 })
    expect(b.availability() - before).toBe(0)
  })
})

describe('saisie touche par touche : plan avant le geste (fiche 338, revue mineur 2)', () => {
  /** Réglages d'un appareil dont la langue n'a pas de disposition connue : refus. */
  const unknownLayout = new KeyboardLayouts({
    run: (_file, args) =>
      Promise.resolve({
        code: 0,
        stdout: Buffer.from(
          args.includes('-g')
            ? '<plist><dict><key>AppleLanguages</key><array><string>xx-YY</string></array></dict></plist>'
            : '<plist><dict/></plist>'
        ),
        stderr: ''
      }),
    xcrun: 'xcrun'
  })

  it('refus : rien tapé, appareil gardé en mémoire, aucun geste noté ni onglet prévenu', async () => {
    const b = bench({ keyboard: unknownLayout })
    await b.manager.tap('c1', { x: 1, y: 1 })
    const [lists, changes] = [b.lists(), b.changes()]
    await expect(b.manager.type('c1', 'abc', true)).rejects.toThrow(
      /cannot tell the simulator's keyboard layout/
    )
    expect(b.driver.strokes).toEqual([])
    expect(b.changes()).toBe(changes)
    // État relu avant le plan (un `simctl list`), puis gardé : le geste suivant ne relit pas.
    expect(b.lists()).toBe(lists + 1)
    await b.manager.tap('c1', { x: 2, y: 2 })
    expect(b.lists()).toBe(lists + 1)
  })
})

describe('saisie touche par touche : appareil arrêté ou réglages illisibles (contre-relecture 338, MA1)', () => {
  const readable = (calls: string[]) =>
    new KeyboardLayouts({
      run: (_file, args) => {
        calls.push(args.slice(0, 2).join(' '))
        return Promise.resolve({
          code: 0,
          stdout: Buffer.from(
            args.includes('-g')
              ? '<plist><dict><key>AppleLanguages</key><array><string>en-US</string></array></dict></plist>'
              : '<plist><dict/></plist>'
          ),
          stderr: ''
        })
      },
      xcrun: 'xcrun'
    })

  it('appareil mémorisé puis arrêté : « ios_boot » tout de suite, réglages pas lus', async () => {
    const reads: string[] = []
    const b = bench({ keyboard: readable(reads) })
    await b.manager.tap('c1', { x: 1, y: 1 })
    b.set('A', 'Shutdown')
    await expect(b.manager.type('c1', 'abc', true)).rejects.toThrow(
      'No booted simulator. Call ios_devices then ios_boot first.'
    )
    expect(reads).toEqual([])
    expect(b.driver.strokes).toEqual([])
  })

  it('appareil démarré : état relu, puis frappes', async () => {
    const reads: string[] = []
    const b = bench({ keyboard: readable(reads) })
    await b.manager.tap('c1', { x: 1, y: 1 })
    const lists = b.lists()
    expect(await b.manager.type('c1', 'ab', true)).toBe(
      "Typed for the simulator's US keyboard layout."
    )
    expect(b.lists()).toBe(lists + 1)
    expect(reads).toContain('simctl bootstatus')
    expect(b.driver.strokes).toEqual(['4:0', '5:0'])
  })

  it('réglages illisibles : appareil oublié et relu ; arrêté entre-temps, l’erreur dit de le démarrer', async () => {
    const during = { read: () => {} }
    const unreadable = new KeyboardLayouts({
      run: () => {
        during.read() // arrêté pendant la lecture
        return Promise.resolve({ code: 1, stdout: Buffer.alloc(0), stderr: 'Unable to lookup' })
      },
      xcrun: 'xcrun'
    })
    const b = bench({ keyboard: unreadable })
    during.read = () => b.set('A', 'Shutdown')
    await expect(b.manager.type('c1', 'abc', true)).rejects.toThrow(
      'No booted simulator. Call ios_devices then ios_boot first.'
    )
    b.set('A', 'Booted')
    const lists = b.lists()
    await b.manager.tap('c1', { x: 1, y: 1 })
    expect(b.lists()).toBe(lists + 1) // oublié : relu au geste suivant
  })
})

describe('lecture refusée (fiche 340, revue M1)', () => {
  it('ne retient rien de l’écran : la taille vient de la lecture réussie suivante', async () => {
    const b = bench()
    b.driver.describeError = new Error('The simulator screen changed while it was being read')
    await expect(b.manager.describe('c1', 10_000)).rejects.toThrow(/screen changed/)
    b.driver.describeError = undefined
    b.driver.screen = [{ type: 'Application', frame: { x: 0, y: 0, width: 300, height: 600 } }]
    await expect(b.manager.screen('c1')).resolves.toEqual({ width: 300, height: 600 })
  })
})
