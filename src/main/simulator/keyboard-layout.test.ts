import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { KeyStroke } from './driver'
import {
  helperKeymap,
  KeyboardLayouts,
  layoutSourceId,
  parseDefaultsArray,
  parseKeymap,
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
const FRENCH = parseKeymap(readFileSync(join(__dirname, 'fixtures', 'keymap-french.json'), 'utf8'))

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
    expect(strokes('é', FRENCH)).toEqual([k(0x1f)])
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
    expect(
      resolveLayout({ expanded: true, lastUsed: 'fr_FR@sw=AZERTY;hw=U.S.', languages: ['fr-FR'] })
    ).toEqual({ name: 'U.S.', sourceId: 'com.apple.keylayout.US', from: 'keyboard' })
    expect(
      resolveLayout({
        expanded: true,
        lastUsed: 'de_DE@sw=QWERTZ;hw=Automatic',
        languages: ['fr-FR']
      })
    ).toMatchObject({ name: 'German', from: 'keyboard' })
    expect(resolveLayout({ expanded: true, lastUsed: 'en_GB', languages: [] })).toMatchObject({
      name: 'British'
    })
    expect(
      resolveLayout({
        expanded: true,
        keyboards: ['de_DE@sw=QWERTZ;hw=Automatic', 'en_US@sw=QWERTY;hw=Automatic'],
        languages: ['fr-FR']
      })
    ).toMatchObject({ name: 'German', from: 'keyboard' })
  })

  it('liste pas réglée : la langue, même avec un mode ou une liste notés (relevé sur iOS 27.2)', () => {
    const fr = { name: 'French', sourceId: 'com.apple.keylayout.French', from: 'language' }
    expect(
      resolveLayout({
        lastUsed: 'en_US@sw=QWERTY;hw=Automatic',
        keyboards: ['en_US@sw=QWERTY;hw=Automatic'],
        languages: ['fr-FR']
      })
    ).toEqual(fr)
    expect(resolveLayout({ languages: ['fr-FR', 'en-US'] })).toEqual(fr)
    expect(resolveLayout({ languages: ['fr'] })).toEqual(fr)
    expect(resolveLayout({ languages: ['en'] })).toMatchObject({ name: 'US' })
    expect(resolveLayout({ languages: ['pt-BR'] })).toBeUndefined()
    expect(resolveLayout({ languages: [] })).toBeUndefined()
    expect(resolveLayout({ expanded: true, languages: ['de-DE'] })).toMatchObject({
      name: 'German'
    })
  })

  it('sortie de `defaults read` : tableau entre parenthèses, guillemets facultatifs', () => {
    expect(parseDefaultsArray('(\n    "fr-FR",\n    en\n)')).toEqual(['fr-FR', 'en'])
    expect(parseDefaultsArray('fr-FR')).toEqual([])
  })

  it('table mal formée : refusée', () => {
    expect(() => parseKeymap('{"keys":{}}')).toThrow(/empty/)
    expect(() => parseKeymap('{"keys":{"a":"x"}}')).toThrow(/bad stroke/)
    expect(() => parseKeymap('{}')).toThrow(/without keys/)
  })
})

/** Faux `xcrun simctl spawn … defaults read` et fausse aide `--keymap`. */
function fakeRun(
  prefs: { lastUsed?: string; languages?: string; keyboards?: string },
  keymap?: RunResult
) {
  const calls: string[][] = []
  const run: Run = (file, args) => {
    calls.push([file, ...args])
    const ok = (out: string): Promise<RunResult> =>
      Promise.resolve({ code: 0, stdout: Buffer.from(`${out}\n`), stderr: '' })
    const absent: RunResult = { code: 1, stdout: Buffer.from(''), stderr: 'does not exist' }
    if (args.includes('--keymap')) return Promise.resolve(keymap ?? absent)
    // Un mode noté vaut liste réglée (comme après Réglages › Claviers).
    if (args.includes('AppleKeyboardsExpanded'))
      return prefs.lastUsed || prefs.keyboards ? ok('1') : Promise.resolve(absent)
    if (args.includes('AppleKeyboards'))
      return prefs.keyboards ? ok(prefs.keyboards) : Promise.resolve(absent)
    if (args.includes('KeyboardLastUsed'))
      return prefs.lastUsed ? ok(prefs.lastUsed) : Promise.resolve(absent)
    if (args.includes('AppleLanguages'))
      return prefs.languages ? ok(prefs.languages) : Promise.resolve(absent)
    return Promise.resolve(absent)
  }
  return { run, calls }
}

const FRENCH_JSON: RunResult = {
  code: 0,
  stdout: Buffer.from(readFileSync(join(__dirname, 'fixtures', 'keymap-french.json'))),
  stderr: ''
}
const helper = {
  binary: '/app/sim-helper/bobine-sim-helper',
  sandbox: '/app/sim-helper/sandbox.sb'
}

describe('KeyboardLayouts', () => {
  it('AZERTY de la langue : frappes de la table de l’aide, sous bac à sable, gardée en mémoire', async () => {
    const { run, calls } = fakeRun({ languages: '(\n    "fr-FR"\n)' }, FRENCH_JSON)
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'xcrun',
      keymap: helperKeymap(run, () => helper, '/tmp/sim')
    })
    const plan = await layouts.plan('U1', 'a1')
    expect(plan.strokes).toEqual([k(0x14), k(0x1e, true)])
    expect(plan.note).toBe("Typed for the simulator's French keyboard layout.")
    await layouts.plan('U1', 'q')
    const keymaps = calls.filter((c) => c.includes('--keymap'))
    expect(keymaps).toEqual([
      [
        '/usr/bin/sandbox-exec',
        '-f',
        '/app/sim-helper/sandbox.sb',
        '-D',
        'TMP=/tmp/sim',
        '/app/sim-helper/bobine-sim-helper',
        '--keymap',
        'com.apple.keylayout.French'
      ]
    ])
    expect(calls.filter((c) => c.includes('KeyboardLastUsed'))[0]).toEqual([
      'xcrun',
      'simctl',
      'spawn',
      'U1',
      'defaults',
      'read',
      'com.apple.Preferences',
      'KeyboardLastUsed'
    ])
  })

  it('caractère impossible : refus qui le nomme, avec la disposition et le collage', async () => {
    const { run } = fakeRun({ languages: '(\n    "fr-FR"\n)' }, FRENCH_JSON)
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'xcrun',
      keymap: helperKeymap(run, () => helper, '/t')
    })
    await expect(layouts.plan('U1', 'ok ✓\n')).rejects.toThrow(
      "These characters cannot be typed key by key with the simulator's French keyboard layout: ✓. Omit keystrokes to paste the exact text."
    )
  })

  it('aide absente : table américaine, et l’agent sait que la disposition n’est pas suivie', async () => {
    const { run } = fakeRun({ lastUsed: 'de_DE@sw=QWERTZ;hw=Automatic' })
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'xcrun',
      keymap: helperKeymap(run, () => undefined, '/t')
    })
    const plan = await layouts.plan('U1', 'y')
    expect(plan.strokes).toEqual([k(0x1c)])
    expect(plan.note).toMatch(
      /^The simulator uses the German keyboard layout, which Bobine cannot map \(the native simulator helper is not installed\): typed as U\.S\. keys/
    )
  })

  it('disposition inconnue : table américaine, dit à l’agent ; US sans aide : rien à redire', async () => {
    const unknown = new KeyboardLayouts({
      run: fakeRun({ languages: '(\n    "pt-BR"\n)' }).run,
      xcrun: 'x'
    })
    expect((await unknown.plan('U1', 'a')).note).toMatch(
      /could not be determined: typed as U\.S\. keys/
    )
    const us = new KeyboardLayouts({
      run: fakeRun({ languages: '(\n    "en-US"\n)' }).run,
      xcrun: 'x'
    })
    expect((await us.plan('U1', 'a')).note).toBe("Typed for the simulator's US keyboard layout.")
  })

  it('lecture des réglages en échec (pas une clé absente) : disposition inconnue, dit à l’agent', async () => {
    const run: Run = (_file, args) =>
      Promise.resolve(
        args.includes('AppleKeyboardsExpanded')
          ? { code: 1, stdout: Buffer.from(''), stderr: 'timed out' }
          : { code: 0, stdout: Buffer.from('(\n    "fr-FR"\n)\n'), stderr: '' }
      )
    const layouts = new KeyboardLayouts({ run, xcrun: 'x', keymap: () => Promise.resolve(FRENCH) })
    const plan = await layouts.plan('U1', 'a')
    expect(plan.note).toMatch(/could not be determined/)
    expect(plan.strokes).toEqual([k(0x04)])
  })

  it('un échec de la table se retente la fois suivante (pas gardé)', async () => {
    let fail = true
    const keymap = (id: string): Promise<KeyTable> =>
      fail ? Promise.reject(new Error(`no ${id}`)) : Promise.resolve(FRENCH)
    const layouts = new KeyboardLayouts({
      run: fakeRun({ languages: '(\n    "fr-FR"\n)' }).run,
      xcrun: 'x',
      keymap
    })
    expect((await layouts.plan('U1', 'a')).strokes).toEqual([k(0x04)])
    fail = false
    expect((await layouts.plan('U1', 'a')).strokes).toEqual([k(0x14)])
  })

  it('aide en échec (`--keymap` refusé) : sa raison va à l’agent', async () => {
    const { run } = fakeRun(
      { lastUsed: 'xx_XX@sw=QWERTY;hw=Nope' },
      {
        code: 65,
        stdout: Buffer.from(''),
        stderr:
          '[sim-helper] keyboard layout com.apple.keylayout.Nope is not installed on this Mac\n'
      }
    )
    const layouts = new KeyboardLayouts({
      run,
      xcrun: 'x',
      keymap: helperKeymap(run, () => helper, '/t')
    })
    expect((await layouts.plan('U1', 'a')).note).toContain(
      'The simulator uses the Nope keyboard layout, which Bobine cannot map (keyboard layout com.apple.keylayout.Nope is not installed on this Mac)'
    )
  })
})
