import { afterEach, describe, expect, it, vi } from 'vitest'
import { openDeviceTarget } from './device-open'

afterEach(() => vi.unstubAllEnvs())

describe('ouvrir Android Studio (revue 324-1b, b5)', () => {
  it('un script se lance par l’ouvreur injecté, jamais selon une variable d’essai', async () => {
    vi.stubEnv('BOBINE_ANDROID_STUDIO', '/opt/android-studio/bin/studio.sh')
    // Valeur non vide : l'ouvreur injecté décide, jamais la variable (revue 324-4, M1).
    vi.stubEnv('BOBINE_OPEN_LOG', '/tmp/bobine-open.log')
    const openers = { openPath: vi.fn(async () => ''), openExternal: vi.fn(), launch: vi.fn() }
    await openDeviceTarget('androidStudio', openers)
    expect(openers.launch).toHaveBeenCalledWith('/opt/android-studio/bin/studio.sh')
    expect(openers.openPath).not.toHaveBeenCalled()
  })

  it('une app macOS s’ouvre', async () => {
    vi.stubEnv('BOBINE_ANDROID_STUDIO', '/Applications/Android Studio.app')
    const openers = { openPath: vi.fn(async () => ''), openExternal: vi.fn(), launch: vi.fn() }
    await openDeviceTarget('androidStudio', openers)
    expect(openers.openPath).toHaveBeenCalledWith('/Applications/Android Studio.app')
    expect(openers.launch).not.toHaveBeenCalled()
  })
})
