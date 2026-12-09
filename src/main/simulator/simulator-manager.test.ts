import { describe, expect, it, vi } from 'vitest'
import { fixedEngine } from './engine'
import { FakeDriver } from './fake-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import { simulatorController } from './simulator-setup'

/**
 * Flux vidéo du simulateur (fiches 009, 044, 344) : ce que devient la fin du flux du moteur. Le
 * moteur est le faux moteur (contrat `SimulatorDriver`), `xcrun` est simulé (`Run`) : aucun Xcode
 * n'est nécessaire. Remplace la vérification « flux interrompu : retour aux captures successives,
 * raison affichée » de l'e2e `simulator` (n° 14), côté main.
 */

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
  return { code: 1, stdout: Buffer.alloc(0), stderr: 'inconnu' }
}

function manager(driver = new FakeDriver()) {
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
    emitState: () => {}
  })
  return { sim, driver }
}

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
    expect(ends).toEqual(['The simulator went away'])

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
    expect(ends).toEqual(['Helper did not start'])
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
      reason: 'boom'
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
