/**
 * Nouveautés stables du schéma ACP 1.36 (SDK 2.13, fiche 348), envoyées par un agent sans que l'app
 * les demande : `auth/status_update` est ignorée sans bruit, le réglage de catégorie `speed` est
 * proposé comme tout réglage de catégorie inconnue, sous le nom de l'agent.
 */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { SPEED_CONTROL_NAME } from '../../mock-agent/scenarios-acp-1-36.mts'
import { eventLog } from './test-events'
import { AgentHost } from './agent-host'
import type { AgentProfile } from './profiles'

const profile: AgentProfile = {
  id: 'mock',
  label: 'Agent factice',
  command: process.execPath,
  args: [MOCK_AGENT_ENTRY, '--scenario', 'acp-1-36', '--delay', '0'],
  env: {}
}

describe('AgentHost : schéma ACP 1.36 (fiche 348)', () => {
  it('auth/status_update ignorée, réglage speed proposé, tour fini normalement', async () => {
    const { events, emit } = eventLog<AgentEvent>()
    const host = new AgentHost({ profile, workspace: process.cwd(), emit })
    try {
      await host.start()
      await host.prompt('Question')
      const items = events.reduce(reduceTranscript, emptyTranscript).items
      expect(items.filter((i) => i.kind === 'notice')).toEqual([])
      expect(items.at(-1)).toMatchObject({
        kind: 'agent',
        text: 'Réponse après les nouveautés du schéma 1.36.'
      })
      expect(host.snapshot().controls.find((c) => c.id === 'speed')).toMatchObject({
        name: SPEED_CONTROL_NAME,
        category: 'speed',
        currentValue: 'normal'
      })
    } finally {
      host.stop()
    }
  })
})
