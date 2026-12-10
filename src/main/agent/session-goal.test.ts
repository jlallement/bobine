import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentEvent, SessionGoal } from '@shared/agent'
import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import { parseTrace } from './acp-trace'
import { OPENCODE_GOAL_STATUS, readOpenCodeGoal } from './opencode-goal'
import { SessionGoalWatch } from './session-goal'

/** Mises à jour de session d'une trace réelle d'OpenCode 2.5.1 (relevé de la fiche 351). */
const updates = (name: string): SessionUpdate[] =>
  parseTrace(readFileSync(join(__dirname, '__traces__', 'opencode-2.5.1', name), 'utf8'))
    .lines.filter((line) => line.from === 'agent')
    .flatMap(({ msg }) =>
      'method' in msg && msg.method === 'session/update'
        ? [(msg.params as { update: SessionUpdate }).update]
        : []
    )

/** Rejoue les mises à jour : états successifs de l'instantané, et avis du fil. */
function replay(list: SessionUpdate[]) {
  const states: (SessionGoal | undefined)[] = []
  const events: AgentEvent[] = []
  const watch: SessionGoalWatch = new SessionGoalWatch({
    source: OPENCODE_GOAL_STATUS,
    changed: () => states.push(watch.view().goal),
    emit: (event) => events.push(event)
  })
  for (const update of list) watch.note(update)
  return { states, events, watch }
}

const info = (goal: unknown): SessionUpdate =>
  ({ sessionUpdate: 'session_info_update', _meta: { 'opencode/goal': goal } }) as SessionUpdate

describe('objectif de session d’OpenCode 2.5.1 (fiche 351, traces réelles)', () => {
  it('posé, atteint (une ligne dans le fil, avec l’avis), puis effacé', () => {
    const { states, events } = replay(updates('objectif-atteint-puis-efface.ndjson'))
    const objective = 'Write the single word DONE into a file named done.txt at the project root'
    expect(states.map((s) => s?.status)).toEqual(['active', 'achieved', 'cleared'])
    expect(states[0]).toEqual({ objective, status: 'active', rounds: 0, maxRounds: 50 })
    expect(states[1]?.reason).toMatch(/^The write tool created done\.txt/)
    expect(states[2]).toEqual({ objective, status: 'cleared' })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: 'notice',
      level: 'success',
      message: {
        key: 'sessionGoal.achievedWithReason',
        params: { objective, reason: states[1]?.reason }
      }
    })
  })

  it('posé, mis en pause par l’utilisateur (raison), repris (raison ôtée), effacé ; sans ligne', () => {
    const { states, events } = replay(updates('objectif-pause-reprise-efface.ndjson'))
    expect(states.map((s) => s?.status)).toEqual(['active', 'paused', 'active', 'cleared'])
    expect(states[1]?.reason).toBe('Paused by the user')
    expect(states[2]).toMatchObject({ rounds: 1, maxRounds: 50 })
    expect(states[2]?.reason).toBeUndefined()
    expect(events).toEqual([])
  })

  it('sans `goalStatus` dans le profil (Bob, un autre agent) : rien de lu (ADR-0011)', () => {
    const watch = new SessionGoalWatch({
      source: undefined,
      changed: () => expect.unreachable(),
      emit: () => expect.unreachable()
    })
    for (const update of updates('objectif-atteint-puis-efface.ndjson')) watch.note(update)
    expect(watch.view()).toEqual({})
  })

  it('atteint redit par l’agent : une seule ligne ; nouvel objectif atteint : une autre', () => {
    const done = { id: 'a', objective: 'A', status: 'complete', rounds: 2, maxRounds: 50 }
    const { events, states } = replay([
      info(done),
      info(done),
      info({ ...done, id: 'b', objective: 'B' })
    ])
    expect(events.map((e) => e.type === 'notice' && e.message)).toEqual([
      { key: 'sessionGoal.achieved', params: { objective: 'A' } },
      { key: 'sessionGoal.achieved', params: { objective: 'B' } }
    ])
    expect(states).toHaveLength(2)
  })

  it('effacé sans objectif connu (Bobine relancée entre-temps) : rien à dire', () => {
    const { states } = replay([info(null)])
    expect(states).toEqual([])
  })

  it('objectif long : la ligne du fil le coupe à 300 caractères, sur une ligne', () => {
    const objective = `${'x'.repeat(200)}\n${'y'.repeat(200)}`
    const { events } = replay([info({ id: 'a', objective, status: 'complete' })])
    const event = events[0]
    const message = event?.type === 'notice' ? event.message : undefined
    const shown =
      typeof message === 'object' ? (message.params as { objective: string }) : undefined
    if (!shown) return expect.unreachable()
    expect(shown.objective).toHaveLength(300)
    expect(shown.objective).not.toContain('\n')
    expect(shown.objective.endsWith('…')).toBe(true)
  })

  it('arrêt de l’agent : plus d’objectif suivi', () => {
    const { watch } = replay([info({ id: 'a', objective: 'A', status: 'active' })])
    watch.clear()
    expect(watch.view()).toEqual({})
  })
})

describe('lecture stricte de `_meta["opencode/goal"]`', () => {
  it('rien de lu hors `session_info_update`, sans la clé, ou sur une forme inattendue', () => {
    expect(readOpenCodeGoal({ sessionUpdate: 'session_info_update' } as SessionUpdate)).toBe(
      undefined
    )
    expect(
      readOpenCodeGoal({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'x' },
        _meta: { 'opencode/goal': null }
      } as SessionUpdate)
    ).toBeUndefined()
    expect(readOpenCodeGoal(info('oui'))).toBeUndefined()
    expect(readOpenCodeGoal(info({ id: 'a', objective: 'A', status: 'done' }))).toBeUndefined()
    expect(readOpenCodeGoal(info({ id: 'a', objective: '  ', status: 'active' }))).toBeUndefined()
    expect(readOpenCodeGoal(info({ objective: 'A', status: 'active' }))).toBeUndefined()
    expect(readOpenCodeGoal(info({ id: 'a', objective: 'A', status: 'toString' }))).toBeUndefined()
  })

  it('compteurs douteux ignorés, objectif borné à 4 000 caractères', () => {
    const read = readOpenCodeGoal(
      info({ id: 'a', objective: 'o'.repeat(5000), status: 'active', rounds: -1, maxRounds: 0 })
    )
    expect(read?.goal.objective).toHaveLength(4000)
    expect(read?.goal.rounds).toBeUndefined()
    expect(read?.goal.maxRounds).toBeUndefined()
  })

  it('raison seulement en pause ou atteint', () => {
    const goal = { id: 'a', objective: 'A', reason: 'stale' }
    expect(readOpenCodeGoal(info({ ...goal, status: 'active' }))?.goal.reason).toBeUndefined()
    expect(readOpenCodeGoal(info({ ...goal, status: 'paused' }))?.goal.reason).toBe('stale')
  })
})
