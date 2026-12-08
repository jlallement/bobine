import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SimulatorDriverChoice, SimulatorDriversView } from '@shared/simulator'
import { log } from '../log'
import { DriverRegistry, type DriverAvailability } from './drivers'
import { FakeDriver } from './fake-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'

/**
 * Choix du moteur « Automatique » (fiche 339, ADR-0089) : le natif s'il est disponible (Xcode 27),
 * sinon AXe sans erreur ; un choix fait à la main est respecté ; un natif qui ne démarre pas en
 * Automatique bascule une fois sur AXe, avec une ligne au journal, sans relance en boucle.
 */

const booted = JSON.stringify({
  devices: {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
      { udid: 'FAUX-1', name: 'iPhone', state: 'Booted', isAvailable: true }
    ]
  }
})

/** Réglages de clavier de l'appareil (fiche 338) : anglais, liste jamais réglée → US. */
const globalPrefs =
  '<plist><dict><key>AppleLanguages</key><array><string>en-US</string></array></dict></plist>'

const fakeRun: Run = vi.fn(async (_file: string, args: string[]) => ({
  code: 0,
  stdout: Buffer.from(
    args.includes('list')
      ? booted
      : args.includes('export')
        ? args.includes('-g')
          ? globalPrefs
          : '<plist><dict/></plist>'
        : ''
  ),
  stderr: ''
}))

const XCODE_27: DriverAvailability = { available: true }
const XCODE_26: DriverAvailability = { available: false, reason: 'needsXcode27' }

function setup(choice: { current: SimulatorDriverChoice | undefined }, native: DriverAvailability) {
  const axe = new FakeDriver('axe', '/vendor/axe')
  const nativeDriver = new FakeDriver('native', '/vendor/sim-helper/bobine-sim-helper')
  const created: string[] = []
  const driverEvents: SimulatorDriversView[] = []
  const registry = new DriverRegistry()
  registry.register({
    id: 'axe',
    availability: () => ({ available: true }),
    create: () => (created.push('axe'), axe)
  })
  registry.register({
    id: 'native',
    availability: () => native,
    create: () => (created.push('native'), nativeDriver)
  })
  const manager = new SimulatorManager({
    run: fakeRun,
    axeBinary: undefined,
    drivers: registry,
    // `undefined` : aucun choix lu (gestionnaire sans réglage) — le défaut, « Automatique ».
    ...(choice.current === undefined
      ? {}
      : { driverChoice: () => choice.current as SimulatorDriverChoice }),
    resize: (_jpeg, width, height) => ({
      data: '',
      width,
      height,
      sourceWidth: 1206,
      sourceHeight: 2622
    }),
    encodeBgra: () => Buffer.from('jpeg'),
    emitState: () => {},
    emitDrivers: (view) => driverEvents.push(view)
  })
  manager.changed = () => {}
  const warn = vi.spyOn(log, 'warn').mockImplementation(() => {})
  const fallbackLines = () =>
    warn.mock.calls.filter(([line]) => String(line).includes('AXe prend le relais'))
  return { manager, axe, nativeDriver, created, fallbackLines, driverEvents }
}

afterEach(() => vi.restoreAllMocks())

describe('moteur « Automatique » : quel moteur sert (fiche 339)', () => {
  const cases: Array<{
    name: string
    choice: SimulatorDriverChoice | undefined
    native: DriverAvailability
    used: 'axe' | 'native'
    auto: 'axe' | 'native'
  }> = [
    {
      name: 'Automatique, Xcode 27 : natif',
      choice: 'auto',
      native: XCODE_27,
      used: 'native',
      auto: 'native'
    },
    {
      name: 'Automatique, sans Xcode 27 : AXe',
      choice: 'auto',
      native: XCODE_26,
      used: 'axe',
      auto: 'axe'
    },
    {
      name: 'aucun réglage (défaut), Xcode 27 : natif',
      choice: undefined,
      native: XCODE_27,
      used: 'native',
      auto: 'native'
    },
    {
      name: 'aucun réglage (défaut), sans Xcode 27 : AXe',
      choice: undefined,
      native: XCODE_26,
      used: 'axe',
      auto: 'axe'
    },
    {
      name: 'AXe choisi à la main, Xcode 27 : AXe',
      choice: 'axe',
      native: XCODE_27,
      used: 'axe',
      auto: 'native'
    },
    {
      name: 'AXe choisi à la main, sans Xcode 27 : AXe',
      choice: 'axe',
      native: XCODE_26,
      used: 'axe',
      auto: 'axe'
    },
    {
      name: 'natif choisi à la main, Xcode 27 : natif',
      choice: 'native',
      native: XCODE_27,
      used: 'native',
      auto: 'native'
    },
    {
      name: 'natif choisi à la main, sans Xcode 27 : AXe',
      choice: 'native',
      native: XCODE_26,
      used: 'axe',
      auto: 'axe'
    }
  ]
  for (const c of cases) {
    it(c.name, async () => {
      const { manager, axe, nativeDriver, fallbackLines } = setup({ current: c.choice }, c.native)
      await manager.tap('c1', { x: 1, y: 2 })
      const state = await manager.state('c1')
      expect(state.driver).toBe(c.used)
      expect(state.touch).toBe(true)
      expect(state.axe?.error).toBeUndefined()
      expect((c.used === 'axe' ? axe : nativeDriver).calls).toContain('tap 1,2')
      // Ce que « Automatique » emploierait, montré dans les Réglages.
      expect(manager.driversView().auto).toBe(c.auto)
      expect(manager.driversView().autoFellBack).toBeUndefined()
      // Aucun repli quand rien n'a échoué.
      expect(fallbackLines()).toHaveLength(0)
    })
  }
})

describe('moteur « Automatique » : natif qui ne démarre pas (fiche 339)', () => {
  it('il ne répond pas : AXe prend le relais, une fois, avec une ligne au journal', async () => {
    const { manager, axe, nativeDriver, fallbackLines, driverEvents } = setup(
      { current: 'auto' },
      XCODE_27
    )
    nativeDriver.checkResult = { ok: false, problem: 'unusable', detail: 'sandbox-exec refused' }
    await manager.tap('c1', { x: 1, y: 2 })
    expect(axe.calls).toContain('tap 1,2')
    expect(nativeDriver.disposed).toBe(1)
    const state = await manager.state('c1')
    expect(state.driver).toBe('axe')
    expect(state.axe?.error).toBeUndefined()
    await manager.tap('c1', { x: 3, y: 4 })
    // Pas de relance : le natif n'est plus vérifié ni recréé, le journal n'a qu'une ligne.
    expect(nativeDriver.calls.filter((c) => c === 'check')).toHaveLength(1)
    expect(fallbackLines()).toHaveLength(1)
    expect(String(fallbackLines()[0]?.[0])).toContain('sandbox-exec refused')
    expect(manager.driversView()).toMatchObject({ auto: 'axe', autoFellBack: true })
    // Les Réglages ouverts l'apprennent par un événement, une fois (relecture 339, m4).
    expect(driverEvents).toEqual([manager.driversView()])
  })

  it('il échoue à démarrer pendant un geste : le geste est fait par AXe, une seule fois', async () => {
    const { manager, axe, nativeDriver, created, fallbackLines } = setup(
      { current: 'auto' },
      XCODE_27
    )
    nativeDriver.failStart = 'The simulator helper did not start within 10 s'
    await manager.tap('c1', { x: 5, y: 6 })
    expect(nativeDriver.calls).not.toContain('tap 5,6')
    expect(axe.calls.filter((c) => c === 'tap 5,6')).toHaveLength(1)
    await manager.tap('c1', { x: 7, y: 8 })
    expect(axe.calls).toContain('tap 7,8')
    expect(created).toEqual(['native', 'axe'])
    expect(fallbackLines()).toHaveLength(1)
    expect((await manager.state('c1')).driver).toBe('axe')
  })

  it('le flux du panneau ne démarre pas : il reprend avec AXe, sans fin annoncée', async () => {
    const { manager, axe, nativeDriver, fallbackLines } = setup({ current: 'auto' }, XCODE_27)
    nativeDriver.failStart = 'The simulator helper exited (code 1)'
    const frames: string[] = []
    const ends: string[] = []
    expect(
      await manager.startStream(
        'c1',
        (jpeg) => frames.push(String(jpeg)),
        (reason) => ends.push(reason)
      )
    ).toBe(true)
    await vi.waitFor(() => expect(axe.videos).toHaveLength(1))
    axe.emitFrame(Buffer.from('axe'))
    expect(frames).toEqual(['axe'])
    expect(ends).toEqual([])
    expect(fallbackLines()).toHaveLength(1)
  })

  it('flux fini avant le retour de startStream : `false`, et la fin dite une fois (m1)', async () => {
    const { manager, axe } = setup({ current: 'axe' }, XCODE_27)
    axe.endImmediately = 'Simulator device disconnected'
    const ends: string[] = []
    const started = await manager.startStream(
      'c1',
      () => {},
      (reason) => ends.push(reason)
    )
    expect(started).toBe(false)
    expect(ends).toEqual(['Simulator device disconnected'])
  })

  it('moteur changé, le nouveau flux finit aussitôt : sa raison reste la seule fin annoncée', async () => {
    const choice: { current: SimulatorDriverChoice | undefined } = { current: 'axe' }
    const { manager, nativeDriver } = setup(choice, XCODE_27)
    const ends: string[] = []
    expect(
      await manager.startStream(
        'c1',
        () => {},
        (reason) => ends.push(reason)
      )
    ).toBe(true)
    nativeDriver.endImmediately = 'Simulator device disconnected'
    choice.current = 'native'
    await manager.driverChanged()
    expect(nativeDriver.videos).toHaveLength(1)
    expect(ends).toEqual(['Simulator device disconnected'])
  })

  it('deux conversations reçoivent l’échec en même temps : chacune fait son geste une fois par AXe, une seule bascule (m6)', async () => {
    const { manager, axe, nativeDriver, created, fallbackLines } = setup(
      { current: 'auto' },
      XCODE_27
    )
    nativeDriver.failStart = 'The simulator helper did not start within 10 s'
    await Promise.all([manager.tap('c1', { x: 1, y: 1 }), manager.tap('c2', { x: 2, y: 2 })])
    expect(axe.calls.filter((c) => c === 'tap 1,1')).toHaveLength(1)
    expect(axe.calls.filter((c) => c === 'tap 2,2')).toHaveLength(1)
    expect(created).toEqual(['native', 'axe'])
    expect(fallbackLines()).toHaveLength(1)
  })

  it('bascule pendant un appui du doigt : l’appui n’est pas reposé, le suivant va à AXe (m6)', async () => {
    const { manager, axe, nativeDriver, fallbackLines } = setup({ current: 'auto' }, XCODE_27)
    nativeDriver.failStart = 'The simulator helper exited (code 1)'
    await expect(manager.touch('c1', 'down', { x: 10, y: 10 })).rejects.toThrow('helper exited')
    expect(axe.calls.some((c) => c.startsWith('down'))).toBe(false)
    expect(fallbackLines()).toHaveLength(1)
    await manager.touch('c1', 'up', { x: 10, y: 10 })
    await manager.touch('c1', 'down', { x: 20, y: 20 })
    await manager.touch('c1', 'up', { x: 20, y: 20 })
    expect(axe.touches).toEqual(['down 20,20', 'up 20,20'])
  })

  it('saisie en plusieurs morceaux qui s’arrête après le premier : ni repli, ni rejeu (M1, m6)', async () => {
    const { manager, axe, nativeDriver, fallbackLines } = setup({ current: 'auto' }, XCODE_27)
    nativeDriver.typingChunk = 3
    nativeDriver.failTypingAfterFirstChunk = 'helper did not start'
    await expect(manager.type('c1', 'abcdef', true)).rejects.toThrow('part way')
    // Touche par touche (fiche 338) : frappes, par morceaux comme le texte.
    expect(nativeDriver.calls).toContain('strokes 3')
    expect(nativeDriver.strokes).toEqual(['4:0', '5:0', '6:0'])
    expect(axe.calls.some((c) => c.startsWith('strokes'))).toBe(false)
    expect(fallbackLines()).toHaveLength(0)
  })

  it('saisie dont le premier morceau ne démarre pas : faite une fois, entière, par AXe (m6)', async () => {
    const { manager, axe, nativeDriver } = setup({ current: 'auto' }, XCODE_27)
    nativeDriver.failStart = 'The simulator helper exited (code 1)'
    await manager.type('c1', 'abcdef', true)
    expect(axe.calls.filter((c) => c.startsWith('strokes'))).toEqual(['strokes 6'])
    expect(axe.strokes).toEqual(['4:0', '5:0', '6:0', '7:0', '8:0', '9:0'])
    expect(nativeDriver.strokes).toEqual([])
  })

  it('une erreur après envoi n’est pas un échec de démarrage : ni repli, ni geste refait', async () => {
    const { manager, axe, nativeDriver, fallbackLines } = setup({ current: 'auto' }, XCODE_27)
    nativeDriver.failNextTap = 'gesture timed out'
    await expect(manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow('gesture timed out')
    expect(axe.calls).not.toContain('tap 1,1')
    expect(fallbackLines()).toHaveLength(0)
    expect((await manager.state('c1')).driver).toBe('native')
  })

  it('natif choisi à la main : son échec est dit, jamais remplacé par AXe', async () => {
    const started = setup({ current: 'native' }, XCODE_27)
    started.nativeDriver.failStart = 'The simulator helper exited (code 1)'
    await expect(started.manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow('helper exited')
    const checked = setup({ current: 'native' }, XCODE_27)
    checked.nativeDriver.checkResult = { ok: false, problem: 'unusable' }
    await expect(checked.manager.tap('c1', { x: 1, y: 1 })).rejects.toThrow('Fake driver: unusable')
    for (const { manager, axe, fallbackLines } of [started, checked]) {
      expect(axe.calls).not.toContain('tap 1,1')
      expect(fallbackLines()).toHaveLength(0)
      expect((await manager.state('c1')).driver).toBe('native')
    }
  })

  it('le réglage changé à la main remet « Automatique » à zéro : le natif est réessayé une fois', async () => {
    const choice: { current: SimulatorDriverChoice } = { current: 'auto' }
    const { manager, nativeDriver, fallbackLines } = setup(choice, XCODE_27)
    nativeDriver.checkResult = { ok: false, problem: 'unusable' }
    await manager.tap('c1', { x: 1, y: 1 })
    expect(fallbackLines()).toHaveLength(1)
    // Autres changements de réglage sans rapport : rien ne bouge.
    await manager.tap('c1', { x: 2, y: 2 })
    expect(fallbackLines()).toHaveLength(1)
    // L'utilisateur repasse par AXe puis Automatique : un nouvel essai, réussi cette fois.
    choice.current = 'axe'
    await manager.driverChanged()
    choice.current = 'auto'
    nativeDriver.checkResult = { ok: true, version: '1.0.0' }
    await manager.driverChanged()
    await manager.tap('c1', { x: 3, y: 3 })
    expect(nativeDriver.calls).toContain('tap 3,3')
    expect(manager.driversView().autoFellBack).toBeUndefined()
  })
})
