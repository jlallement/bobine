/**
 * Hôte d'agent remplacé (« Relancer », dossier ajouté, archivage, mise en veille) : ses cartes en
 * attente (autorisations, questions) se ferment dans le fil, et leurs identifiants ne peuvent pas
 * répondre au nouvel hôte (fiche 303). Contre l'agent factice réel.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AppToolServer } from '../mcp/tool-server'
import type { AgentProfile } from '../agent/profiles'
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

async function environment(scenario: string) {
  const root = mkdtempSync(join(tmpdir(), 'hote-remplace-'))
  const toolServer = new AppToolServer()
  await toolServer.start()
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0'],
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
  cleanups.push(async () => {
    manager.stopAll()
    await toolServer.stop()
  })
  const id = manager.state().activeId
  const items = () => manager.view(id).transcript.items
  const questions = () =>
    items().filter(
      (i): i is Extract<TranscriptItem, { kind: 'elicitation' }> => i.kind === 'elicitation'
    )
  const permissionOf = () => {
    const tool = items().find((i) => i.kind === 'tool' && i.permission)
    return tool?.kind === 'tool' ? tool.permission : undefined
  }
  const ready = () => waitFor(() => manager.view(id).snapshot?.status === 'ready')
  return { manager, id, items, questions, permissionOf, ready }
}

/** Question `ask_user` restée ouverte après le tour (réponse tardive, agent prêt). */
async function lateQuestion() {
  const env = await environment('question-bob')
  await env.manager.startActive()
  await env.manager.prompt(env.id, 'Fais un script')
  await env.ready()
  expect(env.questions().at(-1)).toMatchObject({ state: 'pending' })
  return env
}

describe('hôte remplacé : ses cartes en attente (fiche 303)', () => {
  it('caractérisation : question tardive répondue avant la relance, réponse gardée telle quelle', async () => {
    const env = await lateQuestion()
    const card = env.questions().at(-1)
    env.manager.respondElicitation(env.id, card?.requestId ?? '', {
      action: 'accept',
      content: { answer: 'zsh' }
    })
    await waitFor(() => env.items().some((i) => i.kind === 'user' && i.text.includes('zsh')))
    await env.ready()
    await env.manager.restart(env.id)
    await env.ready()
    // La réponse est partie en message : son tour (même scénario) repose une question, à part.
    const answered = env.questions().find((q) => q.requestId === card?.requestId)
    expect(answered).toMatchObject({ state: 'accept' })
  }, 30_000)

  it('question tardive ouverte, « Relancer » : la carte se ferme, son identifiant est refusé', async () => {
    const env = await lateQuestion()
    const requestId = env.questions().at(-1)?.requestId ?? ''
    await env.manager.restart(env.id)
    await env.ready()
    expect(env.questions().at(-1)).toMatchObject({ requestId, state: 'cancel' })
    expect(() =>
      env.manager.respondElicitation(env.id, requestId, {
        action: 'accept',
        content: { answer: 'zsh' }
      })
    ).toThrow()
  }, 30_000)

  it('vieille carte face à la première question du nouvel hôte : identifiants distincts, rien ne se croise', async () => {
    const env = await lateQuestion()
    const old = env.questions().at(-1)?.requestId ?? ''
    await env.manager.restart(env.id)
    await env.ready()
    await env.manager.prompt(env.id, 'Fais un autre script')
    await env.ready()
    const fresh = env.questions().at(-1)
    expect(fresh).toMatchObject({ state: 'pending' })
    expect(fresh?.requestId).not.toBe(old)
    expect(() =>
      env.manager.respondElicitation(env.id, old, { action: 'accept', content: { answer: 'zsh' } })
    ).toThrow()
    expect(env.questions().at(-1)).toMatchObject({ state: 'pending' })
  }, 30_000)

  it('autorisation en attente pendant le tour, « Relancer » : la carte se ferme', async () => {
    const env = await environment('permission')
    await env.manager.startActive()
    void env.manager.prompt(env.id, 'Modifie').catch(() => {})
    await waitFor(() => env.permissionOf()?.state === 'pending')
    await env.manager.restart(env.id)
    await env.ready()
    expect(env.permissionOf()).toMatchObject({ state: 'cancelled' })
  }, 30_000)

  it('archivage avec une question tardive ouverte : la carte se ferme', async () => {
    const env = await lateQuestion()
    env.manager.setArchived(env.id, true)
    await waitFor(() => env.questions().at(-1)?.state === 'cancel')
  }, 30_000)

  it('conversation supprimée : rien n’est réécrit après coup', async () => {
    const env = await lateQuestion()
    const other = env.manager.state().activeId
    await env.manager.delete(env.id)
    await new Promise((r) => setTimeout(r, 50))
    expect(() => env.manager.view(env.id)).toThrow()
    expect(env.manager.state().conversations.some((c) => c.id === env.id)).toBe(false)
    void other
  }, 30_000)
})
