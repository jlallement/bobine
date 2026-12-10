/**
 * Objectif de session (fiche 351) contre l'agent factice, qui rejoue les traces réelles d'OpenCode
 * 2.5.1 (`objectif-2-5`, `objectif-atteint-2-5`) : l'objectif arrive hors tour, l'instantané le
 * suit, une ligne « Objectif atteint » part dans le fil, rien sans `goalStatus` au profil.
 */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AgentHost } from './agent-host'
import { OPENCODE_GOAL_STATUS } from './opencode-goal'
import { eventLog } from './test-events'

function createHost(scenario: string, goals = true) {
  const { events, emit, until } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0'],
      env: {},
      ...(goals ? { goalStatus: OPENCODE_GOAL_STATUS } : {})
    },
    workspace: process.cwd(),
    emit
  })
  const notices = () => events.filter((e) => e.type === 'notice')
  return { host, until, notices, events }
}

/** Mise à jour « objectif atteint » transmise au fil (`update`), qu'elle soit lue ou non. */
const isComplete = (event: AgentEvent): boolean =>
  event.type === 'update' &&
  (event.update._meta?.['opencode/goal'] as { status?: string } | null | undefined)?.status ===
    'complete'

const OBJECTIVE = 'Corriger les trois essais d’import CSV'

describe('AgentHost : objectif de session (fiche 351)', () => {
  it('posé hors tour, en pause, repris (un tour), effacé ; jamais de ligne', async () => {
    const { host, until, notices } = createHost('objectif-2-5')
    await host.start()
    await host.prompt(`/goal ${OBJECTIVE}`)
    await until(() => host.snapshot().goal?.status === 'active')
    expect(host.snapshot().goal).toEqual({
      objective: OBJECTIVE,
      status: 'active',
      rounds: 0,
      maxRounds: 50
    })
    await host.prompt('/goal pause')
    await until(() => host.snapshot().goal?.status === 'paused')
    expect(host.snapshot().goal?.reason).toBe('Paused by the user')
    await host.prompt('/goal resume')
    await until(() => host.snapshot().goal?.status === 'active')
    expect(host.snapshot().goal?.rounds).toBe(1)
    await host.prompt('/goal clear')
    await until(() => host.snapshot().goal?.status === 'cleared')
    expect(notices()).toEqual([])
    host.stop()
    expect(host.snapshot().goal).toBeUndefined()
  }, 20_000)

  it('atteint : une ligne dans le fil avec l’avis du relecteur, état « atteint »', async () => {
    const { host, until, notices } = createHost('objectif-atteint-2-5')
    await host.start()
    await host.prompt(`/goal ${OBJECTIVE}`)
    await until(() => host.snapshot().goal?.status === 'achieved')
    expect(notices()).toHaveLength(1)
    expect(notices()[0]).toMatchObject({
      level: 'success',
      message: { key: 'sessionGoal.achievedWithReason', params: { objective: OBJECTIVE } }
    })
    host.stop()
  }, 20_000)

  it('sans `goalStatus` au profil : rien de lu (Bob, ADR-0011)', async () => {
    const { host, until, notices, events } = createHost('objectif-atteint-2-5', false)
    await host.start()
    await host.prompt(`/goal ${OBJECTIVE}`)
    // L'agent factice a dit l'objectif atteint (1,5 s après) : l'app l'a reçu, sans le lire.
    await until(() => events.some(isComplete))
    expect(host.snapshot().goal).toBeUndefined()
    expect(notices()).toEqual([])
    host.stop()
  }, 20_000)
})
