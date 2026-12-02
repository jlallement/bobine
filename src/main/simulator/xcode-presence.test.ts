import { describe, expect, it } from 'vitest'
import type { Run } from './run'
import { selectXcodeCommand, xcodePresence, xcodeState } from './xcode-presence'
import { MACOS_FEATURES } from '../test-platform'

function fakeRun(selected: string | null, mdfind = '') {
  const calls: string[] = []
  const run: Run = async (file, args) => {
    calls.push([file, ...args].join(' '))
    if (file.endsWith('xcode-select')) {
      return selected === null
        ? { code: 2, stdout: Buffer.alloc(0), stderr: 'unable to get active developer directory' }
        : { code: 0, stdout: Buffer.from(`${selected}\n`), stderr: '' }
    }
    if (file === 'mdfind') return { code: 0, stdout: Buffer.from(mdfind), stderr: '' }
    return { code: 1, stdout: Buffer.alloc(0), stderr: 'inattendu' }
  }
  return { run, calls }
}

const dirs = (content: Record<string, string[]>) => (dir: string) => content[dir] ?? []

// Xcode n'existe que sous macOS (capacité `simulator`) ; chemins POSIX : pas sous Windows.
describe.skipIf(!MACOS_FEATURES)('présence d’Xcode (fiche 324, C16)', () => {
  it('Xcode choisi et présent : ok', async () => {
    const { run } = fakeRun('/Applications/Xcode.app/Contents/Developer')
    const presence = await xcodePresence({
      run,
      home: '/Users/u',
      env: {},
      list: dirs({ '/Applications': ['Xcode.app', 'Safari.app'] })
    })
    expect(presence).toEqual({
      developer: '/Applications/Xcode.app/Contents/Developer',
      apps: ['/Applications/Xcode.app']
    })
    expect(xcodeState(presence, () => true)).toBe('ok')
  })

  it('outils en ligne de commande seuls, Xcode dans ~/Applications ou trouvé par mdfind : pas choisi', async () => {
    const { run } = fakeRun('/Library/Developer/CommandLineTools', '/Volumes/X/Xcode-beta.app\n')
    const presence = await xcodePresence({
      run,
      home: '/Users/u',
      env: {},
      list: dirs({ '/Users/u/Applications': ['Xcode 26.app'] })
    })
    expect(presence.apps).toEqual([
      '/Users/u/Applications/Xcode 26.app',
      '/Volumes/X/Xcode-beta.app'
    ])
    expect(xcodeState(presence, () => true)).toBe('xcode-not-selected')
  })

  it('rien de choisi, aucun Xcode : absent ; jamais `xcrun`', async () => {
    const { run, calls } = fakeRun(null)
    const presence = await xcodePresence({ run, home: '/Users/u', env: {}, list: dirs({}) })
    expect(xcodeState(presence, () => true)).toBe('no-xcode')
    expect(calls.some((c) => c.includes('xcrun'))).toBe(false)
  })

  it('Xcode choisi mais supprimé depuis : pas « ok »', async () => {
    const { run } = fakeRun('/Applications/Xcode.app/Contents/Developer')
    const presence = await xcodePresence({ run, home: '/Users/u', env: {}, list: dirs({}) })
    expect(xcodeState(presence, () => false)).toBe('no-xcode')
  })

  it('essais : BOBINE_XCODE_SELECT et BOBINE_XCODE_SEARCH remplacent la machine (pas de mdfind)', async () => {
    const { run, calls } = fakeRun('/tmp/neutre/Xcode.app/Contents/Developer')
    const presence = await xcodePresence({
      run,
      home: '/Users/u',
      env: { BOBINE_XCODE_SELECT: '/tmp/neutre/xcode-select', BOBINE_XCODE_SEARCH: '/tmp/apps' },
      list: dirs({ '/tmp/apps': ['Xcode.app'], '/Applications': ['Xcode.app'] })
    })
    expect(calls).toEqual(['/tmp/neutre/xcode-select -p'])
    expect(presence.apps).toEqual(['/tmp/apps/Xcode.app'])
  })

  it('relecture fréquente : seulement `xcode-select -p`', async () => {
    const { run, calls } = fakeRun('/Applications/Xcode.app/Contents/Developer')
    await xcodePresence({ run, home: '/Users/u', env: {}, searchApps: false })
    expect(calls).toEqual(['xcode-select -p'])
  })

  it('commande à copier : guillemets simples, rien d’interprété par le shell (revue 324-1)', () => {
    expect(selectXcodeCommand('/Applications/Xcode 26.app')).toBe(
      "sudo xcode-select -s '/Applications/Xcode 26.app'"
    )
    expect(selectXcodeCommand("/Volumes/X/Xcode$(id)`id`'s.app")).toBe(
      "sudo xcode-select -s '/Volumes/X/Xcode$(id)`id`'\\''s.app'"
    )
  })

  it('mdfind : seulement sous /Applications, ~/Applications ou /Volumes ; /Applications d’abord', async () => {
    const { run } = fakeRun(
      '/Library/Developer/CommandLineTools',
      '/Users/u/Downloads/Xcode$(curl x).app\n/Volumes/Ext/Xcode-beta.app\n/Applications/Xcode.app\n'
    )
    const presence = await xcodePresence({
      run,
      home: '/Users/u',
      env: {},
      list: dirs({ '/Applications': ['Xcode.app'], '/Users/u/Applications': ['Xcode-26.app'] })
    })
    expect(presence.apps).toEqual([
      '/Applications/Xcode.app',
      '/Users/u/Applications/Xcode-26.app',
      '/Volumes/Ext/Xcode-beta.app'
    ])
  })
})
