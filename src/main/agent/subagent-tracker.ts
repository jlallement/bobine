/**
 * Sous-agents suivis en direct (fiche 053) : début au premier `in_progress`, fin à `completed` /
 * `failed` ou à la fin du tour. Pour un agent qui l'écrit hors protocole (Bob : `costs`), le coût
 * de chaque sous-agent est relu toutes les `pollMs` tant qu'il travaille, puis une dernière fois à
 * la fin. Ne reçoit que les mises à jour en direct, jamais le rejeu d'une session.
 *
 * Quand l'agent relaie le travail de ses sous-agents dans le flux de la conversation (OpenCode 2,
 * fiche 078), `cardFor` dit sous quelle carte le ranger.
 *
 * Un sous-agent lancé en arrière-plan (fiche 122 : son outil rend la main tout de suite) reste en
 * cours après le tour : sa session est relue (`follow`) jusqu'à ce qu'elle se termine par une
 * réponse, deux fois de suite sans travail relayé entre-temps ; cette réponse part avec la fin,
 * avec son travail relu : OpenCode 2.3.0 ne relaie plus rien de lui après le tour du parent.
 * L'agent qui parle hors tour (OpenCode 2.3.0 répond de lui-même au rapport d'un sous-agent) fait
 * relire ces sessions sans attendre (`nudge`). Les deux disent aussi que l'agent travaille encore
 * après la fin du tour (`afterTurn`, fiche 255).
 */
import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import { subagentMarkOf, type SubagentRun } from '@shared/subagent'
import type { TranscriptItem } from '@shared/transcript'
import type { ChildSession, SubagentCost } from './adapters'
import type { AgentHostOptions } from './agent-host'
import { BackgroundWork } from './background-work'

export interface SubagentTrackerOptions {
  /** `work` : son travail relu dans sa session, à sa fin (arrière-plan). */
  emit: (toolCallId: string, run: SubagentRun, work?: TranscriptItem[]) => void
  /** Sous-agents de la conversation chez l'agent, et la devise de leur coût (`costSource`). */
  costs?: { read: () => SubagentCost[] | undefined; currency: string }
  /** Appelé à chaque relecture des coûts (pour relire aussi celui de la conversation). */
  onPoll?: () => void
  /** L'agent sait rejouer la session d'un sous-agent (profil `subagentReplay`). */
  replay?: boolean
  now?: () => number
  pollMs?: number
  /** Dernière relecture après la fin : l'agent enregistre parfois le coût juste après. */
  settleMs?: number
  /** L'outil d'un sous-agent rend la main alors qu'il travaille encore (profil, fiche 122). */
  background?: (update: SessionUpdate) => boolean
  /**
   * Relit la session d'un sous-agent, comme « Voir son travail » : suit ceux en arrière-plan.
   * `cwd` : le dossier où il a déplacé sa session (`movedTo`), sinon celui de la conversation.
   */
  follow?: (sessionId: string, cwd?: string) => Promise<TranscriptItem[]>
  /** Dossier où un sous-agent a déplacé sa session (profil `subagentStream.movedTo`, chasse 1.4 F1). */
  movedTo?: (update: SessionUpdate) => string | undefined
  /** Attentes avant chaque relecture d'un sous-agent en arrière-plan ; voir `FOLLOW_MS`. */
  followMs?: readonly number[]
  /** Session relue sans changement au-delà de laquelle il est dit fini ; voir `FOLLOW_STALL_MS`. */
  followStallMs?: number
  /** Travail après la fin du tour (fiche 255) : sous-agents en arrière-plan, parole hors tour. */
  afterTurn?: BackgroundWork
}

/**
 * Ce que le profil et les options d'une conversation disent au suivi de ses sous-agents : ce qu'il
 * voit part dans le fil (`subagent-run`) et dit le travail après le tour (`busy` : un tour est en
 * cours).
 */
export function subagentTrackerOptions(
  options: Pick<
    AgentHostOptions,
    'profile' | 'loadSubagentWork' | 'subagentFollowMs' | 'emit' | 'backgroundQuietMs'
  >,
  costs: Pick<SubagentTrackerOptions, 'costs' | 'onPoll'>,
  busy: () => boolean
): SubagentTrackerOptions {
  const afterTurn = new BackgroundWork({
    emit: options.emit,
    busy,
    quietMs: options.backgroundQuietMs
  })
  return {
    emit: (toolCallId, run, work) => {
      options.emit({ type: 'subagent-run', toolCallId, run, ...(work ? { work } : {}) })
      afterTurn.run(toolCallId, run)
    },
    afterTurn,
    ...costs,
    replay: options.profile.subagentReplay === true,
    background: options.profile.subagentStream?.background,
    movedTo: options.profile.subagentStream?.movedTo,
    follow: options.loadSubagentWork,
    ...(options.subagentFollowMs ? { followMs: options.subagentFollowMs } : {})
  }
}

/** Sous-agent en arrière-plan suivi par relecture de sa session (fiche 122). */
interface Detached {
  sessionId: string
  /** Réponse lue à la dernière relecture (fin si elle se répète). */
  answer?: string
  checks: number
  /** Travail relayé en direct (`cardFor`), et sa valeur à la dernière relecture. */
  activity: number
  seen: number
  timer?: ReturnType<typeof setTimeout>
  /** Heure prévue de la prochaine relecture (`nudge` peut l'avancer). */
  dueAt?: number
  /** Ce que la dernière relecture a vu (`workSignature`), et depuis quand rien n'a bougé. */
  signature?: string
  stalledSince: number
  /** Relectures refusées de suite (chasse 1.4, F1) : au-delà de `FOLLOW_FAILURES`, en échec. */
  failures: number
}

interface Tracked {
  toolCallId: string
  task: string
  seenAt: number
  startedAt?: number
  endedAt?: number
  rowId?: string
  cost?: number
  /** Session du sous-agent dont le travail arrive en direct (OpenCode 2). */
  childId?: string
  detached?: Detached
}

const POLL_MS = 2000
const SETTLE_MS = 1500
/** Marge entre l'apparition de la carte et la création de la ligne chez l'agent. */
const ROW_SLACK_MS = 2000
/** Relectures d'un sous-agent en arrière-plan : vite au début, puis toutes les 30 s. */
export const FOLLOW_MS: readonly number[] = [2000, 3000, 5000, 8000, 13_000, 20_000, 30_000]
/**
 * Session relue identique, sans travail relayé, pendant ce temps : le sous-agent est dit fini sans
 * rapport lisible (fiche 303 : dernier outil en échec, session illisible…), au lieu d'être relu sans
 * fin (chaque relecture lance un agent à part). Quatre fois plus long si un outil est encore en
 * cours : une longue commande ne change rien à sa session.
 */
export const FOLLOW_STALL_MS = 15 * 60_000
/**
 * Relectures refusées de suite (l'agent ne rouvre pas la session) au-delà desquelles le suivi est
 * dit en échec (chasse 1.4, F1 : `session/load` refusé « does not belong to cwd », relancé sans
 * fin, 111 agents lancés en 18 min). Attente croissante entre deux (`FOLLOW_MS`), que l'agent qui
 * parle (`nudge`) ne raccourcit plus.
 */
export const FOLLOW_FAILURES = 5
const RUNNING_STALL_FACTOR = 4

/** Ce qu'une relecture montre de la session : ce qui change quand le sous-agent avance. */
function workSignature(items: readonly TranscriptItem[] | undefined): string {
  if (!items) return 'illisible'
  return JSON.stringify(
    items.map((i) => [
      i.kind,
      i.kind === 'tool' ? i.status : '',
      i.kind === 'agent' || i.kind === 'thought' ? i.text.length : 0
    ])
  )
}

const running = (items: readonly TranscriptItem[] | undefined): boolean =>
  !!items?.some((i) => i.kind === 'tool' && (i.status === 'pending' || i.status === 'in_progress'))

/**
 * Réponse finale d'une session de sous-agent relue, ou `undefined` s'il travaille encore : elle
 * finit par un message (réflexion mise à part), sans outil en attente ou en cours.
 */
export function finalAnswer(items: readonly TranscriptItem[]): string | undefined {
  const shown = items.filter((i) => i.kind === 'agent' || i.kind === 'tool')
  if (
    shown.some((i) => i.kind === 'tool' && (i.status === 'pending' || i.status === 'in_progress'))
  )
    return undefined
  const last = shown.at(-1)
  return last?.kind === 'agent' && last.text.trim() ? last.text.trim() : undefined
}

export class SubagentTracker {
  private readonly options: SubagentTrackerOptions
  private readonly tracked = new Map<string, Tracked>()
  /** Session d'un sous-agent → carte sous laquelle ranger son travail. */
  private readonly children = new Map<string, string>()
  /** Session d'un sous-agent → dossier où il l'a déplacée (`movedTo`, chasse 1.4 F1). */
  private readonly moved = new Map<string, string>()
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly settleTimers = new Set<ReturnType<typeof setTimeout>>()

  constructor(options: SubagentTrackerOptions) {
    this.options = options
  }

  private now(): number {
    return this.options.now?.() ?? Date.now()
  }

  /** Mise à jour reçue en direct (après qu'elle a été ajoutée au fil). */
  note(update: SessionUpdate): void {
    if (update.sessionUpdate !== 'tool_call' && update.sessionUpdate !== 'tool_call_update') return
    const { toolCallId } = update
    // Sous-agent reconnu par le format du profil, marqué par l'hôte (`subagent-marks.ts`).
    const mark = subagentMarkOf(update)
    let item = this.tracked.get(toolCallId)
    if (!item) {
      if (!mark?.subagent) return
      item = { toolCallId, task: mark.subagent.task, seenAt: this.now() }
      this.tracked.set(toolCallId, item)
    }
    const status = update.status
    if (status === 'in_progress' && item.startedAt === undefined && item.endedAt === undefined) {
      item.startedAt = this.now()
      this.options.emit(toolCallId, { startedAt: item.startedAt })
    }
    if ((status === 'completed' || status === 'failed') && item.endedAt === undefined) {
      const sessionId = this.options.replay ? mark?.sessionId : undefined
      if (item.detached) {
        // Déjà suivi en arrière-plan.
      } else if (status === 'completed' && sessionId && this.options.background?.(update)) {
        this.detach(item, sessionId)
      } else {
        this.end(item)
        if (sessionId) this.options.emit(toolCallId, { sessionId })
      }
    }
    this.schedule()
  }

  /**
   * Carte sous laquelle ranger le travail de ce sous-agent : celle déjà choisie pour lui (ou pour
   * le sous-agent qui l'a lancé) ; sinon une carte en cours sans sous-agent, de même consigne
   * (OpenCode titre la session avec la description), à défaut la plus ancienne. `undefined` : aucune.
   */
  cardFor(child: ChildSession, update?: SessionUpdate): string | undefined {
    const card = this.cardOf(child)
    const directory = update && this.options.movedTo?.(update)
    if (directory) this.move(child.id, card, directory)
    return card
  }

  private cardOf(child: ChildSession): string | undefined {
    const known = this.children.get(child.id) ?? this.children.get(child.parentId)
    if (known) {
      this.children.set(child.id, known)
      const detached = this.tracked.get(known)?.detached
      if (detached) detached.activity++
      return known
    }
    const open = [...this.tracked.values()]
      .filter((item) => item.endedAt === undefined && item.childId === undefined)
      .sort((a, b) => a.seenAt - b.seenAt)
    const title = child.title?.trim()
    const item = open.find((i) => title !== undefined && i.task.trim() === title) ?? open[0]
    if (!item) return undefined
    item.childId = child.id
    this.children.set(child.id, item.toolCallId)
    // Sa session se rejoue aussi (« Voir son travail »), avant même la fin.
    if (this.options.replay) this.options.emit(item.toolCallId, { sessionId: child.id })
    return item.toolCallId
  }

  /**
   * Le sous-agent a déplacé sa session (chasse 1.4, F1) : elle est relue dans ce dossier, et sa
   * carte le garde pour « Voir son travail ».
   */
  private move(sessionId: string, card: string | undefined, directory: string): void {
    this.moved.set(sessionId, directory)
    const item = card ? this.tracked.get(card) : undefined
    if (item && (item.childId === sessionId || item.detached?.sessionId === sessionId)) {
      this.options.emit(item.toolCallId, { cwd: directory })
    }
  }

  /**
   * L'agent parle hors de tout tour : souvent le rapport d'un sous-agent en arrière-plan qui vient
   * de finir (OpenCode 2.3.0). Leurs sessions sont relues bientôt (au premier délai de `followMs`),
   * puis au rythme du début : sa fin se voit en quelques secondes, pas après la longue attente.
   */
  nudge(): void {
    this.options.afterTurn?.spoke()
    const delays = this.options.followMs ?? FOLLOW_MS
    const soon = delays[0] ?? 0
    for (const item of this.tracked.values()) {
      const detached = item.detached
      if (!detached || item.endedAt !== undefined) continue
      // Relectures refusées : l'attente croissante tient (chasse 1.4, F1).
      if (detached.failures > 0) continue
      detached.checks = 0
      // Relecture en cours (pas de minuterie) : la suivante partira au premier délai.
      if (!detached.timer || (detached.dueAt ?? 0) <= Date.now() + soon) continue
      clearTimeout(detached.timer)
      this.followLater(item, detached)
    }
  }

  /**
   * Travail après la fin du tour en cours (fiche 255) : un sous-agent en arrière-plan travaille
   * encore, ou l'agent vient de parler hors tour. Une relance l'arrêterait (fiche 296).
   */
  get workingAfterTurn(): boolean {
    return this.options.afterTurn?.active ?? false
  }

  /** Fin du tour (ou arrêt) : les sous-agents encore en cours sont terminés avec lui, sauf ceux en arrière-plan. */
  settle(): void {
    for (const item of this.tracked.values()) {
      if (item.endedAt === undefined && !item.detached) this.end(item)
    }
    this.schedule()
  }

  /** Nouvelle session ou agent arrêté : plus rien n'est suivi. */
  reset(): void {
    this.options.afterTurn?.reset()
    // Sous-agents en arrière-plan pas encore finis : plus personne ne les suit.
    for (const item of this.tracked.values()) {
      if (!item.detached || item.endedAt !== undefined) continue
      clearTimeout(item.detached.timer)
      this.options.emit(item.toolCallId, { lost: true })
    }
    if (this.timer) clearInterval(this.timer)
    this.timer = undefined
    for (const t of this.settleTimers) clearTimeout(t)
    this.settleTimers.clear()
    this.tracked.clear()
    this.children.clear()
    this.moved.clear()
  }

  /** Son outil a rendu la main mais il travaille encore : sa session est relue jusqu'à sa fin. */
  private detach(item: Tracked, sessionId: string): void {
    if (item.startedAt === undefined) {
      item.startedAt = this.now()
      this.options.emit(item.toolCallId, { startedAt: item.startedAt })
    }
    item.detached = {
      sessionId,
      checks: 0,
      activity: 0,
      seen: 0,
      stalledSince: Date.now(),
      failures: 0
    }
    // Sa session est connue : son travail relayé va à sa carte, même après un autre message, et
    // un sous-agent d'un tour suivant ne la prend pas pour la sienne (D25, fiche 127).
    item.childId ??= sessionId
    if (!this.children.has(sessionId)) this.children.set(sessionId, item.toolCallId)
    this.options.emit(item.toolCallId, { sessionId, background: true })
    this.followLater(item, item.detached)
  }

  private followLater(item: Tracked, detached: Detached): void {
    const delays = this.options.followMs ?? FOLLOW_MS
    const step = Math.max(detached.checks, detached.failures)
    const delay = delays[Math.min(step, delays.length - 1)] ?? 0
    detached.dueAt = Date.now() + delay
    detached.timer = setTimeout(() => {
      detached.timer = undefined
      void this.check(item, detached)
    }, delay)
    detached.timer.unref?.()
  }

  /**
   * Relit la session : fini quand la même réponse revient sans travail relayé entre-temps ; fini
   * sans rapport quand rien ne bouge plus au-delà de la borne (`FOLLOW_STALL_MS`, fiche 303).
   */
  private async check(item: Tracked, detached: Detached): Promise<void> {
    const follow = this.options.follow
    if (!follow) return
    const activity = detached.activity
    const directory = this.moved.get(detached.sessionId)
    const reading = directory ? follow(detached.sessionId, directory) : follow(detached.sessionId)
    const work = await reading.catch(() => undefined)
    const answer = work && finalAnswer(work)
    // Suivi abandonné pendant la relecture (nouvelle session, agent arrêté).
    if (this.tracked.get(item.toolCallId) !== item || item.endedAt !== undefined) return
    // Refusée (l'agent ne rouvre pas la session) : bornée, puis le suivi est dit en échec.
    detached.failures = work ? 0 : detached.failures + 1
    if (detached.failures >= FOLLOW_FAILURES) {
      item.endedAt = this.now()
      this.options.emit(item.toolCallId, { endedAt: item.endedAt, followFailed: true })
      return
    }
    const quiet = activity === detached.seen && detached.activity === activity
    if (answer !== undefined && answer === detached.answer && quiet) {
      this.end(item, answer, work)
      return
    }
    const signature = workSignature(work)
    if (signature !== detached.signature || !quiet) {
      detached.signature = signature
      detached.stalledSince = Date.now()
    } else if (Date.now() - detached.stalledSince >= this.stallMs(work)) {
      this.end(item, undefined, work)
      return
    }
    detached.answer = answer
    detached.seen = detached.activity
    detached.checks++
    this.followLater(item, detached)
  }

  private stallMs(work: readonly TranscriptItem[] | undefined): number {
    const base = this.options.followStallMs ?? FOLLOW_STALL_MS
    return running(work) ? base * RUNNING_STALL_FACTOR : base
  }

  private end(item: Tracked, answer?: string, work?: TranscriptItem[]): void {
    item.endedAt = this.now()
    if (item.startedAt !== undefined) {
      this.options.emit(
        item.toolCallId,
        { endedAt: item.endedAt, ...(answer ? { answer } : {}) },
        work
      )
    }
    if (!this.options.costs) return
    this.poll()
    const timer = setTimeout(() => {
      this.settleTimers.delete(timer)
      this.poll()
    }, this.options.settleMs ?? SETTLE_MS)
    timer.unref?.()
    this.settleTimers.add(timer)
  }

  /** Relecture périodique tant qu'un sous-agent travaille, si l'agent écrit leurs coûts. */
  private schedule(): void {
    const running = [...this.tracked.values()].some((item) => item.endedAt === undefined)
    if (running && this.options.costs && !this.timer) {
      this.timer = setInterval(() => this.poll(), this.options.pollMs ?? POLL_MS)
      this.timer.unref?.()
    } else if (!running && this.timer) {
      clearInterval(this.timer)
      this.timer = undefined
    }
  }

  /** Relit les coûts et rattache chaque ligne à sa carte : même consigne, sinon ordre de création. */
  poll(): void {
    this.options.onPoll?.()
    const costs = this.options.costs
    const rows = costs?.read()
    if (!costs || !rows) return
    const items = [...this.tracked.values()].sort((a, b) => a.seenAt - b.seenAt)
    const claimed = new Set(items.flatMap((item) => (item.rowId ? [item.rowId] : [])))
    const claim = (item: Tracked, row: SubagentCost | undefined) => {
      if (!row) return
      item.rowId = row.id
      claimed.add(row.id)
    }
    // Une ligne créée avant la carte est celle d'un sous-agent précédent, même s'il avait la même
    // consigne.
    const free = (item: Tracked) =>
      rows.filter((row) => !claimed.has(row.id) && row.createdAt >= item.seenAt - ROW_SLACK_MS)
    for (const item of items.filter((i) => !i.rowId)) {
      claim(
        item,
        free(item).find((row) => row.title.trim() === item.task.trim())
      )
    }
    for (const item of items.filter((i) => !i.rowId)) claim(item, free(item)[0])
    for (const item of items) {
      const cost = rows.find((row) => row.id === item.rowId)?.cost
      if (cost === undefined || cost === item.cost) continue
      item.cost = cost
      this.options.emit(item.toolCallId, { cost: { amount: cost, currency: costs.currency } })
    }
  }
}
