import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  HELPER_BINARY,
  HELPER_SANDBOX,
  compareVersions,
  coreSimulatorVersion,
  findHelper,
  nativeUnavailable
} from './helper-path'

describe('aide native : emplacement et disponibilité', () => {
  it('compare les versions de CoreSimulator', () => {
    expect(compareVersions('1174.21', '1155.4')).toBe(1)
    expect(compareVersions('1155.4', '1155.4')).toBe(0)
    expect(compareVersions('1051.17.7', '1155.4')).toBe(-1)
    expect(compareVersions('1155.10', '1155.4')).toBe(1)
  })

  it('lit la version dans l’Info.plist XML ; illisible : inconnue', () => {
    const plist = '<dict><key>CFBundleShortVersionString</key>\n\t<string>1174.21</string></dict>'
    expect(coreSimulatorVersion(() => plist)).toBe('1174.21')
    expect(coreSimulatorVersion(() => 'bplist00…')).toBeUndefined()
    expect(
      coreSimulatorVersion(() => {
        throw new Error('ENOENT')
      })
    ).toBeUndefined()
  })

  // Chemins du système (`join`) : `\b\bobine-sim-helper` sous Windows, où la CI joue aussi ces essais.
  it('trouve l’aide et son profil de bac à sable dans le premier dossier qui l’a', () => {
    const a = join(sep, 'a')
    const b = join(sep, 'b')
    const c = join(sep, 'c')
    const files = new Set([join(b, HELPER_BINARY), join(b, HELPER_SANDBOX), join(c, HELPER_BINARY)])
    expect(findHelper([a, b, c], (p) => files.has(p))).toEqual({
      binary: join(b, 'bobine-sim-helper'),
      sandbox: join(b, 'sandbox.sb')
    })
    expect(findHelper([c], (p) => files.has(p))).toEqual({
      binary: join(c, 'bobine-sim-helper'),
      sandbox: undefined
    })
    expect(findHelper([a], (p) => files.has(p))).toBeUndefined()
  })

  it('raisons : hors Mac ou aide absente (`missing`), Xcode < 27 ; CoreSimulator inconnu ne refuse pas', () => {
    const helper = { binary: '/b/bobine-sim-helper', sandbox: undefined }
    expect(nativeUnavailable('linux', helper, '1174.21')).toBe('missing')
    expect(nativeUnavailable('darwin', undefined, '1174.21')).toBe('missing')
    expect(nativeUnavailable('darwin', helper, '1051.17')).toBe('needsXcode27')
    expect(nativeUnavailable('darwin', helper, '1155.4')).toBeUndefined()
    expect(nativeUnavailable('darwin', helper, undefined)).toBeUndefined()
  })
})
