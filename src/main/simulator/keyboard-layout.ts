/**
 * Saisie touche par touche selon la disposition du clavier matériel du simulateur (fiche 338,
 * ADR-0088).
 *
 * - **Disposition** : relue à chaque saisie dans les réglages de l'appareil, par un instantané
 *   de chaque domaine (`simctl spawn … defaults export`). Relevé sur iOS 27.2 (fiche 338) : tant
 *   que la liste des claviers n'a pas été réglée (`AppleKeyboardsExpanded` ≠ 1), iOS ignore
 *   `AppleKeyboards` et prend la disposition de la première langue ; sinon celle du mode de saisie
 *   en cours (`KeyboardLastUsed` de `com.apple.keyboard.preferences`), à défaut du premier de
 *   la liste. Un mode dit sa disposition (`hw=`), ou `Automatic` : celle du mode.
 * - **Table** « caractère → frappes » : calculée par l'aide native (`bobine-sim-helper --keymap`,
 *   API publiques de macOS), gardée en mémoire par disposition ; les noms de disposition d'iOS sont
 *   ceux de macOS. Table américaine intégrée pour la seule disposition américaine.
 * - Réglages illisibles, disposition indéterminable ou sans table : **refus** qui propose le
 *   collage, jamais de frappes américaines à l'aveugle.
 * - Un caractère que la disposition ne sait pas taper est **refusé avec son nom**, jamais remplacé.
 */
import type { KeyStroke } from './driver'
import { sandboxArgs, type HelperLocation } from './native/helper-path'
import type { Run } from './run'
import { messageOf } from '@shared/errors'
import { log } from '../log'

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

/**
 * Modes de saisie sans disposition de la table ci-dessus dont iOS ne donne qu'**une** disposition
 * possible (`HardwareKeyboardSupport.plist` d'iOS 27.2, `MatchedModes`).
 */
export const MATCHED_HW_LAYOUTS: Readonly<Record<string, string>> = {
  ars: 'Arabic',
  ca_ES: 'Spanish - ISO',
  de_AT: 'German',
  en_NZ: 'US',
  en_SG: 'US',
  en_ZA: 'US',
  et_EE: 'Swedish - Pro',
  ga_IE: 'British',
  hi_Latn: 'US',
  id_ID: 'US',
  ms_MY: 'US',
  pt_BR: 'US',
  uk_UA: 'Ukrainian',
  'vi_VN-Telex': 'US',
  'vi_VN-VIQR': 'US',
  'vi_VN-VNI': 'US'
}

export interface DeviceLayout {
  /** Nom de la disposition chez iOS (`French`, `U.S.`…), montré à l'agent. */
  name: string
  sourceId: string
  /** D'où elle vient : le mode de saisie en cours, ou la langue de l'appareil. */
  from: 'keyboard' | 'language'
}

/** Disposition indéterminable, et pourquoi (anglais : va à l'agent). */
export interface UnknownLayout {
  unknown: string
}

export interface DevicePrefs {
  /** `AppleKeyboardsExpanded` vaut 1 : la liste des claviers a été réglée, iOS la suit. */
  expanded: boolean
  /** Mode de saisie en cours (`fr_FR@sw=AZERTY;hw=Automatic`), s'il est noté. */
  lastUsed?: string | undefined
  /** Premier de `KeyboardsCurrentAndNext` (même domaine), s'il est noté. */
  currentAndNext?: string | undefined
  /** `KeyboardLastChosen` (même domaine), s'il est noté. */
  lastChosen?: string | undefined
  /** `AppleKeyboards` : modes de saisie de l'appareil, dans l'ordre. */
  keyboards: string[]
  /** `AppleLanguages` de l'appareil (`fr-FR`…). */
  languages: string[]
}

/**
 * Modes à **plusieurs** dispositions possibles (`MatchedModes` d'iOS 27.2) : celle qu'iOS prend
 * n'est pas connue ici, donc ni devinée ni tirée de la langue.
 */
const AMBIGUOUS_HW_MODES = new Set([
  'en_IN',
  'es_419',
  'es_MX',
  'hr_HR',
  'ja_JP-Kana',
  'yue_Hant-Cangjie',
  'yue_Hant-Sucheng',
  'yue_Hant-Wubihua',
  'zh_Hans-Shuangpin',
  'zh_Hans-Wubihua',
  'zh_Hant-Cangjie',
  'zh_Hant-Pinyin',
  'zh_Hant-Shuangpin',
  'zh_Hant-Sucheng',
  'zh_Hant-Wubihua'
])

const tableLayout = (mode: string): string | undefined =>
  DEFAULT_HW_LAYOUTS[mode] ?? MATCHED_HW_LAYOUTS[mode]

/**
 * Disposition par défaut d'un mode (`fr_FR`, `de_AT`) : celle d'iOS ; sinon, région inconnue
 * (`fr_LU`) ou absente (`fr`), celle de la langue (`fr_FR`, `en_US` pour l'anglais) ; mode à
 * plusieurs dispositions possibles (`es_MX`) : aucune.
 */
export function defaultFor(mode: string): string | undefined {
  const exact = tableLayout(mode)
  if (exact) return exact
  if (AMBIGUOUS_HW_MODES.has(mode)) return undefined
  const language = /^([a-z]{2,3})(?:[_-]|$)/.exec(mode)?.[1]
  if (!language) return undefined
  if (language === 'en') return DEFAULT_HW_LAYOUTS['en_US']
  return tableLayout(`${language}_${language.toUpperCase()}`) ?? tableLayout(language)
}

/** Modes sans clavier matériel à eux (émojis, dictée) : iOS garde la disposition d'avant. */
const withoutHardware = (mode: string) => /^(emoji|dictation)(@|$)/i.test(mode)

const layoutOf = (name: string, from: DeviceLayout['from']): DeviceLayout => ({
  name,
  sourceId: layoutSourceId(name),
  from
})

const modeLayout = (mode: string): string | undefined => {
  const hw = /[@;]hw=([^;]+)/.exec(mode)?.[1]?.trim()
  return hw && hw !== 'Automatic' ? hw : defaultFor(mode.split('@')[0] ?? '')
}

/**
 * Même clavier pour la saisie touche par touche : même mode (`fr_FR`) et même disposition
 * matérielle. Le clavier logiciel (`sw=AZERTY` dans la liste, `sw=AZERTY-French` noté par iOS à
 * l'affichage du clavier) ne change pas les touches : ce n'est pas un désaccord (fiche 346).
 */
const sameKeyboard = (a: string, b: string): boolean => {
  if (a === b) return true
  const layoutA = modeLayout(a)
  return (
    a.split('@')[0] === b.split('@')[0] &&
    layoutA !== undefined &&
    layoutSourceId(layoutA) === layoutSourceId(modeLayout(b) ?? '')
  )
}

const languageLayout = (prefs: DevicePrefs): DeviceLayout | UnknownLayout => {
  const language = prefs.languages[0]
  if (!language) return { unknown: 'it has no language set' }
  const name = defaultFor(language.replace('-', '_'))
  return name
    ? layoutOf(name, 'language')
    : { unknown: `no known hardware layout for the language ${language}` }
}

/**
 * Le mode en cours noté par iOS, s'il est cohérent : dans la liste, et d'accord avec ce qu'iOS note
 * à côté (`KeyboardsCurrentAndNext[0]`, `KeyboardLastChosen`). Sinon, la raison du doute.
 */
function currentMode(prefs: DevicePrefs, hardware: string[]): string | UnknownLayout | undefined {
  const last = prefs.lastUsed?.trim()
  if (!last) return hardware[0]
  if (withoutHardware(last)) {
    // Émojis ou dictée en cours : iOS garde le clavier d'avant, inconnu s'il y en a plusieurs.
    return hardware.length > 1
      ? {
          unknown: `the ${last} keyboard is in use and the hardware layout of the previous keyboard is not recorded`
        }
      : hardware[0]
  }
  if (!hardware.some((mode) => sameKeyboard(mode, last)))
    return { unknown: `the keyboard in use (${last}) is not in its keyboard list` }
  for (const [what, other] of [
    ['KeyboardsCurrentAndNext', prefs.currentAndNext?.trim()],
    ['KeyboardLastChosen', prefs.lastChosen?.trim()]
  ] as const)
    if (other && !sameKeyboard(other, last) && !withoutHardware(other))
      return {
        unknown: `its keyboard settings disagree on the keyboard in use (${what}: ${other})`
      }
  return last
}

/**
 * La disposition matérielle en cours (règle relevée sur iOS 27.2, fiche 338) :
 * - liste réglée (`AppleKeyboardsExpanded` = 1) : une seule disposition matérielle dans la liste,
 *   sinon indéterminable (bascule à chaud non lisible de façon sûre) ; mode en cours
 *   (`KeyboardLastUsed` de `com.apple.keyboard.preferences`), sinon le premier de la liste (hors
 *   émojis et dictée) ;
 *   `hw=` explicite, sinon la disposition par défaut du mode. Indéterminable si le mode en cours
 *   n'est pas dans la liste, si iOS note ailleurs un autre mode en cours, ou si ce sont les émojis
 *   ou la dictée avec plusieurs claviers matériels dans la liste ;
 * - liste jamais réglée : la première langue ; un mode ou une liste notés (iOS peut noter le mode
 *   de la langue à l'affichage du clavier) doivent donner la même disposition, sinon
 *   indéterminable : on ne devine pas.
 */
export function resolveLayout(prefs: DevicePrefs): DeviceLayout | UnknownLayout {
  const hardware = [...new Set(prefs.keyboards.map((m) => m.trim()))].filter(
    (m) => m && !withoutHardware(m)
  )
  if (!prefs.expanded) {
    const layout = languageLayout(prefs)
    if ('unknown' in layout) return layout
    const noted = [prefs.lastUsed?.trim(), ...hardware].filter(
      (m): m is string => !!m && !withoutHardware(m)
    )
    const other = noted.find((m) => modeLayout(m) !== layout.name)
    return other
      ? {
          unknown: `its keyboard list is not marked as set (AppleKeyboardsExpanded) but notes the ${other} keyboard, so the layout iOS applies is uncertain`
        }
      : layout
  }
  // Plusieurs dispositions matérielles dans la liste : après une bascule à chaud (⌃Espace), iOS
  // note le nouveau mode partout, mais l'essai réel l'a vu taper tantôt avec l'une, tantôt avec
  // l'autre (fiche 338). La disposition en cours n'est pas prouvée : on ne devine pas.
  const names = new Map(
    hardware.map((m) => [layoutSourceId(modeLayout(m) ?? m), modeLayout(m) ?? m])
  )
  const layouts = [...names.values()]
  if (layouts.length > 1)
    return {
      unknown: `its keyboard list has several hardware layouts (${layouts.join(', ')}) and the one in use cannot be read reliably`
    }
  const mode = currentMode(prefs, hardware)
  if (mode === undefined) return languageLayout(prefs)
  if (typeof mode !== 'string') return mode
  const name = modeLayout(mode)
  return name
    ? layoutOf(name, 'keyboard')
    : { unknown: `no known hardware layout for the ${mode} keyboard` }
}

type PlistValue = string | number | boolean | PlistValue[] | { [key: string]: PlistValue }

const XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}
const decodeXml = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) =>
    name.startsWith('#x') || name.startsWith('#X')
      ? String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      : name.startsWith('#')
        ? String.fromCodePoint(Number(name.slice(1)))
        : (XML_ENTITIES[name] ?? whole)
  )

/**
 * Plist XML (sortie de `defaults export … -`) → objet de premier niveau. Sous-ensemble utile :
 * dictionnaires, tableaux, chaînes, nombres, booléens ; `data` et `date` gardés en texte. Rejette
 * ce qui n'est pas un plist bien formé (sortie tronquée, message d'erreur).
 */
export function parsePlistXml(xml: string): Record<string, PlistValue> {
  const body = /<plist[^>]*>([\s\S]*)<\/plist>/.exec(xml)?.[1]
  if (body === undefined) throw new Error('not a property list')
  const tokens = [...body.matchAll(/<(\/?)([a-z]+)\s*(\/?)>|([^<]+)/gi)]
    .map((m) => ({ close: m[1] === '/', tag: m[2], empty: m[3] === '/', text: m[4] }))
    .filter((t) => t.tag !== undefined || (t.text ?? '').trim() !== '')
  let at = 0
  const next = () => {
    const token = tokens[at++]
    if (!token) throw new Error('truncated property list')
    return token
  }
  const textUntil = (tag: string): string => {
    let text = ''
    for (let t = next(); !(t.close && t.tag === tag); t = next()) {
      if (t.tag !== undefined) throw new Error(`unexpected <${t.tag}> in <${tag}>`)
      text += t.text ?? ''
    }
    return decodeXml(text)
  }
  const value = (): PlistValue => {
    const t = next()
    if (t.tag === undefined || t.close) throw new Error('property list value expected')
    switch (t.tag) {
      case 'true':
      case 'false':
        if (!t.empty) textUntil(t.tag)
        return t.tag === 'true'
      case 'string':
      case 'data':
      case 'date':
        return t.empty ? '' : textUntil(t.tag)
      case 'integer':
      case 'real':
        return Number(textUntil(t.tag))
      case 'array': {
        const items: PlistValue[] = []
        if (t.empty) return items
        while (!(tokens[at]?.close && tokens[at]?.tag === 'array')) items.push(value())
        at++
        return items
      }
      case 'dict': {
        const dict: Record<string, PlistValue> = {}
        if (t.empty) return dict
        for (let k = next(); !(k.close && k.tag === 'dict'); k = next()) {
          if (k.tag !== 'key' || k.close) throw new Error('property list key expected')
          dict[textUntil('key')] = value()
        }
        return dict
      }
      default:
        throw new Error(`unsupported <${t.tag}>`)
    }
  }
  const top = value()
  if (typeof top !== 'object' || Array.isArray(top))
    throw new Error('property list is not a dictionary')
  return top
}

const strings = (value: PlistValue | undefined): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []

/**
 * Réglages de clavier de l'appareil, une fois l'appareil prêt (`simctl bootstatus`) : `simctl spawn …
 * defaults export <domaine> -`, deux domaines en parallèle (≈ 0,4 s). Un export est un instantané cohérent de son domaine (liste réglée, liste et
 * langues lues ensemble) ; un domaine ou une clé absents n'y sont simplement pas. Tout le reste
 * (code non nul, sortie qui n'est pas un plist) rejette avec la cause : jamais confondu avec une
 * liste jamais réglée.
 */
const BOOTSTATUS_TIMEOUT_MS = 15_000

/**
 * Domaine où iOS 27.2 note le mode de saisie en cours (`KeyboardLastUsed`), écrit à chaque
 * changement de clavier, même sans redémarrage, et suivi au démarrage. Le `KeyboardLastUsed` de
 * `com.apple.Preferences` est ignoré par iOS (relevé de la contre-relecture, fiche 338).
 */
export const KEYBOARD_DOMAIN = 'com.apple.keyboard.preferences'

export async function readDevicePrefs(run: Run, xcrun: string, udid: string): Promise<DevicePrefs> {
  const exportDomain = async (domain: string): Promise<Record<string, PlistValue>> => {
    const result = await run(xcrun, ['simctl', 'spawn', udid, 'defaults', 'export', domain, '-'], {
      timeoutMs: 10_000
    })
    const reason = () => result.stderr.trim().split('\n').at(-1) || `code ${result.code}`
    if (result.code !== 0) throw new Error(`defaults export ${domain}: ${reason()}`)
    try {
      return parsePlistXml(result.stdout.toString('utf8'))
    } catch (error) {
      throw new Error(`defaults export ${domain}: ${messageOf(error)}`, { cause: error })
    }
  }
  // `simctl` dit « Booted » avant que l'appareil soit prêt (`cfprefsd` compris) : on attend qu'il
  // le soit (≈ 0,1 s sur un appareil prêt), pour ne jamais lire des réglages pas encore chargés.
  // Borné court : l'appareil est censé être démarré ; arrêté entre-temps, `bootstatus` attendrait
  // qu'on le démarre.
  const ready = await run(xcrun, ['simctl', 'bootstatus', udid], {
    timeoutMs: BOOTSTATUS_TIMEOUT_MS
  })
  if (ready.timedOut)
    throw new Error(`simctl bootstatus: not ready after ${BOOTSTATUS_TIMEOUT_MS / 1000} s`)
  if (ready.code !== 0) {
    const reason = ready.stderr.trim().split('\n').at(-1) || `code ${ready.code}`
    throw new Error(`simctl bootstatus: ${reason}`)
  }
  const [global, keyboard] = await Promise.all([exportDomain('-g'), exportDomain(KEYBOARD_DOMAIN)])
  const expanded = global['AppleKeyboardsExpanded']
  const text = (value: PlistValue | undefined) => (typeof value === 'string' ? value : undefined)
  return {
    expanded: expanded === 1 || expanded === true,
    lastUsed: text(keyboard['KeyboardLastUsed']),
    currentAndNext: strings(keyboard['KeyboardsCurrentAndNext'])[0],
    lastChosen: text(keyboard['KeyboardLastChosen']),
    keyboards: strings(global['AppleKeyboards']),
    languages: strings(global['AppleLanguages'])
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
      ? [...sandboxArgs(helper.sandbox, tempDir), helper.binary]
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

/** Réglages de clavier de l'appareil illisibles : l'appareil n'est peut-être plus démarré. */
export class KeyboardSettingsUnreadable extends Error {}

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

  /**
   * Frappes pour `text` sur cet appareil. Rejette, sans rien taper, avec un message pour l'agent
   * qui propose le collage : réglages illisibles (cause journalisée), disposition indéterminable,
   * disposition connue sans table (aide absente ou en échec ; seule l'américaine a une table
   * intégrée), caractère que la disposition ne sait pas taper. Jamais de frappes américaines « à
   * l'aveugle ».
   */
  async plan(udid: string, text: string): Promise<TypingPlan> {
    let prefs: DevicePrefs
    try {
      prefs = await readDevicePrefs(this.options.run, this.options.xcrun, udid)
    } catch (error) {
      log.warn(`Simulateur ${udid} : réglages de clavier illisibles (${messageOf(error)})`)
      throw new KeyboardSettingsUnreadable(
        `Bobine could not read the simulator's keyboard settings (${messageOf(error)}), so it cannot tell which keys to press. ${PASTE_HINT}`,
        { cause: error }
      )
    }
    const layout = resolveLayout(prefs)
    if ('unknown' in layout) {
      log.warn(`Simulateur ${udid} : disposition du clavier indéterminable (${layout.unknown})`)
      throw new Error(
        `Bobine cannot tell the simulator's keyboard layout: ${layout.unknown}. ${PASTE_HINT}`
      )
    }
    let table: KeyTable
    try {
      table = await this.table(layout.sourceId)
    } catch (error) {
      if (layout.sourceId !== US_LAYOUT_ID) {
        log.warn(
          `Simulateur ${udid} : pas de table pour la disposition ${layout.name} (${messageOf(error)})`
        )
        throw new Error(
          `The simulator uses the ${layout.name} keyboard layout, which Bobine cannot map (${messageOf(error)}). ${PASTE_HINT}`,
          { cause: error }
        )
      }
      table = US_TABLE
    }
    const result = translate(text, table)
    if ('missing' in result) {
      throw new Error(
        `These characters cannot be typed key by key with the simulator's ${layout.name} keyboard layout: ${result.missing.map(showChar).join(' ')}. ${PASTE_HINT}`
      )
    }
    return {
      strokes: result.strokes,
      note: `Typed for the simulator's ${layout.name} keyboard layout.`
    }
  }
}
