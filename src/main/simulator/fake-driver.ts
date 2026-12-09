/**
 * Faux moteur du simulateur iOS (fiche 336), pour les essais : il note chaque appel, rend l'écran
 * qu'on lui donne et filme à la demande. Il sert de modèle du contrat `SimulatorDriver` : le doigt
 * en direct y suit exactement les règles écrites dans `driver.ts`.
 */
import type { SimulatorPosture } from '@shared/simulator'
import {
  DriverStartError,
  strokeToken,
  type DriverCheck,
  type HardwareButton,
  type KeyStroke,
  type PostureResult,
  type Point,
  type Recording,
  type RecordingOptions,
  type RecordingResult,
  type RotationResult,
  type SimulatorDriver,
  type UiElement,
  type VideoHandle,
  type VideoSink
} from './driver'

const at = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`

export class FakeDriver implements SimulatorDriver {
  readonly path?: string
  liveTouch = true
  /** Appels reçus, dans l'ordre (`tap 1,2`, `down 3,4`, `video FAUX-1`…). */
  readonly calls: string[] = []
  /** Gestes du doigt en direct tels que l'appareil les reçoit (après fusion des déplacements). */
  readonly touches: string[] = []
  checkResult: DriverCheck = { ok: true, version: '1.0.0' }
  screen: UiElement[] = [{ type: 'Application', frame: { x: 0, y: 0, width: 402, height: 874 } }]
  /** Lecture de l'écran refusée (écran qui change, accessibilité qui démarre…). */
  describeError: Error | undefined = undefined
  /** Durée simulée d'une commande du doigt (ms) ; 0 : immédiate (mais toujours asynchrone). */
  touchDelayMs = 0
  /** L'appui suivant échoue. */
  failNextDown = false
  /** Taille du premier morceau d'une saisie (voir `failTypingAfterFirstChunk`). */
  typingChunk = 200
  /** La saisie s'arrête après son premier morceau (l'aide tombe et ne repart pas). */
  failTypingAfterFirstChunk?: string
  /** Chaque flux finit aussitôt ouvert, avec ce texte (erreur ordinaire). */
  endImmediately?: string
  /** Le toucher suivant échoue après envoi (erreur ordinaire, pas un échec de démarrage). */
  failNextTap?: string
  /**
   * Le prochain toucher ou flux échoue au démarrage du moteur pour l'appareil, avec ce problème
   * (fiche 344) : retenu par `problemFor` jusqu'à un toucher réussi ou l'oubli de l'appareil.
   */
  failNextStart?: DriverCheck
  /** Flux ouverts, avec de quoi leur faire envoyer des images. */
  readonly videos: Array<{ udid: string; sink: VideoSink; stopped: boolean }> = []
  disposed = 0
  /** Capture rapide du moteur, si donnée. */
  screenshot?: (udid: string) => Promise<Buffer>

  /** Enregistrements vidéo (fiche 342), notés ; `stop` en finit un (2,5 s, 4 Kio). */
  readonly recordings: Array<{
    udid: string
    options: RecordingOptions
    finish: (outcome: RecordingResult | Error) => void
    settled: boolean
  }> = []
  /** Le prochain démarrage d'enregistrement échoue avec ce texte. */
  failRecordStart?: string

  private readonly problems = new Map<string, DriverCheck>()
  private chain: Promise<void> = Promise.resolve()
  private contact: { udid: string; failed: boolean; last: Point } | undefined
  private nextMove: Point | undefined
  private moveQueued = false

  constructor(path?: string) {
    if (path) this.path = path
  }

  check(): Promise<DriverCheck> {
    this.calls.push('check')
    return Promise.resolve(this.checkResult)
  }

  problemText(check: DriverCheck): string | undefined {
    return check.ok ? undefined : `faux moteur : ${check.problem}`
  }

  problemForAgent(check: DriverCheck): string {
    return check.ok ? '' : `Fake driver: ${check.problem}`
  }

  problemFor(udid: string): DriverCheck | undefined {
    return this.problems.get(udid)
  }

  /** Démarrage du moteur pour l'appareil : raté une fois si `failNextStart` est donné. */
  private started(udid: string): string | undefined {
    const problem = this.failNextStart
    this.failNextStart = undefined
    if (!problem) {
      this.problems.delete(udid)
      return undefined
    }
    this.problems.set(udid, problem)
    return this.problemForAgent(problem)
  }

  describe(udid: string): Promise<UiElement[]> {
    this.calls.push(`describe ${udid}`)
    if (this.describeError) return Promise.reject(this.describeError)
    return Promise.resolve(this.screen)
  }

  tap(udid: string, point: Point, holdSeconds?: number): Promise<void> {
    this.calls.push(`tap ${at(point)}${holdSeconds ? ` hold ${holdSeconds}` : ''}`)
    const refused = this.started(udid)
    if (refused) return Promise.reject(new DriverStartError(refused))
    const failure = this.failNextTap
    this.failNextTap = undefined
    return failure ? Promise.reject(new Error(failure)) : Promise.resolve()
  }

  tapLabel(udid: string, label: string): Promise<void> {
    this.calls.push(`tapLabel ${label}`)
    return Promise.resolve()
  }

  swipe(udid: string, from: Point, to: Point, durationSeconds: number): Promise<void> {
    this.calls.push(`swipe ${at(from)} ${at(to)} ${durationSeconds}`)
    return Promise.resolve()
  }

  private step(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, this.touchDelayMs))
  }

  private enqueue(run: () => Promise<void>): Promise<void> {
    const next = this.chain.then(run, run)
    this.chain = next.catch(() => {})
    return next
  }

  touchDown(udid: string, point: Point): Promise<void> {
    this.calls.push(`down ${at(point)}`)
    const contact = { udid, failed: false, last: point }
    this.contact = contact
    this.nextMove = undefined
    return this.enqueue(async () => {
      await this.step()
      const refused = this.started(udid)
      if (refused) {
        contact.failed = true
        throw new DriverStartError(refused)
      }
      if (this.failNextDown) {
        this.failNextDown = false
        contact.failed = true
        throw new Error('Fake driver: touch down failed')
      }
      this.touches.push(`down ${at(point)}`)
    })
  }

  touchMove(udid: string, point: Point): void {
    this.calls.push(`move ${at(point)}`)
    const contact = this.contact
    if (!contact || contact.udid !== udid) return
    contact.last = point
    this.nextMove = point
    if (this.moveQueued) return
    this.moveQueued = true
    void this.enqueue(async () => {
      this.moveQueued = false
      const to = this.nextMove
      this.nextMove = undefined
      if (!to || contact.failed) return
      await this.step()
      this.touches.push(`move ${at(to)}`)
    })
  }

  touchUp(udid: string, point: Point): Promise<void> {
    this.calls.push(`up ${at(point)}`)
    const contact = this.contact
    if (!contact || contact.udid !== udid) return Promise.resolve()
    this.contact = undefined
    return this.enqueue(async () => {
      if (contact.failed) return
      await this.step()
      this.touches.push(`up ${at(point)}`)
    })
  }

  typeKeys(udid: string, text: string): Promise<void> {
    // Comme le moteur natif : par morceaux ; un échec après le premier est une erreur ordinaire.
    const first = text.slice(0, this.typingChunk)
    this.calls.push(`type ${first}`)
    if (this.failTypingAfterFirstChunk && text.length > first.length)
      return Promise.reject(new Error(`Typing stopped part way: ${this.failTypingAfterFirstChunk}`))
    if (text.length > first.length) this.calls.push(`type ${text.slice(first.length)}`)
    return Promise.resolve()
  }

  /** Frappes reçues, sous la forme du protocole de l'aide (`usage:modificateurs`). */
  readonly strokes: string[] = []

  typeStrokes(udid: string, strokes: readonly KeyStroke[]): Promise<void> {
    // Mêmes morceaux et même règle que `typeKeys`.
    const first = strokes.slice(0, this.typingChunk)
    this.calls.push(`strokes ${first.length}`)
    this.strokes.push(...first.map(strokeToken))
    if (this.failTypingAfterFirstChunk && strokes.length > first.length)
      return Promise.reject(new Error(`Typing stopped part way: ${this.failTypingAfterFirstChunk}`))
    if (strokes.length > first.length) {
      this.calls.push(`strokes ${strokes.length - first.length}`)
      this.strokes.push(...strokes.slice(first.length).map(strokeToken))
    }
    return Promise.resolve()
  }

  paste(): Promise<void> {
    this.calls.push('paste')
    return Promise.resolve()
  }

  button(udid: string, button: HardwareButton): Promise<void> {
    this.calls.push(`button ${button}`)
    return Promise.resolve()
  }

  video(udid: string, sink: VideoSink): VideoHandle {
    this.calls.push(`video ${udid}`)
    const entry = { udid, sink, stopped: false }
    this.videos.push(entry)
    const ending = this.started(udid) ?? this.endImmediately
    if (ending) queueMicrotask(() => !entry.stopped && sink.end(ending))
    return { stop: () => void (entry.stopped = true) }
  }

  /** Quart de tour : l'interface suit, l'écran (portrait de 402 × 874) passe couché. */
  rotate(udid: string, direction: 'left' | 'right'): Promise<RotationResult> {
    this.calls.push(`rotate ${direction}`)
    const orientation = direction === 'left' ? 'landscapeLeft' : 'landscapeRight'
    const rotation = direction === 'left' ? 90 : 270
    return Promise.resolve({
      orientation,
      changed: true,
      screen: { width: 874, height: 402, rotation, displays: 1 }
    })
  }

  /** Pas de charnière : refusé, comme le moteur natif sur un iPhone ordinaire. */
  posture(udid: string, posture: SimulatorPosture): Promise<PostureResult> {
    this.calls.push(`posture ${posture}`)
    return Promise.reject(new Error('This simulator has no hinge (not a foldable device).'))
  }

  record(udid: string, options: RecordingOptions): Promise<Recording> {
    this.calls.push(`record ${udid}`)
    if (this.failRecordStart) return Promise.reject(new Error(this.failRecordStart))
    if (this.recordings.some((r) => r.udid === udid && !r.settled))
      return Promise.reject(new Error('A recording is already in progress on this simulator.'))
    let finish: (outcome: RecordingResult | Error) => void = () => {}
    const done = new Promise<RecordingResult>((resolve, reject) => {
      finish = (outcome) => (outcome instanceof Error ? reject(outcome) : resolve(outcome))
    })
    const entry = {
      udid,
      options,
      finish: (_outcome: RecordingResult | Error) => {},
      settled: false
    }
    entry.finish = (outcome) => {
      if (entry.settled) return
      entry.settled = true
      finish(outcome)
    }
    this.recordings.push(entry)
    return Promise.resolve({
      done,
      stop: () => {
        this.calls.push(`recordStop ${udid}`)
        entry.finish(this.recorded(entry.options.path, 'stopped', 2500))
      }
    })
  }

  /** Résultat d'un enregistrement fini, de la forme que rend un moteur. */
  recorded(path: string, ending: RecordingResult['ending'], durationMs: number): RecordingResult {
    return { path, ending, durationMs, bytes: 4096, frames: 75, width: 1206, height: 2622 }
  }

  /** Le dernier enregistrement finit sans arrêt demandé (limite, coupure), ou se perd. */
  endRecording(outcome: RecordingResult | Error): void {
    this.recordings.at(-1)?.finish(outcome)
  }

  /** Le dernier flux ouvert envoie une image. */
  emitFrame(jpeg: Buffer): void {
    const video = this.videos.at(-1)
    if (video && !video.stopped) video.sink.frame(jpeg)
  }

  forget(udid: string): void {
    this.calls.push(`forget ${udid}`)
    this.problems.delete(udid)
    // Comme le moteur natif : l'enregistrement en cours est fini avant d'oublier l'appareil.
    for (const recording of this.recordings)
      if (recording.udid === udid)
        recording.finish(this.recorded(recording.options.path, 'stopped', 1800))
    const contact = this.contact
    if (contact?.udid === udid) void this.touchUp(udid, contact.last)
  }

  dispose(): void {
    this.disposed++
    for (const recording of this.recordings)
      recording.finish(this.recorded(recording.options.path, 'stopped', 1800))
    this.contact = undefined
    for (const video of this.videos) video.stopped = true
  }
}
