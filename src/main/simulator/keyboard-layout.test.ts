import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { KeyStroke } from './driver'
import {
  defaultFor,
  helperKeymap,
  KeyboardLayouts,
  layoutSourceId,
  parseKeymap,
  parsePlistXml,
  readDevicePrefs,
  resolveLayout,
  translate,
  US_TABLE,
  type KeyTable
} from './keyboard-layout'
import type { Run, RunResult } from './run'

/**
 * Saisie selon la disposition du clavier du simulateur (fiche 338). La table AZERTY est celle que
 * rend `bobine-sim-helper --keymap com.apple.keylayout.French` (macOS, 2026-12-08), figée ici.
 */
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8')
const FRENCH = parseKeymap(fixture('keymap-french.json'))

const k = (usage: number, shift = false, option = false): KeyStroke => ({ usage, shift, option })
const strokes = (text: string, table: KeyTable) => {
  const result = translate(text, table)
  if (!('strokes' in result)) throw new Error(`missing ${result.missing.join(' ')}`)
  return result.strokes
}

describe('table AZERTY (aide native)', () => {
  it('lettres, chiffres et symboles aux touches de l’AZERTY', () => {
    expect(strokes('a', FRENCH)).toEqual([k(0x14)]) // touche Q
    expect(strokes('q', FRENCH)).toEqual([k(0x04)]) // touche A
    expect(strokes('z', FRENCH)).toEqual([k(0x1a)]) // touche W
    expect(strokes('m', FRENCH)).toEqual([k(0x33)]) // touche ;
    expect(strokes('1', FRENCH)).toEqual([k(0x1e, true)]) // Maj + &
    expect(strokes('2', FRENCH)).toEqual([k(0x1f, true)]) // Maj + é
    expect(strokes('é', FRENCH)).toEqual([k(0x1f)])
    expect(strokes('@', FRENCH)).toEqual([k(0x64)])
    expect(strokes('#', FRENCH)).toEqual([k(0x64, true)])
    expect(strokes('€', FRENCH)).toEqual([k(0x30, false, true)])
    expect(strokes('Z', FRENCH)).toEqual([k(0x1a, true)])
  })

  it('touches mortes : ^ puis u → û, ^ puis espace → ^', () => {
    expect(strokes('û', FRENCH)).toEqual([k(0x2f), k(0x18)])
    expect(strokes('^', FRENCH)).toEqual([k(0x2f), k(0x2c)])
  })

  it('« Zoé a 12 € @home #1 » : tout se tape, Retour pour les fins de ligne', () => {
    const result = strokes('Zoé a 12 € @home #1', FRENCH)
    expect(result.slice(0, 3)).toEqual([k(0x1a, true), k(0x12), k(0x1f)])
    expect(strokes('a\r\nb\rc\n', FRENCH).filter((s) => s.usage === 0x28)).toHaveLength(3)
  })

  it('un caractère impossible est rendu, jamais remplacé (sans doublon, dans l’ordre)', () => {
    expect(translate('a😀b✓😀', FRENCH)).toEqual({ missing: ['😀', '✓'] })
  })

  it('forme décomposée (e + accent) : normalisée avant la table', () => {
    expect(strokes('e\u0301', FRENCH)).toEqual([k(0x1f)])
  })

  it('majuscules accentuées : touche directe, ou touche morte (avec modificateurs) puis Maj', () => {
    expect(strokes('É', FRENCH)).toEqual([k(0x1e, true, true), k(0x08, true)]) // ⌥⇧& puis ⇧E
    expect(strokes('Ê', FRENCH)).toEqual([k(0x08, true, true)])
    expect(strokes('Ö', FRENCH)).toEqual([k(0x2f, true), k(0x12, true)])
    expect(strokes('À', FRENCH)).toEqual([k(0x31), k(0x14, true)])
  })
})

describe('table américaine intégrée (repli)', () => {
  it('reprend la table de l’aide d’avant : ASCII imprimable, Maj pour les capitales', () => {
    expect(strokes('aA1!@', US_TABLE)).toEqual([
      k(4),
      k(4, true),
      k(0x1e),
      k(0x1e, true),
      k(0x1f, true)
    ])
    for (const c of ' !"#$%&\'()*+,-./0123456789:;<=>?@[\\]^_`{|}~')
      expect(US_TABLE.has(c)).toBe(true)
    expect(translate('é', US_TABLE)).toEqual({ missing: ['é'] })
  })
})

describe('disposition de l’appareil', () => {
  it('nom d’iOS → identifiant de macOS', () => {
    expect(layoutSourceId('U.S.')).toBe('com.apple.keylayout.US')
    expect(layoutSourceId('Spanish - ISO')).toBe('com.apple.keylayout.Spanish-ISO')
    expect(layoutSourceId('Swiss French')).toBe('com.apple.keylayout.SwissFrench')
    expect(layoutSourceId('Canadian - CSA')).toBe('com.apple.keylayout.Canadian-CSA')
    expect(layoutSourceId('Turkish-QWERTY-PC')).toBe('com.apple.keylayout.Turkish-QWERTY-PC')
  })

  it('liste réglée : mode en cours (`hw=` explicite, sinon défaut du mode), sinon premier de la liste', () => {
    const base = { expanded: true, languages: ['fr-FR'] }
    const set = { ...base, keyboards: [] as string[] }
    const current = (lastUsed: string) => ({ ...base, lastUsed, keyboards: [lastUsed] })
    expect(resolveLayout(current('fr_FR@sw=AZERTY;hw=U.S.'))).toEqual({
      name: 'U.S.',
      sourceId: 'com.apple.keylayout.US',
      from: 'keyboard'
    })
    expect(resolveLayout(current('de_DE@sw=QWERTZ;hw=Automatic'))).toMatchObject({
      name: 'German',
      from: 'keyboard'
    })
    expect(resolveLayout(current('en_GB'))).toMatchObject({ name: 'British' })
    expect(
      resolveLayout({
        ...set,
        keyboards: ['emoji@sw=Emoji', 'de_DE@sw=QWERTZ;hw=Automatic']
      })
    ).toMatchObject({ name: 'German', from: 'keyboard' })
  })

  it('plusieurs dispositions matérielles dans la liste : refus (bascule à chaud non lisible)', () => {
    const set = { expanded: true, languages: ['fr-FR'] }
    expect(
      resolveLayout({
        ...set,
        keyboards: ['de_DE@sw=QWERTZ;hw=Automatic', 'en_US@sw=QWERTY;hw=Automatic'],
        lastUsed: 'de_DE@sw=QWERTZ;hw=Automatic'
      })
    ).toEqual({
      unknown:
        'its keyboard list has several hardware layouts (German, US) and the one in use cannot be read reliably'
    })
    // Deux claviers de la même disposition (`hw=U.S.` et le défaut américain) : une seule.
    expect(
      resolveLayout({
        ...set,
        keyboards: ['en_US@sw=QWERTY;hw=Automatic', 'en_AU@sw=QWERTY;hw=U.S.'],
        lastUsed: 'en_AU@sw=QWERTY;hw=U.S.'
      })
    ).toMatchObject({ name: 'U.S.', from: 'keyboard' })
  })

  it('émojis ou dictée en cours : le seul clavier matériel de la liste, sinon la langue', () => {
    const base = { expanded: true, languages: ['de-DE'] }
    expect(
      resolveLayout({
        ...base,
        lastUsed: 'emoji@sw=Emoji',
        keyboards: ['emoji@sw=Emoji', 'fr_FR@sw=AZERTY;hw=Automatic']
      })
    ).toMatchObject({ name: 'French', from: 'keyboard' })
    expect(
      resolveLayout({ ...base, lastUsed: 'emoji@sw=Emoji', keyboards: ['emoji@sw=Emoji'] })
    ).toMatchObject({ name: 'German', from: 'language' })
    // Plusieurs claviers matériels : celui d'avant les émojis n'est pas noté, on ne devine pas.
    expect(
      resolveLayout({
        ...base,
        lastUsed: 'emoji@sw=Emoji',
        keyboards: [
          'fr_FR@sw=AZERTY;hw=Automatic',
          'emoji@sw=Emoji',
          'en_US@sw=QWERTY;hw=Automatic'
        ]
      })
    ).toMatchObject({ unknown: expect.stringContaining('several hardware layouts') })
  })

  it('émojis en cours, deux claviers matériels de la même disposition : le clavier d’avant n’est pas noté, refus (346)', () => {
    expect(
      resolveLayout({
        expanded: true,
        languages: ['en-US'],
        lastUsed: 'emoji@sw=Emoji',
        keyboards: ['en_US@sw=QWERTY;hw=Automatic', 'emoji@sw=Emoji', 'en_AU@sw=QWERTY;hw=U.S.']
      })
    ).toEqual({
      unknown:
        'the emoji@sw=Emoji keyboard is in use and the hardware layout of the previous keyboard is not recorded'
    })
  })

  it('émojis notés à côté du mode en cours (KeyboardsCurrentAndNext, KeyboardLastChosen) : pas un désaccord (346)', () => {
    const base = {
      expanded: true,
      languages: ['fr-FR'],
      lastUsed: 'fr_FR@sw=AZERTY;hw=Automatic',
      keyboards: ['fr_FR@sw=AZERTY;hw=Automatic', 'emoji@sw=Emoji']
    }
    expect(resolveLayout({ ...base, currentAndNext: 'emoji@sw=Emoji' })).toMatchObject({
      name: 'French'
    })
    expect(resolveLayout({ ...base, lastChosen: 'dictation' })).toMatchObject({ name: 'French' })
  })

  it('« AZERTY » de la liste et « AZERTY-French » noté par iOS : le même clavier ; un autre mode, non (346)', () => {
    const base = {
      expanded: true,
      languages: ['fr-FR'],
      keyboards: ['fr_FR@sw=AZERTY;hw=Automatic']
    }
    // iOS note le clavier logiciel sous un autre nom à l'affichage : mêmes touches.
    expect(
      resolveLayout({
        ...base,
        lastUsed: 'fr_FR@sw=AZERTY-French;hw=Automatic',
        currentAndNext: 'fr_FR@sw=AZERTY-French;hw=Automatic'
      })
    ).toMatchObject({ name: 'French', from: 'keyboard' })
    expect(
      resolveLayout({
        ...base,
        lastUsed: 'fr_FR@sw=AZERTY;hw=Automatic',
        lastChosen: 'fr_FR@sw=AZERTY-French;hw=Automatic'
      })
    ).toMatchObject({ name: 'French' })
    // Même langue, autre disposition matérielle notée : désaccord, refus.
    expect(
      resolveLayout({
        ...base,
        lastUsed: 'fr_FR@sw=AZERTY;hw=Automatic',
        currentAndNext: 'fr_FR@sw=AZERTY;hw=U.S.'
      })
    ).toMatchObject({ unknown: expect.stringContaining('disagree') })
    // Autre mode (fr_BE ≠ fr_FR) : pas le même clavier de la liste.
    expect(resolveLayout({ ...base, lastUsed: 'fr_BE@sw=AZERTY;hw=Automatic' })).toMatchObject({
      unknown: expect.stringContaining('not in its keyboard list')
    })
  })

  it('région inconnue ou absente : disposition de la langue ; de_AT a la sienne', () => {
    expect(defaultFor('de_AT')).toBe('German')
    expect(defaultFor('fr_LU')).toBe('French')
    expect(defaultFor('fr')).toBe('French')
    expect(defaultFor('en_IE')).toBe('US')
    expect(defaultFor('xx_YY')).toBeUndefined()
    expect(defaultFor('es_MX')).toBeUndefined() // Spanish - ISO ou Latin America : on ne choisit pas
    const set = { expanded: true, keyboards: [], languages: [] }
    expect(
      resolveLayout({
        ...set,
        lastUsed: 'fr_LU@sw=AZERTY;hw=Automatic',
        keyboards: ['fr_LU@sw=AZERTY;hw=Automatic']
      })
    ).toMatchObject({
      name: 'French'
    })
    expect(resolveLayout({ expanded: false, keyboards: [], languages: ['de-AT'] })).toMatchObject({
      name: 'German',
      from: 'language'
    })
  })

  it('liste jamais réglée, rien de noté : la langue (relevé sur iOS 27.2)', () => {
    const none = { expanded: false, keyboards: [] }
    const fr = { name: 'French', sourceId: 'com.apple.keylayout.French', from: 'language' }
    expect(resolveLayout({ ...none, languages: ['fr-FR', 'en-US'] })).toEqual(fr)
    expect(resolveLayout({ ...none, languages: ['fr'] })).toEqual(fr)
    expect(resolveLayout({ ...none, languages: ['en'] })).toMatchObject({ name: 'US' })
    // Mode noté par iOS à l'affichage du clavier, de la même disposition que la langue : accepté
    // (contre-relecture 338, M1 : un appareil neuf ne doit pas être refusé).
    expect(
      resolveLayout({ ...none, lastUsed: 'fr_FR@sw=AZERTY;hw=Automatic', languages: ['fr-FR'] })
    ).toEqual(fr)
  })

  it('mode en cours incohérent : refus (hors liste, ou désaccord avec ce qu’iOS note à côté)', () => {
    const US = 'en_US@sw=QWERTY;hw=Automatic'
    const AU = 'en_AU@sw=QWERTY;hw=U.S.'
    const set = { expanded: true, keyboards: [US, AU], languages: ['fr-FR'] }
    expect(resolveLayout({ ...set, keyboards: [US], lastUsed: AU })).toEqual({
      unknown: `the keyboard in use (${AU}) is not in its keyboard list`
    })
    expect(resolveLayout({ ...set, lastUsed: AU, currentAndNext: US })).toEqual({
      unknown: `its keyboard settings disagree on the keyboard in use (KeyboardsCurrentAndNext: ${US})`
    })
    expect(resolveLayout({ ...set, lastUsed: AU, lastChosen: US })).toEqual({
      unknown: `its keyboard settings disagree on the keyboard in use (KeyboardLastChosen: ${US})`
    })
    expect(resolveLayout({ ...set, lastUsed: AU, currentAndNext: AU })).toMatchObject({
      name: 'U.S.',
      from: 'keyboard'
    })
  })

  it('indéterminable : refus motivé, jamais une disposition devinée', () => {
    const none = { expanded: false, keyboards: [] }
    expect(resolveLayout({ ...none, languages: [] })).toEqual({ unknown: 'it has no language set' })
    expect(resolveLayout({ ...none, languages: ['xx-YY'] })).toEqual({
      unknown: 'no known hardware layout for the language xx-YY'
    })
    // Liste ou mode notés sans liste réglée : l'état incohérent d'une lecture trop tôt (M1).
    for (const noted of [
      { keyboards: ['en_US@sw=QWERTY;hw=Automatic'] },
      { lastUsed: 'en_US@sw=QWERTY;hw=Automatic' }
    ])
      expect(resolveLayout({ ...none, ...noted, languages: ['fr-FR'] })).toMatchObject({
        unknown: expect.stringContaining('AppleKeyboardsExpanded')
      })
    expect(
      resolveLayout({
        expanded: true,
        keyboards: ['es_MX@sw=QWERTY'],
        lastUsed: 'es_MX@sw=QWERTY',
        languages: []
      })
    ).toEqual({ unknown: 'no known hardware layout for the es_MX@sw=QWERTY keyboard' })
  })

  it('plist XML de `defaults export` : sorties réelles d’un appareil (iOS 27.2)', () => {
    const fresh = parsePlistXml(fixture('prefs-new-device-global.xml'))
    expect(fresh['AppleLanguages']).toEqual(['fr-FR'])
    expect(fresh['AppleKeyboards']).toBeUndefined()
    expect(fresh['AddingEmojiKeybordHandled']).toBe(true)
    expect(fresh['PKLogNotificationServiceResponsesKey']).toBe(false)
    expect(fresh['com.apple.gms.availability.key']).toEqual([0])
    const set = parsePlistXml(fixture('prefs-switched-global.xml'))
    expect(set['AppleKeyboardsExpanded']).toBe(1)
    expect(set['AppleKeyboards']).toEqual([
      'fr_FR@sw=AZERTY;hw=Automatic',
      'en_US@sw=QWERTY;hw=Automatic'
    ])
    expect(parsePlistXml(fixture('prefs-new-device-keyboard.xml'))).toEqual({})
    const keyboard = parsePlistXml(fixture('prefs-switched-keyboard.xml'))
    expect(keyboard['KeyboardLastUsed']).toBe('en_US@sw=QWERTY;hw=Automatic')
    expect(keyboard['DictationLanguagesEnabled']).toEqual({ en_US: true, fr_FR: true })
    expect(keyboard['KeyboardInputModeUpdateDate']).toBe('2026-12-08T16:08:53Z')
    // Domaine absent : `defaults export` rend un dictionnaire vide, code 0.
    expect(parsePlistXml(plist(''))).toEqual({})
    expect(parsePlistXml(plist('<key>a&amp;b</key><string>x &lt; y &#233;</string>'))).toEqual({
      'a&b': 'x < y é'
    })
  })

  it('plist mal formé ou tronqué : refusé (jamais lu comme « rien de réglé »)', () => {
    expect(() => parsePlistXml('Domain -g does not exist')).toThrow(/not a property list/)
    expect(() => parsePlistXml('<plist><dict><key>a</key>')).toThrow(/not a property list/)
    expect(() => parsePlistXml(plist('<key>a</key>'))).toThrow(/value expected/)
    expect(() => parsePlistXml('<plist><dict><key>a</key></plist>')).toThrow(/truncated/)
    expect(() => parsePlistXml('<plist><array/></plist>')).toThrow(/not a dictionary/)
  })

  it('table mal formée : refusée', () => {
    expect(() => parseKeymap('{"keys":{}}')).toThrow(/empty/)
    expect(() => parseKeymap('{"keys":{"a":"x"}}')).toThrow(/bad stroke/)
    expect(() => parseKeymap('{}')).toThrow(/without keys/)
  })
})

const plist = (inner: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>${inner}</dict>\n</plist>\n`

const array = (items: string[]) =>
  `<array>${items.map((i) => `<string>${i}</string>`).join('')}</array>`

interface FakePrefs {
  expanded?: boolean
  keyboards?: string[]
  lastUsed?: string
  languages?: string[]
}

/** Exports d'un appareil réglé ainsi, comme `defaults export` les rend. */
function exportsOf(prefs: FakePrefs) {
  return {
    global: plist(
      (prefs.expanded ? '<key>AppleKeyboardsExpanded</key><integer>1</integer>' : '') +
        (prefs.keyboards ? `<key>AppleKeyboards</key>${array(prefs.keyboards)}` : '') +
        (prefs.languages ? `<key>AppleLanguages</key>${array(prefs.languages)}` : '')
    ),
    keyboard: plist(
      prefs.lastUsed ? `<key>KeyboardLastUsed</key><string>${prefs.lastUsed}</string>` : ''
    )
  }
}

const ok = (out: string): RunResult => ({ code: 0, stdout: Buffer.from(out), stderr: '' })
const failed = (code: number, stderr: string): RunResult => ({
  code,
  stdout: Buffer.from(''),
  stderr
})

/** Faux `xcrun simctl` (`bootstatus`, `spawn … defaults export`) et fausse aide `--keymap`. */
function fakeRun(
  prefs: FakePrefs | { global: string; keyboard: string },
  keymap?: RunResult,
  bootstatus: RunResult = ok('')
) {
  const calls: string[][] = []
  const exports = 'global' in prefs ? prefs : exportsOf(prefs)
  const run: Run = (file, args) => {
    calls.push([file, ...args])
    if (args.includes('--keymap')) return Promise.resolve(keymap ?? failed(65, 'no keymap'))
    if (args[1] === 'bootstatus') return Promise.resolve(bootstatus)
    if (args.includes('export'))
      return Promise.resolve(ok(args.includes('-g') ? exports.global : exports.keyboard))
    return Promise.resolve(failed(1, `unexpected ${args.join(' ')}`))
  }
  return { run, calls }
}

const FRENCH_JSON = ok(fixture('keymap-french.json'))
const helper = {
  binary: '/app/sim-helper/bobine-sim-helper',
  sandbox: '/app/sim-helper/sandbox.sb'
}
const PASTE = 'Omit keystrokes to paste the exact text.'

describe('readDevicePrefs', () => {
  it('attend que l’appareil soit prêt, puis un export par domaine', async () => {
    const { run, calls } = fakeRun({
      expanded: true,
      keyboards: ['de_DE@sw=QWERTZ;hw=Automatic'],
      lastUsed: 'de_DE@sw=QWERTZ;hw=Automatic',
      languages: ['fr-FR']
    })
    expect(await readDevicePrefs(run, 'xcrun', 'U1')).toEqual({
      expanded: true,
      keyboards: ['de_DE@sw=QWERTZ;hw=Automatic'],
      lastUsed: 'de_DE@sw=QWERTZ;hw=Automatic',
      languages: ['fr-FR']
    })
    expect(calls).toEqual([
      ['xcrun', 'simctl', 'bootstatus', 'U1'],
      ['xcrun', 'simctl', 'spawn', 'U1', 'defaults', 'export', '-g', '-'],
      [
        'xcrun',
        'simctl',
        'spawn',
        'U1',
        'defaults',
        'export',
        'com.apple.keyboard.preferences',
        '-'
      ]
    ])
  })

  it('appareil neuf (exports réels) : liste jamais réglée, langue fr-FR', async () => {
    const { run } = fakeRun({
      global: fixture('prefs-new-device-global.xml'),
      keyboard: fixture('prefs-new-device-keyboard.xml')
    })
    const prefs = await readDevicePrefs(run, 'xcrun', 'U1')
    expect(prefs).toEqual({
      expanded: false,
      keyboards: [],
      lastUsed: undefined,
      languages: ['fr-FR']
    })
    expect(resolveLayout(prefs)).toMatchObject({ name: 'French', from: 'language' })
  })

  it('appareil neuf après le premier clavier (exports réels) : la langue, pas de refus (M1)', async () => {
    const { run } = fakeRun({
      global: fixture('prefs-new-device-after-keyboard-global.xml'),
      keyboard: fixture('prefs-new-device-after-keyboard-keyboard.xml')
    })
    const prefs = await readDevicePrefs(run, 'xcrun', 'U1')
    expect(prefs).toMatchObject({
      expanded: false,
      lastUsed: undefined,
      currentAndNext: 'fr_FR@sw=AZERTY-French;hw=Automatic'
    })
    expect(resolveLayout(prefs)).toMatchObject({ name: 'French', from: 'language' })
  })

  it('appareil pas prêt, export en échec ou illisible : rejet avec la cause', async () => {
    await expect(
      readDevicePrefs(fakeRun({}, undefined, failed(149, 'Invalid device state')).run, 'x', 'U1')
    ).rejects.toThrow('simctl bootstatus: Invalid device state')
    // Appareil arrêté entre-temps : `bootstatus` attendrait qu'on le démarre ; borné, il rejette.
    const stalled: RunResult = { ...failed(-1, ''), timedOut: true }
    await expect(readDevicePrefs(fakeRun({}, undefined, stalled).run, 'x', 'U1')).rejects.toThrow(
      'simctl bootstatus: not ready after 15 s'
    )
    const run: Run = (_f, args) =>
      Promise.resolve(
        args.includes('export') && args.includes('-g')
          ? failed(1, 'Could not export domain -g')
          : ok(plist(''))
      )
    await expect(readDevicePrefs(run, 'x', 'U1')).rejects.toThrow(
      'defaults export -g: Could not export domain -g'
    )
    const garbled: Run = (_f, args) =>
      Promise.resolve(ok(args.includes('export') ? '<?xml version="1.0"?><plist><dict><key>' : ''))
    await expect(readDevicePrefs(garbled, 'x', 'U1')).rejects.toThrow(/defaults export -g: /)
  })
})

describe('KeyboardLayouts', () => {
  it('AZERTY de la langue : frappes de la table de l’aide, sous bac à sable, gardée en mémoire', async () => {
    const { run, calls } = fakeRun({ languages: ['fr-FR'] }, FRENCH_JSON)
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'xcrun',
      keymap: helperKeymap(run, () => helper, '/tmp/sim')
    })
    const plan = await layouts.plan('U1', 'a1')
    expect(plan.strokes).toEqual([k(0x14), k(0x1e, true)])
    expect(plan.note).toBe("Typed for the simulator's French keyboard layout.")
    await layouts.plan('U1', 'q')
    expect(calls.filter((c) => c.includes('--keymap'))).toEqual([
      [
        '/usr/bin/sandbox-exec',
        '-f',
        '/app/sim-helper/sandbox.sb',
        '-D',
        'TMP=/tmp/sim',
        '-D',
        'REC=/tmp/sim',
        '/app/sim-helper/bobine-sim-helper',
        '--keymap',
        'com.apple.keylayout.French'
      ]
    ])
  })

  it('caractère impossible : refus qui le nomme, avec la disposition et le collage', async () => {
    const { run } = fakeRun({ languages: ['fr-FR'] }, FRENCH_JSON)
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'xcrun',
      keymap: helperKeymap(run, () => helper, '/t')
    })
    await expect(layouts.plan('U1', 'ok ✓\n')).rejects.toThrow(
      `These characters cannot be typed key by key with the simulator's French keyboard layout: ✓. ${PASTE}`
    )
  })

  it('aide absente : refus pour une disposition non américaine, table intégrée pour l’américaine', async () => {
    const german = new KeyboardLayouts({
      run: fakeRun({
        expanded: true,
        keyboards: ['de_DE@sw=QWERTZ;hw=Automatic'],
        lastUsed: 'de_DE@sw=QWERTZ;hw=Automatic'
      }).run,
      xcrun: 'x',
      keymap: helperKeymap(fakeRun({}).run, () => undefined, '/t')
    })
    await expect(german.plan('U1', 'y')).rejects.toThrow(
      `The simulator uses the German keyboard layout, which Bobine cannot map (the native simulator helper is not installed). ${PASTE}`
    )
    const us = new KeyboardLayouts({ run: fakeRun({ languages: ['en-US'] }).run, xcrun: 'x' })
    expect(await us.plan('U1', 'a')).toEqual({
      strokes: [k(0x04)],
      note: "Typed for the simulator's US keyboard layout."
    })
  })

  it('disposition indéterminable : refus motivé qui propose le collage', async () => {
    const unknown = new KeyboardLayouts({ run: fakeRun({ languages: ['xx-YY'] }).run, xcrun: 'x' })
    await expect(unknown.plan('U1', 'a')).rejects.toThrow(
      `Bobine cannot tell the simulator's keyboard layout: no known hardware layout for the language xx-YY. ${PASTE}`
    )
    // Liste notée sans `AppleKeyboardsExpanded` (lecture incohérente, M1) : pas de langue devinée.
    const early = new KeyboardLayouts({
      run: fakeRun({ keyboards: ['en_US@sw=QWERTY;hw=Automatic'], languages: ['fr-FR'] }).run,
      xcrun: 'x',
      keymap: () => Promise.resolve(FRENCH)
    })
    await expect(early.plan('U1', 'a')).rejects.toThrow(/AppleKeyboardsExpanded/)
  })

  it('réglages illisibles : refus avec la cause, jamais des frappes américaines', async () => {
    const run: Run = (_f, args) =>
      Promise.resolve(args.includes('-g') ? failed(1, 'Could not export domain -g') : ok(plist('')))
    const layouts = new KeyboardLayouts({ run, xcrun: 'x', keymap: () => Promise.resolve(FRENCH) })
    await expect(layouts.plan('U1', 'a')).rejects.toThrow(
      `Bobine could not read the simulator's keyboard settings (defaults export -g: Could not export domain -g), so it cannot tell which keys to press. ${PASTE}`
    )
  })

  it('un échec de la table se retente la fois suivante (pas gardé)', async () => {
    let fail = true
    const keymap = (id: string): Promise<KeyTable> =>
      fail ? Promise.reject(new Error(`no ${id}`)) : Promise.resolve(FRENCH)
    const layouts = new KeyboardLayouts({
      run: fakeRun({ languages: ['fr-FR'] }).run,
      xcrun: 'x',
      keymap
    })
    await expect(layouts.plan('U1', 'a')).rejects.toThrow(/no com\.apple\.keylayout\.French/)
    fail = false
    expect((await layouts.plan('U1', 'a')).strokes).toEqual([k(0x14)])
  })

  it('aide en échec (`--keymap` refusé) : sa raison va à l’agent', async () => {
    const { run } = fakeRun(
      {
        expanded: true,
        keyboards: ['xx_XX@sw=QWERTY;hw=Nope'],
        lastUsed: 'xx_XX@sw=QWERTY;hw=Nope'
      },
      failed(
        65,
        '[sim-helper] keyboard layout com.apple.keylayout.Nope is not installed on this Mac\n'
      )
    )
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'x',
      keymap: helperKeymap(run, () => helper, '/t')
    })
    await expect(layouts.plan('U1', 'a')).rejects.toThrow(
      'The simulator uses the Nope keyboard layout, which Bobine cannot map (keyboard layout com.apple.keylayout.Nope is not installed on this Mac)'
    )
  })

  it('bascule à chaud réelle (exports du même appareil après ⌃Espace) : refus, collage proposé', async () => {
    // iOS notait `en_US` partout mais tapait en AZERTY (essai réel du 2026-12-08, fiche 338).
    const { run } = fakeRun({
      global: fixture('prefs-switched-global.xml'),
      keyboard: fixture('prefs-switched-keyboard.xml')
    })
    const prefs = await readDevicePrefs(run, 'xcrun', 'U1')
    expect(prefs).toMatchObject({
      expanded: true,
      lastUsed: 'en_US@sw=QWERTY;hw=Automatic',
      currentAndNext: 'en_US@sw=QWERTY;hw=Automatic'
    })
    const layouts = new KeyboardLayouts({ run, xcrun: 'x', keymap: () => Promise.resolve(FRENCH) })
    await expect(layouts.plan('U1', 'a')).rejects.toThrow(
      `Bobine cannot tell the simulator's keyboard layout: its keyboard list has several hardware layouts (French, US) and the one in use cannot be read reliably. ${PASTE}`
    )
  })
})
