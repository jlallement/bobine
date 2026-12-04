/**
 * File des démarrages d'appareils (fiche 324) : un démarrage par appareil pour toute l'app, partagé
 * par le panneau et l'agent (`ios_boot`, `android_boot`), de toutes les conversations. Générique :
 * une instance pour le simulateur iOS, une pour l'émulateur Android. Elle n'émet rien elle-même :
 * elle dit quelles conversations sont concernées (`changed`), le gestionnaire relit leur état.
 */
import { BOOT_TIMEOUT_MS, type BootOrigin, type DeviceBoot } from '@shared/device-boot'
import { boundedOutput } from './bounded-output.ts'
import { delay } from './delay'

export interface BootRequester {
  conversationId: string
  origin: BootOrigin
}

/** Échec expliqué : raison reconnue (clé i18n), ou dernière ligne et sortie de l'outil. */
export class BootFailure extends Error {
  readonly reason: DeviceBoot['reason'] | undefined
  readonly said: string | undefined
  readonly detail: string | undefined
  constructor(
    message: string,
    info: { reason?: DeviceBoot['reason']; said?: string; detail?: string } = {}
  ) {
    super(message)
    this.reason = info.reason
    this.said = info.said
    this.detail = info.detail
  }
}

/** Comment arrêter un démarrage, et si c'est possible maintenant (fiche 324, C11, C12). */
export interface BootStopper {
  /** Arrêt réalisable (Android : émulateur lancé par ce Bobine, ou AVD confirmé). */
  possible: () => boolean
  stop: () => Promise<void>
}

export type BootOutcome = 'ready' | 'failed' | 'stopped'

/** Fin d'un démarrage, rendue à chacun de ses demandeurs (l'échec avec sa raison, revue 324-1). */
export interface BootResult {
  outcome: BootOutcome
  failure?: BootFailure
}

interface Job {
  key: string
  name: string
  startedAt: number
  status: 'booting' | 'timeout' | 'failed'
  /** Demandeurs depuis le début, qu'ils attendent encore ou non (C9). */
  requesters: Map<string, Set<BootOrigin>>
  controller: AbortController
  stopper: BootStopper
  timer: ReturnType<typeof setTimeout> | undefined
  failure: BootFailure | undefined
  done: Promise<BootResult>
  /** Arrêt en cours : le démarrage reste dans la table jusqu'à la fin de l'arrêt réel. */
  stopping: Promise<void> | undefined
}

export interface DeviceBootQueueOptions {
  /** Conversations dont l'état d'appareil a changé (début, délai, fin, échec, arrêt). */
  changed: (conversationIds: string[]) => void
  timeoutMs?: number
  now?: () => number
  /** Plus longue attente d'un arrêt réel avant de libérer la file (revue 324-1b, b3). */
  stopMaxMs?: number
}

/**
 * Un arrêt qui ne répond pas (`simctl shutdown` bloqué) ne garde pas la file prise : au-delà, elle
 * est libérée. Les arrêts réels sont bornés eux-mêmes (60 s, 15 s, 5 s puis SIGKILL).
 */
const STOP_MAX_MS = 70_000

export class DeviceBootQueue {
  private readonly jobs = new Map<string, Job>()
  private readonly options: DeviceBootQueueOptions

  constructor(options: DeviceBootQueueOptions) {
    this.options = options
  }

  /**
   * Démarre l'appareil `key`, ou rejoint son démarrage en cours ; rend sa fin. Un démarrage raté
   * est remplacé ; un démarrage en train d'être arrêté est attendu, puis un neuf est lancé (jamais
   * rejoint : son appareil s'éteint). `run` démarre et attend « prêt » ; il s'arrête sur `signal`.
   * Un démarrage qui n'aboutit jamais reste « toujours pas prêt » jusqu'à son arrêt (C12).
   */
  async start(
    key: string,
    name: string,
    requester: BootRequester,
    run: (signal: AbortSignal) => Promise<void>,
    stopper: BootStopper
  ): Promise<BootResult> {
    let current = this.jobs.get(key)
    while (current?.stopping) {
      await current.stopping
      current = this.jobs.get(key)
    }
    if (current && current.status !== 'failed') {
      this.addRequester(current, requester)
      this.options.changed([requester.conversationId])
      return current.done
    }
    if (current) this.forget(current)
    const controller = new AbortController()
    const job: Job = {
      key,
      name,
      startedAt: this.now(),
      status: 'booting',
      requesters: new Map(),
      controller,
      stopper,
      timer: undefined,
      failure: undefined,
      done: Promise.resolve({ outcome: 'ready' }),
      stopping: undefined
    }
    this.addRequester(job, requester)
    this.jobs.set(key, job)
    this.arm(job)
    job.done = run(controller.signal).then(
      () => this.finish(job, 'ready'),
      (error: unknown) => {
        if (controller.signal.aborted) return { outcome: 'stopped' as const }
        return this.fail(job, error instanceof BootFailure ? error : asFailure(error))
      }
    )
    this.options.changed([requester.conversationId])
    return job.done
  }

  /** Attend la fin du démarrage au plus `budgetMs` ; `pending` sinon, `none` sans démarrage. */
  async wait(key: string, budgetMs: number): Promise<BootOutcome | 'pending' | 'none'> {
    const job = this.jobs.get(key)
    if (!job) return 'none'
    if (job.status === 'failed') return 'failed'
    const result = await withinBudget(job.done, budgetMs)
    return result === 'pending' ? 'pending' : result.outcome
  }

  /** « Attendre encore » : le délai repart (C12). */
  waitMore(key: string): void {
    const job = this.jobs.get(key)
    if (!job || job.status !== 'timeout') return
    job.status = 'booting'
    this.arm(job)
    this.options.changed(this.conversationsOf(job))
  }

  /**
   * « Arrêter » permis pour cette conversation : avant le délai, seulement si son panneau est le seul
   * demandeur depuis le début ; après, pour tous ; toujours s'il est réalisable (C11, C12).
   */
  canStop(key: string, conversationId: string): boolean {
    const job = this.jobs.get(key)
    if (!job || job.stopping || job.status === 'failed' || !job.stopper.possible()) return false
    if (job.status === 'timeout') return true
    const only = [...job.requesters.entries()]
    return (
      only.length === 1 &&
      only[0]?.[0] === conversationId &&
      only[0][1].size === 1 &&
      only[0][1].has('panel')
    )
  }

  /** Arrête le démarrage (refusé s'il n'est pas permis pour cette conversation). */
  async stop(key: string, conversationId: string): Promise<boolean> {
    const job = this.jobs.get(key)
    if (!job || !this.canStop(key, conversationId)) return false
    // Gardé dans la table pendant l'arrêt réel : un second « Arrêter » est refusé, une nouvelle
    // demande attend la fin au lieu de rejoindre un démarrage qu'on éteint (revue 324-1).
    job.stopping = (async () => {
      job.controller.abort()
      try {
        await Promise.race([
          job.stopper.stop(),
          delay(this.options.stopMaxMs ?? STOP_MAX_MS, { unref: true })
        ])
      } catch {
        // L'appareil est peut-être déjà éteint ; la fin de `run` suffit.
      }
      await job.done
      this.forget(job)
    })()
    this.options.changed(this.conversationsOf(job))
    await job.stopping
    this.options.changed(this.conversationsOf(job))
    return true
  }

  /**
   * Le panneau de cette conversation démarre `key` : les échecs d'autres appareils qu'elle avait
   * demandés sont oubliés (C13, C26 : l'échec disparaît au démarrage suivant).
   */
  clearFailedOf(conversationId: string, key: string): void {
    for (const job of [...this.jobs.values()]) {
      if (job.key === key || job.status !== 'failed' || !job.requesters.has(conversationId)) {
        continue
      }
      // Seulement pour cette conversation : une autre qui l'avait demandé le voit encore (m2).
      job.requesters.delete(conversationId)
      if (!job.requesters.size) this.forget(job)
      this.options.changed([conversationId])
    }
  }

  /** Oublie un échec (nouveau démarrage d'un autre appareil, bandeau masqué). */
  clearFailed(key: string): void {
    const job = this.jobs.get(key)
    if (job?.status !== 'failed') return
    this.forget(job)
    this.options.changed(this.conversationsOf(job))
  }

  /** Démarrage de `key` vu par cette conversation. */
  view(key: string, conversationId: string): DeviceBoot | undefined {
    const job = this.jobs.get(key)
    if (!job) return undefined
    const mine = job.requesters.get(conversationId)
    const origin = mine?.has('panel') ? 'panel' : mine?.has('agent') ? 'agent' : 'outside'
    return {
      id: job.key,
      name: job.name,
      origin,
      startedAt: job.startedAt,
      status: job.status,
      canStop: this.canStop(key, conversationId),
      ...(job.failure?.reason ? { reason: job.failure.reason } : {}),
      ...(job.failure?.said ? { said: job.failure.said } : {}),
      ...(job.failure?.detail ? { detail: job.failure.detail } : {})
    }
  }

  /** Démarrages qui concernent cette conversation (demandés par elle), le plus récent d'abord. */
  keysOf(conversationId: string): string[] {
    return [...this.jobs.values()]
      .filter((job) => job.requesters.has(conversationId))
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((job) => job.key)
  }

  /** Conversations qui ont demandé ce démarrage. */
  requestersOf(key: string): string[] {
    const job = this.jobs.get(key)
    return job ? this.conversationsOf(job) : []
  }

  /** Un démarrage de la file est en cours, quel que soit l'appareil. */
  anyActive(): boolean {
    return [...this.jobs.values()].some(
      (job) => job.status === 'booting' || job.status === 'timeout'
    )
  }

  /** Démarrage en cours (ou délai dépassé) de `key`, quelle que soit la conversation. */
  active(key: string): boolean {
    const status = this.jobs.get(key)?.status
    return status === 'booting' || status === 'timeout'
  }

  private addRequester(job: Job, { conversationId, origin }: BootRequester): void {
    const origins = job.requesters.get(conversationId) ?? new Set<BootOrigin>()
    origins.add(origin)
    job.requesters.set(conversationId, origins)
  }

  private arm(job: Job): void {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => {
      if (this.jobs.get(job.key) !== job || job.status !== 'booting') return
      job.status = 'timeout'
      this.options.changed(this.conversationsOf(job))
    }, this.options.timeoutMs ?? BOOT_TIMEOUT_MS)
    job.timer.unref?.()
  }

  private finish(job: Job, outcome: 'ready'): BootResult {
    this.forget(job)
    this.options.changed(this.conversationsOf(job))
    return { outcome }
  }

  private fail(job: Job, failure: BootFailure): BootResult {
    clearTimeout(job.timer)
    if (this.jobs.get(job.key) === job) {
      job.status = 'failed'
      job.failure = failure
      this.options.changed(this.conversationsOf(job))
    }
    return { outcome: 'failed', failure }
  }

  private forget(job: Job): void {
    clearTimeout(job.timer)
    if (this.jobs.get(job.key) === job) this.jobs.delete(job.key)
  }

  private conversationsOf(job: Job): string[] {
    return [...job.requesters.keys()]
  }

  private now(): number {
    return (this.options.now ?? Date.now)()
  }
}

/** Fin d'un démarrage, ou `pending` au-delà du budget (outils de l'agent, 40 s). */
export async function withinBudget(
  done: Promise<BootResult>,
  budgetMs: number
): Promise<BootResult | 'pending'> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const pending = new Promise<'pending'>((resolve) => {
    timer = setTimeout(() => resolve('pending'), budgetMs)
  })
  try {
    return await Promise.race([done, pending])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Appareil fermé ailleurs (Xcode, Android Studio, `simctl shutdown`) avant d'être prêt : échec, qui
 * libère la file au lieu de sonder pour toujours (revue 324-1b, b2). `message` va à l'agent.
 */
export function closedBeforeReady(name: string, message: string): BootFailure {
  return new BootFailure(message, {
    reason: { key: 'deviceStart.reason.closed', values: { name } }
  })
}

/**
 * Délai de « toujours pas prêt » imposé par les essais de bout en bout (`BOBINE_BOOT_TIMEOUT_MS`),
 * comme `BOBINE_XCRUN` : sans lui, 5 min (Q1).
 */
export function bootTimeoutFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  name: 'BOBINE_BOOT_TIMEOUT_MS' | 'BOBINE_UNRESPONSIVE_MS' = 'BOBINE_BOOT_TIMEOUT_MS'
): number | undefined {
  const value = Number(env[name])
  return Number.isInteger(value) && value > 0 ? value : undefined
}

/** Erreur quelconque → échec avec sa dernière ligne utile. */
export function asFailure(error: unknown): BootFailure {
  const text = error instanceof Error ? error.message : String(error)
  return new BootFailure(text, { said: lastUsefulLine(text), detail: boundedOutput(text) })
}

export { boundedOutput } from './bounded-output.ts'

/** Dernière ligne non vide d'une sortie (sans les lignes « INFO » de l'émulateur). */
export function lastUsefulLine(output: string): string {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^(INFO|DEBUG)\b/.test(line))
  return lines.at(-1) ?? output.trim()
}
