/**
 * Schéma ACP 1.38 (SDK 2.15, fiche 356) : `session/rewind` et `session_rewound`, instables. L'app
 * n'annonce pas `session.rewind` : un agent conforme ne lui envoie jamais `session_rewound`, et un
 * agent qui l'envoie quand même est ignoré (rien n'est retiré du fil, aucun avis).
 */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AFTER_REWOUND, BEFORE_REWOUND } from '../../mock-agent/scenarios-acp-1-38.mts'
import { initializeParams } from './announced'
import { eventLog } from './test-events'
import { AgentHost } from './agent-host'
import type { AgentProfile } from './profiles'

const profile: AgentProfile = {
  id: 'mock',
  label: 'Agent factice',
  command: process.execPath,
  args: [MOCK_AGENT_ENTRY, '--scenario', 'acp-1-38', '--delay', '0'],
  env: {}
}

describe('AgentHost : schéma ACP 1.38 (fiche 356)', () => {
  it('l’app n’annonce ni session.rewind ni session.cursors', () => {
    const session = initializeParams('0.0.0').clientCapabilities?.session
    expect(session?.rewind).toBeUndefined()
    expect(session?.cursors).toBeUndefined()
  })

  it('session_rewound non demandé : ignoré, fil intact, tour fini normalement', async () => {
    const { events, emit } = eventLog<AgentEvent>()
    const host = new AgentHost({ profile, workspace: process.cwd(), emit })
    try {
      await host.start()
      await host.prompt('Question')
      const items = events.reduce(reduceTranscript, emptyTranscript).items
      expect(items.filter((i) => i.kind === 'notice')).toEqual([])
      const said = items
        .filter((i) => i.kind === 'agent')
        .map((i) => i.text)
        .join('')
      expect(said).toContain(BEFORE_REWOUND)
      expect(said).toContain(AFTER_REWOUND)
      expect(items.find((i) => i.kind === 'user')).toMatchObject({ text: 'Question' })
    } finally {
      host.stop()
    }
  })
})
