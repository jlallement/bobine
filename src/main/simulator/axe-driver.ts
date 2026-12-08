/**
 * Moteur AXe du simulateur iOS (fiche 336) : AXe 2.0.4 (MIT, livré avec l'app, ADR-0009) derrière
 * le contrat `SimulatorDriver`. Une commande `axe` par geste ; le flux vidéo est un `axe
 * stream-video` gardé ouvert (fiches 009, 044).
 */
import { spawn } from 'node:child_process'
import { t } from 'i18next'
import { messageOf } from '@shared/errors'
import { Axe, axeProblemForAgent, axeProblemText, checkAxe } from './axe'
import {
  AxeLiveTouch,
  axeJsonCommand,
  HidBrokers,
  type AxeCommand,
  type BrokerDeps
} from './axe-live'
import { log } from '../log'
import { FixedFrames, looksLikeOpaqueBgra, streamGeometry } from './bgra-frames'
import type {
  DriverCheck,
  HardwareButton,
  KeyStroke,
  Point,
  SimulatorDriver,
  UiElement,
  VideoHandle,
  VideoOptions,
  VideoSink
} from './driver'
import { MjpegParser } from './mjpeg'
import type { Run } from './run'
import { trackChild } from '../process-registry'

/** Images par seconde demandées à AXe (son maximum ; tenu en BGRA, ≈ 10–18 en MJPEG). */
const STREAM_FPS = 30
/** Échelle du flux MJPEG (fiche 009). Le flux BGRA a la sienne (`streamGeometry`, fiche 044). */
export const MJPEG_SCALE = 0.5
/** Sans image BGRA dans ce délai, le flux repasse en MJPEG (AXe sans ce format, appareil muet). */
const BGRA_FIRST_FRAME_MS = 4000

type StreamFormat = 'bgra' | 'mjpeg'

export class AxeDriver implements SimulatorDriver {
  readonly id = 'axe' as const
  readonly path?: string
  readonly liveTouch: boolean
  private readonly run: Run
  private readonly commands: Axe | undefined
  private readonly live: AxeLiveTouch | undefined
  private readonly brokers: HidBrokers | undefined
  /** Arrêts du moteur (bascule, sortie) : une commande finie après un arrêt arrête son broker. */
  private generation = 0

  /**
   * `binary` absent : AXe n'est pas installé, `check` le dit et rien d'autre ne sert. `live` :
   * remplace la commande JSON et le registre des `hid-broker` (essais).
   */
  constructor(
    run: Run,
    binary: string | undefined,
    live?: { command?: AxeCommand; brokers?: BrokerDeps }
  ) {
    this.run = run
    if (binary) this.path = binary
    this.commands = binary ? new Axe(run, binary) : undefined
    this.liveTouch = !!binary
    if (binary) {
      const brokers = new HidBrokers(binary, live?.brokers)
      this.brokers = brokers
      this.live = new AxeLiveTouch(live?.command ?? axeJsonCommand(run, binary), {
        onContact: (udid) => void brokers.seen(udid),
        onTiming: (phase, ms) => log.debug(`Simulateur, doigt en direct : ${phase} ${ms} ms`)
      })
    }
  }

  check(): Promise<DriverCheck> {
    return checkAxe(this.run, this.path)
  }

  /** Les commandes d'AXe ; le gestionnaire n'appelle rien d'autre que `check` sans AXe. */
  private get axe(): Axe {
    if (!this.commands) throw new Error(axeProblemForAgent({ ok: false, problem: 'missing' }))
    return this.commands
  }

  problemText(check: DriverCheck, installHint?: string): string | undefined {
    return axeProblemText(check, installHint)
  }

  problemForAgent(check: DriverCheck): string {
    return axeProblemForAgent(check)
  }

  /**
   * Une commande AXe qui touche l'appareil (appui, balayage, frappe, bouton) lance elle aussi un
   * `hid-broker` détaché : il est cherché et noté comme après le doigt en direct, pour être arrêté
   * avec le moteur (fiche 337 : resté en vie ~25 s après une bascule ou la sortie de l'app) ; en
   * échec, il est arrêté aussitôt.
   */
  private async hid(udid: string, act: Promise<void>): Promise<void> {
    const generation = this.generation
    try {
      await act
    } catch (error) {
      // Commande en échec : le broker qu'elle a pu lancer est cherché et arrêté (AXe en relance un
      // à la commande suivante).
      const brokers = this.brokers
      if (brokers) void brokers.seen(udid).then(() => brokers.stop(udid))
      throw error
    }
    const brokers = this.brokers
    if (!brokers) return
    const seen = brokers.seen(udid)
    // Moteur arrêté pendant la commande (bascule de moteur) : son broker s'arrête aussitôt noté.
    if (generation !== this.generation) void seen.then(() => brokers.stop(udid))
  }

  async describe(udid: string): Promise<UiElement[]> {
    return this.axe.describe(udid)
  }

  async tap(udid: string, point: Point, holdSeconds?: number): Promise<void> {
    return this.hid(udid, this.axe.tap(udid, point, holdSeconds))
  }

  async tapLabel(udid: string, label: string): Promise<void> {
    return this.hid(udid, this.axe.tapLabel(udid, label))
  }

  async swipe(udid: string, from: Point, to: Point, durationSeconds: number): Promise<void> {
    return this.hid(udid, this.axe.swipe(udid, from, to, durationSeconds))
  }

  touchDown(udid: string, point: Point): Promise<void> {
    if (!this.live)
      return Promise.reject(new Error(axeProblemForAgent({ ok: false, problem: 'missing' })))
    return this.live.down(udid, point)
  }

  touchMove(udid: string, point: Point): void {
    this.live?.move(udid, point)
  }

  touchUp(udid: string, point: Point): Promise<void> {
    return this.live ? this.live.up(udid, point) : Promise.resolve()
  }

  prepareTouch(udid: string): void {
    this.live?.prepare(udid)
  }

  async typeKeys(udid: string, text: string): Promise<void> {
    return this.hid(udid, this.axe.type(udid, text))
  }

  async typeStrokes(udid: string, strokes: readonly KeyStroke[]): Promise<void> {
    if (strokes.length === 0) return
    return this.hid(udid, this.axe.keyStrokes(udid, strokes))
  }

  async paste(udid: string): Promise<void> {
    return this.hid(udid, this.axe.paste(udid))
  }

  async button(udid: string, button: HardwareButton): Promise<void> {
    return this.hid(udid, this.axe.button(udid, button))
  }

  /**
   * D'abord en BGRA (fiche 044 : image de l'appareil lue par AXe, 30 images/s, ≈ 3 Mo par image
   * dans un tube local, encodée ici en JPEG) quand la taille en pixels de l'écran est connue ;
   * sinon, ou si ce flux tombe avant sa première image, ou si cette image n'a pas la forme
   * attendue, en MJPEG (fiche 009 : captures enchaînées par AXe, ≈ 10–18 images/s).
   */
  video(udid: string, options: VideoOptions, sink: VideoSink): VideoHandle | null {
    const binary = this.path
    if (!binary) return null
    const encode = options.encodeBgra
    const geometry = encode && options.pixels ? streamGeometry(options.pixels) : null
    let current: ReturnType<typeof spawn> | undefined
    let stopped = false
    let ended = false

    const start = (format: StreamFormat) => {
      const args = ['stream-video', '--udid', udid, '--format', format, '--fps', String(STREAM_FPS)]
      if (format === 'bgra' && geometry) args.push('--scale', String(geometry.scale))
      else args.push('--scale', String(MJPEG_SCALE), '--quality', '60')
      // Son propre groupe, noté au registre (fiche 195) : repris au lancement suivant après un plantage.
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
      trackChild(child, [binary, ...args])
      current = child
      let stderr = ''
      let frames = 0
      const fail = (error: unknown) => {
        stderr += messageOf(error)
        child.kill()
      }
      const deliver = (jpeg: Buffer) => {
        if (!stopped && current === child) sink.frame(jpeg)
      }
      if (format === 'bgra' && geometry && encode) {
        const splitter = new FixedFrames(geometry.frameSize)
        child.stdout?.on('data', (chunk: Buffer) => {
          // Seule la plus récente des images arrivées compte : les autres sont déjà en retard.
          const latest = splitter.push(chunk).at(-1)
          if (!latest) return
          if (frames === 0 && !looksLikeOpaqueBgra(latest)) {
            fail(new Error('image BGRA inattendue (largeur ou lignes), MJPEG à la place'))
            return
          }
          try {
            const jpeg = encode(latest, geometry.width, geometry.height)
            frames++
            deliver(jpeg)
          } catch (error) {
            fail(error)
          }
        })
      } else {
        const parser = new MjpegParser()
        child.stdout?.on('data', (chunk: Buffer) => {
          try {
            for (const jpeg of parser.push(chunk)) {
              frames++
              deliver(jpeg)
            }
          } catch (error) {
            fail(error)
          }
        })
      }
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString('utf8')).slice(-2000)
      })
      const silent =
        format === 'bgra'
          ? setTimeout(() => {
              if (frames === 0 && current === child) child.kill()
            }, BGRA_FIRST_FRAME_MS)
          : undefined
      const end = (reason: string) => {
        clearTimeout(silent)
        if (stopped || ended || current !== child) return
        // Flux BGRA tombé avant la première image (AXe sans ce format, image inattendue…) :
        // les captures enchaînées d'AXe, comme avant.
        if (format === 'bgra' && frames === 0) {
          start('mjpeg')
          return
        }
        ended = true
        sink.end(reason)
      }
      child.on('error', (error) => end(error.message))
      child.on('exit', (code) =>
        end(
          stderr.trim().split('\n').at(-1) || t('simulator.streamStopped', { code: String(code) })
        )
      )
    }
    start(geometry ? 'bgra' : 'mjpeg')
    return {
      stop: () => {
        if (stopped) return
        stopped = true
        if (current && current.exitCode === null) current.kill('SIGINT')
      }
    }
  }

  /**
   * Appareil arrêté, redémarré ou en échec : écran actif et doigt oubliés. Son `hid-broker` reste
   * (il s'arrête seul à l'inactivité ; le relancer coûte ≈ 2 s au prochain appui).
   */
  forget(udid: string): void {
    this.live?.forget(udid)
  }

  /** Autre moteur choisi, ou sortie de l'app : doigt relevé, `hid-broker` arrêtés par groupe. */
  dispose(): void {
    this.generation++
    this.live?.dispose()
    void this.brokers?.stop()
  }
}
