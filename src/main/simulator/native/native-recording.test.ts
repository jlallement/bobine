import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { Run } from '../run'
import { FakeHelper } from './fake-helper.testing'
import { NativeDriver, type NativeDriverOptions } from './native-driver'

/** Enregistrement vidéo du moteur natif (fiche 342), contre la fausse aide. */

const UDID = 'FAUX-342'
const versionRun: Run = () =>
  Promise.resolve({ code: 0, stdout: Buffer.from('{"helper":"0.3.0","protocol":3}\n'), stderr: '' })

function make(options: Partial<NativeDriverOptions> = {}) {
  const fake = new FakeHelper()
  const driver = new NativeDriver({
    helper: { binary: '/vendor/sim-helper/bobine-sim-helper', sandbox: undefined },
    coreSimulator: '1174.21',
    platform: 'darwin',
    run: versionRun,
    tempDir: '/tmp/bobine-sim-helper-test',
    spawn: fake.spawn,
    terminate: fake.terminate,
    ...options
  })
  const dir = mkdtempSync(join(tmpdir(), 'bobine-342-'))
  return { driver, fake, path: join(dir, 'video.mp4') }
}

const requests = (fake: FakeHelper) => fake.requests.map((r) => r.op)

describe('moteur natif : enregistrement vidéo (fiche 342)', () => {
  it('démarrer, puis arrêter : le fichier fini, avec sa durée et sa taille', async () => {
    const { driver, fake, path } = make()
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    expect(fake.requests.at(-1)).toMatchObject({ op: 'recordStart', path, maxSeconds: 60 })
    recording.stop()
    const result = await recording.done
    expect(result).toEqual({
      path,
      ending: 'stopped',
      durationMs: 2500,
      bytes: 4096,
      frames: 300,
      width: 1206,
      height: 2622
    })
    expect(requests(fake)).toContain('recordStop')
    // Un second arrêt ne renvoie rien à l'aide.
    recording.stop()
    expect(requests(fake).filter((op) => op === 'recordStop')).toHaveLength(1)
  })

  it('un seul à la fois par appareil ; un autre possible une fois fini', async () => {
    const { driver, path } = make()
    const first = await driver.record(UDID, { path, maxSeconds: 60 })
    await expect(driver.record(UDID, { path: `${path}.2.mp4`, maxSeconds: 60 })).rejects.toThrow(
      /already in progress/
    )
    first.stop()
    await first.done
    const second = await driver.record(UDID, { path: `${path}.3.mp4`, maxSeconds: 60 })
    second.stop()
    await expect(second.done).resolves.toMatchObject({ ending: 'stopped' })
  })

  it('limite atteinte : l’aide le dit, la fin est « limit », sans arrêt demandé', async () => {
    const { driver, fake, path } = make()
    const recording = await driver.record(UDID, { path, maxSeconds: 5 })
    fake.endRecording('limit', 5000)
    await expect(recording.done).resolves.toMatchObject({ ending: 'limit', durationMs: 5000 })
    // Arrêt après coup : rien n'est demandé à l'aide, la fin reste celle de la limite.
    recording.stop()
    expect(requests(fake)).not.toContain('recordStop')
  })

  it('aide tombée en cours : fichier gardé jusqu’au dernier fragment, fin « interrupted »', async () => {
    const { driver, fake, path } = make()
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    fake.crash('segfault')
    const result = await recording.done
    expect(result).toMatchObject({ path, ending: 'interrupted', durationMs: 3000, frames: 0 })
    expect(result.note).toMatch(/exited/)
    expect(existsSync(path)).toBe(true)
  })

  it('aide tombée sans rien de lisible : fichier supprimé, fin rejetée en le disant', async () => {
    const { driver, fake, path } = make()
    fake.recordingFile = 'nothing'
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    fake.crash()
    await expect(recording.done).rejects.toThrow(/The recording was lost/)
    expect(existsSync(path)).toBe(false)
  })

  it('encodeur en échec : ce qui reste est gardé s’il se lit, avec la raison', async () => {
    const { driver, fake, path } = make()
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    fake.endRecording('error')
    await expect(recording.done).resolves.toMatchObject({
      ending: 'interrupted',
      note: 'The video encoder failed: fake'
    })
  })

  it('démarrage refusé par l’encodeur : le fichier vide créé est supprimé', async () => {
    const { driver, fake, path } = make()
    fake.recordStartError = { code: 'record-unavailable', message: 'Cannot Encode' }
    await expect(driver.record(UDID, { path, maxSeconds: 60 })).rejects.toThrow(/Cannot Encode/)
    expect(existsSync(path)).toBe(false)
  })

  it('démarrage refusé pour un fichier déjà là : jamais supprimé (il n’est pas à nous)', async () => {
    const { driver, fake, path } = make()
    fake.recordStartError = { code: 'bad-request', message: 'The recording file already exists' }
    await expect(driver.record(UDID, { path, maxSeconds: 60 })).rejects.toThrow(/already exists/)
    expect(existsSync(path)).toBe(true)
  })

  it('appareil oublié pendant l’enregistrement : fichier fini d’abord, puis l’aide s’arrête', async () => {
    const { driver, fake, path } = make()
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    driver.forget(UDID)
    await expect(recording.done).resolves.toMatchObject({ ending: 'stopped' })
    await vi.waitFor(() => expect(fake.terminated).toHaveLength(1))
    const ops = requests(fake)
    expect(ops.indexOf('recordStop')).toBeGreaterThan(ops.indexOf('recordStart'))
  })

  it('sortie de l’app (dispose) : la fin arrive quand même, jamais une attente sans fin', async () => {
    const { driver, path } = make()
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    driver.dispose()
    await expect(recording.done).resolves.toMatchObject({ path })
    expect(readFileSync(path).length).toBeGreaterThan(0)
  })

  it('pas d’arrêt de l’aide pour inactivité pendant l’enregistrement', async () => {
    const { driver, fake, path } = make({ idleStopMs: 1000 })
    const recording = await driver.record(UDID, { path, maxSeconds: 60 })
    // Horloges simulées pour les seuls délais (les réponses de la fausse aide restent immédiates).
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      // Une capture pendant l'enregistrement réarme l'inactivité : elle passe, l'aide reste.
      await driver.screenshot(UDID)
      await vi.advanceTimersByTimeAsync(5000)
      expect(fake.terminated).toHaveLength(0)
      recording.stop()
      await recording.done
      // Fini : l'inactivité l'arrête de nouveau.
      await vi.advanceTimersByTimeAsync(1500)
      expect(fake.terminated).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
