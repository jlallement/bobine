/**
 * Moteur natif du simulateur iOS (fiche 337, ADR-0087, bêta) : une aide persistante par appareil
 * (`bobine-sim-helper`, Swift) qui touche l'écran par le service `dtuhidd` d'Xcode 27 et lit
 * l'image de l'écran dans la mémoire du simulateur. Gestes, saisie, collage, boutons, doigt en
 * direct, flux du panneau et captures passent par elle, comme la **lecture de l'écran** (`describe`,
 * fiche 340 : l'accessibilité par le traducteur d'Apple) et le **toucher par libellé** (lecture,
 * puis toucher au centre de l'élément). Rien n'y dépend d'AXe.
 *
 * Vie de l'aide : lancée au premier geste, arrêtée après 5 min sans requête ni flux, à l'arrêt de
 * l'appareil (`forget`) et à `dispose`. Une aide qui tombe est relancée à la requête suivante, 3
 * fois par minute au plus ; au-delà, le moteur refuse pour cet appareil jusqu'à son redémarrage.
 */
import { spawn as spawnProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { t } from 'i18next'
import { messageOf } from '@shared/errors'
import { log } from '../../log'
import {
  DriverStartError,
  strokeToken,
  TurnRefused,
  type DriverCheck,
  type DriverScreen,
  type HardwareButton,
  type KeyStroke,
  type Point,
  type PostureResult,
  type Recording,
  type RecordingOptions,
  type RotationResult,
  type SimulatorDriver,
  type UiElement,
  type VideoHandle,
  type VideoOptions,
  type VideoSink
} from '../driver'
import type { SimulatorPosture } from '@shared/simulator'
import {
  POSTURE_TIMEOUT_MS,
  ROTATE_TIMEOUT_MS,
  NO_HINGE,
  driverScreen,
  postureOf,
  rotationOf
} from './native-display'
import type { Run } from '../run'
import { HelperError, HelperProcess, type SpawnHelper } from './helper-process'
import { BUSY_RECORDING, BUSY_TURNING, TOUCHING } from '../simulator-orientation'
import {
  nativeUnavailable,
  sandboxArgs,
  type HelperLocation,
  type NativeUnavailable
} from './helper-path'
import { HELPER_PROTOCOL, type HelperArgs, type HelperOp, type HelperReplyOk } from './protocol'
import { HelperRecordings } from './native-recording'
import { labelRefusal, labelTarget, uiElements, withNote } from './screen-reading'

/** Sans requête ni flux pendant ce temps, l'aide s'arrête (relancée au besoin, ≈ 0,2 s). */
export const IDLE_STOP_MS = 5 * 60_000
/** Relances d'une aide tombée tolérées dans `CRASH_WINDOW_MS`. */
export const MAX_RESTARTS = 3
export const CRASH_WINDOW_MS = 60_000
/** Délai d'une requête simple (capture, toucher bref) ; un geste long y ajoute sa durée. */
const REQUEST_TIMEOUT_MS = 5000
/**
 * Lecture de l'écran, comptée à l'envoi : l'aide la borne à 10 s (5 s par requête au service), mais
 * la première après son lancement peut attendre sur sa file la question de mise en route (5 s au
 * plus) ; plus une marge de retour. Une lecture n'est envoyée qu'après la réponse (même tardive)
 * de la précédente.
 */
const DESCRIBE_TIMEOUT_MS = 17_000
/** Note à l'agent quand l'écran est lu par AXe en repli (fiche 340). */
const READ_BY_AXE_NOTE =
  'Read by AXe: the native screen reading is not available on this simulator (its accessibility never started).'
/** Un doigt sans nouvelles depuis ce temps est relevé (fenêtre fermée en plein geste). */
const STALE_CONTACT_MS = 10_000
/** Flux du panneau : images par seconde, échelle et qualité demandées à l'aide (fiche 337). */
const STREAM = { fps: 30, scale: 0.5, quality: 0.7 }

/** Ce dont le moteur natif emprunte la lecture de l'écran en repli (AXe). */
export type FallbackReader = Pick<SimulatorDriver, 'describe'> &
  Partial<Pick<SimulatorDriver, 'dispose'>>

export interface NativeDriverOptions {
  /** L'aide construite ou livrée ; absente : le moteur n'est pas disponible (`missing`). */
  helper: HelperLocation | undefined
  /** Version de CoreSimulator (lue au démarrage) ; absente : l'aide la vérifiera elle-même. */
  coreSimulator?: string | undefined
  platform?: NodeJS.Platform
  /** Lancement de `--version` (`check`). */
  run: Run
  /** Dossier temporaire de l'aide (où le bac à sable la laisse écrire). */
  tempDir: string
  /**
   * Dossier des vidéos (fiche 342), le seul autre où le bac à sable la laisse écrire ; absent : les
   * enregistrements ne peuvent aller que dans le dossier temporaire.
   */
  recordingsDir?: string
  /** Dossier d'Xcode choisi (`xcode-select -p`), passé à l'aide. */
  developerDir?: () => Promise<string | undefined>
  /**
   * Repli par capacité (fiche 340, ADR-0090) : AXe, pour lire l'écran d'un appareil dont l'aide dit
   * l'accessibilité indisponible (`accessibility-unavailable`) ; absent : la lecture le refuse.
   */
  accessibilityFallback?: () => FallbackReader | undefined
  /** Remplacements pour les essais. */
  spawn?: SpawnHelper
  terminate?: (pid: number) => void
  now?: () => number
  idleStopMs?: number
}

interface Slot {
  process: HelperProcess | undefined
  /** Lancement en cours (attente de `xcode-select`) : partagé par les requêtes qui arrivent pendant. */
  launching: Promise<void> | undefined
  /** Heures des sorties imprévues récentes. */
  crashes: number[]
  /** Le moteur refuse cet appareil (aide tombée trop souvent, Xcode trop ancien…), et pourquoi. */
  disabled: string | undefined
  idle: NodeJS.Timeout | undefined
  /** Flux ouverts sur cette aide. */
  streams: Map<number, { sink: VideoSink; done: boolean }>
  /** Lectures de l'écran (et touchers par libellé) de cet appareil, l'une après l'autre. */
  reads: Promise<void>
  /**
   * L'aide qui a dit l'accessibilité indisponible (`accessibility-unavailable`) : tant que c'est
   * elle, l'écran est lu par AXe (fiche 340). Une aide relancée (arrêt après inactivité, chute)
   * repose la question (revue MA2).
   */
  readByAxe: HelperProcess | undefined
}

interface Contact {
  udid: string
  failed: boolean
  /** Appareil oublié : plus rien n'est envoyé pour ce doigt. */
  forgotten: boolean
  last: Point
  stale: NodeJS.Timeout | undefined
}

const round = (n: number) => Math.round(n * 100) / 100

/** Saisie au plus par ce nombre de caractères par requête (≈ 5 s de frappe dans l'aide). */
export const TYPING_CHUNK = 200

/** Morceaux d'une saisie, sans couper un caractère (paire de substitution) en deux. */
export function typingChunks(text: string): string[] {
  const chunks: string[] = []
  let chunk = ''
  for (const char of text) {
    if (chunk.length + char.length > TYPING_CHUNK) {
      chunks.push(chunk)
      chunk = ''
    }
    chunk += char
  }
  if (chunk) chunks.push(chunk)
  return chunks
}

/**
 * Ligne de commande de l'aide : sous `sandbox-exec` avec son profil quand il est livré (dossier
 * temporaire passé en paramètre `TMP`, le seul où elle peut écrire), l'Xcode choisi en argument.
 */
export function helperCommand(
  helper: HelperLocation,
  udid: string,
  developerDir: string | undefined,
  tempDir: string,
  recordingsDir?: string
): string[] {
  const command = [
    helper.binary,
    '--udid',
    udid,
    ...(developerDir ? ['--developer-dir', developerDir] : [])
  ]
  if (!helper.sandbox) return command
  return [...sandboxArgs(helper.sandbox, tempDir, recordingsDir), ...command]
}

export class NativeDriver implements SimulatorDriver {
  readonly id = 'native' as const
  readonly path?: string
  readonly liveTouch = true
  private readonly options: NativeDriverOptions
  private readonly slots = new Map<string, Slot>()
  /** AXe, créé au premier repli de lecture de l'écran (fiche 340). */
  private fallbackReader: FallbackReader | undefined
  private nextStream = 1
  /** Enregistrements vidéo en cours, par appareil (fiche 342). */
  private readonly recordings = new HelperRecordings((udid) => this.touchIdle(udid))
  private chain: Promise<void> = Promise.resolve()
  private contact: Contact | undefined
  private nextMove: Point | undefined
  private moveQueued = false
  /** Abonné aux changements de l'écran montré (fiche 343). */
  private screenListener: ((udid: string) => void) | undefined

  constructor(options: NativeDriverOptions) {
    this.options = options
    if (options.helper) this.path = options.helper.binary
  }

  /** Pourquoi le moteur ne peut pas servir sur ce Mac (registre, Réglages) ; `undefined` s'il le peut. */
  unavailable(): NativeUnavailable | undefined {
    return nativeUnavailable(
      this.options.platform ?? process.platform,
      this.options.helper,
      this.options.coreSimulator
    )
  }

  async check(): Promise<DriverCheck> {
    const unavailable = this.unavailable()
    const helper = this.options.helper
    if (unavailable === 'missing' || !helper) return { ok: false, problem: 'missing' }
    if (unavailable) return { ok: false, problem: 'unavailable', detail: unavailable }
    const result = await this.options.run(helper.binary, ['--version'], { timeoutMs: 10_000 })
    if (result.code !== 0)
      return { ok: false, problem: 'unusable', detail: result.stderr.trim().split('\n').at(-1) }
    try {
      const version = JSON.parse(result.stdout.toString('utf8')) as {
        helper?: unknown
        protocol?: unknown
      }
      if (version.protocol !== HELPER_PROTOCOL)
        return { ok: false, problem: 'too-old', version: String(version.helper ?? '?') }
      return { ok: true, version: String(version.helper) }
    } catch {
      return { ok: false, problem: 'unusable', detail: 'unreadable --version' }
    }
  }

  problemText(check: DriverCheck): string | undefined {
    if (check.ok) return undefined
    if (check.problem === 'missing') return t('simulator.native.missing')
    if (check.problem === 'unavailable' && check.detail === 'needsXcode27')
      return t('simulator.native.needsXcode27')
    if (check.problem === 'too-old')
      return t('simulator.native.tooOld', { version: check.version ?? '?' })
    return t('simulator.native.unusable', { detail: check.detail ?? check.version ?? '' })
  }

  problemForAgent(check: DriverCheck): string {
    if (check.ok) return ''
    if (check.problem === 'missing')
      return 'The native simulator engine is not installed with this build of Bobine. Ask the user to choose AXe in Settings, or use ios_open_url / ios_launch meanwhile.'
    if (check.problem === 'unavailable' && check.detail === 'needsXcode27')
      return 'The native simulator engine needs Xcode 27. Ask the user to choose AXe in Settings, or to select Xcode 27 (xcode-select).'
    if (check.problem === 'too-old')
      return `The native simulator engine's helper is too old for this version of Bobine (helper ${check.version ?? '?'}): it must be rebuilt (./scripts/build-sim-helper in development) or Bobine reinstalled. Tell the user; meanwhile they can choose AXe in Settings.`
    return `The native simulator engine does not answer${check.detail ? ` (${check.detail})` : ''}. Ask the user to choose AXe in Settings.`
  }

  // MARK: - Aides

  private slot(udid: string): Slot {
    let slot = this.slots.get(udid)
    if (!slot) {
      slot = {
        process: undefined,
        launching: undefined,
        crashes: [],
        disabled: undefined,
        idle: undefined,
        streams: new Map(),
        reads: Promise.resolve(),
        readByAxe: undefined
      }
      this.slots.set(udid, slot)
    }
    return slot
  }

  private defaultSpawn(developerDir: string | undefined): SpawnHelper {
    const helper = this.options.helper
    return (udid) => {
      if (!helper) throw new Error('no helper')
      if (helper.sandbox) mkdirSync(this.options.tempDir, { recursive: true })
      const command = helperCommand(
        helper,
        udid,
        developerDir,
        this.options.tempDir,
        this.options.recordingsDir
      )
      const [file, ...rest] = command as [string, ...string[]]
      // Son propre groupe (arrêté entier), noté au registre par `HelperProcess` (fiche 138).
      const child = spawnProcess(file, rest, {
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, TMPDIR: this.options.tempDir }
      })
      return { child, command }
    }
  }

  /**
   * L'aide de l'appareil, lancée (ou relancée) au besoin. Si elle ne peut pas servir (pas d'Xcode 27,
   * absente, refus au démarrage, tombée trop souvent), rien n'a été envoyé à l'appareil : l'erreur
   * est une `DriverStartError` (fiche 339). Un appareil oublié pendant le lancement ne l'est pas.
   */
  private async helper(udid: string): Promise<HelperProcess> {
    const slot = this.slot(udid)
    let process: HelperProcess | undefined
    try {
      process = await this.startHelper(udid, slot)
    } catch (error) {
      if (this.slots.get(udid) !== slot) throw error
      throw new DriverStartError(messageOf(error), { cause: error })
    }
    if (!process)
      throw new Error('The simulator device was forgotten while its helper was starting')
    return process
  }

  /** Lance l'aide de la place ; `undefined` si la place est oubliée entre-temps. */
  private async startHelper(udid: string, slot: Slot): Promise<HelperProcess | undefined> {
    if (slot.disabled) throw new Error(slot.disabled)
    const unavailable = this.unavailable()
    if (unavailable)
      throw new Error(
        this.problemForAgent({
          ok: false,
          problem: unavailable === 'missing' ? 'missing' : 'unavailable',
          detail: unavailable
        })
      )
    if (!slot.process || slot.process.gone) {
      // Une seule aide par appareil, même si flux et doigt arrivent pendant l'attente (revue M1).
      slot.launching ??= this.prepare(udid, slot).finally(() => (slot.launching = undefined))
      await slot.launching
    }
    const process = slot.process
    if (!process) return undefined
    try {
      await process.start()
    } catch (error) {
      if (error instanceof HelperError && error.kind === 'fatal' && error.code === 'needs-xcode-27')
        slot.disabled = this.problemForAgent({
          ok: false,
          problem: 'unavailable',
          detail: 'needsXcode27'
        })
      throw error
    }
    return process
  }

  /** Prépare l'aide d'une place (sans la lancer : `start` le fait) ; rien si la place est oubliée. */
  private async prepare(udid: string, slot: Slot): Promise<void> {
    if (slot.process && !slot.process.gone) return
    const now = (this.options.now ?? Date.now)()
    slot.crashes = slot.crashes.filter((at) => now - at < CRASH_WINDOW_MS)
    if (slot.crashes.length >= MAX_RESTARTS) {
      slot.disabled = `The native simulator engine stopped ${MAX_RESTARTS} times in a minute for this device; it is off until the device restarts. Ask the user to choose AXe in Settings.`
      throw new Error(slot.disabled)
    }
    const developerDir = await this.options.developerDir?.()
    // Appareil oublié (arrêt, bascule de moteur) pendant l'attente : rien n'est lancé.
    if (this.slots.get(udid) !== slot)
      throw new Error('The simulator device was forgotten while its helper was starting')
    const spawn = this.options.spawn ?? this.defaultSpawn(developerDir)
    // Aide neuve : elle repose la question de l'accessibilité, le repli sur AXe ne vaut plus.
    slot.readByAxe = undefined
    const helperProcess = new HelperProcess({
      udid,
      spawn,
      ...(this.options.terminate ? { terminate: this.options.terminate } : {}),
      onFrame: (frame) => {
        const stream = slot.streams.get(frame.stream)
        if (stream && !stream.done) stream.sink.frame(Buffer.from(frame.jpeg, 'base64'))
      },
      onRecordEnded: (ended) => this.recordings.ended(udid, helperProcess, ended),
      onScreen: () => {
        if (slot.process === helperProcess) this.screenListener?.(udid)
      },
      onExit: (reason, expected) => {
        // Aide sortie pendant un enregistrement : le fichier est gardé s'il se lit (fiche 342).
        this.recordings.exited(udid, helperProcess, reason)
        if (slot.process !== helperProcess) return
        clearTimeout(slot.idle)
        if (!expected) slot.crashes.push((this.options.now ?? Date.now)())
        for (const stream of slot.streams.values()) {
          if (stream.done) continue
          stream.done = true
          stream.sink.end(reason)
        }
        slot.streams.clear()
      }
    })
    slot.process = helperProcess
  }

  private touchIdle(udid: string): void {
    const slot = this.slots.get(udid)
    if (!slot?.process) return
    clearTimeout(slot.idle)
    const process = slot.process
    slot.idle = setTimeout(() => {
      if (slot.process === process && slot.streams.size === 0 && !this.recordings.active(udid))
        process.stop()
    }, this.options.idleStopMs ?? IDLE_STOP_MS)
    slot.idle.unref?.()
  }

  private async call(
    udid: string,
    op: HelperOp,
    args: HelperArgs,
    timeoutMs = REQUEST_TIMEOUT_MS,
    options: { stalls?: boolean } = {}
  ): Promise<HelperReplyOk> {
    const helper = await this.helper(udid)
    try {
      return await helper.request(op, args, timeoutMs, options)
    } finally {
      this.touchIdle(udid)
    }
  }

  // MARK: - Lecture de l'écran (fiche 340)

  async describe(udid: string): Promise<UiElement[]> {
    return this.oneReadAtATime(udid, () => this.readScreen(udid))
  }

  /**
   * Lit l'écran, puis touche le centre de l'élément visible (centre dans l'écran) dont le libellé
   * est exactement `label`. Aucun, hors écran ou plusieurs : refus qui le dit, rien n'est touché.
   * La file des lectures est gardée jusqu'au toucher compris : une autre lecture ne passe pas
   * entre la lecture et le toucher (elle verrait l'écran d'avant).
   */
  async tapLabel(udid: string, label: string): Promise<void> {
    return this.oneReadAtATime(udid, async () => {
      const target = labelTarget(await this.readScreen(udid), label)
      if (target.kind !== 'visible') throw new Error(labelRefusal(label, target))
      await this.tap(udid, target.point)
    })
  }

  /**
   * Une lecture à la fois par appareil (revue M5) : la suivante n'est envoyée à l'aide, et son
   * délai ne court, qu'une fois la précédente finie.
   */
  private oneReadAtATime<T>(udid: string, read: () => Promise<T>): Promise<T> {
    const slot = this.slot(udid)
    const run = slot.reads.then(read)
    slot.reads = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  private async readScreen(udid: string): Promise<UiElement[]> {
    const slot = this.slot(udid)
    const current = slot.process
    if (slot.readByAxe && slot.readByAxe === current && !current.gone) return this.readByAxe(udid)
    // Réponse tardive d'une lecture précédente expirée : attendue avant d'envoyer celle-ci.
    if (current && !current.gone) await current.lateReplies()
    let reply: HelperReplyOk
    try {
      // Un délai dépassé ne tient pas l'aide pour bloquée : seule l'accessibilité est lente.
      reply = await this.call(udid, 'describe', {}, DESCRIBE_TIMEOUT_MS, { stalls: false })
    } catch (error) {
      if (!(error instanceof HelperError && error.code === 'accessibility-unavailable')) throw error
      if (!this.fallback())
        throw new Error(
          `${error.message} AXe, which could read it instead, is not available: use ios_screenshot and taps by x/y.`
        )
      log.warn(
        `Simulateur ${udid} : lecture native de l'écran indisponible (${error.message}) ; lue par AXe pour cet appareil`
      )
      slot.readByAxe = slot.process
      return this.readByAxe(udid)
    }
    const elements = uiElements(reply.elements)
    if (!elements) throw new Error('The simulator helper returned an unreadable screen description')
    const truncated = typeof reply.truncated === 'number' ? reply.truncated : 0
    return truncated > 0
      ? withNote(
          elements,
          `Screen tree truncated: ${truncated} elements not read (deeper than 50 levels or beyond 3000 elements).`
        )
      : elements
  }

  /**
   * AXe en repli de lecture (fiche 340), créé au premier besoin puis gardé (arrêté par `dispose`) ;
   * undefined s'il n'est pas installé.
   */
  private fallback(): FallbackReader | undefined {
    this.fallbackReader ??= this.options.accessibilityFallback?.()
    return this.fallbackReader
  }

  private async readByAxe(udid: string): Promise<UiElement[]> {
    const fallback = this.fallback()
    if (!fallback)
      throw new Error('The native screen reading is not available on this simulator, nor AXe.')
    return withNote(await fallback.describe(udid), READ_BY_AXE_NOTE)
  }

  // MARK: - Gestes

  async tap(udid: string, point: Point, holdSeconds?: number): Promise<void> {
    const hold = Math.max(0, holdSeconds ?? 0)
    await this.call(
      udid,
      'tap',
      { x: round(point.x), y: round(point.y), hold },
      REQUEST_TIMEOUT_MS + hold * 1000
    )
  }

  async swipe(udid: string, from: Point, to: Point, durationSeconds: number): Promise<void> {
    const duration = Math.min(Math.max(durationSeconds, 0), 20)
    await this.call(
      udid,
      'swipe',
      {
        from_x: round(from.x),
        from_y: round(from.y),
        to_x: round(to.x),
        to_y: round(to.y),
        duration
      },
      REQUEST_TIMEOUT_MS + duration * 1000
    )
  }

  async typeKeys(udid: string, text: string): Promise<void> {
    // ≈ 25 ms par touche dans l'aide (appui de 20 ms) : par morceaux bornés, chacun son délai, pour
    // qu'une longue saisie ne passe jamais pour une aide muette (arrêtée au second délai dépassé).
    // Un seul geste, plusieurs requêtes : seule la première peut être un échec de démarrage (rien
    // de tapé, le geste peut être refait ailleurs). Ensuite, une partie est tapée : erreur
    // ordinaire, jamais rejouée, sinon le début apparaîtrait deux fois (relecture 339, M1).
    let typed = false
    for (const chunk of typingChunks(text)) {
      try {
        await this.call(udid, 'typeKeys', { text: chunk }, REQUEST_TIMEOUT_MS + chunk.length * 40)
      } catch (error) {
        if (typed && error instanceof DriverStartError)
          throw new Error(`Typing stopped part way: ${error.message}`, { cause: error })
        throw error
      }
      typed = true
    }
  }

  async typeStrokes(udid: string, strokes: readonly KeyStroke[]): Promise<void> {
    // Mêmes morceaux bornés que `typeKeys` (≈ 25 ms par frappe dans l'aide), même règle : seul le
    // premier peut être un échec de démarrage ; après, une partie est tapée, erreur ordinaire.
    for (let i = 0; i < strokes.length; i += TYPING_CHUNK) {
      const chunk = strokes.slice(i, i + TYPING_CHUNK)
      const keys = chunk.map(strokeToken).join(' ')
      try {
        await this.call(udid, 'typeKeys', { keys }, REQUEST_TIMEOUT_MS + chunk.length * 40)
      } catch (error) {
        if (i > 0 && error instanceof DriverStartError)
          throw new Error(`Typing stopped part way: ${error.message}`, { cause: error })
        throw error
      }
    }
  }

  async paste(udid: string): Promise<void> {
    await this.call(udid, 'paste', {}, 10_000)
  }

  async button(udid: string, button: HardwareButton): Promise<void> {
    await this.call(udid, 'button', { button })
  }

  // MARK: - Doigt en direct (même ordre et mêmes règles que `FakeDriver`, modèle du contrat)

  private enqueue(run: () => Promise<void>): Promise<void> {
    const next = this.chain.then(run, run)
    this.chain = next.catch(() => {})
    return next
  }

  private armStale(contact: Contact): void {
    clearTimeout(contact.stale)
    contact.stale = setTimeout(() => {
      if (this.contact === contact) void this.touchUp(contact.udid, contact.last).catch(() => {})
    }, STALE_CONTACT_MS)
    contact.stale.unref?.()
  }

  touchDown(udid: string, point: Point): Promise<void> {
    if (this.contact) clearTimeout(this.contact.stale)
    const contact: Contact = {
      udid,
      failed: false,
      forgotten: false,
      last: point,
      stale: undefined
    }
    this.contact = contact
    this.nextMove = undefined
    this.armStale(contact)
    return this.enqueue(async () => {
      try {
        await this.call(udid, 'touchDown', { x: round(point.x), y: round(point.y) })
      } catch (error) {
        contact.failed = true
        throw error
      }
    })
  }

  touchMove(udid: string, point: Point): void {
    const contact = this.contact
    if (!contact || contact.udid !== udid) return
    contact.last = point
    this.armStale(contact)
    this.nextMove = point
    if (this.moveQueued) return
    this.moveQueued = true
    void this.enqueue(async () => {
      this.moveQueued = false
      const to = this.nextMove
      this.nextMove = undefined
      if (!to || contact.failed || contact.forgotten) return
      await this.call(udid, 'touchMove', { x: round(to.x), y: round(to.y) }).catch(() => {})
    })
  }

  touchUp(udid: string, point: Point): Promise<void> {
    const contact = this.contact
    if (!contact || contact.udid !== udid) return Promise.resolve()
    this.contact = undefined
    clearTimeout(contact.stale)
    return this.enqueue(async () => {
      if (contact.failed || contact.forgotten) return
      await this.call(udid, 'touchUp', { x: round(point.x), y: round(point.y) })
    })
  }

  // MARK: - Écran

  video(udid: string, _options: VideoOptions, sink: VideoSink): VideoHandle | null {
    const id = this.nextStream++
    const slot = this.slot(udid)
    const entry = { sink, done: false }
    let stopped = false
    const fail = (error: unknown) => {
      if (stopped || entry.done) return
      entry.done = true
      slot.streams.delete(id)
      sink.end(messageOf(error), error)
    }
    void this.helper(udid)
      .then(async (helper) => {
        // Flux arrêté pendant le lancement : l'aide lancée pour lui s'arrêtera à l'inactivité.
        if (stopped) return this.touchIdle(udid)
        // Un seul flux par aide : le précédent finit, avec sa raison, plutôt que de se taire.
        for (const [other, previous] of slot.streams) {
          if (previous.done) continue
          previous.done = true
          slot.streams.delete(other)
          previous.sink.end('Another stream of this device started')
        }
        slot.streams.set(id, entry)
        clearTimeout(slot.idle)
        await helper.request('videoStart', { stream: id, ...STREAM }, REQUEST_TIMEOUT_MS)
      })
      .catch(fail)
    return {
      stop: () => {
        if (stopped) return
        stopped = true
        entry.done = true
        slot.streams.delete(id)
        const helper = slot.process
        if (helper && !helper.gone)
          void helper.request('videoStop', { stream: id }, REQUEST_TIMEOUT_MS).catch(() => {})
        this.touchIdle(udid)
      }
    }
  }

  async screenshot(udid: string): Promise<Buffer> {
    const reply = await this.call(udid, 'screenshot', { format: 'jpeg', quality: 0.9 })
    if (!reply.data) throw new Error('The simulator helper returned no image')
    return Buffer.from(reply.data, 'base64')
  }

  // MARK: - Enregistrement vidéo (fiche 342, ADR-0091)

  async record(udid: string, options: RecordingOptions): Promise<Recording> {
    // Réservé tout de suite par `recordings.start` (avant d'attendre l'aide) ; l'arrêt
    // d'inactivité ne vise pas un appareil qui enregistre ou démarre un enregistrement.
    clearTimeout(this.slot(udid).idle)
    const recording = await this.recordings.start(udid, () => this.helper(udid), options)
    clearTimeout(this.slots.get(udid)?.idle)
    return recording
  }

  // MARK: - Rotation et posture (fiche 343)

  // `stalls: false` : une limite dépassée (posture longue) ne compte pas pour arrêter l'aide, et la
  // réponse tardive est encore attendue (relecture 343, M2).
  async rotate(udid: string, direction: 'left' | 'right'): Promise<RotationResult> {
    const reply = await this.call(udid, 'rotate', { direction }, ROTATE_TIMEOUT_MS, {
      stalls: false
    }).catch(turnRefusal)
    return rotationOf(reply, this.displaysOf(udid))
  }

  async posture(udid: string, posture: SimulatorPosture): Promise<PostureResult> {
    const reply = await this.call(udid, 'posture', { posture }, POSTURE_TIMEOUT_MS, {
      stalls: false
    }).catch(turnRefusal)
    return postureOf(reply, posture, this.displaysOf(udid))
  }

  screenView(udid: string): DriverScreen | undefined {
    const process = this.slots.get(udid)?.process
    const screen = process && !process.gone ? process.screen : undefined
    return screen ? driverScreen(screen) : undefined
  }

  onScreenChange(listener: ((udid: string) => void) | undefined): void {
    this.screenListener = listener
  }

  private displaysOf(udid: string): number {
    return this.slots.get(udid)?.process?.screen?.displays ?? 1
  }

  // MARK: - Fin

  /**
   * L'appareil s'arrête ou redémarre : le doigt posé se relève d'abord, au dernier point reçu, après
   * les étapes déjà en file (les déplacements pas encore envoyés sont abandonnés), puis l'aide de
   * l'appareil s'arrête. Une requête suivante lance une aide neuve.
   */
  forget(udid: string): void {
    const slot = this.slots.get(udid)
    let lifted: Promise<void> | undefined
    const contact = this.contact
    if (contact?.udid === udid) {
      clearTimeout(contact.stale)
      contact.forgotten = true
      this.contact = undefined
      this.nextMove = undefined
      const helper = slot?.process
      const { x, y } = contact.last
      lifted = this.enqueue(async () => {
        if (contact.failed || !helper || helper.gone) return
        await helper
          .request('touchUp', { x: round(x), y: round(y) }, REQUEST_TIMEOUT_MS)
          .catch(() => {})
      })
    }
    if (!slot) return
    this.slots.delete(udid)
    clearTimeout(slot.idle)
    for (const stream of slot.streams.values()) stream.done = true
    // Enregistrement en cours : le fichier est fini avant d'arrêter l'aide (fiche 342).
    const finished = this.recordings.finish(udid)
    const before = [lifted, finished].filter((p): p is Promise<void> => !!p)
    if (before.length > 0) void Promise.allSettled(before).finally(() => slot.process?.stop())
    else slot.process?.stop()
  }

  /** Autre moteur choisi, ou sortie de l'app : doigt relevé, flux et aides arrêtés. */
  dispose(): void {
    const contact = this.contact
    if (contact && !this.slots.has(contact.udid)) {
      clearTimeout(contact.stale)
      contact.forgotten = true
      this.contact = undefined
    }
    for (const udid of [...this.slots.keys()]) this.forget(udid)
    // AXe, s'il a servi de repli pour lire l'écran, arrête aussi ce qu'il a lancé.
    this.fallbackReader?.dispose?.()
    this.fallbackReader = undefined
  }
}

/** Refus connus de l'aide pour `rotate` et `posture` (fiche 343) : dits au panneau dans sa langue. */
function turnRefusal(error: unknown): never {
  if (error instanceof HelperError) {
    if (error.code === 'no-hinge') throw new TurnRefused('noHinge', NO_HINGE)
    if (error.code === 'recording') throw new TurnRefused('recording', BUSY_RECORDING)
    if (error.code === 'turning') throw new TurnRefused('turning', BUSY_TURNING)
    if (error.code === 'touching') throw new TurnRefused('touching', TOUCHING)
  }
  throw error
}
