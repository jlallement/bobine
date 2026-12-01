/**
 * Réponse tardive à `ask_user` quand le plafond de coût est atteint (fiche 317, F7), contre
 * l'agent factice réel (`question-plafond`, `--sans-cout`) et le gardien du plafond : la réponse
 * ne part pas au-delà du plafond sans accord ; elle attend, visible dans la file, et part quand le
 * plafond est relevé.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { CapPreferences } from '@shared/cost-cap'
import type { TranscriptItem } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from '../agent/profiles'
import { AppToolServer } from '../mcp/tool-server'
import { CostCapGuard } from './cost-cap'
import { ConversationManager } from './manager'

async function waitFor(condition: () => boolean, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`délai dépassé : ${condition.toString()}`)
    await new Promise((r) => setTimeout(r, 20))
  }
}

const cleanups: (() => Promise<void> | void)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

const PREFS: CapPreferences = { costCapEnabled: true, costCapAmount: 1, costCapTokens: 1000 }
const ANSWER = 'Réponse à ta question « Quel shell veux-tu utiliser ? » : zsh'

async function environment() {
  const root = mkdtempSync(join(tmpdir(), 'plafond-question-'))
  const toolServer = new AppToolServer()
  await toolServer.start()
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', 'question-plafond', '--delay', '0', '--sans-cout'],
    env: {}
  }
  const manager = new ConversationManager({
    profiles: [profile],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: root,
    neutralFolder: root,
    pathEnv: () => process.env['PATH'],
    agentHome: mkdtempSync(join(tmpdir(), 'maison-vide-')),
    toolServer,
    askUserWaitMs: 100
  })
  const guard = new CostCapGuard(manager, () => PREFS)
  const unguard = guard.start()
  cleanups.push(async () => {
    unguard()
    manager.stopAll()
    await toolServer.stop()
  })
  const id = manager.state().activeId
  const items = () => manager.view(id).transcript.items
  const card = () =>
    items().findLast(
      (i): i is Extract<TranscriptItem, { kind: 'cost-cap' }> => i.kind === 'cost-cap'
    )
  const question = () =>
    items().find(
      (i): i is Extract<TranscriptItem, { kind: 'elicitation' }> => i.kind === 'elicitation'
    )
  const sent = () => items().flatMap((i) => (i.kind === 'user' ? [i.text] : []))
  const queued = () => manager.view(id).snapshot?.queued.map((m) => m.text) ?? []
  return { manager, guard, id, items, card, question, sent, queued }
}

describe('réponse tardive au plafond de coût (fiche 317, F7)', () => {
  it('attend dans la file, visible, puis part à « Continuer »', async () => {
    const env = await environment()
    await env.manager.startActive()
    await env.manager.prompt(env.id, 'Fais un script')
    // Tour fini au-delà du plafond (jetons comptés à la fin) : la carte est posée.
    await waitFor(() => !!env.card() && env.manager.view(env.id).snapshot?.status === 'ready')
    const asked = env.question()
    expect(asked?.state).toBe('pending')
    env.manager.respondElicitation(env.id, asked?.requestId ?? '', {
      action: 'accept',
      content: { answer: 'zsh' }
    })
    await waitFor(() => env.queued().length > 0 || env.sent().length > 1)
    // Rien ne part au-delà du plafond : la réponse attend, visible.
    expect(env.sent()).toEqual(['Fais un script'])
    expect(env.queued()).toEqual([ANSWER])
    // « Continuer » relève le plafond : la réponse part.
    env.guard.answer(env.id, env.card()?.id ?? -1, 'continue')
    await waitFor(() => env.sent().length === 2)
    await waitFor(() => env.manager.view(env.id).snapshot?.status === 'ready')
    expect(env.sent()).toEqual(['Fais un script', ANSWER])
    expect(env.queued()).toEqual([])
  })
})
