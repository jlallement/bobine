/**
 * Gardien du plafond de coût des conversations (fiche 157, ADR-0035). Abonné au gestionnaire,
 * comme les conversations filles : après chaque évènement qui peut faire franchir le plafond
 * (consommation, fin d'outil, fin de tour), il relit le fil et décide (`capDecision`, partagé).
 *
 * - Franchi pendant un outil : il attend sa fin (l'évènement suivant le redemande).
 * - Franchi sans outil en cours : il interrompt le tour (`session/cancel`, comme ■) et pose la
 *   carte « Plafond atteint » quand le tour est fini, pour qu'elle vienne après lui dans le fil.
 * - Franchi hors d'un tour (jetons comptés à la fin, coût relu après coup) : la carte, sans plus.
 * - Tant que le plafond est atteint, un nouveau message est retenu (`promptGate`) avec une carte :
 *   « Continuer » relève le plafond et l'envoie, « Arrêter » ne l'envoie pas. La file d'attente
 *   ne part pas seule non plus (`queueGate`, fiche 303) : elle reste visible et repart quand le
 *   plafond est relevé, ou sur « Envoyer maintenant ».
 *
 * Le réglage « Plafond par conversation » vaut pour les nouvelles : au premier message d'une
 * conversation, il est figé dans son fil (`settings`). L'état vit dans le fil (`costCap`, éléments
 * `cost-cap`) : persisté, rejoué au renderer. Rien de propre à un agent.
 */
import type { IpcHandlers } from '@shared/ipc'
import type { AgentEvent, ConversationEvent, CostCapAnswer } from '@shared/agent'
import { t } from 'i18next'
import { stripAppContext } from '@shared/app-context'
import { attachmentName, type PromptAttachment } from '@shared/attachments'
import {
  capDecision,
  capReached,
  capStep,
  nextCap,
  parseConversationCap,
  spentIn,
  type CapPreferences,
  type ConversationCap,
  type CostCap,
  type CostCapReached
} from '@shared/cost-cap'
import { log } from '../log'
import type { PromptOptions } from '../agent/agent-host'
import type { ConversationManager } from './manager'

/**
 * Message envoyé à l'agent par « Continuer » après une interruption. Comme les autres messages de
 * l'app pour l'agent (`AGENT_PROMPTS`), il n'est pas traduit (ADR-0014).
 */
export const CONTINUE_PROMPT = 'Continue là où tu t’es arrêté.'

/** Début du message retenu, montré sur la carte. */
const HELD_PREVIEW = 300

type Manager = Pick<ConversationManager, 'subscribe' | 'view' | 'post' | 'cancel' | 'prompt'> & {
  promptGate?: ConversationManager['promptGate']
  queueGate?: ConversationManager['queueGate']
  costWatched?: ConversationManager['costWatched']
  resumeQueue?: ConversationManager['resumeQueue']
}

interface Held {
  text: string
  attachments: PromptAttachment[]
  options: PromptOptions
}

/** Évènement après lequel le plafond peut être franchi : consommation, fin d'outil, fin de tour. */
function watched(event: AgentEvent): boolean {
  if (event.type === 'usage-report' || event.type === 'turn-end' || event.type === 'turn-error') {
    return true
  }
  if (event.type !== 'update') return false
  const update = event.update
  return (
    update.sessionUpdate === 'usage_update' ||
    (update.sessionUpdate === 'tool_call_update' &&
      (update.status === 'completed' || update.status === 'failed'))
  )
}

/**
 * Aperçu du message retenu sur la carte du plafond : jamais une consigne interne de l'app (fiche
 * 285). Message d'un tour de table (question, réplique, synthèse, décision), reconnu par sa
 * provenance : son libellé ; message d'une autre conversation : coupé avant le premier bloc de
 * l'app ; message tapé par l'utilisateur : tel quel.
 */
export function heldPreview(message: Held): string {
  const from = message.options.from
  if (from?.kind === 'roundtable') return t(`roundtable.held.${from.step}`)
  // Consignes de l'app (en anglais, pour l'agent) : un libellé (chasse 1.4, n° 4).
  if (from?.kind === 'wake') return t('turnGuards.cap.heldWake')
  if (from?.kind === 'merge') return t('children.from.merge', { title: from.title })
  if (message.options.roundtableQuestion) return t('roundtable.held.question')
  // Message venu de l'app (autre conversation) : sans ses blocs ; tapé par l'utilisateur : tel quel.
  const text = from ? (stripAppContext(message.text) ?? '') : message.text.trim()
  return text || message.attachments.map(attachmentName).join(', ')
}

/**
 * Le message retenu vient de l'app, pas de l'utilisateur : réveil de la mère, consigne de fusion,
 * demande d'un tour de table. La carte ne dit alors pas « Votre message ».
 */
export function heldByApp(message: Held): boolean {
  const kind = message.options.from?.kind
  return kind === 'wake' || kind === 'merge' || kind === 'roundtable'
}

export class CostCapGuard {
  /** Tours interrompus par le plafond : la carte est posée à leur fin. */
  private readonly due = new Map<string, Omit<CostCapReached, 'interrupted'>>()
  /** Messages retenus au plafond, en attente de « Continuer ». */
  private readonly held = new Map<string, Held>()

  private readonly manager: Manager
  private readonly preferences: () => CapPreferences

  constructor(manager: Manager, preferences: () => CapPreferences) {
    this.manager = manager
    this.preferences = preferences
  }

  /** Commence à suivre les conversations et à garder leurs envois ; rend le désabonnement. */
  start(): () => void {
    // Chaînée : la garde d'avant (lecture seule…) passe d'abord, puis celle-ci.
    const previous = this.manager.promptGate
    this.manager.promptGate = (id, text, attachments = [], options = {}) =>
      (previous?.(id, text, attachments, options) ?? false) ||
      this.hold(id, { text, attachments, options })
    const previousQueue = this.manager.queueGate
    this.manager.queueGate = (id) => (previousQueue?.(id) ?? false) || this.reached(id)
    this.manager.costWatched = (id) => this.watched(id)
    const stop = this.manager.subscribe({
      event: (payload) => this.onEvent(payload),
      deleted: (id) => {
        this.due.delete(id)
        this.held.delete(id)
      }
    })
    return () => {
      stop()
      if (previous) this.manager.promptGate = previous
      else delete this.manager.promptGate
      if (previousQueue) this.manager.queueGate = previousQueue
      else delete this.manager.queueGate
      delete this.manager.costWatched
    }
  }

  /**
   * Oublie le message retenu de cette conversation s'il répond à `matches` (tour de table arrêté,
   * fiche 285) : « Continuer » relève alors le plafond sans le renvoyer.
   */
  dropHeld(id: string, matches: (options: PromptOptions) => boolean): void {
    const held = this.held.get(id)
    if (held && matches(held.options)) this.held.delete(id)
  }

  /**
   * Plafond d'une conversation (le sien, `settings`, `none`) ; `null` : aucun posé. Plus atteint
   * (« Aucun », relevé) : la file retenue repart (revue d'intégration A5) ; le message retenu par
   * une carte, lui, attend toujours sa réponse.
   */
  setCap(id: string, cap: ConversationCap | null): void {
    if (!this.manager.post(id, { type: 'cost-cap-set', cap })) return
    if (!this.reached(id)) this.manager.resumeQueue?.(id)
  }

  /**
   * Réponse à la carte : « Continuer » relève le plafond, puis envoie le message retenu ou relance
   * l'agent arrêté — sans attendre la fin de ce tour ; « Arrêter » oublie le message retenu.
   */
  answer(id: string, itemId: number, answer: CostCapAnswer): void {
    const { transcript } = this.manager.view(id)
    const item = transcript.items.find((i) => i.id === itemId)
    if (item?.kind !== 'cost-cap' || item.answer || item.superseded) return
    const held = item.held !== undefined ? this.held.get(id) : undefined
    this.held.delete(id)
    let raisedTo: number | undefined
    if (answer === 'continue') {
      const spent = spentIn(transcript.usage, item.unit) ?? item.spent
      const cap = nextCap({ limit: item.limit, unit: item.unit }, spent, item.step)
      this.manager.post(id, { type: 'cost-cap-set', cap })
      raisedTo = cap.limit
    }
    this.manager.post(id, {
      type: 'cost-cap-answer',
      itemId,
      answer,
      ...(raisedTo !== undefined ? { raisedTo } : {})
    })
    if (answer !== 'continue') return
    // Message retenu : la file retenue, plus ancienne, part d'abord ; il la suit (mis en file s'il
    // la trouve partie, revue d'intégration A4). Avant, il passait devant, et la file restait.
    if (held) this.manager.resumeQueue?.(id)
    const send = held
      ? this.manager.prompt(id, held.text, held.attachments, held.options)
      : item.interrupted
        ? this.manager.prompt(id, CONTINUE_PROMPT)
        : undefined
    send?.catch((error: unknown) => log.warn(`Envoi après le plafond impossible (${id}) :`, error))
    // Rien à renvoyer : la file retenue au plafond repart (sinon, après le tour qui part).
    if (!send) this.manager.resumeQueue?.(id)
  }

  /**
   * Un plafond suit cette conversation (fiche 317) : le sien, ou celui des réglages figé au
   * premier message (comme `capReached`). La file attend alors la lecture du coût du tour.
   */
  private watched(id: string): boolean {
    try {
      const cap = this.manager.view(id).transcript.costCap
      return cap !== undefined && cap !== 'none'
    } catch {
      return false // Conversation supprimée entre-temps.
    }
  }

  /** Plafond de cette conversation atteint (la file d'attente ne part pas seule, fiche 303). */
  private reached(id: string): boolean {
    try {
      return capReached(this.manager.view(id).transcript, this.preferences()) !== undefined
    } catch {
      return false // Conversation supprimée entre-temps.
    }
  }

  /** Plafond atteint à l'envoi d'un message : il est retenu, et une carte demande quoi faire. */
  private hold(id: string, message: Held): boolean {
    let view: ReturnType<Manager['view']>
    try {
      view = this.manager.view(id)
    } catch {
      return false
    }
    const prefs = this.preferences()
    const reached = capReached(view.transcript, prefs)
    if (!reached) return false
    this.held.set(id, message)
    const held = { text: heldPreview(message).slice(0, HELD_PREVIEW), byApp: heldByApp(message) }
    this.post(id, reached.cap, reached.spent, prefs, false, held)
    return true
  }

  private post(
    id: string,
    cap: CostCap,
    spent: number,
    prefs: CapPreferences,
    interrupted: boolean,
    held?: { text: string; byApp: boolean }
  ): void {
    const reached: CostCapReached = {
      limit: cap.limit,
      unit: cap.unit,
      spent,
      step: capStep(prefs, cap.unit),
      interrupted,
      ...(held ? { held: held.text } : {}),
      ...(held?.byApp ? { heldByApp: true as const } : {})
    }
    this.manager.post(id, { type: 'cost-cap-reached', reached })
  }

  private onEvent({ conversationId: id, event }: ConversationEvent): void {
    if (event.type === 'user-message') return this.freeze(id)
    const due = this.due.get(id)
    if (due) {
      // Tour interrompu par le plafond : la carte vient après sa fin (ou l'arrêt de l'agent).
      const ended =
        event.type === 'turn-end' ||
        event.type === 'turn-error' ||
        (event.type === 'status' && event.snapshot.status !== 'busy')
      if (ended) {
        this.due.delete(id)
        // Chasse 1.4 : la consommation qui franchit le plafond arrive souvent juste avant la fin
        // du tour (`usage_update` puis `turn-end`) ; l'annulation arrive alors trop tard et le
        // tour finit normalement. Seul un tour vraiment arrêté (`cancelled`, erreur, agent
        // arrêté) a été interrompu ; sinon la carte dit « dépassé », sans « Continuer » relancé.
        const interrupted = event.type !== 'turn-end' || event.stopReason === 'cancelled'
        this.manager.post(id, { type: 'cost-cap-reached', reached: { ...due, interrupted } })
      }
      return
    }
    if (!watched(event)) return
    let view: ReturnType<Manager['view']>
    try {
      view = this.manager.view(id)
    } catch {
      return // Conversation supprimée entre-temps.
    }
    const ended = event.type === 'turn-end' || event.type === 'turn-error'
    const busy = !ended && view.snapshot?.status === 'busy'
    const prefs = this.preferences()
    const decision = capDecision(view.transcript, prefs, busy)
    if (decision.kind === 'ask') this.post(id, decision.cap, decision.spent, prefs, false)
    if (decision.kind !== 'interrupt') return
    log.info(
      `Plafond de coût franchi (${id}) : ${decision.spent} / ${decision.cap.limit} ${decision.cap.unit}, tour interrompu`
    )
    this.due.set(id, {
      limit: decision.cap.limit,
      unit: decision.cap.unit,
      spent: decision.spent,
      step: capStep(prefs, decision.cap.unit)
    })
    this.manager.cancel(id).catch((error: unknown) => {
      log.warn(`Interruption au plafond impossible (${id}) :`, error)
    })
  }

  /** Premier message : le réglage du moment (activé ou non) est figé dans le fil. */
  private freeze(id: string): void {
    if (!this.preferences().costCapEnabled) return
    let view: ReturnType<Manager['view']>
    try {
      view = this.manager.view(id)
    } catch {
      return
    }
    const { items, costCap } = view.transcript
    if (costCap === undefined && items.filter((i) => i.kind === 'user').length === 1) {
      this.manager.post(id, { type: 'cost-cap-set', cap: 'settings' })
    }
  }
}

type CostCapChannel = 'conversation:setCostCap' | 'conversation:answerCostCap'

const str = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !value) throw new Error(`Paramètre invalide : ${name}`)
  return value
}

/** Canaux du plafond (branchés par `ipc.ts`) ; les arguments viennent du renderer : vérifiés ici. */
export function costCapHandlers(
  guard: Pick<CostCapGuard, 'setCap' | 'answer'> | undefined
): Pick<IpcHandlers, CostCapChannel> {
  return {
    'conversation:setCostCap': (id, cap) => {
      guard?.setCap(str(id, 'id'), parseConversationCap(cap))
      return undefined
    },
    'conversation:answerCostCap': (id, itemId, answer) => {
      if (typeof itemId !== 'number' || !Number.isInteger(itemId)) {
        throw new Error('Paramètre invalide : itemId')
      }
      if (answer !== 'continue' && answer !== 'stop') throw new Error('Paramètre invalide : answer')
      guard?.answer(str(id, 'id'), itemId, answer)
      return undefined
    }
  }
}
