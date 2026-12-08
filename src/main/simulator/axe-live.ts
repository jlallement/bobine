/**
 * Doigt en direct avec AXe 2.0.4 (fiche 336, repris de l'expérience `docs/experiences/axe-serve.md`) :
 * en entrée `selected` (écran actif lu par `axe displays`), `touch --down` rend un jeton de contact ;
 * `touch --down --contact-token` déplace le contact, `touch --up --contact-token` le relève. Une
 * commande `axe` par étape (AXe 2.0.4 n'a pas de mode persistant) : ≈ 20–40 ms par déplacement,
 * ≈ 0,25 s pour l'appui.
 *
 * AXe lance lui-même un `axe hid-broker --selected --udid …` qui tient le contact entre les
 * commandes ; il se détache (son propre groupe, adopté par `launchd`) et s'arrête de lui-même
 * après un temps d'inactivité. `HidBrokers` le retrouve par `ps` et le note au registre des
 * processus (fiche 138) : arrêté par groupe à la sortie de l'app, au changement de moteur et au
 * lancement suivant s'il a survécu à un plantage.
 */
import type { Point } from './driver'
import type { Run } from './run'
import {
  forgetTracked,
  isTracked,
  listProcesses,
  noteDetached,
  orphanGroups,
  parsePs,
  sameCommand,
  type ChildEntry
} from '../process-registry'
import { terminateGroup } from '../process-group'

/** Réponse JSON d'AXe (`--output json`, `schemaVersion: "1"`), champs utiles. */
export interface AxeReply {
  didError?: boolean
  error?: { message?: string }
  data?: { result?: unknown }
}

export type AxeCommand = (udid: string, args: string[]) => Promise<AxeReply>

/** Délai d'une commande du doigt : au-delà, elle est arrêtée et le contact abandonné. */
export const LIVE_COMMAND_MS = 10_000
/** Le contact ne reçoit plus rien depuis ce délai (fenêtre fermée en plein glisser) : relevé. */
export const LIVE_IDLE_UP_MS = 10_000

/** Une commande `axe --output json … --udid` ; rejette avec le message d'AXe. */
export function axeJsonCommand(run: Run, binary: string, timeoutMs = LIVE_COMMAND_MS): AxeCommand {
  return async (udid, args) => {
    const result = await run(binary, ['--output', 'json', ...args, '--udid', udid], { timeoutMs })
    let reply: AxeReply | undefined
    try {
      reply = JSON.parse(result.stdout.toString('utf8')) as AxeReply
    } catch {
      reply = undefined
    }
    if (result.code !== 0 || !reply || reply.didError) {
      const message =
        reply?.error?.message ??
        (result.stderr || result.stdout.toString('utf8')).trim().split('\n').at(-1)
      throw new Error(`AXe ${args[0] ?? ''} : ${message || `code ${result.code}`}`)
    }
    return reply
  }
}

type Screen = { id: string; uuid: string }
/** Contact posé ; `last` : dernier point demandé (relevé automatique au même endroit). */
type Contact = { udid: string; token: string | undefined; failed: boolean; last: Point }

export interface LiveTouchOptions {
  /** Un appui a réussi sur cet appareil (le `hid-broker` y est). */
  onContact?: (udid: string) => void
  /** Durée d'une étape, pour le journal et le banc. */
  onTiming?: (phase: 'down' | 'move' | 'up', ms: number) => void
  now?: () => number
  idleMs?: number
}

/**
 * Le doigt d'un moteur AXe, selon le contrat `SimulatorDriver` (`touchDown/Move/Up`) : étapes dans
 * l'ordre d'appel, déplacements fondus (le dernier point reçu pendant une commande), appui raté =
 * déplacements et relâchement ignorés, contact relevé seul après `idleMs` sans nouvelles.
 */
export class AxeLiveTouch {
  private chain: Promise<void> = Promise.resolve()
  private contact: Contact | undefined
  private nextMove: Point | undefined
  private moveQueued = false
  private readonly screens = new Map<string, Screen>()
  private idle: ReturnType<typeof setTimeout> | undefined
  private readonly command: AxeCommand
  private readonly options: LiveTouchOptions

  constructor(command: AxeCommand, options: LiveTouchOptions = {}) {
    this.command = command
    this.options = options
  }

  private now(): number {
    return (this.options.now ?? performance.now.bind(performance))()
  }

  /** Écran actif de l'appareil (`axe displays`), gardé jusqu'à l'oubli de l'appareil ou un échec. */
  private async selected(udid: string): Promise<string[]> {
    let screen = this.screens.get(udid)
    if (!screen) {
      const reply = await this.command(udid, ['displays'])
      const active = (reply.data?.result as { activeScreen?: { id?: unknown; uuid?: unknown } })
        ?.activeScreen
      if (active?.id === undefined || typeof active.uuid !== 'string') {
        throw new Error('AXe displays : active screen unknown')
      }
      screen = { id: String(active.id), uuid: active.uuid }
      this.screens.set(udid, screen)
    }
    return ['--input-mode', 'selected', '--screen-id', screen.id, '--screen-uuid', screen.uuid]
  }

  /** Prépare le prochain appui sur cet appareil (écran actif lu d'avance) ; ne rejette jamais. */
  prepare(udid: string): void {
    if (this.screens.has(udid)) return
    void this.enqueue(async () => {
      await this.selected(udid)
    }).catch(() => {})
  }

  private enqueue(step: () => Promise<void>): Promise<void> {
    const next = this.chain.then(step, step)
    this.chain = next.catch(() => {})
    return next
  }

  private async timed(phase: 'down' | 'move' | 'up', run: () => Promise<AxeReply>) {
    const start = this.now()
    const reply = await run()
    this.options.onTiming?.(phase, Math.round(this.now() - start))
    return reply
  }

  private touchArgs(point: Point, phase: '--down' | '--up'): string[] {
    return ['touch', '-x', String(Math.round(point.x)), '-y', String(Math.round(point.y)), phase]
  }

  private armIdle(): void {
    clearTimeout(this.idle)
    this.idle = setTimeout(() => {
      const contact = this.contact
      if (contact) void this.up(contact.udid, contact.last).catch(() => {})
    }, this.options.idleMs ?? LIVE_IDLE_UP_MS)
    this.idle.unref?.()
  }

  down(udid: string, point: Point): Promise<void> {
    const contact: Contact = { udid, token: undefined, failed: false, last: point }
    this.contact = contact
    this.nextMove = undefined
    this.armIdle()
    return this.enqueue(async () => {
      try {
        const flags = await this.selected(udid)
        const reply = await this.timed('down', () =>
          this.command(udid, [...this.touchArgs(point, '--down'), ...flags])
        )
        const token = (reply.data?.result as { token?: unknown } | undefined)?.token
        if (typeof token !== 'string') throw new Error('AXe touch : no contact token')
        contact.token = token
        this.options.onContact?.(udid)
      } catch (error) {
        contact.failed = true
        // Écran changé (rotation, iPhone pliable) ou appareil redémarré : relu au prochain appui.
        this.screens.delete(udid)
        throw error
      }
    })
  }

  move(udid: string, point: Point): void {
    const contact = this.contact
    if (!contact || contact.udid !== udid) return
    this.armIdle()
    contact.last = point
    this.nextMove = point
    if (this.moveQueued) return
    this.moveQueued = true
    void this.enqueue(async () => {
      this.moveQueued = false
      const to = this.nextMove
      this.nextMove = undefined
      // Même relâché entre-temps : le dernier point part avant le relâchement (file dans l'ordre).
      if (!to || contact.failed || !contact.token) return
      const token = contact.token
      const flags = await this.selected(udid)
      await this.timed('move', () =>
        this.command(udid, [...this.touchArgs(to, '--down'), ...flags, '--contact-token', token])
      )
    }).catch(() => {})
  }

  up(udid: string, point: Point): Promise<void> {
    const contact = this.contact
    if (!contact || contact.udid !== udid) return Promise.resolve()
    this.contact = undefined
    clearTimeout(this.idle)
    return this.enqueue(async () => {
      if (contact.failed || !contact.token) return
      const token = contact.token
      try {
        const flags = await this.selected(udid)
        await this.timed('up', () =>
          this.command(udid, [...this.touchArgs(point, '--up'), ...flags, '--contact-token', token])
        )
      } catch (error) {
        this.screens.delete(udid)
        throw error
      }
    })
  }

  /**
   * Appareil qui s'arrête ou redémarre : le doigt posé se relève d'abord (au dernier point, après
   * les étapes déjà en file), puis son écran s'oublie ; plus rien ne part pour ce contact.
   */
  forget(udid: string): void {
    const contact = this.contact
    if (contact?.udid === udid) void this.up(udid, contact.last).catch(() => {})
    void this.enqueue(async () => {
      this.screens.delete(udid)
    })
  }

  /** Moteur arrêté : le doigt posé se relève, plus d'écran connu. */
  dispose(): void {
    if (this.contact) this.forget(this.contact.udid)
    void this.enqueue(async () => {
      this.screens.clear()
    })
  }
}

export interface BrokerDeps {
  ps: () => Promise<string>
  terminate: (pgid: number) => boolean
  note: (entry: ChildEntry) => void
  tracked: (pid: number) => boolean
  forget: (pid: number) => void
}

const REAL_BROKER_DEPS: BrokerDeps = {
  ps: listProcesses,
  terminate: (pgid) => terminateGroup(pgid),
  note: noteDetached,
  tracked: isTracked,
  forget: forgetTracked
}

/**
 * Les `hid-broker` qu'AXe a lancés pour ce moteur, par appareil : retrouvés par `ps` après un appui
 * réussi, notés au registre, et arrêtés **par groupe** (jamais au pid seul), seulement après avoir
 * vérifié par `ps` que c'est bien le même processus (même commande, même heure de départ).
 */
export class HidBrokers {
  private readonly binary: string
  private readonly deps: BrokerDeps
  private readonly known = new Map<string, ChildEntry>()
  /** Recherche en cours, par appareil. */
  private readonly scanning = new Map<string, Promise<void>>()

  constructor(binary: string, deps: BrokerDeps = REAL_BROKER_DEPS) {
    this.binary = binary
    this.deps = deps
  }

  private command(udid: string): string[] {
    return [this.binary, 'hid-broker', '--selected', '--udid', udid]
  }

  /**
   * Après un appui réussi : le broker de l'appareil est cherché par `ps` (un appui par glisser).
   * AXe en relance un quand le précédent s'est arrêté d'inactivité : le noté est alors remplacé
   * (revue 336, M3), reconnu par son pid **et** son heure de départ.
   */
  seen(udid: string): Promise<void> {
    const running = this.scanning.get(udid)
    if (running) return running
    const scan = this.scan(udid).finally(() => this.scanning.delete(udid))
    this.scanning.set(udid, scan)
    return scan
  }

  private async scan(udid: string): Promise<void> {
    let output: string
    try {
      output = await this.deps.ps()
    } catch {
      return
    }
    const command = this.command(udid)
    const row = parsePs(output).find((r) => r.pid === r.pgid && sameCommand(r.command, command))
    if (!row) return
    const entry: ChildEntry = {
      pid: row.pid,
      pgid: row.pgid,
      command,
      startedAt: new Date(row.startedAt).toISOString()
    }
    const known = this.known.get(udid)
    const same = known?.pid === entry.pid && known.startedAt === entry.startedAt
    if (same && this.deps.tracked(entry.pid)) return
    // L'ancien est parti (sinon `ps` l'aurait montré) : son entrée au registre s'efface.
    if (known && !same) this.deps.forget(known.pid)
    this.known.set(udid, entry)
    this.deps.note(entry)
  }

  /** Arrête le broker d'un appareil, ou tous ; rend le nombre de groupes arrêtés. */
  async stop(udid?: string): Promise<number> {
    // Une recherche en cours noterait son broker après l'arrêt : elle finit d'abord.
    await Promise.allSettled([...this.scanning.values()])
    const entries = udid
      ? [this.known.get(udid)].filter((e): e is ChildEntry => !!e)
      : [...this.known.values()]
    for (const id of [...this.known.keys()]) if (!udid || id === udid) this.known.delete(id)
    if (entries.length === 0) return 0
    let rows
    try {
      rows = parsePs(await this.deps.ps())
    } catch {
      return 0
    }
    const verdict = orphanGroups(entries, rows)
    let stopped = 0
    for (const { entry } of verdict.stop) if (this.deps.terminate(entry.pgid)) stopped++
    for (const entry of entries) this.deps.forget(entry.pid)
    return stopped
  }
}
