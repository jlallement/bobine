/**
 * Une aide native en marche pour un appareil (fiche 337, ADR-0087) : lancement dans son propre
 * groupe (noté au registre des processus, fiche 138), attente de `hello`, requêtes par identifiant
 * bornées dans le temps, images du flux, fin. Une aide qui ne répond plus est arrêtée (groupe
 * entier, SIGTERM puis SIGKILL), jamais laissée à moitié vivante.
 */
import type { ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { terminateGroup } from '../../process-group'
import { trackChild } from '../../process-registry'
import {
  HELPER_PROTOCOL,
  parseHelperLine,
  screenViewOf,
  type HelperArgs,
  type HelperFrame,
  type HelperHello,
  type HelperOp,
  type HelperRecordEnded,
  type HelperReplyOk,
  type HelperScreenView
} from './protocol'

/** Délai laissé à l'aide pour dire `hello` (ouverture de CoreSimulator, du service tactile…). */
export const HELLO_TIMEOUT_MS = 10_000
/** Requêtes en attente au plus : au-delà, la suivante est refusée (l'aide est en retard). */
export const MAX_IN_FLIGHT = 32
/** Délais d'affilée au bout desquels l'aide est tenue pour bloquée et arrêtée. */
const TIMEOUTS_BEFORE_KILL = 2
/**
 * Requête `stalls: false` expirée : sa réponse tardive est encore attendue ce temps-là (la requête
 * suivante du même genre l'attend, `lateReplies`), puis abandonnée.
 */
export const LATE_REPLY_MS = 5000

/**
 * Pourquoi l'aide ne sert pas : `fatal` (elle l'a dit : `needs-xcode-27`, `not-booted`…),
 * `timeout`, `exited`, `protocol` (message illisible ou version inconnue), `busy`, `failed` (la
 * requête a échoué dans l'aide : `bad-request`, `hid-unavailable`…), `spawn`.
 */
export class HelperError extends Error {
  readonly kind: 'fatal' | 'timeout' | 'exited' | 'protocol' | 'busy' | 'failed' | 'spawn'
  readonly code: string | undefined

  constructor(kind: HelperError['kind'], message: string, code?: string) {
    super(message)
    this.name = 'HelperError'
    this.kind = kind
    this.code = code
  }
}

/** Lance l'aide pour `udid` : le processus, et la commande notée au registre. */
export type SpawnHelper = (udid: string) => { child: ChildProcess; command: string[] }

export interface HelperProcessOptions {
  udid: string
  spawn: SpawnHelper
  helloTimeoutMs?: number
  /** Image du flux reçue. */
  onFrame?: (frame: HelperFrame) => void
  /** Enregistrement arrêté par l'aide d'elle-même (limite, encodeur), fiche 342. */
  onRecordEnded?: (ended: HelperRecordEnded) => void
  /** L'écran montré a changé (rotation, écran allumé du Duo), fiche 343. */
  onScreen?: (screen: HelperScreenView) => void
  /** L'aide est sortie (d'elle-même, tuée, ou arrêtée par `stop`) ; `reason` en anglais. */
  onExit?: (reason: string, expected: boolean) => void
  /** Arrêt du groupe (remplacé dans les essais). */
  terminate?: (pid: number) => void
}

interface Pending {
  resolve: (reply: HelperReplyOk) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

export class HelperProcess {
  readonly udid: string
  private readonly options: HelperProcessOptions
  private child: ChildProcess | undefined
  private started: Promise<HelperHello> | undefined
  private hello: HelperHello | undefined
  /** Écran montré, relu à chaque message `screen` (fiche 343). */
  private view: HelperScreenView | undefined
  private readonly pending = new Map<number, Pending>()
  /** Réponses tardives encore attendues (requêtes `stalls: false` expirées). */
  private readonly late = new Set<Promise<void>>()
  private nextId = 1
  private timeoutsInARow = 0
  private lastStderr = ''
  private exited = false
  /** Arrêt voulu (`stop`) : la sortie n'est pas une panne. */
  private stopping = false
  /** Arrêt du groupe demandé (voulu ou pour panne) : plus rien n'est envoyé. */
  private terminating = false

  constructor(options: HelperProcessOptions) {
    this.udid = options.udid
    this.options = options
  }

  /** Lance l'aide (une fois) et attend `hello`. */
  start(): Promise<HelperHello> {
    this.started ??= this.launch()
    return this.started
  }

  /** Écran montré : celui de `hello`, mis à jour par les messages `screen` (fiche 343). */
  get screen(): HelperHello['screen'] | undefined {
    const hello = this.hello?.screen
    if (!hello) return undefined
    return this.view ? { ...this.view, scale: hello.scale, ...displaysOf(hello) } : hello
  }

  /** L'aide est-elle sortie (ou en train d'être arrêtée) ? */
  get gone(): boolean {
    return this.exited || this.terminating
  }

  private launch(): Promise<HelperHello> {
    return new Promise<HelperHello>((resolve, reject) => {
      // Arrêtée avant d'être lancée (appareil oublié) : rien ne part.
      if (this.exited || this.stopping) {
        reject(new HelperError('spawn', 'The simulator helper was stopped before it started'))
        return
      }
      let child: ChildProcess
      let command: string[]
      try {
        ;({ child, command } = this.options.spawn(this.udid))
      } catch (error) {
        this.exited = true
        reject(new HelperError('spawn', `The simulator helper could not start: ${String(error)}`))
        return
      }
      this.child = child
      trackChild(child, command)
      let greeted = false
      const helloTimer = setTimeout(() => {
        if (greeted) return
        greeted = true
        reject(
          new HelperError(
            'timeout',
            `The simulator helper did not start within ${(this.options.helloTimeoutMs ?? HELLO_TIMEOUT_MS) / 1000} s${this.stderrTail()}`
          )
        )
        this.kill()
      }, this.options.helloTimeoutMs ?? HELLO_TIMEOUT_MS)

      const greet = (error: HelperError | undefined, hello?: HelperHello) => {
        if (greeted) return
        greeted = true
        clearTimeout(helloTimer)
        if (error) {
          reject(error)
          this.kill()
        } else if (hello) {
          this.hello = hello
          resolve(hello)
        }
      }

      child.stderr?.on('data', (chunk: Buffer) => {
        const lines = chunk.toString('utf8').trim().split('\n')
        const last = lines.at(-1)?.trim()
        if (last) this.lastStderr = last.slice(0, 500)
      })
      if (child.stdout) {
        createInterface({ input: child.stdout }).on('line', (line) => {
          if (!line.trim()) return
          const message = parseHelperLine(line)
          if (!message) {
            const error = new HelperError(
              'protocol',
              'The simulator helper sent an unreadable message'
            )
            greet(error)
            this.failAll(error)
            this.kill()
            return
          }
          if ('type' in message) {
            if (message.type === 'hello') {
              if (message.protocol !== HELPER_PROTOCOL)
                greet(
                  new HelperError(
                    'protocol',
                    `The simulator helper speaks protocol ${message.protocol}, Bobine expects ${HELPER_PROTOCOL}`
                  )
                )
              else greet(undefined, message)
            } else if (message.type === 'fatal') {
              greet(new HelperError('fatal', message.message, message.code))
            } else if (message.type === 'frame') {
              this.options.onFrame?.(message)
            } else if (message.type === 'recordEnded') {
              this.options.onRecordEnded?.(message)
            } else if (message.type === 'screen') {
              const view = screenViewOf(message)
              if (view && this.hello) {
                this.view = view
                this.options.onScreen?.(view)
              }
            }
            return
          }
          this.settle(message.id, message)
        })
      }
      child.stdin?.on('error', () => {}) // Tube fermé par une aide sortie : la sortie le dira.
      child.on('error', (error) => {
        greet(new HelperError('spawn', `The simulator helper could not start: ${error.message}`))
        this.onGone(`The simulator helper could not start: ${error.message}`)
      })
      child.on('exit', (code, signal) => {
        const reason = `The simulator helper exited (${signal ?? `code ${String(code)}`})${this.stderrTail()}`
        greet(new HelperError('exited', reason))
        this.onGone(reason)
      })
    })
  }

  private stderrTail(): string {
    return this.lastStderr ? `: ${this.lastStderr}` : ''
  }

  private onGone(reason: string): void {
    if (this.exited) return
    this.exited = true
    const expected = this.stopping
    this.failAll(new HelperError('exited', reason))
    this.options.onExit?.(reason, expected)
  }

  private settle(
    id: number | null,
    reply: HelperReplyOk | { ok: false; error: { code: string; message: string } }
  ): void {
    if (id === null) return // Ligne illisible pour l'aide : ce n'est pas l'une de nos requêtes.
    const entry = this.pending.get(id)
    if (!entry) return // Arrivée après son délai : déjà rejetée.
    this.pending.delete(id)
    clearTimeout(entry.timer)
    this.timeoutsInARow = 0
    if (reply.ok) entry.resolve(reply)
    else entry.reject(new HelperError('failed', reply.error.message, reply.error.code))
  }

  private failAll(error: Error): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer)
      this.pending.delete(id)
      entry.reject(error)
    }
  }

  /**
   * Requête à l'aide, rejetée au bout de `timeoutMs` sans réponse (délai compté dès l'envoi).
   * `stalls: false` (lecture de l'écran, fiche 340) : son délai dépassé ne compte pas pour tenir
   * l'aide pour bloquée — l'accessibilité de l'appareil peut être lente sans que l'aide le soit.
   */
  async request(
    op: HelperOp,
    args: HelperArgs,
    timeoutMs: number,
    { stalls = true }: { stalls?: boolean } = {}
  ): Promise<HelperReplyOk> {
    await this.start()
    const child = this.child
    if (this.gone || !child?.stdin)
      throw new HelperError('exited', 'The simulator helper is not running')
    if (this.pending.size >= MAX_IN_FLIGHT)
      throw new HelperError('busy', 'The simulator helper is not keeping up; try again')
    const id = this.nextId++
    return new Promise<HelperReplyOk>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return
        reject(new HelperError('timeout', `The simulator helper did not answer ${op} in time`))
        if (!stalls) return this.awaitLate(id)
        this.pending.delete(id)
        this.timeoutsInARow++
        if (this.timeoutsInARow >= TIMEOUTS_BEFORE_KILL) {
          this.failAll(new HelperError('timeout', 'The simulator helper stopped answering'))
          this.kill()
        }
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      child.stdin?.write(`${JSON.stringify({ id, op, ...args })}\n`)
    })
  }

  /**
   * Résolue quand les réponses tardives attendues sont arrivées, ou abandonnées (aide sortie, ou
   * `LATE_REPLY_MS` passé) : une lecture n'est envoyée qu'après la réponse tardive de la
   * précédente, pour que son délai ne coure pas pendant que l'aide finit l'autre (revue 340).
   */
  async lateReplies(): Promise<void> {
    await Promise.all([...this.late])
  }

  /** La requête `id` a expiré : sa réponse est encore attendue un temps, sans la rendre à personne. */
  private awaitLate(id: number): void {
    let done = () => {}
    const settled = new Promise<void>((resolve) => (done = resolve))
    const finish = () => {
      clearTimeout(timer)
      this.pending.delete(id)
      this.late.delete(settled)
      done()
    }
    const timer = setTimeout(finish, LATE_REPLY_MS)
    this.pending.set(id, { resolve: finish, reject: finish, timer })
    this.late.add(settled)
  }

  /** Envoi sans attendre de réponse (déplacement du doigt) ; jamais d'erreur. */
  post(op: HelperOp, args: HelperArgs): void {
    const child = this.child
    if (!this.hello || this.gone || !child?.stdin) return
    child.stdin.write(`${JSON.stringify({ id: 0, op, ...args })}\n`)
  }

  /** Arrêt voulu : fermeture de stdin (l'aide sort d'elle-même) et arrêt du groupe. */
  stop(): void {
    if (this.exited || this.stopping) return
    this.stopping = true
    if (!this.child) this.exited = true
    this.child?.stdin?.end()
    this.kill()
  }

  private kill(): void {
    const pid = this.child?.pid
    if (pid === undefined || this.exited || this.terminating) return
    this.terminating = true
    ;(this.options.terminate ?? terminateGroup)(pid)
  }
}

const displaysOf = (screen: HelperHello['screen']) =>
  screen.displays !== undefined ? { displays: screen.displays } : {}
