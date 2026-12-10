/**
 * Objectif de session d'OpenCode (`/goal`, 2.4.6+ ; relevé du 2026-12-09 sur 2.5.1, fiche 351) :
 * `session_info_update` dont `_meta["opencode/goal"]` vaut l'état entier de l'objectif
 * (`{ id, objective, status: "active" | "paused" | "complete", reason?, rounds, maxRounds, … }`),
 * ou `null` une fois effacé. Lu ici seulement (ADR-0011) ; le reste de l'app voit un état
 * générique. La moindre surprise : `undefined`, rien d'affiché plutôt qu'un état faux.
 */
import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import type { GoalReading, GoalStatusSource } from './adapters'

const KEY = 'opencode/goal'
/** Plafond d'OpenCode (`objective` ≤ 4 000 caractères) : rien de plus ne passe à l'interface. */
const OBJECTIVE_CHARS = 4000
const REASON_CHARS = 1000

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined

const text = (value: unknown, max: number): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed ? trimmed.slice(0, max) : undefined
}

export function readOpenCodeGoal(update: SessionUpdate): GoalReading | null | undefined {
  if (update.sessionUpdate !== 'session_info_update') return undefined
  const meta = record(update._meta)
  if (!meta || !(KEY in meta)) return undefined
  const value = meta[KEY]
  if (value === null) return null
  const fields = record(value)
  const id = text(fields?.['id'], 200)
  const objective = text(fields?.['objective'], OBJECTIVE_CHARS)
  const status = fields?.['status']
  if (!fields || !id || !objective) return undefined
  const reason = text(fields['reason'], REASON_CHARS)
  const known = { active: 'active', paused: 'paused', complete: 'achieved' } as const
  const shown =
    typeof status === 'string' && Object.hasOwn(known, status)
      ? known[status as keyof typeof known]
      : undefined
  if (!shown) return undefined
  const rounds = count(fields['rounds'])
  const maxRounds = count(fields['maxRounds'])
  return {
    id,
    goal: {
      objective,
      status: shown,
      // Raison d'une pause, avis du relecteur une fois atteint ; à la reprise, OpenCode l'ôte déjà.
      ...(shown !== 'active' && reason ? { reason } : {}),
      ...(rounds !== undefined ? { rounds } : {}),
      ...(maxRounds ? { maxRounds } : {})
    }
  }
}

/** Objectif de session d'OpenCode, tel que son profil le déclare (ADR-0015). */
export const OPENCODE_GOAL_STATUS: GoalStatusSource = {
  id: 'opencode-goal',
  read: readOpenCodeGoal
}
