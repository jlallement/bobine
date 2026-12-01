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
import { bobDbCosts } from '../agent/bob-costs'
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
/** Bob : 0,0125 bobcoin par tour, écrit dans sa base après la réponse. Un tour franchit 0,01. */
const BOB_PREFS: CapPreferences = { ...PREFS, costCapAmount: 0.01 }
const SHELL = 'Réponse à ta question « Quel shell veux-tu utiliser ? » : zsh'
const EDITOR = 'Réponse à ta question « Quel éditeur veux-tu utiliser ? » : vim'

/**
 * `tokens` : jetons dans la réponse du tour (`--sans-cout`) ; `bob` : coût écrit dans la base de
 * l'agent 600 ms après le tour et relu par l'app (`--cout-bob`, comme Bob, fiche 109).
 */
async function environment(cost: 'tokens' | 'bob' = 'tokens') {
  const root = mkdtempSync(join(tmpdir(), 'plafond-question-'))
  const toolServer = new AppToolServer()
  await toolServer.start()
  const bobDb = join(root, 'bob.db')
  const costArgs =
    cost === 'tokens'
      ? ['--delay', '0', '--sans-cout']
      : ['--delay', '150', '--bob-db', bobDb, '--cout-bob', '--cout-bob-delai', '600']
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', 'question-plafond', ...costArgs],
    env: {},
    ...(cost === 'bob' ? { costSource: bobDbCosts(bobDb) } : {})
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
  const guard = new CostCapGuard(manager, () => (cost === 'bob' ? BOB_PREFS : PREFS))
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
  const questions = () =>
    items().filter(
      (i): i is Extract<TranscriptItem, { kind: 'elicitation' }> => i.kind === 'elicitation'
    )
  const answer = (index: number, choice: string) =>
    manager.respondElicitation(id, questions()[index]?.requestId ?? '', {
      action: 'accept',
      content: { answer: choice }
    })
  const sent = () => items().flatMap((i) => (i.kind === 'user' ? [i.text] : []))
  const queued = () => manager.view(id).snapshot?.queued.map((m) => m.text) ?? []
  const status = () => manager.view(id).snapshot?.status
  return { manager, guard, id, items, card, questions, answer, sent, queued, status }
}

describe('réponse tardive au plafond de coût (fiche 317, F7)', () => {
  it('deux réponses : elles attendent dans la file, visibles et dans l’ordre, puis partent à « Continuer »', async () => {
    const env = await environment()
    await env.manager.startActive()
    await env.manager.prompt(env.id, 'Fais un script')
    // Tour fini au-delà du plafond (jetons comptés à la fin) : la carte est posée.
    await waitFor(() => !!env.card() && env.status() === 'ready')
    expect(env.questions().map((q) => q.state)).toEqual(['pending', 'pending'])
    env.answer(0, 'zsh')
    env.answer(1, 'vim')
    await waitFor(() => env.queued().length === 2 || env.sent().length > 1)
    // Rien ne part au-delà du plafond : les réponses attendent, visibles.
    expect(env.sent()).toEqual(['Fais un script'])
    expect(env.queued()).toEqual([SHELL, EDITOR])
    // « Continuer » relève le plafond : elles partent ensemble, comme la file.
    env.guard.answer(env.id, env.card()?.id ?? -1, 'continue')
    await waitFor(() => env.sent().length === 2)
    await waitFor(() => env.status() === 'ready')
    expect(env.sent()).toEqual(['Fais un script', `${SHELL}\n\n${EDITOR}`])
    expect(env.queued()).toEqual([])
  })

  it('coût relu après le tour (comme Bob) : la réponse donnée pendant le tour attend sa lecture', async () => {
    const env = await environment('bob')
    await env.manager.startActive()
    const turn = env.manager.prompt(env.id, 'Fais un script')
    // Seconde question posée : la première a expiré (100 ms), le tour continue (150 ms par
    // étape). Sa réponse, donnée maintenant, est tardive et attend la fin du tour.
    await waitFor(() => env.questions().length === 2)
    expect(env.status()).toBe('busy')
    env.answer(0, 'zsh')
    await turn
    // Coût écrit 600 ms après le tour, relu : le plafond (0,01) est franchi, la carte posée.
    await waitFor(() => !!env.card())
    await waitFor(() => env.queued().length === 1 || env.sent().length > 1)
    expect(env.sent()).toEqual(['Fais un script'])
    expect(env.queued()).toEqual([SHELL])
    env.guard.answer(env.id, env.card()?.id ?? -1, 'continue')
    await waitFor(() => env.sent().length === 2)
    expect(env.sent()).toEqual(['Fais un script', SHELL])
  }, 20_000)
})
