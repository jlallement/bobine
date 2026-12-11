/**
 * Objectif de session d'OpenCode 2.5.1 (`/goal`, fiche 351), rejoué d'après les deux traces réelles
 * du 2026-12-10 (`src/main/agent/__traces__/opencode-2.5.1/objectif-*.ndjson`) :
 *
 * - `/goal <objectif>` : tour fini aussitôt (`end_turn`), puis, hors tour, l'objectif posé
 *   (`session_info_update`, `_meta["opencode/goal"]` : `active`, `rounds: 0`, `maxRounds: 50`) et
 *   la session renommée d'après lui. Le travail pour l'objectif n'est pas relayé par ACP.
 * - `/goal pause` : `paused`, raison « Paused by the user » ; sans objectif en cours, erreur
 *   `-32603` « No active goal to pause. ».
 * - `/goal resume` : `active`, un tour de plus, raison ôtée ; sans objectif en pause, `-32603`.
 * - `/goal clear` : `null`.
 * - Atteint (`objectif-atteint-2-5`) : `complete` quelques secondes après, avec l'avis du relecteur ;
 *   l'objectif reste là jusqu'à `/goal clear`.
 *
 * Un seul objectif par processus (l'agent factice ne sert qu'une conversation à la fois ici).
 */
import { randomUUID } from 'node:crypto'
import type { Scenario, Step } from './scenario.mts'

interface MockGoal {
  id: string
  objective: string
  status: 'active' | 'paused' | 'complete'
  reason?: string
  rounds: number
}

const BOOT = randomUUID()
let current: MockGoal | undefined

/** Avis du relecteur d'OpenCode dans la trace réelle (objectif atteint). */
const REVIEWER =
  'The write tool created done.txt at the project root, and `cat done.txt` printed DONE while `wc -c`/`od -c` showed the file contains exactly `D O N E \\n` (5 bytes).'

const goalUpdate = (goal: MockGoal | null): Step => ({
  kind: 'update',
  update: {
    sessionUpdate: 'session_info_update',
    _meta: {
      'opencode/goal': goal && {
        id: goal.id,
        objective: goal.objective,
        status: goal.status,
        ...(goal.reason ? { reason: goal.reason } : {}),
        rounds: goal.rounds,
        maxRounds: 50,
        boot: BOOT,
        updatedAt: Date.now()
      }
    }
  }
})

/** Titre qu'OpenCode donne à la session : l'objectif coupé à 60 caractères. */
const title = (objective: string): Step => ({
  kind: 'update',
  update: {
    sessionUpdate: 'session_info_update',
    title: objective.length > 60 ? `${objective.slice(0, 59)}…` : objective
  }
})

const commandError = (message: string): Step => ({
  kind: 'fail',
  code: -32603,
  message,
  data: { service: 'command', errorName: 'CommandExecutionError' }
})

/** Réponse à un message `/goal …` ; un autre message reçoit « OK. ». */
function goalCommand(text: string, achieveAfterMs: number | undefined): Step[] {
  const command = /^\s*\/goal\b\s*([\s\S]*)/.exec(text)
  if (!command) return [{ kind: 'text', text: 'OK.' }]
  // Comme OpenCode 2.5.1 : tous les blocs de texte du message forment l'objectif, espaces réduits
  // (relevé de la fiche 351 : un bloc joint par le client finit dans l'objectif et le titre).
  const args = (command[1] ?? '').replace(/\s+/g, ' ').trim()
  if (args === 'clear') {
    current = undefined
    return [{ kind: 'after-turn', afterMs: 20, steps: [goalUpdate(null)] }]
  }
  if (args === 'pause') {
    if (current?.status !== 'active')
      return [commandError('Internal error: No active goal to pause.')]
    current = { ...current, status: 'paused', reason: 'Paused by the user' }
    return [{ kind: 'after-turn', afterMs: 20, steps: [goalUpdate(current)] }]
  }
  if (args === 'resume') {
    if (current?.status !== 'paused')
      return [commandError('Internal error: No paused goal to resume.')]
    const { reason: _gone, ...rest } = current
    current = { ...rest, status: 'active', rounds: current.rounds + 1 }
    return [{ kind: 'after-turn', afterMs: 20, steps: [goalUpdate(current)] }]
  }
  if (!args) return [{ kind: 'text', text: 'Usage: /goal <objective> | pause | resume | clear' }]
  const goal: MockGoal = { id: randomUUID(), objective: args, status: 'active', rounds: 0 }
  current = goal
  const later: Step[] = [goalUpdate(goal), title(args)]
  const achieve: Step[] =
    achieveAfterMs === undefined
      ? []
      : [
          {
            kind: 'after-turn',
            afterMs: achieveAfterMs,
            steps: [
              {
                kind: 'computed',
                // Pas atteint s'il a été mis en pause, effacé ou remplacé entre-temps.
                build: () => {
                  if (current?.id !== goal.id || current.status !== 'active') return []
                  current = { ...current, status: 'complete', reason: REVIEWER }
                  return [goalUpdate(current)]
                }
              }
            ]
          }
        ]
  return [{ kind: 'after-turn', afterMs: 20, steps: later }, ...achieve]
}

/** `/goal` tel qu'OpenCode 2.5.1 l'annonce (`available_commands_update` de la trace). */
const GOAL_COMMAND = {
  name: 'goal',
  description: 'keep working until an objective is met [pause|resume|clear]'
}

const goalScenario = (achieveAfterMs?: number): Step[] => [
  { kind: 'computed', build: ({ text }) => goalCommand(text, achieveAfterMs) }
]

export const openCode25GoalScenarios: Record<string, Scenario> = {
  'objectif-2-5': {
    description:
      'OpenCode 2.5.1, `/goal` (fiche 351) : objectif posé hors tour, en pause, repris, effacé ; jamais atteint tout seul',
    commands: [GOAL_COMMAND],
    steps: goalScenario()
  },
  'objectif-atteint-2-5': {
    description:
      'Comme `objectif-2-5`, mais l’objectif est atteint 1,5 s après, avec l’avis du relecteur de la trace réelle',
    commands: [GOAL_COMMAND],
    steps: goalScenario(1500)
  }
}
