import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Run } from '../run'
import { HELPER_BINARY } from './helper-path'
import { nativeEngineSource, selectedXcode } from './native-entry'

const run: Run = () => Promise.resolve({ code: 0, stdout: Buffer.from(''), stderr: '' })
const base = { run, tempDir: '/tmp/bobine-sim-helper-test' }

describe('moteur natif : source du moteur (fiche 344)', () => {
  it('aide introuvable : « missing »', async () => {
    const entry = nativeEngineSource({
      ...base,
      helperDirs: ['/nulle/part'],
      env: {},
      platform: 'darwin'
    })
    expect(entry.unavailable()).toBe('missing')
    await expect(entry.create().check()).resolves.toEqual({ ok: false, problem: 'missing' })
  })

  it('hors Mac : jamais disponible', async () => {
    const entry = nativeEngineSource({
      ...base,
      helperDirs: [],
      env: { BOBINE_SIM_HELPER: '/faux/aide' },
      platform: 'linux'
    })
    expect(entry.unavailable()).toBe('missing')
    await expect(entry.create().check()).resolves.toEqual({ ok: false, problem: 'missing' })
  })

  it('aide imposée (essais) : disponible sans lire CoreSimulator, moteur créé avec elle', () => {
    const entry = nativeEngineSource({
      ...base,
      helperDirs: [],
      env: { BOBINE_SIM_HELPER: '/faux/aide' },
      platform: 'darwin'
    })
    expect(entry.unavailable()).toBeUndefined()
    const driver = entry.create()
    expect(driver.path).toBe('/faux/aide')
    // Le moteur lit l'écran lui-même (fiche 340) : plus de moteur de lecture délégué.
    expect('accessibilityBy' in driver).toBe(false)
  })

  it('aide imposée vide (essais sans moteur) : aucune aide, même construite (fiche 339)', async () => {
    const built = mkdtempSync(join(tmpdir(), 'sim-helper-'))
    writeFileSync(join(built, HELPER_BINARY), '')
    const entry = (env: NodeJS.ProcessEnv) =>
      nativeEngineSource({ ...base, helperDirs: [built], env, platform: 'darwin' })
    // Sans la variable, l'aide construite est trouvée…
    expect(entry({}).create().path).toBe(join(built, HELPER_BINARY))
    // … vide, elle ne l'est pas.
    expect(entry({ BOBINE_SIM_HELPER: '' }).unavailable()).toBe('missing')
    await expect(entry({ BOBINE_SIM_HELPER: '' }).create().check()).resolves.toEqual({
      ok: false,
      problem: 'missing'
    })
  })

  it('app installée : BOBINE_SIM_HELPER toujours ignorée, aucune marque ne la rouvre (relecture 339)', () => {
    const built = mkdtempSync(join(tmpdir(), 'sim-helper-'))
    writeFileSync(join(built, HELPER_BINARY), '')
    const entry = (env: NodeJS.ProcessEnv, packaged: boolean) =>
      nativeEngineSource({ ...base, helperDirs: [built], env, platform: 'darwin', packaged })
    const shipped = join(built, HELPER_BINARY)
    // Installée : ni une aide imposée, ni « aucune aide » ; celle livrée avec l'app sert.
    expect(entry({ BOBINE_SIM_HELPER: '/tmp/autre-aide' }, true).create().path).toBe(shipped)
    expect(entry({ BOBINE_SIM_HELPER: '' }, true).create().path).toBe(shipped)
    // Pas d'exception : un binaire désigné par l'environnement tournerait hors bac à sable.
    const marked = { BOBINE_PACKAGED_TEST: '1' }
    expect(entry({ ...marked, BOBINE_SIM_HELPER: '/tmp/autre-aide' }, true).create().path).toBe(
      shipped
    )
    expect(entry({ ...marked, BOBINE_SIM_HELPER: '' }, true).create().path).toBe(shipped)
    // En développement, elle compte toujours.
    expect(entry({ BOBINE_SIM_HELPER: '/tmp/autre-aide' }, false).create().path).toBe(
      '/tmp/autre-aide'
    )
  })

  it('version de CoreSimulator imposée (essais, fiche 344) : Mac sans Xcode 27 ; ignorée une fois installée', async () => {
    const source = (packaged: boolean) =>
      nativeEngineSource({
        ...base,
        helperDirs: [],
        env: { BOBINE_SIM_HELPER: '/faux/aide', BOBINE_CORESIMULATOR_VERSION: '1051.17' },
        platform: 'darwin',
        packaged
      })
    expect(source(false).unavailable()).toBe('needsXcode27')
    await expect(source(false).create().check()).resolves.toEqual({
      ok: false,
      problem: 'unavailable',
      detail: 'needsXcode27'
    })
    // Installée : ni l'aide ni la version de l'environnement ; l'aide livrée manque ici.
    await expect(source(true).create().check()).resolves.toEqual({ ok: false, problem: 'missing' })
  })

  it('Xcode choisi : seulement une app Xcode, pas les outils en ligne de commande seuls', async () => {
    const answer =
      (out: string): Run =>
      () =>
        Promise.resolve({ code: 0, stdout: Buffer.from(`${out}\n`), stderr: '' })
    await expect(
      selectedXcode(answer('/Applications/Xcode-beta.app/Contents/Developer'))
    ).resolves.toBe('/Applications/Xcode-beta.app/Contents/Developer')
    await expect(
      selectedXcode(answer('/Library/Developer/CommandLineTools'))
    ).resolves.toBeUndefined()
  })
})
