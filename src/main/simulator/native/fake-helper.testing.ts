/**
 * Fausse aide native du simulateur (fiche 337), pour les essais : un processus simulé qui parle le
 * protocole de `bobine-sim-helper` (hello, réponses par identifiant, images du flux) et note ce que
 * l'appareil reçoit du doigt, sans simulateur ni Xcode. Elle se règle pour rejouer les cas
 * difficiles : écran qui change ou non après un geste, aide muette, plantage, message illisible,
 * Xcode trop ancien.
 */
import type { ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import type { UiElement } from '../driver'
import type { SpawnHelper } from './helper-process'
import { HELPER_PROTOCOL } from './protocol'
import { writeFileSync } from 'node:fs'
import { fakeMp4 } from '../recording-file.testing'

type Request = Record<string, unknown> & { id: number; op: string }

interface FakeChild extends EventEmitter {
  pid: number
  stdin: Writable
  stdout: PassThrough
  stderr: PassThrough
  exitCode: number | null
}

export interface FakeHelperOptions {
  /** Premier message : `hello` (défaut), `fatal` avec ce code, rien (aide muette), ou une ligne illisible. */
  greeting?: { fatal: string } | 'silent' | 'garbage' | { protocol: number }
}

/**
 * Refus de lecture de la vraie aide (codes et messages d'`AccessibilityReadError`,
 * `native/sim-helper/Sources/HelperCore/AccessibilityTree.swift`), pour les essais.
 */
export const HELPER_REFUSALS = {
  starting: {
    code: 'accessibility-starting',
    message:
      "The simulator's accessibility returned no foreground application: it is probably still starting, which takes about 30 s after the first read on a newly booted simulator. Call ios_describe again in a few seconds; ios_screenshot and taps by x/y work meanwhile."
  },
  'screen-changed': {
    code: 'screen-changed',
    message:
      'The simulator screen changed while it was being read (another app came to the foreground or the screen was switching). Call ios_describe again.'
  },
  unavailable: {
    code: 'accessibility-unavailable',
    message:
      "The simulator's accessibility still returns no foreground application 121 s after the helper asked it to start: reading the screen natively is not available on this simulator."
  }
} as const

/** Orientations de l'appareil, dans l'ordre d'un quart de tour à gauche (fiche 343). */
const ORIENTATIONS = ['portrait', 'landscapeLeft', 'portraitUpsideDown', 'landscapeRight']

export class FakeHelper {
  /** Gestes du doigt reçus par l'appareil (`down x,y`, `move x,y`, `up x,y`), toutes aides confondues. */
  readonly touches: string[] = []
  /** Frappes reçues par `typeKeys` avec `keys` (fiche 338), une par entrée. */
  readonly keys: string[] = []
  /** Requêtes reçues, dans l'ordre. */
  readonly requests: Request[] = []
  /** Aides lancées (relances comprises) ; la dernière est la courante. */
  readonly children: FakeChild[] = []
  /** Arrêts de groupe demandés (pid). */
  readonly terminated: number[] = []
  /** Réglages de la prochaine aide lancée. */
  options: FakeHelperOptions = {}
  /**
   * Écran après un geste : `changed` (il change au bout de `afterMs`) ou `unchanged` (l'aide rend
   * la main au bout de son attente bornée, `settleMs` demandé ou 100 ms).
   */
  screen: { mode: 'changed'; afterMs: number } | { mode: 'unchanged' } = {
    mode: 'changed',
    afterMs: 20
  }
  /** Ce que rend `describe` (fiche 340) ; une valeur de toute forme, pour les réponses illisibles. */
  uiScreen: UiElement[] | unknown = [
    { type: 'Application', role: 'AXApplication', frame: { x: 0, y: 0, width: 402, height: 874 } }
  ]
  /** `describe` refusé par l'aide, avec ce code et ce message. */
  describeError: { code: string; message: string } | undefined = undefined
  /** `describe` : éléments laissés de côté annoncés par l'aide (arbre tronqué). */
  describeTruncated = 0
  /**
   * Durée d'une lecture. Comme la vraie aide (une file à part, une lecture à la fois), deux
   * lectures reçues ensemble répondent l'une après l'autre.
   */
  describeMs = 0
  private describeBusyUntil = 0
  /**
   * Lectures tenues (fiche 345) : elles ne répondent qu'à `releaseDescribes()`. Les essais font
   * finir une lecture après une rotation sans dépendre de la vitesse de la machine (avant : une
   * durée de 80 ms, que la charge pouvait faire passer avant ou après la rotation).
   */
  private heldDescribes: (() => void)[] | undefined
  /** Touchers brefs reçus (`tap x,y`), dans l'ordre. */
  readonly taps: string[] = []
  /** Opérations auxquelles l'aide ne répond jamais. */
  readonly silentOps = new Set<string>()
  private failDown = false
  private nextPid = 40_000
  /**
   * Enregistrement en cours (fiche 342) : le fichier est écrit comme par l'aide — à `recordStart`,
   * ce que `recordingFile` dit (ce qui restera si l'aide tombe) ; à `recordStop`, un MP4 fini.
   */
  recording: { path: string; startedAt: number } | undefined
  /** Fichier laissé pendant l'enregistrement : fragments entiers (lisible) ou rien de lisible. */
  recordingFile: 'fragments' | 'nothing' = 'fragments'
  /** `recordStart` refusé par l'aide, avec ce code. */
  recordStartError: { code: string; message: string } | undefined

  /** Appareil simulé (fiche 343) : un iPhone (un écran) ou un iPhone Duo (deux écrans). */
  device: 'iphone' | 'duo' = 'iphone'
  /** L'app au premier plan suit la rotation de l'appareil (sinon : l'interface reste droite). */
  appRotates = true
  /** Orientation de l'appareil : index dans `ORIENTATIONS` (gauche : +1). */
  private orientation = 0
  /** Rotation de l'interface montrée. */
  private rotation = 0
  /** Écran allumé du Duo. */
  lit: 'outer' | 'inner' = 'outer'
  /**
   * Rotations et postures tenues (fiche 345) : elles ne finissent qu'à `releaseTurns()`. Les essais
   * font se croiser les demandes sans dépendre de la vitesse de la machine (avant : une durée de
   * 60 ms, que la charge pouvait faire passer avant la seconde demande).
   */
  private heldTurns: (() => void)[] | undefined
  /** Rotation ou posture en cours (refus `turning`, comme la vraie aide). */
  private turning = false
  /** Doigt posé (entre `touchDown` et `touchUp`) : rotation et posture refusées (`touching`). */
  private fingerDown = false

  /** Écran montré, comme l'aide le décrit (fiche 343). */
  view(): Record<string, unknown> {
    const swap = this.rotation % 180 !== 0
    const [width, height] =
      this.device === 'iphone' ? [402, 874] : this.lit === 'outer' ? [466, 678] : [669, 951]
    return {
      width: swap ? height : width,
      height: swap ? width : height,
      rotation: this.rotation,
      display: this.device === 'duo' && this.lit === 'inner' ? 'LCD-1' : 'LCD',
      displayIndex: this.device === 'duo' && this.lit === 'outer' ? 1 : 0,
      ...(this.device === 'duo' ? { primary: this.lit === 'outer' } : {})
    }
  }

  /** L'écran change de lui-même (app qui tourne, charnière bougée ailleurs) : message `screen`. */
  changeScreen(change: { rotation?: number; lit?: 'outer' | 'inner' }): void {
    if (change.rotation !== undefined) this.rotation = change.rotation
    if (change.lit) this.lit = change.lit
    const child = this.current
    if (child) this.write(child, { type: 'screen', ...this.view() })
  }

  /** L'aide finit d'elle-même l'enregistrement en cours (limite, encodeur en échec). */
  endRecording(reason: 'limit' | 'error', durationMs = 60_000): void {
    const child = this.current
    const recording = this.recording
    if (!child || !recording) return
    this.recording = undefined
    writeFileSync(recording.path, fakeMp4({ finishedMs: durationMs }))
    this.write(child, {
      type: 'recordEnded',
      ...this.recorded(recording.path, reason, durationMs),
      ...(reason === 'error'
        ? { failure: 'fake encoder failure', message: 'The video encoder failed: fake' }
        : {})
    })
  }

  /** Comme la vraie aide sur SIGTERM ou stdin fermé : l'enregistrement est fini avant de sortir. */
  private finishBeforeExit(): void {
    const recording = this.recording
    if (!recording) return
    this.recording = undefined
    writeFileSync(recording.path, fakeMp4({ finishedMs: 1800 }))
  }

  private recorded(path: string, reason: string, durationMs: number) {
    return { path, reason, durationMs, frames: 300, bytes: 4096, width: 1206, height: 2622 }
  }

  failNextDown(): void {
    this.failDown = true
  }

  get current(): FakeChild | undefined {
    return this.children.at(-1)
  }

  readonly spawn: SpawnHelper = (udid) => {
    const child = this.makeChild()
    this.children.push(child)
    const greeting = this.options.greeting
    setImmediate(() => {
      if (greeting === 'silent') return
      if (greeting === 'garbage') return this.write(child, 'not json')
      if (greeting && 'fatal' in greeting) {
        this.write(child, {
          type: 'fatal',
          code: greeting.fatal,
          message: `fake ${greeting.fatal}`
        })
        return this.exit(child, 69)
      }
      this.write(child, {
        type: 'hello',
        protocol: greeting && 'protocol' in greeting ? greeting.protocol : HELPER_PROTOCOL,
        helper: '0.2.0',
        coreSimulator: '1174.21',
        hid: 'dtuhid',
        frames: true,
        screen: { ...this.view(), scale: 3, displays: this.device === 'duo' ? 2 : 1 }
      })
    })
    return { child: child as unknown as ChildProcess, command: ['fake-sim-helper', '--udid', udid] }
  }

  /** Arrêt du groupe (remplace `terminateGroup`) : l'aide sort sur SIGTERM. */
  readonly terminate = (pid: number): void => {
    this.terminated.push(pid)
    this.finishBeforeExit()
    const child = this.children.find((c) => c.pid === pid)
    if (child) setImmediate(() => this.exit(child, null, 'SIGTERM'))
  }

  /** L'aide courante tombe d'elle-même. */
  crash(message = 'boom'): void {
    const child = this.current
    if (!child) return
    child.stderr.write(`[sim-helper] ${message}\n`)
    setImmediate(() => this.exit(child, 1))
  }

  /** L'aide courante envoie une image sur le flux `stream`. */
  frame(stream: number, jpeg: Buffer): void {
    const child = this.current
    if (child) this.write(child, { type: 'frame', stream, seq: 1, jpeg: jpeg.toString('base64') })
  }

  private makeChild(): FakeChild {
    const child = new EventEmitter() as FakeChild
    child.pid = this.nextPid++
    child.exitCode = null
    child.stdout = new PassThrough()
    child.stderr = new PassThrough()
    let buffer = ''
    child.stdin = new Writable({
      write: (chunk: Buffer, _encoding, done) => {
        buffer += chunk.toString('utf8')
        let newline = buffer.indexOf('\n')
        while (newline >= 0) {
          const line = buffer.slice(0, newline)
          buffer = buffer.slice(newline + 1)
          this.handle(child, JSON.parse(line) as Request)
          newline = buffer.indexOf('\n')
        }
        done()
      },
      final: (done) => {
        this.finishBeforeExit()
        setImmediate(() => this.exit(child, 0))
        done()
      }
    })
    return child
  }

  private write(child: FakeChild, message: unknown): void {
    if (child.exitCode !== null) return
    child.stdout.write(`${typeof message === 'string' ? message : JSON.stringify(message)}\n`)
  }

  private exit(child: FakeChild, code: number | null, signal: string | null = null): void {
    if (child.exitCode !== null) return
    child.exitCode = code ?? 128
    child.stdout.end()
    child.stderr.end()
    child.emit('exit', code, signal)
  }

  private reply(
    child: FakeChild,
    id: number,
    result: Record<string, unknown> = {},
    delayMs = 0
  ): void {
    // Sans délai : `setImmediate`, que les essais à minuteurs simulés ne figent pas.
    const send = () => this.write(child, { id, ok: true, ...result })
    if (delayMs > 0) setTimeout(send, delayMs)
    else setImmediate(send)
  }

  private settle(child: FakeChild, request: Request): void {
    const bound = typeof request['settleMs'] === 'number' ? request['settleMs'] : 100
    if (this.screen.mode === 'changed') {
      const waited = Math.min(this.screen.afterMs, bound)
      this.reply(
        child,
        request.id,
        { settled: this.screen.afterMs <= bound, settleMs: waited },
        waited
      )
    } else {
      this.reply(child, request.id, { settled: false, settleMs: bound }, bound)
    }
  }

  private refuse(child: FakeChild, id: number, code: string, message: string): void {
    this.write(child, { id, ok: false, error: { code, message } })
  }

  /** `rotate` (fiche 343) : refusé pendant un enregistrement, comme la vraie aide. */
  /** Refus de la vraie aide avant une rotation ou une posture ; `true` si refusée. */
  private turnRefused(child: FakeChild, request: Request): boolean {
    const code = this.turning
      ? 'turning'
      : this.recording
        ? 'recording'
        : this.fingerDown
          ? 'touching'
          : undefined
    if (code) this.refuse(child, request.id, code, `fake: ${request.op} refused (${code})`)
    return code !== undefined
  }

  /** Réponse d'une rotation ou d'une posture, tout de suite ou tenue (l'écran change à la fin). */
  private turnDone(child: FakeChild, finish: () => void): void {
    this.turning = true
    const done = () => {
      this.turning = false
      finish()
    }
    if (this.heldTurns) this.heldTurns.push(done)
    else done()
  }

  /** Les lectures qui suivent restent en cours jusqu'à `releaseDescribes()`. */
  holdDescribes(): void {
    this.heldDescribes ??= []
  }

  /** Répond aux lectures tenues, avec l'écran d'alors ; les suivantes répondent tout de suite. */
  releaseDescribes(): void {
    const held = this.heldDescribes ?? []
    this.heldDescribes = undefined
    for (const answer of held) answer()
  }

  /** Les rotations et postures qui suivent restent en cours jusqu'à `releaseTurns()`. */
  holdTurns(): void {
    this.heldTurns ??= []
  }

  /** Finit les rotations et postures tenues ; les suivantes finissent tout de suite. */
  releaseTurns(): void {
    const held = this.heldTurns ?? []
    this.heldTurns = undefined
    for (const done of held) done()
  }

  private rotate(child: FakeChild, request: Request): void {
    if (this.turnRefused(child, request)) return
    this.turnDone(child, () => this.rotated(child, request))
  }

  private rotated(child: FakeChild, request: Request): void {
    const step = request['direction'] === 'left' ? 1 : 3
    this.orientation = (this.orientation + step) % 4
    const changed = this.appRotates
    // Contrat relevé à l'essai réel (2026-12-09) : à gauche → landscapeLeft, interface à 270°.
    if (changed) this.changeScreen({ rotation: (this.rotation + 360 - step * 90) % 360 })
    this.reply(child, request.id, {
      orientation: ORIENTATIONS[this.orientation],
      changed,
      settled: true,
      settleMs: 0,
      screen: this.view()
    })
  }

  /** `posture` (fiche 343) : refusé sans charnière ; fermé → extérieur, ouvert → intérieur. */
  private posture(child: FakeChild, request: Request): void {
    if (this.device !== 'duo')
      return this.refuse(child, request.id, 'no-hinge', 'fake: this device has no hinge')
    if (this.turnRefused(child, request)) return
    this.turnDone(child, () => this.postured(child, request))
  }

  private postured(child: FakeChild, request: Request): void {
    const posture = String(request['posture'])
    const wanted = posture === 'closed' ? 'outer' : posture === 'open' ? 'inner' : this.lit
    const changed = wanted !== this.lit
    if (changed) this.changeScreen({ lit: wanted, rotation: 0 })
    this.reply(child, request.id, {
      posture,
      changed,
      waited: changed,
      lit: wanted === 'outer' ? 'LCD' : 'LCD-1',
      screen: this.view()
    })
  }

  private handle(child: FakeChild, request: Request): void {
    this.requests.push(request)
    if (this.silentOps.has(request.op)) return
    const at = `${Math.round(Number(request['x']))},${Math.round(Number(request['y']))}`
    switch (request.op) {
      case 'touchDown':
        if (this.failDown) {
          this.failDown = false
          this.write(child, {
            id: request.id,
            ok: false,
            error: { code: 'hid-unavailable', message: 'fake: touch refused' }
          })
          return
        }
        this.touches.push(`down ${at}`)
        this.fingerDown = true
        return this.reply(child, request.id)
      case 'touchMove':
        this.touches.push(`move ${at}`)
        return this.reply(child, request.id)
      case 'touchUp':
        this.touches.push(`up ${at}`)
        this.fingerDown = false
        return this.reply(child, request.id)
      case 'typeKeys':
        if (typeof request['keys'] === 'string') this.keys.push(...request['keys'].split(' '))
        return this.settle(child, request)
      case 'describe': {
        if (this.describeError) {
          this.write(child, { id: request.id, ok: false, error: this.describeError })
          return
        }
        if (this.heldDescribes) {
          this.heldDescribes.push(() =>
            this.reply(child, request.id, {
              elements: this.uiScreen,
              truncated: this.describeTruncated
            })
          )
          return
        }
        const start = Math.max(Date.now(), this.describeBusyUntil)
        this.describeBusyUntil = start + this.describeMs
        return this.reply(
          child,
          request.id,
          { elements: this.uiScreen, truncated: this.describeTruncated },
          this.describeBusyUntil - Date.now()
        )
      }
      case 'tap':
        this.taps.push(`tap ${at}`)
        return this.settle(child, request)
      case 'swipe':
      case 'paste':
      case 'button':
        return this.settle(child, request)
      case 'screenshot':
        return this.reply(child, request.id, {
          format: 'jpeg',
          data: Buffer.from('JPEG').toString('base64')
        })
      case 'recordStart': {
        // Refus : comme la vraie aide, rien n'est laissé (un fichier qu'elle a créé est retiré par
        // elle ; un fichier déjà là n'est pas le sien et reste).
        if (this.recordStartError) {
          this.write(child, { id: request.id, ok: false, error: this.recordStartError })
          return
        }
        if (this.recording) {
          this.write(child, {
            id: request.id,
            ok: false,
            error: { code: 'recording-busy', message: 'A recording is already in progress' }
          })
          return
        }
        const path = String(request['path'])
        this.recording = { path, startedAt: Date.now() }
        writeFileSync(
          path,
          fakeMp4(this.recordingFile === 'fragments' ? { fragments: 2 } : 'no-header')
        )
        return this.reply(child, request.id, {
          width: 1206,
          height: 2622,
          maxSeconds: request['maxSeconds']
        })
      }
      case 'recordStop': {
        const recording = this.recording
        if (!recording) {
          this.write(child, {
            id: request.id,
            ok: false,
            error: { code: 'not-recording', message: 'No recording in progress on this simulator' }
          })
          return
        }
        this.recording = undefined
        writeFileSync(recording.path, fakeMp4({ finishedMs: 2500 }))
        return this.reply(child, request.id, this.recorded(recording.path, 'stopped', 2500))
      }
      case 'rotate':
        return this.rotate(child, request)
      case 'posture':
        return this.posture(child, request)
      case 'unknown':
        this.write(child, {
          id: request.id,
          ok: false,
          error: { code: 'unsupported', message: 'unsupported op unknown' }
        })
        return
      default:
        return this.reply(child, request.id)
    }
  }
}
