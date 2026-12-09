/**
 * `xcrun simctl` (fiche 008) : appareils, démarrage, apps, liens profonds, captures. Tout ce que le
 * simulateur sait faire sans outil tiers.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { SimDevice } from '@shared/simulator'
import type { Run } from './run'
import { t } from 'i18next'
import { delay } from '../delay.ts'
import { boundedOutput } from '../bounded-output.ts'
import { DeviceRefusal } from './driver.ts'

const BOOT_POLL_MS = 1000

export class Simctl {
  private readonly run: Run
  private readonly xcrun: string
  /** Appelé avant et après chaque démarrage ou arrêt lancé par Bobine (fiche 336). */
  private readonly lifecycle: ((udid: string) => void) | undefined

  /**
   * `xcrun` remplaçable (essais de bout en bout sans simulateur : `BOBINE_XCRUN`). `lifecycle` :
   * prévenu quand un appareil démarre ou s'arrête par Bobine (l'appareil mémorisé s'oublie).
   */
  constructor(run: Run, xcrun = 'xcrun', lifecycle?: (udid: string) => void) {
    this.run = run
    this.xcrun = xcrun
    this.lifecycle = lifecycle
  }

  /** Appareils disponibles, démarrés d'abord. */
  async devices(): Promise<SimDevice[]> {
    const out = await this.simctl(['list', 'devices', 'available', '-j'])
    return parseDevices(out.toString('utf8'))
  }

  /** Appareils disponibles dans l'ordre de `simctl`, celui d'Xcode (sélecteur du panneau, fiche 324). */
  async devicesInXcodeOrder(): Promise<SimDevice[]> {
    const out = await this.simctl(['list', 'devices', 'available', '-j'])
    return listDevices(out.toString('utf8'))
  }

  /** Démarre l'appareil (sans attendre) ; sans effet s'il l'est déjà. */
  async boot(udid: string, signal?: AbortSignal): Promise<void> {
    this.lifecycle?.(udid)
    const result = await this.run(this.xcrun, ['simctl', 'boot', udid], {
      timeoutMs: 60_000,
      ...(signal ? { signal } : {})
    })
    this.lifecycle?.(udid)
    if (signal?.aborted) throw new Error('aborted')
    if (result.code !== 0 && !/current state: Booted/i.test(result.stderr)) {
      throw new Error(`simctl boot : ${firstLine(result.stderr)}`)
    }
  }

  /** Attend que l'appareil ait fini de démarrer, au plus `budgetMs` ; `true` s'il est prêt. */
  async waitBooted(udid: string, budgetMs: number, signal?: AbortSignal): Promise<boolean> {
    const until = Date.now() + budgetMs
    while (Date.now() < until && !signal?.aborted) {
      const result = await this.run(this.xcrun, ['simctl', 'bootstatus', udid], {
        timeoutMs: 5000,
        ...(signal ? { signal } : {})
      })
      if (result.code === 0 && !signal?.aborted) return true
      await delay(BOOT_POLL_MS)
    }
    return false
  }

  /** Arrête l'appareil (« Arrêter », fiche 324) ; sans effet s'il l'est déjà. */
  async shutdown(udid: string): Promise<void> {
    this.lifecycle?.(udid)
    const result = await this.run(this.xcrun, ['simctl', 'shutdown', udid], { timeoutMs: 60_000 })
    this.lifecycle?.(udid)
    if (result.code !== 0 && !/current state: Shutdown/i.test(result.stderr)) {
      throw new Error(`simctl shutdown : ${firstLine(result.stderr)}`)
    }
  }

  /** Runtimes installés (`simctl list runtimes -j`) : plateforme et nom. */
  async runtimes(): Promise<{ platform: string; name: string; available: boolean }[]> {
    const out = await this.simctl(['list', 'runtimes', '-j'])
    return parseRuntimes(out.toString('utf8'))
  }

  async install(udid: string, appPath: string): Promise<void> {
    await this.simctl(['install', udid, appPath], 120_000)
  }

  /** Lance l'app ; renvoie son pid. `relaunch` : la redémarre si elle tourne déjà. */
  async launch(udid: string, bundleId: string): Promise<number | undefined> {
    const out = await this.simctl(['launch', '--terminate-running-process', udid, bundleId])
    const pid = /:\s*(\d+)/.exec(out.toString('utf8'))?.[1]
    return pid ? Number(pid) : undefined
  }

  async terminate(udid: string, bundleId: string): Promise<void> {
    await this.simctl(['terminate', udid, bundleId]).catch(() => {})
  }

  /**
   * Presse-papiers de l'appareil. `simctl pbcopy` lit son entrée en MacRoman (relevé sur Xcode
   * 26.6) : le texte est donc encodé ainsi, d'où `toMacRoman`.
   */
  async pbcopy(udid: string, bytes: Buffer): Promise<void> {
    const result = await this.run(this.xcrun, ['simctl', 'pbcopy', udid], { input: bytes })
    if (result.code !== 0) throw new Error(`simctl pbcopy : ${firstLine(result.stderr)}`)
  }

  /**
   * Presse-papiers relu (fiche 346) : avec Xcode 27, `simctl pbcopy` peut rendre 0 sans rien
   * écrire (relevé le 2026-12-09) ; on relit pour ne pas coller un presse-papiers vide ou ancien.
   * `undefined` : illisible (commande en échec).
   */
  async pbpaste(udid: string): Promise<Buffer | undefined> {
    const result = await this.run(this.xcrun, ['simctl', 'pbpaste', udid], {
      timeoutMs: 10_000
    }).catch(() => undefined)
    return result?.code === 0 ? result.stdout : undefined
  }

  /**
   * Presse-papiers rempli puis relu (fiche 346) : pas pris, refus clair ; jamais de vide ou
   * d'ancien texte collé en silence par le ⌘V qui suit.
   */
  async pbcopyChecked(udid: string, bytes: Buffer, text: string): Promise<void> {
    await this.pbcopy(udid, bytes)
    const read = await this.pbpaste(udid)
    if (!read) throw new DeviceRefusal(CLIPBOARD_UNREADABLE)
    if (!clipboardHolds(read, text)) throw new DeviceRefusal(CLIPBOARD_NOT_TAKEN)
  }

  async openUrl(udid: string, url: string): Promise<void> {
    await this.simctl(['openurl', udid, url])
  }

  /**
   * Capture de l'écran (JPEG, en pixels de l'appareil). Par un fichier temporaire : avec Xcode 27,
   * `screenshot -` écrit un fichier nommé « - » dans le dossier courant au lieu de la sortie
   * standard, contrairement à ce qu'annonce son aide.
   */
  async screenshot(udid: string): Promise<Buffer> {
    const dir = await mkdtemp(join(tmpdir(), 'bob-simulateur-'))
    const file = join(dir, 'ecran.jpg')
    try {
      const out = await this.simctl(['io', udid, 'screenshot', '--type=jpeg', file], 15_000)
      const image = await readFile(file).catch(() => out)
      if (image.length === 0) throw new Error(t('panel.device.emptyCapture'))
      return image
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }

  private async simctl(args: string[], timeoutMs = 30_000): Promise<Buffer> {
    const result = await this.run(this.xcrun, ['simctl', ...args], { timeoutMs })
    if (result.code !== 0) {
      throw new SimctlError(
        `simctl ${args[0] ?? ''} : ${firstLine(result.stderr) || `code ${result.code}`}`,
        result.stderr
      )
    }
    return result.stdout
  }
}

/** `simctl` en erreur : le message garde la première ligne, `stderr` toute la sortie (fiche 324, C19). */
export class SimctlError extends Error {
  readonly stderr: string
  constructor(message: string, stderr: string) {
    super(message)
    // Bornée (64 Kio, la fin gardée) : elle passe par l'IPC et s'affiche dans « Détails ».
    this.stderr = boundedOutput(stderr)
  }
}

/** Liste JSON de `simctl list devices -j` → appareils (démarrés d'abord, puis par nom). */
export function parseDevices(json: string): SimDevice[] {
  return listDevices(json).sort(
    (a, b) =>
      Number(b.state === 'Booted') - Number(a.state === 'Booted') ||
      a.name.localeCompare(b.name) ||
      b.runtime.localeCompare(a.runtime)
  )
}

/** Liste JSON de `simctl list devices -j`, dans son ordre (celui d'Xcode), sans tri. */
export function listDevices(json: string): SimDevice[] {
  const data = JSON.parse(json) as {
    devices?: Record<
      string,
      {
        udid: string
        name: string
        state: string
        isAvailable?: boolean
        deviceTypeIdentifier?: string
      }[]
    >
  }
  const devices: SimDevice[] = []
  for (const [runtimeId, list] of Object.entries(data.devices ?? {})) {
    const runtime = runtimeName(runtimeId)
    for (const d of list) {
      if (d.isAvailable === false) continue
      devices.push({
        udid: d.udid,
        name: d.name,
        state: d.state,
        runtime,
        ...(d.deviceTypeIdentifier ? { deviceType: d.deviceTypeIdentifier } : {})
      })
    }
  }
  return devices
}

/** Liste JSON de `simctl list runtimes -j` → plateforme (« iOS »), nom (« iOS 26.5 »). */
export function parseRuntimes(
  json: string
): { platform: string; name: string; available: boolean }[] {
  const data = JSON.parse(json) as {
    runtimes?: { platform?: string; name?: string; identifier?: string; isAvailable?: boolean }[]
  }
  return (data.runtimes ?? []).map((r) => {
    const name = r.name ?? runtimeName(r.identifier ?? '')
    return {
      platform: r.platform ?? name.split(' ')[0] ?? '',
      name,
      available: r.isAvailable !== false
    }
  })
}

/** `com.apple.CoreSimulator.SimRuntime.iOS-26-5` → « iOS 26.5 ». */
export function runtimeName(id: string): string {
  // Un runtime propre à un appareil porte un suffixe (`iOS-27-2-iPhone19-4`, iPhone Duo, relevé le
  // 2026-12-02) : seuls les nombres qui suivent la plateforme font la version.
  const match = /SimRuntime\.([A-Za-z]+)-(\d+(?:-\d+)*)(?:-[A-Za-z].*)?$/.exec(id)
  return match ? `${match[1]} ${match[2]?.replace(/-/g, '.')}` : id
}

const firstLine = (text: string) => text.trim().split('\n')[0] ?? ''

/** Caractères 0x80 à 0xFF du codage MacRoman (CoreFoundation). */
const MAC_ROMAN_HIGH =
  'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø' +
  '¿¡¬√ƒ≈∆«»…\u00a0ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uf8ffÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ'

/**
 * Texte → octets MacRoman ; `undefined` s'il contient un caractère hors MacRoman (emoji…), listés
 * dans `missing`.
 */
export function toMacRoman(text: string): { bytes: Buffer } | { missing: string[] } {
  const bytes: number[] = []
  const missing = new Set<string>()
  for (const char of text.normalize('NFC')) {
    const code = char.codePointAt(0) ?? 0
    if (code < 0x80) bytes.push(code === 0x0a ? 0x0d : code)
    else {
      const index = MAC_ROMAN_HIGH.indexOf(char)
      if (index === -1) missing.add(char)
      else bytes.push(0x80 + index)
    }
  }
  return missing.size ? { missing: [...missing] } : { bytes: Buffer.from(bytes) }
}

/** Octets à donner à `simctl pbcopy` ; un caractère hors MacRoman (emoji…) est refusé, nommé. */
export function clipboardBytes(text: string): Buffer {
  const encoded = toMacRoman(text)
  if ('bytes' in encoded) return encoded.bytes
  throw new Error(`These characters cannot be sent to the simulator: ${encoded.missing.join(' ')}`)
}

/** Octets MacRoman → texte (l'inverse de `toMacRoman`, retour chariot gardé tel quel). */
export function fromMacRoman(bytes: Buffer): string {
  let text = ''
  for (const byte of bytes)
    text += byte < 0x80 ? String.fromCharCode(byte) : MAC_ROMAN_HIGH[byte - 0x80]
  return text
}

/** Forme comparable : NFC, fins de ligne unifiées (`toMacRoman` change `\n` en retour chariot). */
const comparable = (text: string) => text.normalize('NFC').replace(/\r\n?/g, '\n')

/**
 * Le presse-papiers relu porte-t-il le texte envoyé ? `pbpaste` peut le rendre en MacRoman (comme
 * `pbcopy` le lit) ou en UTF-8, avec ses propres fins de ligne ; un saut de ligne final ajouté
 * n'y change rien (relecture 346).
 */
export function clipboardHolds(read: Buffer, text: string): boolean {
  const sent = comparable(text)
  return [fromMacRoman(read), read.toString('utf8')].some((decoded) => {
    const back = comparable(decoded)
    return back === sent || back === `${sent}\n`
  })
}

/**
 * Presse-papiers pas pris (fiche 346) : rien n'est collé, et l'agent sait quoi faire. Un refus,
 * pas une panne de l'appareil (il reste mémorisé).
 */
/** Presse-papiers illisible après `pbcopy` (`pbpaste` en échec ou hors délai) : rien collé. */
export const CLIPBOARD_UNREADABLE =
  "The simulator's clipboard could not be read back after copying the text (simctl pbpaste failed or timed out), so nothing was pasted. Retry, or use keystrokes: true to type it key by key."

export const CLIPBOARD_NOT_TAKEN =
  "The simulator's clipboard did not take the text (simctl pbcopy wrote nothing; seen with Xcode 27's Device Hub shared clipboard), so nothing was pasted. Retry with keystrokes: true to type it key by key."
