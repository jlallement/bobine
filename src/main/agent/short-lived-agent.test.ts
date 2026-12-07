import { describe, expect, it, vi } from 'vitest'
import { methods } from '../../shared/acp-sdk.mts'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from './profiles'
import { killTree } from './process-utils'
import { withAgent } from './short-lived-agent'

vi.mock('./process-utils', async (importOriginal) => {
  const real = await importOriginal<typeof import('./process-utils')>()
  return { ...real, killTree: vi.fn(real.killTree) }
})

const mock: AgentProfile = {
  id: 'mock',
  label: 'Agent factice',
  command: process.execPath,
  args: [MOCK_AGENT_ENTRY, '--delay', '0', '--scenario', 'plantage-signal'],
  env: {}
}

describe('agent lancé pour l’occasion : arrêt de son arbre (fiche 138)', () => {
  it('agent mort pendant `use` : arbre arrêté dès sa sortie, une seule fois', async () => {
    vi.mocked(killTree).mockClear()
    let atExit = -1
    await withAgent({ profile: mock, cwd: process.cwd() }, async ({ connection, failed }) => {
      const { sessionId } = await connection.agent.request(methods.agent.session.new, {
        cwd: process.cwd(),
        mcpServers: []
      })
      // L'agent factice se tue (SIGKILL) pendant ce tour.
      void connection.agent
        .request(methods.agent.session.prompt, {
          sessionId,
          prompt: [{ type: 'text', text: 'Lance un outil' }]
        })
        .catch(() => {})
      await failed.catch(() => {})
      // Toujours dans `use` : sans arrêt à la sortie, rien n'aurait encore été arrêté.
      atExit = vi.mocked(killTree).mock.calls.length
    })
    expect(atExit).toBe(1)
    expect(killTree).toHaveBeenCalledTimes(1)
  })
})
