/**
 * Plafond de coût × file d'attente (fiches 157, 303 ; revue d'intégration A4, A5), contre
 * l'agent factice réel : ordre des messages à « Continuer », reprise de la file quand le plafond
 * de la conversation change.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CapPreferences } from '@shared/cost-cap'
import type { TranscriptItem } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from '../agent/profiles'
import { CostCapGuard } from './cost-cap'
import { ConversationManager } from './manager'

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

/** Un gestionnaire sur l'agent factice, le gardien du plafond branché avec ces réglages. */
function environment(
  scenario: string,
  prefs: CapPreferences,
  extraArgs: string[] = [],
  more: Partial<AgentProfile> = {}
) {
  const root = mkdtempSync(join(tmpdir(), 'plafond-'))
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '20', ...extraArgs],
    env: {},
    ...more
  }
  const manager = new ConversationManager({
    profiles: [profile],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: root,
    neutralFolder: root,
    pathEnv: () => process.env['PATH'],
    agentHome: mkdtempSync(join(tmpdir(), 'maison-vide-'))
  })
  const guard = new CostCapGuard(manager, () => prefs)
  guard.start()
  const id = manager.state().activeId
  const items = () => manager.view(id).transcript.items
  const card = () =>
    items().findLast(
      (i): i is Extract<TranscriptItem, { kind: 'cost-cap' }> => i.kind === 'cost-cap'
    )
  return { manager, guard, id, items, card }
}

const PREFS: CapPreferences = { costCapEnabled: true, costCapAmount: 1, costCapTokens: 1000 }

const queuedTexts = (manager: ConversationManager, id: string) =>
  manager.view(id).snapshot?.queued.map((m) => m.text) ?? []
const sentTexts = (items: () => TranscriptItem[]) =>
  items().flatMap((i) => (i.kind === 'user' ? [i.text] : []))

/** Un message mis en file pendant un tour qui finit au-delà du plafond (1 000 jetons) : retenu. */
async function queuedWhileCrossing() {
  const env = environment('jetons-sans-cout', PREFS, ['--sans-cout'])
  await env.manager.startActive()
  const first = env.manager.prompt(env.id, 'Réponds')
  await waitFor(() => env.manager.view(env.id).snapshot?.status === 'busy')
  await env.manager.prompt(env.id, 'Ancien, en file')
  await first
  await waitFor(() => !!env.card())
  expect(queuedTexts(env.manager, env.id)).toEqual(['Ancien, en file'])
  return env
}

/** Prouver qu'un envoi n'arrive pas : aucun évènement à attendre, une pause bornée. */
async function nothingSent(): Promise<void> {
  // eslint-disable-next-line no-restricted-syntax -- absence d'envoi, rien à attendre
  await new Promise((r) => setTimeout(r, 800))
}

describe('« Continuer » sur un message retenu, file retenue plus ancienne (A4)', () => {
  it('bug : la file (plus ancienne) part d’abord, puis le message retenu ; rien ne reste sans le dire', async () => {
    const env = await queuedWhileCrossing()
    await env.manager.prompt(env.id, 'Récent, retenu')
    await waitFor(() => env.card()?.held !== undefined)
    const heldCard = env.card()?.id ?? 0
    env.guard.answer(env.id, heldCard, 'continue')
    // La file d'abord. Ce tour franchit à son tour le plafond relevé (un pas, 1 000 jetons) : le
    // message retenu attend dans la file, visible, et une nouvelle carte le dit.
    await waitFor(() => sentTexts(env.items).length === 2)
    await waitFor(() => (env.card()?.id ?? 0) > heldCard)
    expect(sentTexts(env.items)).toEqual(['Réponds', 'Ancien, en file'])
    expect(queuedTexts(env.manager, env.id)).toEqual(['Récent, retenu'])
    expect(env.card()).toMatchObject({ limit: 2000 })
    expect(env.card()?.answer).toBeUndefined()
    // « Continuer » encore : il part à son tour, la file est vide.
    env.guard.answer(env.id, env.card()?.id ?? 0, 'continue')
    await waitFor(() => sentTexts(env.items).length === 3)
    await waitFor(() => env.manager.view(env.id).snapshot?.status === 'ready')
    expect(sentTexts(env.items)).toEqual(['Réponds', 'Ancien, en file', 'Récent, retenu'])
    expect(queuedTexts(env.manager, env.id)).toEqual([])
    env.manager.stopAll()
  }, 30_000)

  it('« Arrêter » sur le message retenu : ni lui ni la file ne partent, la file reste visible', async () => {
    const env = await queuedWhileCrossing()
    await env.manager.prompt(env.id, 'Récent, retenu')
    await waitFor(() => env.card()?.held !== undefined)
    env.guard.answer(env.id, env.card()?.id ?? 0, 'stop')
    await nothingSent()
    expect(sentTexts(env.items)).toEqual(['Réponds'])
    expect(queuedTexts(env.manager, env.id)).toEqual(['Ancien, en file'])
    env.manager.stopAll()
  }, 30_000)

  it('caractérisation : message retenu sans file : « Continuer » l’envoie', async () => {
    const env = environment('jetons-sans-cout', PREFS, ['--sans-cout'])
    await env.manager.startActive()
    await env.manager.prompt(env.id, 'Réponds')
    await waitFor(() => !!env.card())
    await env.manager.prompt(env.id, 'Retenu')
    await waitFor(() => env.card()?.held !== undefined)
    env.guard.answer(env.id, env.card()?.id ?? 0, 'continue')
    await waitFor(() => sentTexts(env.items).includes('Retenu'))
    expect(sentTexts(env.items)).toEqual(['Réponds', 'Retenu'])
    env.manager.stopAll()
  }, 30_000)
})

describe('plafond de la conversation changé : la file retenue repart s’il n’est plus atteint (A5)', () => {
  it('bug : « Aucun » : la file part d’elle-même', async () => {
    const env = await queuedWhileCrossing()
    env.guard.setCap(env.id, 'none')
    await waitFor(() => sentTexts(env.items).includes('Ancien, en file'))
    await waitFor(() => env.manager.view(env.id).snapshot?.status === 'ready')
    expect(queuedTexts(env.manager, env.id)).toEqual([])
    env.manager.stopAll()
  }, 30_000)

  it('bug : plus aucun plafond posé (`null`) : la file part', async () => {
    const env = await queuedWhileCrossing()
    env.guard.setCap(env.id, null)
    await waitFor(() => sentTexts(env.items).includes('Ancien, en file'))
    env.manager.stopAll()
  }, 30_000)

  it('bug : plafond relevé au-dessus de la dépense : la file part', async () => {
    const env = await queuedWhileCrossing()
    env.guard.setCap(env.id, { limit: 1_000_000, unit: 'tokens' })
    await waitFor(() => sentTexts(env.items).includes('Ancien, en file'))
    env.manager.stopAll()
  }, 30_000)

  it('plafond changé mais toujours atteint (ou réglages, atteint) : la file reste retenue', async () => {
    const env = await queuedWhileCrossing()
    env.guard.setCap(env.id, { limit: 10, unit: 'tokens' })
    env.guard.setCap(env.id, 'settings')
    await nothingSent()
    expect(sentTexts(env.items)).toEqual(['Réponds'])
    expect(queuedTexts(env.manager, env.id)).toEqual(['Ancien, en file'])
    env.manager.stopAll()
  }, 30_000)

  it('« Aucun » sans file : rien ne part, aucune erreur ; deux fois de suite : pareil', async () => {
    const env = environment('jetons-sans-cout', PREFS, ['--sans-cout'])
    await env.manager.startActive()
    await env.manager.prompt(env.id, 'Réponds')
    env.guard.setCap(env.id, 'none')
    env.guard.setCap(env.id, 'none')
    await nothingSent()
    expect(sentTexts(env.items)).toEqual(['Réponds'])
    env.manager.stopAll()
  }, 30_000)

  it('conversation inconnue : sans erreur', () => {
    const env = environment('echo', PREFS)
    expect(() => env.guard.setCap('inconnue', 'none')).not.toThrow()
    env.manager.stopAll()
  })
})
