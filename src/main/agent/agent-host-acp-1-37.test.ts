/**
 * Schéma ACP 1.37 (SDK 2.14, fiche 355) : `session/set_title` devient stable. C'est le client qui
 * le demande, et l'app ne le fait pas (le titre d'une conversation reste chez elle). Un agent qui
 * annonce `sessionCapabilities.title` est servi comme avant ; l'agent factice tient le contrat
 * pour le jour où l'app s'en servira.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { methods } from '../../shared/acp-sdk.mts'
import { initialize, MOCK_AGENT_ENTRY, withMockAgent } from '../../mock-agent/testing.mts'
import { eventLog } from './test-events'
import { AgentHost } from './agent-host'
import type { AgentProfile } from './profiles'

const CWD = '/tmp/projet'
const store = () => mkdtempSync(join(tmpdir(), 'acp-1-37-'))

describe('schéma ACP 1.37 : titre de session (fiche 355)', () => {
  it('agent factice : capacité annoncée, titre gardé et relu par session/list', async () => {
    await withMockAgent({ args: ['--titre-modifiable', '--store', store()] }, async (ctx) => {
      const init = await initialize(ctx)
      expect(init.agentCapabilities?.sessionCapabilities?.title).toEqual({})
      const { sessionId } = await ctx.request(methods.agent.session.new, {
        cwd: CWD,
        mcpServers: []
      })
      const set = await ctx.request(methods.agent.session.setTitle, {
        sessionId,
        title: 'Titre choisi'
      })
      expect(set).toMatchObject({ title: 'Titre choisi' })
      const { sessions } = await ctx.request(methods.agent.session.list, { cwd: CWD })
      expect(sessions.find((s) => s.sessionId === sessionId)?.title).toBe('Titre choisi')
      // Session inconnue : -32002 (resource not found), comme le demande le schéma.
      await expect(
        ctx.request(methods.agent.session.setTitle, { sessionId: 'absente', title: 'x' })
      ).rejects.toMatchObject({ code: -32002 })
    })
  })

  it('sans la capacité : session/set_title inconnue', async () => {
    await withMockAgent({ args: ['--store', store()] }, async (ctx) => {
      const init = await initialize(ctx)
      expect(init.agentCapabilities?.sessionCapabilities?.title).toBeUndefined()
      const { sessionId } = await ctx.request(methods.agent.session.new, {
        cwd: CWD,
        mcpServers: []
      })
      await expect(
        ctx.request(methods.agent.session.setTitle, { sessionId, title: 'x' })
      ).rejects.toMatchObject({ code: -32601 })
    })
  })

  it('hôte de l’app : un agent qui annonce la capacité est servi comme avant', async () => {
    const profile: AgentProfile = {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '0', '--titre-modifiable'],
      env: {}
    }
    const { events, emit } = eventLog<AgentEvent>()
    const host = new AgentHost({ profile, workspace: process.cwd(), emit })
    try {
      await host.start()
      await host.prompt('Question')
      const items = events.reduce(reduceTranscript, emptyTranscript).items
      expect(items.filter((i) => i.kind === 'notice')).toEqual([])
      expect(items.at(-1)).toMatchObject({ kind: 'agent' })
    } finally {
      host.stop()
    }
  })
})
