import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CapPreferences } from '@shared/cost-cap'
import type { TranscriptItem } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { CostCapGuard } from './cost-cap'
import { ConversationManager } from './manager'

/**
 * Chasse 1.4 (majeur) : la consommation qui franchit le plafond arrive juste avant la fin du tour
 * (`usage_update` puis `turn-end`, comme l'agent factice et OpenCode). Le gardien demandait
 * l'interruption, mais le tour était déjà allé au bout : la carte disait « Bobine a interrompu la
 * réponse », et une tâche planifiée « Arrêtée au plafond ». Un tour fini normalement donne la
 * carte « a dépassé le plafond » (`interrupted: false`).
 */
function waitFor(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const check = () => {
      if (predicate()) return resolve()
      if (Date.now() - started > timeoutMs) return reject(new Error('waitFor : délai dépassé'))
      setTimeout(check, 10)
    }
    check()
  })
}

const PREFS: CapPreferences = { costCapEnabled: true, costCapAmount: 0.01, costCapTokens: 10 }

function environment(scenario: string) {
  const root = mkdtempSync(join(tmpdir(), 'plafond-fin-'))
  const manager = new ConversationManager({
    profiles: [
      {
        id: 'mock',
        label: 'Factice',
        command: process.execPath,
        args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0'],
        env: {}
      }
    ],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: root,
    neutralFolder: root,
    pathEnv: () => process.env['PATH'],
    agentHome: mkdtempSync(join(tmpdir(), 'maison-vide-'))
  })
  new CostCapGuard(manager, () => PREFS).start()
  const id = manager.state().activeId
  const items = () => manager.view(id).transcript.items
  const card = () =>
    items().findLast(
      (i): i is Extract<TranscriptItem, { kind: 'cost-cap' }> => i.kind === 'cost-cap'
    )
  return { manager, id, items, card }
}

describe('plafond franchi par la consommation de fin de tour (chasse 1.4)', () => {
  it.each(['streaming-texte', 'fil-long'])(
    '%s : la réponse va au bout, la carte dit « dépassé », pas « interrompu »',
    async (scenario) => {
      const { manager, id, items, card } = environment(scenario)
      await manager.startActive()
      await manager.prompt(id, 'Bonjour')
      await waitFor(() => !!card() && manager.view(id).snapshot?.status === 'ready')
      expect(card()).toMatchObject({ interrupted: false })
      expect(
        items().some((i) => i.kind === 'notice' && i.message?.key === 'transcript.notice.cancelled')
      ).toBe(false)
      expect(items().filter((i) => i.kind === 'cost-cap')).toHaveLength(1)
      manager.stopAll()
    },
    30_000
  )
})
