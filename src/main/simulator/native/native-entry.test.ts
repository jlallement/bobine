import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Run } from '../run'
import { HELPER_BINARY } from './helper-path'
import { nativeDriverEntry, selectedXcode } from './native-entry'

const run: Run = () => Promise.resolve({ code: 0, stdout: Buffer.from(''), stderr: '' })
const base = { run, tempDir: '/tmp/bobine-sim-helper-test', accessibility: () => undefined }

describe('moteur natif : inscription au registre', () => {
  it('aide introuvable : « missing »', () => {
    const entry = nativeDriverEntry({
      ...base,
      helperDirs: ['/nulle/part'],
      env: {},
      platform: 'darwin'
    })
    expect(entry.id).toBe('native')
    expect(entry.availability()).toEqual({ available: false, reason: 'missing' })
  })

  it('hors Mac : jamais disponible', () => {
    const entry = nativeDriverEntry({
      ...base,
      helperDirs: [],
      env: { BOBINE_SIM_HELPER: '/faux/aide' },
      platform: 'linux'
    })
    expect(entry.availability()).toEqual({ available: false, reason: 'missing' })
  })

  it('aide imposée (essais) : disponible sans lire CoreSimulator, moteur créé avec elle', () => {
    const entry = nativeDriverEntry({
      ...base,
      helperDirs: [],
      env: { BOBINE_SIM_HELPER: '/faux/aide' },
      platform: 'darwin'
    })
    expect(entry.availability()).toEqual({ available: true })
    const driver = entry.create()
    expect(driver.id).toBe('native')
    expect(driver.path).toBe('/faux/aide')
    expect(driver.accessibilityBy).toBe('axe')
  })

  it('aide imposée vide (essais, comme BOBINE_AXE) : aucune aide, même construite (fiche 339)', () => {
    const built = mkdtempSync(join(tmpdir(), 'sim-helper-'))
    writeFileSync(join(built, HELPER_BINARY), '')
    const entry = (env: NodeJS.ProcessEnv) =>
      nativeDriverEntry({ ...base, helperDirs: [built], env, platform: 'darwin' })
    // Sans la variable, l'aide construite est trouvée…
    expect(entry({}).create().path).toBe(join(built, HELPER_BINARY))
    // … vide, elle ne l'est pas.
    expect(entry({ BOBINE_SIM_HELPER: '' }).availability()).toEqual({
      available: false,
      reason: 'missing'
    })
  })

  it('app installée : BOBINE_SIM_HELPER ignorée, sauf essai packagé marqué (relecture 339, m5)', () => {
    const built = mkdtempSync(join(tmpdir(), 'sim-helper-'))
    writeFileSync(join(built, HELPER_BINARY), '')
    const entry = (env: NodeJS.ProcessEnv, packaged: boolean) =>
      nativeDriverEntry({ ...base, helperDirs: [built], env, platform: 'darwin', packaged })
    const shipped = join(built, HELPER_BINARY)
    // Installée : ni une aide imposée, ni « aucune aide » ; celle livrée avec l'app sert.
    expect(entry({ BOBINE_SIM_HELPER: '/tmp/autre-aide' }, true).create().path).toBe(shipped)
    expect(entry({ BOBINE_SIM_HELPER: '' }, true).create().path).toBe(shipped)
    // Essai de l'app packagée, marqué explicitement : la variable compte.
    const marked = { BOBINE_PACKAGED_TEST: '1' }
    expect(entry({ ...marked, BOBINE_SIM_HELPER: '/tmp/autre-aide' }, true).create().path).toBe(
      '/tmp/autre-aide'
    )
    expect(entry({ BOBINE_PACKAGED_TEST: 'oui', BOBINE_SIM_HELPER: '' }, true).create().path).toBe(
      shipped
    )
    // En développement, elle compte toujours.
    expect(entry({ BOBINE_SIM_HELPER: '/tmp/autre-aide' }, false).create().path).toBe(
      '/tmp/autre-aide'
    )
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
