/**
 * Saisie touche par touche selon la disposition du clavier matériel du simulateur (fiche 338,
 * ADR-0088).
 *
 * - **Disposition** : relue à chaque saisie dans les réglages de l'appareil (`simctl spawn …
 *   defaults read`). Relevé sur iOS 27.2 (fiche 338) : tant que la liste des claviers n'a pas été
 *   réglée (`AppleKeyboardsExpanded` ≠ 1), iOS ignore `AppleKeyboards` et prend la disposition de
 *   la première langue ; sinon celle du mode de saisie en cours (`KeyboardLastUsed`), à défaut du
 *   premier de la liste. Un mode dit sa disposition (`hw=`), ou `Automatic` : celle du mode.
 * - **Table** « caractère → frappes » : calculée par l'aide native (`bobine-sim-helper --keymap`,
 *   API publiques de macOS), gardée en mémoire par disposition ; les noms de disposition d'iOS sont
 *   ceux de macOS. Sans aide, ou disposition inconnue : table américaine intégrée, et l'agent le sait.
 * - Un caractère que la disposition ne sait pas taper est **refusé avec son nom**, jamais remplacé.
 */
import type { KeyStroke } from './driver'
import type { HelperLocation } from './native/helper-path'
import type { Run } from './run'

/**
 * Disposition matérielle par défaut de chaque mode de saisie (`hw=Automatic`), relevée dans les
 * données des modes de saisie d'iOS 27.2 (`TextInput_*.bundle/InputMode_*.plist`, clé
 * `Hardware.Layout`).
 */
export const DEFAULT_HW_LAYOUTS: Readonly<Record<string, string>> = {
  ar: 'Arabic',
  ar_EG: 'Arabic',
  bg_BG: 'Bulgarian',
  cs_CZ: 'Czech',
  da_DK: 'Danish',
  de_CH: 'Swiss German',
  de_DE: 'German',
  el_GR: 'Greek',
  en_AU: 'Australian',
  en_CA: 'Canadian',
  en_GB: 'British',
  en_JP: 'US',
  en_US: 'US',
  es_ES: 'Spanish - ISO',
  fi_FI: 'Finnish',
  fr_BE: 'French',
  fr_CA: 'Canadian - CSA',
  fr_CH: 'Swiss French',
  fr_FR: 'French',
  he_IL: 'Hebrew',
  hu_HU: 'Hungarian',
  is_IS: 'Icelandic',
  it_IT: 'Italian - Pro',
  'ja_JP-Romaji': 'US',
  ko_KR: '2SetHangul',
  nb_NO: 'Norwegian',
  nl_BE: 'Belgian',
  nl_NL: 'Dutch',
  nn: 'Norwegian',
  pl_PL: 'Polish',
  pt_PT: 'Portuguese',
  ro_RO: 'Romanian',
  ru_RU: 'Russian',
  sk_SK: 'Slovak',
  sl_SI: 'Slovenian',
  sv_SE: 'Swedish - Pro',
  th_TH: 'Thai',
  'th_TH-24Key': 'Thai',
  tr_TR: 'Turkish-QWERTY-PC',
  zh_CN: 'US',
  'zh_Hans-Pinyin': 'US',
  'zh_Hant-Zhuyin': 'Zhuyin Bopomofo',
  zh_TW: 'Zhuyin Bopomofo'
}

export const US_LAYOUT_ID = 'com.apple.keylayout.US'

/**
 * Identifiant macOS d'une disposition nommée par iOS : sans points ni espaces, « - » gardé
 * (`U.S.` → `US`, `Spanish - ISO` → `Spanish-ISO`, `Swiss French` → `SwissFrench`).
 */
export function layoutSourceId(name: string): string {
  const id = name
    .replace(/\./g, '')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, '')
  return `com.apple.keylayout.${id}`
}

export interface DeviceLayout {
  /** Nom de la disposition chez iOS (`French`, `U.S.`…), montré à l'agent. */
  name: string
  sourceId: string
  /** D'où elle vient : le mode de saisie en cours, ou la langue de l'appareil. */
  from: 'keyboard' | 'language'
}

export interface DevicePrefs {
  /** `AppleKeyboardsExpanded` vaut 1 : la liste des claviers a été réglée, iOS la suit. */
  expanded?: boolean
  /** Mode de saisie en cours (`fr_FR@sw=AZERTY;hw=Automatic`), s'il est noté. */
  lastUsed?: string | undefined
  /** `AppleKeyboards` : modes de saisie de l'appareil, dans l'ordre. */
  keyboards?: string[]
  /** `AppleLanguages` de l'appareil (`fr-FR`…). */
  languages: string[]
}

/** Disposition par défaut d'un mode (`fr_FR`) ; un mode sans région (`fr`) prend `fr_FR`. */
function defaultFor(mode: string): string | undefined {
  const exact = DEFAULT_HW_LAYOUTS[mode]
  if (exact) return exact
  if (!/^[a-z]{2,3}$/.test(mode)) return undefined
  if (mode === 'en') return DEFAULT_HW_LAYOUTS['en_US']
  return DEFAULT_HW_LAYOUTS[`${mode}_${mode.toUpperCase()}`]
}

/** La disposition matérielle en cours, ou `undefined` si les réglages ne la disent pas. */
export function resolveLayout(prefs: DevicePrefs): DeviceLayout | undefined {
  const mode = prefs.expanded ? prefs.lastUsed?.trim() || prefs.keyboards?.[0]?.trim() : undefined
  if (mode) {
    const hw = /[@;]hw=([^;]+)/.exec(mode)?.[1]?.trim()
    const name = hw && hw !== 'Automatic' ? hw : defaultFor(mode.split('@')[0] ?? '')
    return name ? { name, sourceId: layoutSourceId(name), from: 'keyboard' } : undefined
  }
  const language = prefs.languages[0]
  if (!language) return undefined
  // `fr-FR` → `fr_FR` ; `zh-Hans-CN` → `zh_Hans-CN` (pas dans la table : inconnu).
  const name = defaultFor(language.replace('-', '_'))
  return name ? { name, sourceId: layoutSourceId(name), from: 'language' } : undefined
}

/** Valeur de `defaults read` : une chaîne telle quelle, ou les éléments d'un tableau `( … )`. */
export function parseDefaultsArray(text: string): string[] {
  const body = /^\s*\(([\s\S]*)\)\s*$/.exec(text)?.[1]
  if (body === undefined) return []
  return body
    .split('\n')
    .map((line) => line.trim().replace(/,$/, ''))
    .filter(Boolean)
    .map((item) => (item.startsWith('"') && item.endsWith('"') ? item.slice(1, -1) : item))
}

/** Réglages de clavier de l'appareil, lus par `simctl spawn … defaults read` (≈ 0,3 s, en parallèle). */
export async function readDevicePrefs(run: Run, xcrun: string, udid: string): Promise<DevicePrefs> {
  const read = async (args: string[]): Promise<string | undefined> => {
    const result = await run(xcrun, ['simctl', 'spawn', udid, 'defaults', 'read', ...args], {
      timeoutMs: 10_000
    })
    if (result.code === 0) return result.stdout.toString('utf8').trim()
    // Clé absente (« Could not find key », ou « does not exist » selon la version) : réglage non
    // noté. Tout autre échec (appareil qui démarre, délai) rejette : une lecture ratée ne doit pas
    // passer pour une liste de claviers jamais réglée.
    if (/could not find key|does not exist/i.test(result.stderr)) return undefined
    throw new Error(
      `defaults read ${args.join(' ')}: ${result.stderr.trim().split('\n').at(-1) || `code ${result.code}`}`
    )
  }
  const [expanded, lastUsed, keyboards, languages] = await Promise.all([
    read(['-g', 'AppleKeyboardsExpanded']),
    read(['com.apple.Preferences', 'KeyboardLastUsed']),
    read(['-g', 'AppleKeyboards']),
    read(['-g', 'AppleLanguages'])
  ])
  return {
    expanded: expanded === '1',
    lastUsed,
    keyboards: keyboards ? parseDefaultsArray(keyboards) : [],
    languages: languages ? parseDefaultsArray(languages) : []
  }
}

export type KeyTable = ReadonlyMap<string, readonly KeyStroke[]>

const stroke = (usage: number, shift = false, option = false): KeyStroke => ({
  usage,
  shift,
  option
})

/** Table américaine intégrée (repli sans aide native) : celle de l'aide d'avant la fiche 338. */
export const US_TABLE: KeyTable = (() => {
  const table = new Map<string, KeyStroke[]>()
  const plain: [string, number][] = [
    ['\n', 0x28],
    ['\t', 0x2b],
    [' ', 0x2c],
    ['-', 0x2d],
    ['=', 0x2e],
    ['[', 0x2f],
    [']', 0x30],
    ['\\', 0x31],
    [';', 0x33],
    ["'", 0x34],
    ['`', 0x35],
    [',', 0x36],
    ['.', 0x37],
    ['/', 0x38]
  ]
  ;[...'abcdefghijklmnopqrstuvwxyz'].forEach((c, i) => plain.push([c, 0x04 + i]))
  ;[...'1234567890'].forEach((c, i) => plain.push([c, 0x1e + i]))
  for (const [c, usage] of plain) table.set(c, [stroke(usage)])
  const shifted = [...'!@#$%^&*()_+{}|:"~<>?']
  ;[..."1234567890-=[]\\;'`,./"].forEach((base, i) => {
    const usage = table.get(base)?.[0]?.usage
    const c = shifted[i]
    if (usage !== undefined && c) table.set(c, [stroke(usage, true)])
  })
  for (const c of 'abcdefghijklmnopqrstuvwxyz') {
    const usage = table.get(c)?.[0]?.usage
    if (usage !== undefined) table.set(c.toUpperCase(), [stroke(usage, true)])
  }
  return table
})()

/**
 * Table rendue par `bobine-sim-helper --keymap` : `{"layout": id, "keys": {"é": "31:0", "ê": "47:0
 * 8:0"}}`. Rejette une sortie mal formée.
 */
export function parseKeymap(text: string): KeyTable {
  const value: unknown = JSON.parse(text)
  const keys = (value as { keys?: unknown } | null)?.keys
  if (!keys || typeof keys !== 'object') throw new Error('keymap without keys')
  const table = new Map<string, KeyStroke[]>()
  for (const [c, tokens] of Object.entries(keys as Record<string, unknown>)) {
    if (typeof tokens !== 'string') throw new Error(`keymap: bad entry for ${c}`)
    table.set(
      c,
      tokens.split(' ').map((token) => {
        const match = /^(\d{1,3}):([0-3])$/.exec(token)
        if (!match) throw new Error(`keymap: bad stroke ${token}`)
        const mods = Number(match[2])
        return stroke(Number(match[1]), (mods & 1) !== 0, (mods & 2) !== 0)
      })
    )
  }
  if (table.size === 0) throw new Error('keymap is empty')
  return table
}

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Texte → frappes ; ou les caractères que la table ne sait pas taper (sans doublon, dans l'ordre). */
export function translate(
  text: string,
  table: KeyTable
): { strokes: KeyStroke[] } | { missing: string[] } {
  const strokes: KeyStroke[] = []
  const missing = new Set<string>()
  for (const { segment } of graphemes.segment(text.normalize('NFC'))) {
    // Fins de ligne Windows ou anciennes Mac : la touche Retour.
    const c = segment === '\r\n' || segment === '\r' ? '\n' : segment
    const found = table.get(c)
    if (found) strokes.push(...found)
    else missing.add(c)
  }
  return missing.size ? { missing: [...missing] } : { strokes }
}

/** Caractère montré à l'agent : les invisibles par leur nom ou leur code. */
export function showChar(c: string): string {
  if (c === '\n') return '\\n'
  if (c === '\t') return '\\t'
  const code = c.codePointAt(0) ?? 0
  return code < 0x20 || code === 0x7f ? `U+${code.toString(16).toUpperCase().padStart(4, '0')}` : c
}

/** Table d'une disposition (`com.apple.keylayout.French`) ; rejette avec la raison. */
export type KeymapSource = (sourceId: string) => Promise<KeyTable>

/**
 * Tables par l'aide native, lancée une fois par disposition (`--keymap`, sous `sandbox-exec` quand
 * son profil est livré). `locate` rend l'aide, ou `undefined` si elle n'est pas là.
 */
export function helperKeymap(
  run: Run,
  locate: () => HelperLocation | undefined,
  tempDir: string
): KeymapSource {
  return async (sourceId) => {
    const helper = locate()
    if (!helper) throw new Error('the native simulator helper is not installed')
    const command = helper.sandbox
      ? ['/usr/bin/sandbox-exec', '-f', helper.sandbox, '-D', `TMP=${tempDir}`, helper.binary]
      : [helper.binary]
    const [file = helper.binary, ...args] = command
    const result = await run(file, [...args, '--keymap', sourceId], { timeoutMs: 10_000 })
    if (result.code !== 0) {
      const reason = result.stderr
        .trim()
        .split('\n')
        .at(-1)
        ?.replace(/^\[sim-helper\]\s*/, '')
      throw new Error(reason || `keymap failed (code ${result.code})`)
    }
    return parseKeymap(result.stdout.toString('utf8'))
  }
}

export interface TypingPlan {
  strokes: KeyStroke[]
  /** Ce que l'agent doit savoir de la disposition employée (anglais, ADR-0014). */
  note: string
}

export interface KeyboardLayoutsOptions {
  run: Run
  xcrun: string
  /** Tables par l'aide native ; absent : table américaine intégrée seulement. */
  keymap?: KeymapSource
}

const PASTE_HINT = 'Omit keystrokes to paste the exact text.'

/** Disposition de l'appareil et traduction du texte en frappes, tables gardées par disposition. */
export class KeyboardLayouts {
  private readonly options: KeyboardLayoutsOptions
  private readonly tables = new Map<string, Promise<KeyTable>>()

  constructor(options: KeyboardLayoutsOptions) {
    this.options = options
  }

  /** Table d'une disposition, gardée si elle a été obtenue (un échec se retente la fois suivante). */
  private table(sourceId: string): Promise<KeyTable> {
    const keymap = this.options.keymap
    if (!keymap) return Promise.reject(new Error('the native simulator helper is not available'))
    const cached = this.tables.get(sourceId)
    if (cached) return cached
    const pending = keymap(sourceId)
    this.tables.set(sourceId, pending)
    pending.catch(() => this.tables.delete(sourceId))
    return pending
  }

  /** Frappes pour `text` sur cet appareil, ou rejet qui nomme les caractères impossibles. */
  async plan(udid: string, text: string): Promise<TypingPlan> {
    const prefs = await readDevicePrefs(this.options.run, this.options.xcrun, udid).catch(
      () => undefined
    )
    const layout = prefs ? resolveLayout(prefs) : undefined
    let table: KeyTable = US_TABLE
    /** Disposition dont la table sert vraiment (dite dans un refus). */
    let tableName = 'U.S.'
    let note: string
    if (!layout) {
      note =
        "The simulator's keyboard layout could not be determined: typed as U.S. keys, check the result. " +
        PASTE_HINT
    } else {
      try {
        table = await this.table(layout.sourceId)
        tableName = layout.name
        note = `Typed for the simulator's ${layout.name} keyboard layout.`
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        if (layout.sourceId === US_LAYOUT_ID) tableName = layout.name
        note =
          layout.sourceId === US_LAYOUT_ID
            ? `Typed for the simulator's ${layout.name} keyboard layout.`
            : `The simulator uses the ${layout.name} keyboard layout, which Bobine cannot map (${reason}): typed as U.S. keys, characters may differ. ${PASTE_HINT}`
      }
    }
    const result = translate(text, table)
    if ('missing' in result) {
      throw new Error(
        `These characters cannot be typed key by key with the simulator's ${tableName} keyboard layout: ${result.missing.map(showChar).join(' ')}. ${PASTE_HINT}`
      )
    }
    return { strokes: result.strokes, note }
  }
}
