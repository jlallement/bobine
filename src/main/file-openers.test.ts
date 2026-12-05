/** Ouvreurs de fichiers et crochet d'essai `BOBINE_OPEN_LOG` (revue 324-4, M1). */
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const shell = vi.hoisted(() => ({
  openPath: vi.fn(async () => ''),
  showItemInFolder: vi.fn(),
  openExternal: vi.fn(async () => {})
}))
vi.mock('electron', () => ({ app: { isPackaged: false }, shell }))

import { fileOpeners, launchEnv } from './file-openers'

beforeEach(() => vi.clearAllMocks())

describe('BOBINE_OPEN_LOG, crochet d’essai', () => {
  it('app non installée : la demande est notée, rien ne s’ouvre', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'open-log-')), 'open.log')
    const openers = fileOpeners({ isPackaged: false, env: { BOBINE_OPEN_LOG: log } })
    await openers.openPath('/Applications/Xcode.app')
    openers.launch('/opt/android-studio/bin/studio.sh')
    expect(readFileSync(log, 'utf8')).toBe(
      'open /Applications/Xcode.app\nlaunch /opt/android-studio/bin/studio.sh\n'
    )
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it('app installée : la variable est ignorée, l’app s’ouvre vraiment', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'open-log-')), 'open.log')
    const openers = fileOpeners({ isPackaged: true, env: { BOBINE_OPEN_LOG: log } })
    await openers.openPath('/Applications/Xcode.app')
    await openers.openExternal('https://developer.android.com/studio')
    expect(shell.openPath).toHaveBeenCalledWith('/Applications/Xcode.app')
    expect(shell.openExternal).toHaveBeenCalledWith('https://developer.android.com/studio')
    expect(existsSync(log)).toBe(false)
  })
})

describe('programme lancé (Android Studio)', () => {
  it('jamais en mode Node : `ELECTRON_RUN_AS_NODE` retiré, le reste gardé', () => {
    expect(launchEnv({ ELECTRON_RUN_AS_NODE: '1', PATH: '/usr/bin' })).toEqual({ PATH: '/usr/bin' })
  })
})
