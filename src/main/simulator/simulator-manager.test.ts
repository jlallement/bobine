import { writeFile } from 'node:fs/promises'
import { describe, expect, it, vi } from 'vitest'
import { t } from 'i18next'
import { DriverStartError } from './driver'
import { log } from '../log'
import { fixedEngine } from './engine'
import { FakeDriver } from './fake-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import { simulatorController } from './simulator-setup'
import type { SimulatorState } from '@shared/simulator'

/**
 * Flux vidéo du simulateur (fiches 009, 044, 344) : ce que devient la fin du flux du moteur. Le
 * moteur est le faux moteur (contrat `SimulatorDriver`), `xcrun` est simulé (`Run`) : aucun Xcode
 * n'est nécessaire. Remplace la vérification « flux interrompu : retour aux captures successives,
 * raison affichée » de l'e2e `simulator` (n° 14), côté main.
 */

const SIMCTL_IMAGE = Buffer.from([0xff, 0xd8, 0x09, 0xff, 0xd9])

/** Faux `xcrun simctl list` : un iPhone démarré. */
const run: Run = async (file, args) => {
  const ok = (stdout: string) => ({ code: 0, stdout: Buffer.from(stdout), stderr: '' })
  if (file === 'xcrun' && args[1] === 'list') {
    return ok(
      JSON.stringify({
        devices: {
          'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
            { udid: 'U1', name: 'iPhone 17', state: 'Booted' }
          ]
        }
      })
    )
  }
  // Capture par simctl (`io <udid> screenshot --type=jpeg <fichier>`) : une image fixe.
  if (file === 'xcrun' && args.includes('io') && args.includes('screenshot')) {
    await writeFile(String(args.at(-1)), SIMCTL_IMAGE)
    return ok('')
  }
  return { code: 1, stdout: Buffer.alloc(0), stderr: 'inconnu' }
}

function manager(driver = new FakeDriver(), emitState: (state: SimulatorState) => void = () => {}) {
  const sim = new SimulatorManager({
    run,
    engine: fixedEngine(driver),
    resize: (_jpeg, width, height) => ({
      data: 'AA==',
      width,
      height,
      sourceWidth: 1206,
      sourceHeight: 2622
    }),
    emitState
  })
  return { sim, driver }
}

const STOPPED = t('simulator.streamStopped')
// Le texte traduit, pas sa clé (i18n chargé par les essais).
if (!/moteur du simulateur/.test(STOPPED)) throw new Error(`i18n absent : ${STOPPED}`)
const info = vi.spyOn(log, 'info').mockImplementation(() => {})

const IMAGE = Buffer.from([0xff, 0xd8, 0x01, 0x02, 0xff, 0xd9])

describe('flux vidéo du simulateur : fin du flux du moteur (fiches 009, 044, 344)', () => {
  it('flux tombé : la raison du moteur va à l’onglet, une fois ; un nouveau flux repart', async () => {
    const { sim, driver } = manager()
    const frames: Buffer[] = []
    const ends: string[] = []
    expect(
      await sim.startStream(
        'c1',
        (jpeg) => frames.push(jpeg),
        (r) => ends.push(r)
      )
    ).toBe(true)
    const video = driver.videos[0]
    expect(video?.udid).toBe('U1')
    video?.sink.frame(IMAGE)
    expect(frames).toEqual([IMAGE])

    video?.sink.end('The simulator went away')
    video?.sink.end('again')
    // L'onglet reçoit une raison traduite ; celle du moteur, en anglais, va au journal.
    expect(ends).toEqual([STOPPED])
    expect(info).toHaveBeenCalledWith('simulator: stream of U1 ended: The simulator went away')

    // Le flux fini est oublié : l'onglet peut en redemander un, un nouveau flux part.
    expect(
      await sim.startStream(
        'c1',
        () => {},
        () => {}
      )
    ).toBe(true)
    expect(driver.videos).toHaveLength(2)
  })

  it('flux qui finit aussitôt ouvert : `startStream` rend false, l’onglet a déjà la raison', async () => {
    const driver = new FakeDriver()
    driver.endImmediately = 'Helper did not start'
    const { sim } = manager(driver)
    const ends: string[] = []
    const started = await sim.startStream(
      'c1',
      () => {},
      (r) => ends.push(r)
    )
    expect(started).toBe(false)
    expect(ends).toEqual([STOPPED])
  })

  it('arrêté par l’onglet : aucune raison remontée (ce n’est pas une panne)', async () => {
    const { sim, driver } = manager()
    const ends: string[] = []
    await sim.startStream(
      'c1',
      () => {},
      (r) => ends.push(r)
    )
    sim.stopStream()
    expect(driver.videos[0]?.stopped).toBe(true)
    expect(ends).toEqual([])
  })

  it('l’IPC relaie la fin du flux à la fenêtre (`simulator:streamEnded`), avec sa conversation', async () => {
    const { sim, driver } = manager()
    const send = vi.fn()
    const controller = simulatorController(sim, send)
    expect(await controller.startStream('c1')).toBe(true)
    driver.videos[0]?.sink.frame(IMAGE)
    expect(send.mock.calls.some(([channel]) => channel === 'simulator:frame')).toBe(true)
    driver.videos[0]?.sink.end('boom')
    expect(send).toHaveBeenCalledWith('simulator:streamEnded', {
      conversationId: 'c1',
      reason: STOPPED
    })
  })

  it('moteur inutilisable (pas d’Xcode 27) : pas de flux, l’onglet garde les captures successives', async () => {
    const driver = new FakeDriver()
    driver.checkResult = { ok: false, problem: 'unavailable', detail: 'needsXcode27' }
    const { sim } = manager(driver)
    expect(
      await sim.startStream(
        'c1',
        () => {},
        () => {}
      )
    ).toBe(false)
    expect(driver.videos).toHaveLength(0)
  })
})

describe('moteur bon sur ce Mac, mais pas pour l’appareil (fiche 344, relecture M1)', () => {
  const NEEDS_XCODE_27 = { ok: false, problem: 'unavailable', detail: 'needsXcode27' } as const

  it('toucher dont le moteur ne démarre pas : l’onglet perd les touchers et dit pourquoi, l’agent garde son texte', async () => {
    const states: SimulatorState[] = []
    const { sim, driver } = manager(new FakeDriver(), (state) => states.push(state))
    const before = await sim.state('c1')
    expect(before.touch).toBe(true)
    expect(before.engine?.error).toBeUndefined()

    driver.failNextStart = NEEDS_XCODE_27
    await expect(sim.tap('c1', { x: 10, y: 20 })).rejects.toThrow('Fake driver: unavailable')
    // L'onglet est prévenu sans attendre, avec la raison du moteur (traduite par lui).
    await vi.waitFor(() => expect(states.at(-1)?.touch).toBe(false))
    const after = await sim.state('c1')
    expect(after).toMatchObject({ touch: false, engine: { error: 'faux moteur : unavailable' } })
    expect(after.liveTouch).toBeUndefined()
    expect(after.canRotate).toBeUndefined()
    expect(after.canRecord).toBeUndefined()

    // Démarrage suivant réussi (l'agent réessaie) : les touchers reviennent.
    await sim.tap('c1', { x: 10, y: 20 })
    const again = await sim.state('c1')
    expect(again.touch).toBe(true)
    expect(again.engine?.error).toBeUndefined()
  })

  it('flux dont le moteur ne démarre pas : la fin dit la raison traduite, et l’onglet relit l’état', async () => {
    const states: SimulatorState[] = []
    const { sim, driver } = manager(new FakeDriver(), (state) => states.push(state))
    driver.failNextStart = NEEDS_XCODE_27
    const ends: string[] = []
    await sim.startStream(
      'c1',
      () => {},
      (reason) => ends.push(reason)
    )
    await vi.waitFor(() => expect(ends).toEqual(['faux moteur : unavailable']))
    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({
        touch: false,
        engine: { error: 'faux moteur : unavailable' }
      })
    )
  })

  it('« les captures restent possibles » : par simctl tant que le moteur n’a pas démarré pour l’appareil', async () => {
    const { sim, driver } = manager()
    const fast = vi.fn(async () => Buffer.from([0xff, 0xd8, 0x01, 0xff, 0xd9]))
    driver.screenshot = fast
    expect((await sim.screenshot('c1')).source).toBe('driver')
    driver.failNextStart = NEEDS_XCODE_27
    await expect(sim.tap('c1', { x: 1, y: 1 })).rejects.toThrow()
    expect((await sim.screenshot('c1')).source).toBe('simctl')
    expect(fast).toHaveBeenCalledTimes(1)
  })

  it('capture du moteur qui ne démarre pas : prise par simctl, et l’onglet relit l’état', async () => {
    const states: SimulatorState[] = []
    const { sim, driver } = manager(new FakeDriver(), (state) => states.push(state))
    driver.screenshot = () => Promise.reject(new DriverStartError('helper refused'))
    expect((await sim.screenshot('c1')).source).toBe('simctl')
    await vi.waitFor(() => expect(states.length).toBeGreaterThan(0))
    // Toute autre erreur du moteur est rendue telle quelle (pas de repli silencieux).
    driver.screenshot = () => Promise.reject(new Error('capture timed out'))
    await expect(sim.screenshot('c1')).rejects.toThrow('capture timed out')
  })

  it('geste du panneau dont le moteur ne démarre pas : l’erreur est la raison traduite, jamais le texte de l’agent (relecture 344)', async () => {
    const { sim, driver } = manager()
    const controller = simulatorController(sim, vi.fn())
    const panelError = (action: Promise<unknown>) =>
      action.then(
        () => 'aucune erreur',
        (error: unknown) => (error as Error).message
      )
    const touch = controller.touch
    if (!touch) throw new Error('doigt en direct attendu')
    driver.failNextStart = { ok: false, problem: 'stopped' }
    // Doigt en direct (appui) : c'est là qu'une aide tombée en boucle se voit d'abord.
    expect(await panelError(touch('c1', 'down', { x: 5, y: 5 }))).toBe('faux moteur : stopped')
    driver.failNextStart = NEEDS_XCODE_27
    expect(await panelError(controller.tap('c1', { x: 1, y: 1 }))).toBe('faux moteur : unavailable')
    // L'agent, lui, garde son texte anglais.
    driver.failNextStart = NEEDS_XCODE_27
    expect(await panelError(sim.tap('c1', { x: 1, y: 1 }))).toBe('Fake driver: unavailable')
    // Une autre erreur du moteur passe telle quelle.
    driver.failNextTap = 'tap timed out'
    expect(await panelError(controller.tap('c1', { x: 1, y: 1 }))).toBe('tap timed out')
  })

  it('appareil oublié (arrêt, redémarrage) : plus rien n’est retenu', async () => {
    const { sim, driver } = manager()
    driver.failNextStart = NEEDS_XCODE_27
    await expect(sim.tap('c1', { x: 1, y: 1 })).rejects.toThrow()
    expect((await sim.state('c1')).touch).toBe(false)
    sim.forget('U1')
    expect((await sim.state('c1')).touch).toBe(true)
  })
})
