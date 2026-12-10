/**
 * Simulateur iOS d'une conversation (fiche 008) : appareil choisi, captures à l'échelle des points
 * (mêmes coordonnées que les touchers), lecture de l'écran avec références, touchers par le moteur
 * (fiche 336, contrat `SimulatorDriver` ; le moteur natif, seul depuis la fiche 344, ADR-0093).
 */
import type {
  SimDevice,
  SimulatorPosture,
  SimulatorRotation,
  SimulatorRecordingFile,
  SimulatorState,
  SimulatorTurningView
} from '@shared/simulator'
import type { DeviceBoot } from '@shared/device-boot'
import { formatWithRefs } from './screen-format'
import {
  DriverStartError,
  DeviceRefusal,
  TurnRefused,
  type DriverCheck,
  type DriverScreen,
  type HardwareButton,
  type PostureResult,
  type RotationResult,
  type SimulatorDriver,
  type VideoHandle
} from './driver'
import type { SimulatorEngine } from './engine'
import { KeyboardLayouts, KeyboardSettingsUnreadable, type TypingPlan } from './keyboard-layout'
import type { Run } from './run'
import { Simctl, clipboardBytes } from './simctl'
import { OneAtATime } from './one-at-a-time'
import type { FilmFrame } from '../filmstrip/sheet'
import { messageOf } from '@shared/errors'
import { t } from 'i18next'
import { log } from '../log'
import { FrameKeeper } from './stream-capture'
import { delay } from '../delay'
import { SimulatorRecordings } from './recording'
import {
  BUSY_RECORDING,
  RECORDING_WHILE_TURNING,
  SimulatorOrientation
} from './simulator-orientation'

/** Encodeur d'images brutes, employé par l'émulateur Android (fiche 032). */
export type { EncodeBgra } from './driver'

/** Planche contact (fiche 075) : attente de la première image du flux, images gardées au plus. */
const FILM_FIRST_FRAME_MS = 6000
const MAX_FILM_FRAMES = 300
/** Mesure de l'écran ratée (appareil qui ne dessine pas encore) : retentée après ce délai. */
const MEASURE_RETRY_MS = 5000
/** Nouvelles tentatives lancées par le main lui-même ; ensuite, à la relecture suivante de l'état. */
const MEASURE_AUTO_RETRIES = 3
/**
 * Appareil démarré gardé par conversation au plus ce temps (fiche 336) : plus de `simctl list`
 * (≈ 80 ms) avant chaque geste. Oublié avant par l'arrêt, le démarrage, le changement d'appareil,
 * l'état relu et l'échec d'un geste ; ce délai n'est qu'un filet.
 */
const BOOTED_MAX_AGE_MS = 60_000
/** Un moteur absent ou inutilisable est revérifié après ce délai (installé entre-temps…). */
const DRIVER_RECHECK_MS = 10_000

/** Mise à l'échelle d'une image JPEG (Electron `nativeImage`, injectée pour les tests). */
export type ResizeJpeg = (
  jpeg: Buffer,
  width: number,
  height: number
) => { data: string; width: number; height: number; sourceWidth: number; sourceHeight: number }

export interface SimulatorManagerOptions {
  run: Run
  /** Le moteur du simulateur (fiche 344 : le moteur natif, seul, sans repli). */
  engine: SimulatorEngine
  /** `xcrun` à utiliser (défaut : celui du PATH). */
  xcrun?: string
  resize: ResizeJpeg
  emitState: (state: SimulatorState) => void
  /**
   * Disposition du clavier de l'appareil pour la saisie touche par touche (fiche 338) ; par défaut,
   * lue sur l'appareil, avec la seule table américaine intégrée (sans aide native).
   */
  keyboard?: KeyboardLayouts
  /** Dossier des vidéos enregistrées (fiche 342) ; absent : pas d'enregistrement. */
  recordingsDir?: () => string
  /** Place libre du disque (essais). */
  freeBytes?: (dir: string) => Promise<number | undefined>
  /** Horloge monotone (essais) ; `performance.now` par défaut (revue 324-onglets-2, m-2). */
  monotonic?: () => number
  /**
   * Programme la nouvelle tentative d'une mesure ratée (essais) ; `setTimeout` sans retenir le
   * processus par défaut. Un essai y compte les seules tentatives de mesure, sans les autres
   * minuteries du processus (essai M-B instable en CI, fiche 324).
   */
  scheduleRetry?: (retry: () => void, ms: number) => void
}

interface StreamHandle {
  conversationId: string
  udid: string
  /** Moteur qui filme. */
  driver: SimulatorDriver
  video?: VideoHandle
  /** Onglet « Simulateur » qui affiche le flux (absent : flux démarré pour une planche). */
  onFrame?: (jpeg: Buffer) => void
  onEnd?: (reason: string) => void
  /** Fin déjà dite à l'onglet : un `startStream` qui revient ensuite rend `false` (relecture 339). */
  ended?: true
  /** Planches contact en cours (fiche 075) : elles reçoivent aussi chaque image. */
  watchers: Set<(jpeg: Buffer) => void>
  /** Dernière image, pour les captures servies depuis le flux (fiche 336). */
  frames: FrameKeeper
}

/** D'où vient une capture (fiche 336) : le flux ouvert, le moteur, ou `simctl io screenshot`. */
export type ScreenshotSource = 'stream' | 'driver' | 'simctl'

export interface Screenshot {
  data: string
  mimeType: string
  width: number
  height: number
  source: ScreenshotSource
}

export class SimulatorManager {
  readonly simctl: Simctl
  readonly engine: SimulatorEngine
  private readonly options: SimulatorManagerOptions
  /** Moteur servi au dernier usage : un moteur recréé (devenu disponible) arrête celui-ci. */
  private active: SimulatorDriver | undefined
  private readonly selected = new Map<string, string>()
  /** Fin du dernier geste par appareil (horloge monotone) : une image plus ancienne est périmée. */
  private readonly lastGesture = new Map<string, number>()
  /** Remise au moteur des étapes du doigt, dans l'ordre, par conversation (revue 336, M2). */
  private readonly touchChains = new Map<string, Promise<void>>()
  /**
   * Collages en cours par appareil (fiche 349) : `pbcopy`, relecture et ⌘V d'une saisie passent
   * d'un bloc, sans qu'une autre saisie (autre conversation, même appareil) remplace le
   * presse-papiers entre deux.
   */
  private readonly pastes = new OneAtATime()
  /** Appareil démarré de chaque conversation, mémorisé pour les gestes (fiche 336). */
  private readonly booted = new Map<string, { device: SimDevice; at: number }>()
  /**
   * Compte des oublis : une liste lue avant un oubli (arrêt en cours, échec) ne remémorise rien,
   * elle peut dire « démarré » d'un appareil qui vient de s'arrêter.
   */
  private forgets = 0
  /** Oublis par conversation (supprimée, archivée) : ce qui était en vol ne la remet pas (346). */
  private readonly forgotten = new Map<string, number>()
  /** Mesures d'écran en cours, par appareil : les conversations à prévenir (revue 324-onglets, M2). */
  private readonly measuring = new Map<string, Set<string>>()
  /** Dernière mesure ratée, par appareil : quand (horloge monotone) et combien de fois de suite. */
  /** Dernière mesure ratée par appareil ; `due` : la nouvelle tentative programmée est arrivée. */
  private readonly measureFailed = new Map<string, { at: number; tries: number; due?: boolean }>()
  /** Taille de l'écran en points, par appareil. */
  private readonly screens = new Map<string, { width: number; height: number }>()
  /** Flux vidéo de l'onglet visible (fiche 009) : un seul à la fois. */
  private stream: StreamHandle | undefined
  /**
   * Appareil montré à chaque conversation par son dernier état : un écran qui change de lui-même la
   * prévient même si l'appareil n'est pas mémorisé pour elle (onglet ouvert sans geste, fiche 346).
   */
  private readonly shownDevice = new Map<string, string>()
  /** Références de la dernière lecture d'écran (`ref_N` → point), par conversation. */
  private readonly refs = new Map<string, Map<string, { x: number; y: number }>>()
  private boots:
    | {
        view: (conversationId: string) => DeviceBoot | undefined
        toolsReady: () => Promise<boolean>
        /** Démarrage vu ailleurs (C10), d'après la liste déjà lue. */
        elsewhere?: (conversationId: string, devices: SimDevice[]) => DeviceBoot | undefined
      }
    | undefined
  /** Dernière vérification du moteur : gardée si bonne, refaite sinon après un délai. */
  private driverStatus:
    { driver: SimulatorDriver; at: number; check: Promise<DriverCheck> } | undefined

  private readonly keyboard: KeyboardLayouts
  /** Enregistrements vidéo, par conversation (fiche 342). */
  readonly recordings: SimulatorRecordings | undefined
  /** Rotation et posture retenues entre deux états (fiche 343). */
  private readonly orientation = new SimulatorOrientation({
    recording: (udid) => !!this.recordings?.busy(udid)
  })

  constructor(options: SimulatorManagerOptions) {
    this.options = options
    this.simctl = new Simctl(options.run, options.xcrun, (udid) => this.forget(udid))
    this.engine = options.engine
    this.keyboard =
      options.keyboard ?? new KeyboardLayouts({ run: options.run, xcrun: options.xcrun ?? 'xcrun' })
    const dir = options.recordingsDir
    this.recordings = dir
      ? new SimulatorRecordings({
          dir,
          changed: (id) => this.changed(id),
          ...(options.freeBytes ? { free: options.freeBytes } : {})
        })
      : undefined
  }

  /**
   * Enregistre l'écran de l'appareil de la conversation (fiche 342) ; rejette en disant pourquoi
   * (pas d'appareil, moteur indisponible, déjà en cours, disque plein).
   */
  async startRecording(
    conversationId: string,
    by: 'user' | 'agent',
    maxSeconds: number
  ): Promise<void> {
    if (!this.recordings) throw new Error('Video recording is not available in this build.')
    const device = await this.bootedDevice(conversationId)
    const driver = await this.requireDriver()
    // Pendant une rotation ou une posture, la vidéo prendrait la taille de l'ancien écran (M3).
    if (this.orientation.isTurning(device.udid)) throw new Error(RECORDING_WHILE_TURNING)
    await this.recordings.start(conversationId, device, driver, by, maxSeconds)
  }

  /** Ce que l'onglet montre de l'enregistrement (bouton possible, enregistrement en cours). */
  private recordingState(
    conversationId: string,
    usable: boolean
  ): Pick<SimulatorState, 'canRecord' | 'recording' | 'lastRecording'> {
    const recording = this.recordings?.view(conversationId)
    const lastRecording = this.recordings?.lastEnded(conversationId)
    return {
      ...(usable && this.recordings ? { canRecord: true as const } : {}),
      ...(recording ? { recording } : {}),
      ...(lastRecording ? { lastRecording } : {})
    }
  }

  /**
   * Arrête l'enregistrement de la conversation et rend son fichier. `by` : qui demande ; l'agent
   * reçoit aussi la vidéo de son enregistrement fini sans lui (limite, arrêt par l'utilisateur).
   */
  async stopRecording(
    conversationId: string,
    by: 'user' | 'agent'
  ): Promise<SimulatorRecordingFile> {
    if (!this.recordings) throw new Error('No recording in progress on this simulator.')
    return this.recordings.stop(conversationId, by)
  }

  /** L'onglet ferme le bandeau de fin du dernier enregistrement. */
  dismissRecording(conversationId: string): void {
    this.recordings?.dismiss(conversationId)
  }

  /**
   * Le moteur (fiche 344). Recréé quand il devient disponible (Xcode 27 installé pendant que l'app
   * tourne) : l'ancien arrête alors ce qu'il avait lancé (flux, doigt).
   */
  driver(): SimulatorDriver {
    const driver = this.engine.current()
    const previous = this.active
    if (previous && previous !== driver) {
      if (this.stream?.driver === previous) this.stopStream(true)
      previous.onScreenChange?.(undefined)
      previous.dispose()
    }
    if (previous !== driver) driver.onScreenChange?.((udid) => this.screenChanged(udid))
    this.active = driver
    return driver
  }

  /**
   * Le moteur répond-il ? Vérifié au premier usage, gardé s'il est bon ; un mauvais résultat est
   * refait après un délai. Jamais de repli : un problème est dit tel quel (fiche 344).
   */
  async driverCheck(): Promise<DriverCheck> {
    const driver = this.driver()
    const cached = this.driverStatus
    if (
      cached?.driver === driver &&
      (Date.now() - cached.at < DRIVER_RECHECK_MS || (await cached.check).ok)
    ) {
      return cached.check
    }
    const check = driver.check()
    this.driverStatus = { driver, at: Date.now(), check }
    return check
  }

  /** Appareil de la conversation : celui choisi, sinon le premier démarré. */
  async device(conversationId: string): Promise<SimDevice | null> {
    return this.deviceIn(conversationId, await this.simctl.devices())
  }

  private deviceIn(conversationId: string, devices: SimDevice[]): SimDevice | null {
    const chosen = this.selected.get(conversationId)
    return (
      devices.find((d) => d.udid === chosen) ?? devices.find((d) => d.state === 'Booted') ?? null
    )
  }

  /**
   * Appareil démarré de la conversation, ou une erreur qui dit quoi faire. Mémorisé (fiche 336) :
   * relu par `simctl list` seulement s'il n'est pas connu ou plus sûr.
   */
  async bootedDevice(conversationId: string): Promise<SimDevice> {
    const known = this.booted.get(conversationId)
    if (known && this.monotonic() - known.at < BOOTED_MAX_AGE_MS) return known.device
    const [forgets, gen] = [this.forgets, this.forgotten.get(conversationId)]
    const device = await this.device(conversationId)
    if (!device) throw new Error('No booted simulator. Call ios_devices then ios_boot first.')
    if (device.state !== 'Booted') {
      this.booted.delete(conversationId)
      throw new Error(`Simulator "${device.name}" is ${device.state}. Call ios_boot first.`)
    }
    if (forgets === this.forgets && gen === this.forgotten.get(conversationId))
      this.booted.set(conversationId, { device, at: this.monotonic() })
    return device
  }

  /**
   * Geste sur l'appareil démarré de la conversation, par le moteur. Un échec sur un appareil
   * mémorisé le fait relire : arrêté entre-temps, l'erreur dit de le démarrer ; sinon l'erreur du
   * moteur, telle quelle. Le geste n'est jamais rejoué.
   */
  private async onDevice<T>(
    conversationId: string,
    act: (driver: SimulatorDriver, udid: string) => Promise<T>
  ): Promise<T> {
    const driver = await this.requireDriver()
    try {
      return await this.onBooted(conversationId, (device) => act(driver, device.udid))
    } catch (error) {
      // Le moteur n'a pas démarré pour l'appareil : l'onglet le montre sans attendre (fiche 344).
      if (error instanceof DriverStartError) this.changed(conversationId)
      throw error
    }
  }

  /**
   * Action sur l'appareil démarré de la conversation (moteur ou `simctl`). Un échec sur un appareil
   * mémorisé le fait relire : arrêté entre-temps, l'erreur dit de le démarrer ; sinon l'erreur telle
   * quelle. Un échec oublie seulement l'appareil mémorisé : le doigt posé du panneau reste à
   * l'utilisateur (revue 336, M1).
   */
  private async onBooted<T>(conversationId: string, act: (device: SimDevice) => Promise<T>) {
    const remembered = this.booted.has(conversationId)
    const device = await this.bootedDevice(conversationId)
    try {
      return await act(device)
    } catch (error) {
      // Un refus connu (rotation en cours, doigt posé…) ne dit rien de l'appareil : il reste
      // mémorisé, pour cette conversation comme pour les autres (fiche 346).
      if (error instanceof DeviceRefusal) throw error
      this.unremember(device.udid)
      if (remembered) await this.bootedDevice(conversationId)
      throw error
    }
  }

  /**
   * Action de l'agent qui change l'écran hors des gestes (lancer une app, ouvrir un lien,
   * installer) : notée comme un geste, pour que la capture ne serve plus une image du flux
   * d'avant (revue 336, M4) ; onglet prévenu.
   */
  async screenAction<T>(conversationId: string, act: (device: SimDevice) => Promise<T>) {
    const result = await this.onBooted(conversationId, async (device) => {
      try {
        return await act(device)
      } finally {
        this.lastGesture.set(device.udid, this.monotonic())
      }
    })
    this.changed(conversationId)
    return result
  }

  /** L'appareil n'est plus sûr (geste raté) : relu au prochain usage. */
  private unremember(udid: string): void {
    this.forgets++
    for (const [id, known] of this.booted) if (known.device.udid === udid) this.booted.delete(id)
  }

  /**
   * L'appareil démarre ou s'arrête : ce qui en était mémorisé s'oublie (appareil des conversations,
   * puis écran actif et doigt du moteur, relevé d'abord).
   */
  forget(udid: string): void {
    this.unremember(udid)
    this.orientation.forget(udid)
    this.active?.forget(udid)
  }

  // MARK: - Rotation et posture (fiche 343)

  /** Tourne l'appareil de la conversation d'un quart de tour ; refusé pendant un enregistrement. */
  rotate(conversationId: string, direction: SimulatorRotation): Promise<RotationResult> {
    return this.turn(conversationId, { action: 'rotate' }, (d, udid) =>
      this.orientation.rotate(d, udid, direction)
    )
  }

  /** Pose la charnière de l'appareil (iPhone Duo) ; refusé pendant un enregistrement. */
  setPosture(conversationId: string, posture: SimulatorPosture): Promise<PostureResult> {
    return this.turn(conversationId, { action: 'posture', posture }, (d, udid) =>
      this.orientation.posture(d, udid, posture)
    )
  }

  /**
   * Rotation ou posture : une à la fois par appareil (une autre en cours : refus, jamais mise en
   * file), refusée pendant un enregistrement. Pendant ce temps, l'état le dit (boutons grisés),
   * les gestes et le démarrage d'un enregistrement sont refusés, et l'époque de l'écran avance au
   * début et à la fin (une lecture à cheval n'est pas gardée ; relecture 343, M1 à M3).
   */
  private async turn<T extends { screen: { width: number; height: number } }>(
    conversationId: string,
    what: SimulatorTurningView,
    act: (driver: SimulatorDriver, udid: string) => Promise<T>
  ): Promise<T> {
    if (this.recordings?.view(conversationId)) throw new TurnRefused('recording', BUSY_RECORDING)
    const result = await this.onDevice(conversationId, async (driver, udid) => {
      this.orientation.begin(udid, what)
      for (const id of this.invalidateConcerned(udid)) this.changed(id)
      try {
        const done = await act(driver, udid)
        this.screens.set(udid, { width: done.screen.width, height: done.screen.height })
        return done
      } finally {
        this.orientation.end(udid)
        this.lastGesture.set(udid, this.monotonic())
        for (const id of this.invalidateConcerned(udid)) if (id !== conversationId) this.changed(id)
      }
    })
    this.changed(conversationId)
    return result
  }

  /** Retient la taille de l'écran lue, si l'écran n'a pas changé depuis le début de la lecture. */
  private rememberScreen(udid: string, epoch: number, screen: { width: number; height: number }) {
    if (this.orientation.epoch(udid) === epoch) this.screens.set(udid, screen)
  }

  /**
   * L'écran montré a changé (fiche 343) : sa taille vient du moteur, les références de la dernière
   * lecture ne valent plus, et les conversations de cet appareil (mémorisé, ou montré par leur
   * dernier état) reçoivent leur état.
   */
  private screenChanged(udid: string): void {
    if (!this.shownScreen(this.active, udid)) this.screens.delete(udid)
    this.orientation.screenChanged(udid)
    this.lastGesture.set(udid, this.monotonic())
    for (const id of this.invalidateConcerned(udid)) this.changed(id)
  }

  /**
   * Conversations de cet appareil (mémorisé, ou montré par leur dernier état) : leurs références
   * de lecture ne valent plus (relecture 346, m2 et m3).
   */
  private invalidateConcerned(udid: string): Set<string> {
    const ids = new Set(this.refsOf(udid))
    for (const [id, shown] of this.shownDevice) if (shown === udid) ids.add(id)
    for (const id of ids) this.refs.delete(id)
    return ids
  }

  /** Conversation supprimée ou archivée : ce que le simulateur retenait d'elle est oublié. */
  forgetConversation(conversationId: string): void {
    this.forgotten.set(conversationId, (this.forgotten.get(conversationId) ?? 0) + 1)
    for (const map of [this.shownDevice, this.booted, this.refs, this.selected, this.touchChains])
      map.delete(conversationId)
    for (const waiting of this.measuring.values()) waiting.delete(conversationId)
  }

  /** Écran montré, déjà connu du moteur : sa taille, qui suit la rotation, est retenue. */
  private shownScreen(driver: SimulatorDriver | undefined, udid: string): DriverScreen | undefined {
    const view = driver?.screenView?.(udid)
    if (view) this.screens.set(udid, { width: view.width, height: view.height })
    return view
  }

  /** Conversations de cet appareil ; leurs références de lecture sont oubliées (écran changé). */
  private refsOf(udid: string): string[] {
    const ids = [...this.booted].filter(([, known]) => known.device.udid === udid).map(([id]) => id)
    for (const id of ids) this.refs.delete(id)
    return ids
  }

  select(conversationId: string, udid: string): void {
    this.selected.set(conversationId, udid)
    this.refs.delete(conversationId)
    this.booted.delete(conversationId)
  }

  /** Appareil choisi pour la conversation (même arrêté), s'il y en a un. */
  selectedOf(conversationId: string): string | undefined {
    return this.selected.get(conversationId)
  }

  /**
   * Démarrages depuis le panneau (fiche 324) : leur état entre dans `state()`, et sans Xcode choisi
   * l'état ne lance jamais `xcrun` (il ouvrirait la fenêtre d'installation de macOS).
   */
  attachBoots(boots: {
    view: (conversationId: string) => DeviceBoot | undefined
    toolsReady: () => Promise<boolean>
    elsewhere?: (conversationId: string, devices: SimDevice[]) => DeviceBoot | undefined
  }): void {
    this.boots = boots
  }

  /**
   * Capture en points × `scale` : les pixels de l'image sont les coordonnées des touchers. Servie
   * depuis le flux ouvert quand il a une image prise après le dernier geste et assez grande pour la
   * taille demandée (fiche 336) ; sinon la capture du moteur, ou `simctl io screenshot`.
   */
  async screenshot(conversationId: string, scale = 1): Promise<Screenshot> {
    return this.onBooted(conversationId, ({ udid }) =>
      this.screenshotOf(conversationId, udid, scale)
    )
  }

  private async screenshotOf(
    conversationId: string,
    udid: string,
    scale: number
  ): Promise<Screenshot> {
    const screen = this.screens.get(udid)
    const wanted = screen
      ? { width: Math.round(screen.width * scale), height: Math.round(screen.height * scale) }
      : null
    const streamed = wanted ? await this.streamFrame(udid) : null
    if (streamed && wanted) {
      const image = this.options.resize(streamed, wanted.width, wanted.height)
      // Jamais agrandie : une image du flux plus petite que demandé laisse la place à la capture.
      if (image.sourceWidth >= wanted.width) return { ...this.shot(image), source: 'stream' }
    }
    const driver = this.driver()
    const usable = (await this.driverCheck()).ok && !driver.problemFor(udid)
    const fast = usable ? driver.screenshot?.bind(driver) : undefined
    const jpeg = fast ? await this.fastScreenshot(fast, conversationId, udid) : undefined
    const source = jpeg ? 'driver' : 'simctl'
    const image = jpeg ?? (await this.simctl.screenshot(udid))
    const size = await this.screenOf(udid, image)
    const resized = this.options.resize(
      image,
      Math.round(size.width * scale),
      Math.round(size.height * scale)
    )
    return { ...this.shot(resized), source }
  }

  /**
   * Capture par le moteur ; `undefined` s'il n'a pas démarré pour l'appareil (fiche 344) : rien
   * n'a été envoyé, la capture passe par `simctl` comme le promet le panneau (« les captures restent
   * possibles »), et l'onglet, prévenu, dit pourquoi. Toute autre erreur est rendue telle quelle.
   */
  private async fastScreenshot(
    fast: (udid: string) => Promise<Buffer>,
    conversationId: string,
    udid: string
  ): Promise<Buffer | undefined> {
    try {
      return await fast(udid)
    } catch (error) {
      if (!(error instanceof DriverStartError)) throw error
      this.changed(conversationId)
      return undefined
    }
  }

  private shot(image: { data: string; width: number; height: number }) {
    return { data: image.data, mimeType: 'image/jpeg', width: image.width, height: image.height }
  }

  /** Image du flux ouvert sur cet appareil, prise après le dernier geste ; `null` sinon. */
  private streamFrame(udid: string): Promise<Buffer | null> {
    const stream = this.stream
    if (!stream || stream.udid !== udid) return Promise.resolve(null)
    return stream.frames.fresh(this.lastGesture.get(udid) ?? -Infinity, () => this.monotonic())
  }

  /**
   * Taille de l'écran en points (lue par le moteur ; sinon déduite de la capture, échelle 3 ou 2).
   */
  async screen(conversationId: string): Promise<{ width: number; height: number } | null> {
    const device = await this.device(conversationId)
    if (!device || device.state !== 'Booted') return null
    return this.screenOf(device.udid)
  }

  /** Écran lu par l'accessibilité, une ligne par élément avec sa référence. */
  async describe(conversationId: string, maxChars: number) {
    const gen = this.forgotten.get(conversationId)
    const { udid, unchanged, roots } = await this.onDevice(conversationId, async (driver, udid) => {
      const unchanged = this.orientation.startReading(udid)
      return { udid, unchanged, roots: await driver.describe(udid) }
    })
    // Écran changé pendant la lecture : ni références ni taille de l'ancien écran (343, M1).
    unchanged()
    const { formatted, refs } = formatWithRefs(roots, maxChars)
    if (gen === this.forgotten.get(conversationId)) this.refs.set(conversationId, refs)
    if (formatted.screen) this.screens.set(udid, formatted.screen)
    return formatted
  }

  pointOf(conversationId: string, ref: string): { x: number; y: number } {
    const point = this.refs.get(conversationId)?.get(ref)
    if (!point) throw new Error(`Unknown reference ${ref}: call ios_describe again`)
    return point
  }

  async tap(conversationId: string, point: { x: number; y: number }, holdSeconds?: number) {
    await this.gesture(conversationId, (driver, udid) => driver.tap(udid, point, holdSeconds), {
      pointed: true
    })
  }

  async tapLabel(conversationId: string, label: string) {
    await this.gesture(conversationId, (driver, udid) => driver.tapLabel(udid, label), {
      pointed: true
    })
  }

  async swipe(
    conversationId: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    durationSeconds: number
  ) {
    await this.gesture(
      conversationId,
      (driver, udid) => driver.swipe(udid, from, to, durationSeconds),
      { pointed: true }
    )
  }

  /**
   * Saisie dans le champ actif. Par défaut, le texte exact est collé (presse-papiers de l'appareil
   * puis ⌘V) : accents compris, sans correction automatique. `keystrokes` : touche par touche, pour
   * la disposition du clavier de l'appareil (fiche 338), correction d'iOS appliquée ; rend alors ce
   * que l'agent doit savoir de la disposition employée.
   */
  async type(
    conversationId: string,
    text: string,
    keystrokes = false
  ): Promise<string | undefined> {
    if (keystrokes) {
      // Moteur d'abord (son absence est la première chose à dire), puis l'état **relu** de
      // l'appareil : un appareil mémorisé mais arrêté entre-temps dit « ios_boot » tout de suite,
      // au lieu d'attendre `bootstatus` (contre-relecture 338, MA1).
      await this.requireDriver()
      this.booted.delete(conversationId)
      const { udid: planned } = await this.bootedDevice(conversationId)
      // Plan calculé avant le geste : un refus (disposition, caractère) ne touche pas l'appareil,
      // ne date pas de geste (revue 338, mineur 2). Réglages illisibles : l'appareil n'est plus sûr,
      // relu comme après un geste raté (arrêté : l'erreur dit de le démarrer).
      let plan: TypingPlan
      try {
        plan = await this.keyboard.plan(planned, text)
      } catch (error) {
        if (error instanceof KeyboardSettingsUnreadable) {
          this.unremember(planned)
          await this.bootedDevice(conversationId)
        }
        throw error
      }
      await this.gesture(conversationId, async (driver, udid) => {
        if (udid !== planned) throw new Error('The simulator changed while typing; try again.')
        await driver.typeStrokes(udid, plan.strokes)
      })
      return plan.note
    }
    const bytes = clipboardBytes(text)
    await this.gesture(conversationId, (driver, udid) =>
      this.pastes.run(udid, async () => {
        await this.simctl.pbcopyChecked(udid, bytes, text)
        await driver.paste(udid)
      })
    )
    return undefined
  }

  async button(conversationId: string, button: HardwareButton) {
    await this.gesture(conversationId, (driver, udid) => driver.button(udid, button))
  }

  /**
   * Doigt en direct du panneau (fiche 336) : appui, déplacement (n'attend rien), relâchement. Un
   * appui raté fait oublier l'appareil (relu au geste suivant).
   */
  async touch(
    conversationId: string,
    phase: 'down' | 'move' | 'up',
    point: { x: number; y: number }
  ): Promise<void> {
    // Les étapes passent au moteur dans l'ordre d'arrivée, même si l'appareil doit être relu (une
    // liste lente pour l'appui ne laisse pas le relâchement passer devant, revue 336, M2). Seule la
    // remise au moteur est en file : les déplacements n'attendent pas la fin de l'appui.
    const previous = this.touchChains.get(conversationId) ?? Promise.resolve()
    const handed = previous.then(() => this.handTouch(conversationId, phase, point))
    this.touchChains.set(
      conversationId,
      handed.then(
        () => {},
        () => {}
      )
    )
    const { done } = await handed
    await done
    if (phase === 'up') this.changed(conversationId)
  }

  /** Remet une étape du doigt au moteur ; `done` : sa fin. */
  private async handTouch(
    conversationId: string,
    phase: 'down' | 'move' | 'up',
    point: { x: number; y: number }
  ): Promise<{ done: Promise<void> }> {
    const driver = await this.requireDriver()
    if (!driver.liveTouch) throw new Error('Live touch is not available with this simulator driver')
    const { udid } = await this.bootedDevice(conversationId)
    this.lastGesture.set(udid, this.monotonic())
    if (phase === 'move') {
      driver.touchMove(udid, point)
      return { done: Promise.resolve() }
    }
    if (phase === 'down') {
      return {
        done: driver.touchDown(udid, point).catch((error: unknown) => {
          if (!(error instanceof DeviceRefusal)) this.unremember(udid)
          throw error
        })
      }
    }
    return {
      done: driver.touchUp(udid, point).finally(() => this.lastGesture.set(udid, this.monotonic()))
    }
  }

  /**
   * Geste qui change l'écran : noté (une capture plus ancienne n'est plus servie), onglet prévenu.
   * `pointed` : ses points dépendent du sens de l'écran (toucher, glisser), refusé pendant une
   * rotation ou une posture ; la saisie et les boutons passent, comme l'aide les accepte (346).
   */
  private async gesture(
    conversationId: string,
    act: (driver: SimulatorDriver, udid: string) => Promise<void>,
    { pointed = false }: { pointed?: boolean } = {}
  ): Promise<void> {
    await this.onDevice(conversationId, async (driver, udid) => {
      // Pendant une rotation ou une posture, les points ne vaudraient plus (relecture 343, M3).
      if (pointed) this.orientation.refuseWhileTurning(udid)
      try {
        await act(driver, udid)
      } finally {
        this.lastGesture.set(udid, this.monotonic())
      }
    })
    this.changed(conversationId)
  }

  /** Appareil montré à la conversation, retenu ; rien pour une conversation oubliée entre-temps. */
  private async readShown(conversationId: string) {
    const [forgets, gen] = [this.forgets, this.forgotten.get(conversationId)]
    const devices = await this.simctl.devices().catch(() => null)
    if (!devices || gen !== this.forgotten.get(conversationId)) return { devices, device: null }
    const device = this.deviceIn(conversationId, devices)
    if (device) this.shownDevice.set(conversationId, device.udid)
    else this.shownDevice.delete(conversationId)
    if (forgets === this.forgets) this.refreshBooted(conversationId, devices, device)
    return { devices, device }
  }

  async state(conversationId: string): Promise<SimulatorState> {
    const boot = this.boots?.view(conversationId)
    if (this.boots && !(await this.boots.toolsReady())) {
      return {
        conversationId,
        device: null,
        screen: null,
        touch: false,
        toolsMissing: true,
        ...(boot ? { boot } : {})
      }
    }
    const { devices, device } = await this.readShown(conversationId)
    // Appareil arrêté (ou qui redémarre) : l'échec de mesure d'avant ne vaut plus. Au redémarrage,
    // l'onglet repart de la roue, et les nouvelles tentatives du main de zéro (revue 3, m-9).
    if (device && device.state !== 'Booted') this.measureFailed.delete(device.udid)
    // Rien de demandé par cette conversation : un démarrage vu ailleurs, s'il y en a un (C10).
    const shown = boot ?? (devices ? this.boots?.elsewhere?.(conversationId, devices) : undefined)
    // Fin de démarrage : `simctl` dit « Booted » avant que `bootstatus` soit prêt. L'écran ne se
    // lit pas encore (capture qui tarde jusqu'à 15 s) et l'onglet montre le démarrage : rien à
    // mesurer. Sinon, l'état relu au retour sur l'onglet tardait d'autant (recette 2026-12-05).
    const bootingHere = !!shown && shown.status !== 'failed' && !!device && shown.id === device.udid
    // L'état n'attend jamais la mesure de l'écran (lecture jusqu'à 17 s, capture 15 s sur un
    // simulateur qui ne dessine pas encore, démarré dans Xcode par exemple) : la taille connue,
    // sinon `null`, et une mesure en arrière-plan qui prévient l'onglet une fois faite (revue
    // 324-onglets, M2).
    const live = device?.state === 'Booted' && !bootingHere
    const driver = this.driver()
    const view = live ? this.shownScreen(driver, device.udid) : undefined
    const screen = live
      ? (this.screens.get(device.udid) ?? this.measureLater(device.udid, conversationId))
      : null
    const { usable, version, error } = await this.engineView(driver, device)
    // Premier appui du doigt en direct plus rapide : l'écran actif est lu d'avance.
    if (usable && driver.liveTouch && device?.state === 'Booted' && !bootingHere) {
      driver.prepareTouch?.(device.udid)
    }
    const unreadable = device?.state === 'Booted' && !screen && this.screenFailed(device.udid)
    return {
      conversationId,
      device,
      screen,
      ...(unreadable ? { screenUnreadable: true } : {}),
      ...(shown ? { boot: shown } : {}),
      touch: usable,
      ...(usable && driver.liveTouch ? { liveTouch: true as const } : {}),
      ...this.recordingState(conversationId, usable),
      ...this.orientation.state(device?.udid, view, usable),
      engine: {
        ...(version ? { version } : {}),
        ...(error ? { error } : {}),
        ...(driver.path ? { path: driver.path } : {})
      }
    }
  }

  /**
   * Geste du panneau (fiche 344, relecture) : un moteur qui n'a pas démarré pour l'appareil est dit
   * traduit, comme sous la barre, jamais avec le texte destiné à l'agent ; l'onglet relit l'état.
   * Les autres erreurs passent telles quelles.
   */
  async forPanel<T>(conversationId: string, action: () => Promise<T>): Promise<T> {
    try {
      return await action()
    } catch (error) {
      if (!(error instanceof DriverStartError)) throw error
      this.changed(conversationId)
      const device = await this.device(conversationId).catch(() => null)
      const driver = this.driver()
      const problem = device ? driver.problemFor(device.udid) : undefined
      throw new Error((problem && driver.problemText(problem)) || t('simulator.noEngine'), {
        cause: error
      })
    }
  }

  /**
   * Le moteur pour cet appareil : utilisable, sa version, sinon la raison traduite. Moteur bon sur
   * ce Mac mais dont le démarrage pour l'appareil a échoué (fiche 344) : l'onglet le dit à la place
   * des touchers, jusqu'au prochain démarrage réussi ou à l'oubli de l'appareil.
   */
  private async engineView(driver: SimulatorDriver, device: SimDevice | null) {
    const check = await this.driverCheck()
    const problem = check.ok && device ? driver.problemFor(device.udid) : undefined
    return {
      usable: check.ok && !problem,
      version: check.version,
      error: driver.problemText(problem ?? check)
    }
  }

  /**
   * Flux vidéo de l'appareil de la conversation : chaque image JPEG va à `onFrame`, la fin du flux
   * (erreur, appareil arrêté) à `onEnd`. Remplace le flux précédent. `false` sans moteur
   * utilisable ou sans appareil démarré : l'onglet garde les captures successives.
   */
  async startStream(
    conversationId: string,
    onFrame: (jpeg: Buffer) => void,
    onEnd: (reason: string) => void
  ): Promise<boolean> {
    const stream = await this.openStream(conversationId, { onFrame, onEnd })
    // Fini avant de revenir (moteur qui tombe aussitôt) : l'onglet a déjà reçu la fin.
    if (!stream || stream.ended) return false
    stream.onFrame = onFrame
    stream.onEnd = onEnd
    return true
  }

  /**
   * Film de l'écran pendant `run` (planche contact, fiche 075) : les images du flux du moteur,
   * celui de l'onglet s'il tourne, sinon un flux démarré le temps du film. Dure au moins
   * `durationMs` après la première image, et jusqu'à la fin de `run`.
   */
  async film(
    conversationId: string,
    run: () => Promise<void>,
    durationMs: number
  ): Promise<FilmFrame[]> {
    await this.bootedDevice(conversationId)
    await this.requireDriver().catch((error: unknown) => {
      const reason = messageOf(error)
      throw new Error(
        `${reason} Without a working simulator engine there is no video stream to film: take ios_screenshot captures instead.`
      )
    })
    const stream = await this.openStream(conversationId)
    if (!stream) throw new Error('No video stream from the simulator engine. Use ios_screenshot.')
    const received: { time: number; jpeg: Buffer }[] = []
    let firstFrame = () => {}
    const first = new Promise<void>((resolve) => (firstFrame = resolve))
    const watch = (jpeg: Buffer) => {
      if (received.length < MAX_FILM_FRAMES) received.push({ time: Date.now(), jpeg })
      firstFrame()
    }
    stream.watchers.add(watch)
    let start = Date.now()
    try {
      await Promise.race([first, delay(FILM_FIRST_FRAME_MS)])
      start = Date.now()
      await run()
      const left = durationMs - (Date.now() - start)
      if (left > 0) await delay(left)
    } finally {
      stream.watchers.delete(watch)
      // Flux démarré pour la planche, que l'onglet n'a pas repris : arrêté.
      if (this.stream === stream && !stream.onFrame && stream.watchers.size === 0) {
        this.stopStream(true)
      }
    }
    return received.map((frame) => ({ at: Math.max(0, frame.time - start), jpeg: frame.jpeg }))
  }

  /** Flux de l'appareil de la conversation, démarré s'il ne tourne pas ; `null` si impossible. */
  private async openStream(
    conversationId: string,
    // Branchés dès la création : un moteur qui échoue tout de suite trouve à qui le dire.
    handlers?: Pick<StreamHandle, 'onFrame' | 'onEnd'>
  ): Promise<StreamHandle | null> {
    const device = await this.device(conversationId).catch(() => null)
    if (device?.state !== 'Booted' || !(await this.driverCheck()).ok) return null
    const driver = this.driver()
    if (
      this.stream?.conversationId === conversationId &&
      this.stream.udid === device.udid &&
      this.stream.driver === driver
    ) {
      return this.stream
    }
    this.stopStream(true)
    const udid = device.udid
    const stream: StreamHandle = {
      conversationId,
      udid,
      driver,
      watchers: new Set(),
      frames: new FrameKeeper(),
      ...handlers
    }
    this.stream = stream
    const video = driver.video(udid, {
      frame: (jpeg) => {
        if (this.stream !== stream) return
        stream.frames.push(jpeg, this.monotonic())
        stream.onFrame?.(jpeg)
        for (const watch of stream.watchers) watch(jpeg)
      },
      end: (reason) => {
        stream.frames.end()
        if (this.stream !== stream) return
        this.stream = undefined
        stream.ended = true
        // Moteur qui n'a pas démarré pour l'appareil (fiche 344) : la raison traduite, et l'onglet
        // relit l'état (touchers retirés, raison sous la barre).
        // Sinon (aide tombée en plein flux…), une raison traduite pour l'onglet ; celle du moteur,
        // en anglais, va au journal (relecture 344).
        const problem = driver.problemFor(udid)
        const told = problem && driver.problemText(problem)
        if (!told) log.info(`simulator: stream of ${udid} ended: ${reason}`)
        stream.onEnd?.(told || t('simulator.streamStopped'))
        if (problem) this.changed(conversationId)
      }
    })
    if (!video) {
      if (this.stream === stream) this.stream = undefined
      return null
    }
    stream.video = video
    return stream
  }

  /**
   * L'onglet ne montre plus le flux. Une planche en cours le garde jusqu'à sa fin ; `force` (autre
   * appareil, fermeture de l'app) l'arrête quand même.
   */
  stopStream(force = false): void {
    const stream = this.stream
    if (!stream) return
    if (!force && stream.watchers.size > 0) {
      stream.onFrame = undefined
      stream.onEnd = undefined
      return
    }
    this.stream = undefined
    stream.video?.stop()
    stream.frames.end()
  }

  /** Quelque chose a changé à l'écran ou sur l'appareil : l'onglet se rafraîchit. */
  changed(conversationId: string): void {
    void this.state(conversationId).then((state) => this.options.emitState(state))
  }

  /**
   * Mesure l'écran en arrière-plan (une seule à la fois par appareil) ; les conversations qui
   * l'attendent reçoivent leur état à la fin, réussie ou ratée (l'onglet dit alors que l'écran ne
   * répond pas encore). Une mesure ratée n'est retentée qu'après `MEASURE_RETRY_MS` (horloge
   * monotone) : par le main lui-même, `MEASURE_AUTO_RETRIES` fois, puis à la relecture suivante.
   */
  private measureLater(udid: string, conversationId: string): null {
    const pending = this.measuring.get(udid)
    if (pending) {
      pending.add(conversationId)
      return null
    }
    const failed = this.measureFailed.get(udid)
    // La garde retient les relectures de l'onglet, pas la nouvelle tentative programmée : un
    // minuteur de Node part parfois quelques dixièmes de ms avant l'échéance (revue 3, m-8).
    if (failed && !failed.due && this.monotonic() - failed.at < MEASURE_RETRY_MS) return null
    const waiting = new Set([conversationId])
    this.measuring.set(udid, waiting)
    void this.screenOf(udid)
      .then(
        () => this.measureFailed.delete(udid),
        () => {
          const tries = (failed?.tries ?? 0) + 1
          this.measureFailed.set(udid, { at: this.monotonic(), tries })
          if (tries <= MEASURE_AUTO_RETRIES) this.retryMeasure(udid, waiting)
        }
      )
      .finally(() => {
        this.measuring.delete(udid)
        for (const id of waiting) this.changed(id)
      })
    return null
  }

  /** Nouvelle tentative après le délai, pour les conversations qui attendaient (revue 2, m-3). */
  private retryMeasure(udid: string, waiting: Set<string>): void {
    const retry = () => {
      if (this.screens.has(udid)) return
      const failed = this.measureFailed.get(udid)
      if (failed) failed.due = true
      for (const id of waiting) this.changed(id)
    }
    if (this.options.scheduleRetry) this.options.scheduleRetry(retry, MEASURE_RETRY_MS)
    else setTimeout(retry, MEASURE_RETRY_MS).unref?.()
  }

  /**
   * Liste relue (état de l'onglet, toutes les 3 s) : l'appareil mémorisé de la conversation est
   * rafraîchi, celui de toute conversation qui n'est plus démarré oublié.
   */
  private refreshBooted(conversationId: string, devices: SimDevice[], device: SimDevice | null) {
    const booted = new Set(devices.filter((d) => d.state === 'Booted').map((d) => d.udid))
    for (const [id, known] of this.booted) {
      if (!booted.has(known.device.udid)) this.forget(known.device.udid)
      else if (id === conversationId && known.device.udid !== device?.udid) this.booted.delete(id)
    }
    if (device?.state === 'Booted') {
      this.booted.set(conversationId, { device, at: this.monotonic() })
    }
  }

  /** Dernière mesure ratée de cet appareil : l'onglet le dit au lieu d'attendre sans fin (m-1). */
  screenFailed(udid: string): boolean {
    return this.measureFailed.has(udid) && !this.screens.has(udid)
  }

  private monotonic(): number {
    return (this.options.monotonic ?? performance.now.bind(performance))()
  }

  /** Moteur utilisable (présent, répond, version suffisante), sinon une erreur qui dit quoi faire. */
  private async requireDriver(): Promise<SimulatorDriver> {
    const check = await this.driverCheck()
    const driver = this.driver()
    if (!check.ok) throw new Error(driver.problemForAgent(check))
    return driver
  }

  private async screenOf(udid: string, jpeg?: Buffer): Promise<{ width: number; height: number }> {
    const known = this.screens.get(udid)
    if (known) return known
    // Mesure à cheval sur un changement d'écran : rendue, pas retenue (relecture 343, M1).
    const epoch = this.orientation.epoch(udid)
    if ((await this.driverCheck()).ok) {
      const root = (
        await this.driver()
          .describe(udid)
          .catch(() => [])
      )[0]?.frame
      if (root) {
        const screen = { width: Math.round(root.width), height: Math.round(root.height) }
        this.rememberScreen(udid, epoch, screen)
        return screen
      }
    }
    const image = this.options.resize(jpeg ?? (await this.simctl.screenshot(udid)), 1, 1)
    const scale = image.sourceWidth > 1000 ? 3 : 2
    const screen = {
      width: Math.round(image.sourceWidth / scale),
      height: Math.round(image.sourceHeight / scale)
    }
    this.rememberScreen(udid, epoch, screen)
    return screen
  }
}
