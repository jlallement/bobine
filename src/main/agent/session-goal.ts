/**
 * Objectif de session de l'agent (fiche 351), tenu par conversation dans le main : lu par le profil
 * (`goalStatus`), donné au renderer dans l'instantané (`AgentSnapshot.goal`), jamais enregistré
 * (l'agent ne le redonne pas au rechargement, il n'envoie que ses changements). Un objectif
 * atteint laisse une ligne dans le fil : un avis, enregistré avec la conversation comme les autres.
 */
import type { AgentEvent, AgentSnapshot, SessionGoal } from '@shared/agent'
import type { Message } from '@shared/i18n/message'
import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import type { GoalStatusSource } from './adapters'

/** Objectif repris dans la ligne du fil : la bulle du bandeau coupe au même endroit. */
const NOTICE_OBJECTIVE_CHARS = 300

const elide = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

/** Ligne « Objectif atteint » du fil, avec l'avis de l'agent s'il en donne un. */
export function goalAchievedNotice(goal: SessionGoal): Extract<AgentEvent, { type: 'notice' }> {
  const objective = elide(goal.objective.replace(/\s+/g, ' '), NOTICE_OBJECTIVE_CHARS)
  const message: Message = goal.reason
    ? { key: 'sessionGoal.achievedWithReason', params: { objective, reason: goal.reason } }
    : { key: 'sessionGoal.achieved', params: { objective } }
  return { type: 'notice', level: 'success', message }
}

export class SessionGoalWatch {
  private goal: SessionGoal | undefined
  private goalId: string | undefined

  private readonly options: {
    source: GoalStatusSource | undefined
    /** L'état a changé : nouvel instantané. */
    changed: () => void
    /** Évènement du fil (la ligne « Objectif atteint »). */
    emit: (event: AgentEvent) => void
  }

  /** `host` : profil de l'agent (`goalStatus`) et sortie des évènements de l'hôte. */
  constructor(
    host: { profile: { goalStatus?: GoalStatusSource | undefined }; emit: (e: AgentEvent) => void },
    changed: () => void
  ) {
    this.options = { source: host.profile.goalStatus, changed, emit: host.emit }
  }

  view(): Pick<AgentSnapshot, 'goal'> {
    return this.goal ? { goal: this.goal } : {}
  }

  /** Mise à jour de la session ouverte, hors rejeu. */
  note(update: SessionUpdate): void {
    const reading = this.options.source?.read(update)
    if (reading === undefined) return
    if (reading === null) {
      // Effacé : rien à dire d'un objectif qu'on ne connaissait pas (Bobine relancée entre-temps).
      if (!this.goal || this.goal.status === 'cleared') return
      const { objective } = this.goal
      this.goal = { objective, status: 'cleared' }
      this.goalId = undefined
      return this.options.changed()
    }
    const { id, goal } = reading
    if (JSON.stringify(goal) === JSON.stringify(this.goal) && id === this.goalId) return
    // Atteint une fois par objectif : une ligne dans le fil, pas deux si l'agent le redit.
    const newlyAchieved =
      goal.status === 'achieved' && !(this.goalId === id && this.goal?.status === 'achieved')
    this.goal = goal
    this.goalId = id
    if (newlyAchieved) this.options.emit(goalAchievedNotice(goal))
    this.options.changed()
  }

  /** Agent arrêté ou session fermée : l'objectif n'est plus suivi. */
  clear(): void {
    this.goal = this.goalId = undefined
  }
}
