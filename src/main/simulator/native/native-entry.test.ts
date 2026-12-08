import { describe, expect, it } from 'vitest'
import type { Run } from '../run'
import { nativeDriverEntry, selectedXcode } from './native-entry'

const run: Run = () => Promise.resolve({ code: 0, stdout: Buffer.from(''), stderr: '' })
const base = { run, tempDir: '/tmp/bobine-sim-helper-test', accessibility: () => undefined }

describe('moteur natif : inscription au registre', () => {
  it('bêta ; aide introuvable : « missing »', () => {
    const entry = nativeDriverEntry({
      ...base,
      helperDirs: ['/nulle/part'],
      env: {},
      platform: 'darwin'
    })
    expect(entry.id).toBe('native')
    expect(entry.beta).toBe(true)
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
