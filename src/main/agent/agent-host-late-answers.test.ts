/**
 * Réponses tardives à `ask_user` (fiche 317), contre l'agent factice réel et le serveur MCP de
 * l'app : réponse donnée après l'abandon de l'appel, quand le dernier tour s'est arrêté à la
 * limite d'étapes (F6, `limite-etapes-question`) ou quand le plafond de coût retient la file (F7,
 * `question-bob`).
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript, type TranscriptItem } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AppToolServer } from '../mcp/tool-server'
import { AgentHost, type AgentHostOptions } from './agent-host'
import { eventLog } from './test-events'

async function withQuestion(scenario: string, options: Partial<AgentHostOptions> = {}) {
  const store = mkdtempSync(join(tmpdir(), 'host-late-'))
  const toolServer = new AppToolServer()
  await toolServer.start()
  const { events, emit, until } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', store],
      env: {}
    },
    workspace: process.cwd(),
    emit,
    toolServer,
    askUserWaitMs: 100,
    ...options
  })
  await host.start()
  const question = () =>
    events.find(
      (e): e is Extract<AgentEvent, { type: 'elicitation-request' }> =>
        e.type === 'elicitation-request'
    )
  const items = () => events.reduce(reduceTranscript, emptyTranscript).items
  const ends = () => events.flatMap((e) => (e.type === 'turn-end' ? [e] : []))
  const answer = (choice: string) =>
    host.respondElicitation(question()?.requestId ?? '', {
      action: 'accept',
      content: { answer: choice }
    })
  return {
    host,
    events,
    until,
    question,
    items,
    ends,
    answer,
    stop: () => (host.stop(), toolServer.stop())
  }
}

const users = (items: TranscriptItem[]) => items.flatMap((i) => (i.kind === 'user' ? [i.text] : []))

/** Absence vérifiée : aucun évènement ne dit qu'un envoi ne partira pas. */
async function quiet(ms = 200): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

describe('réponse tardive après la limite d’étapes (fiche 317, F6)', () => {
  it('ne part pas dans la session à sa limite et ne remplace pas le message à renvoyer', async () => {
    const t = await withQuestion('limite-etapes-question')
    // Premier tour : la question expire (100 ms), puis la limite arrête le tour.
    await t.host.prompt('Passe à PanacheEntityBase')
    expect(t.ends().map((e) => e.stopReason)).toEqual(['max_turn_requests'])
    // « Continue » : refusé aussitôt, sans travail ; la carte propose de rouvrir.
    await t.host.prompt('Continue')
    expect(t.ends().at(-1)?.limit).toEqual({ refused: true, reopen: true })
    // La réponse arrive maintenant : elle attend, visible dans la file.
    t.answer('Oui')
    await quiet()
    expect(t.ends()).toHaveLength(2)
    expect(users(t.items())).toEqual(['Passe à PanacheEntityBase', 'Continue'])
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual([
      'Réponse à ta question « Faut-il aussi migrer les dépôts ? » : Oui'
    ])
    // « Rouvrir et continuer » : c'est « Continue » qui repart, puis la réponse.
    await t.host.afterTurnLimit('reopen')
    await t.until(() => t.ends().length === 4 && t.host.snapshot().status === 'ready')
    const resent = t.items().filter((i) => i.kind === 'user')
    expect(resent.map((u) => [u.text, u.kind === 'user' ? u.resent : undefined])).toEqual([
      ['Passe à PanacheEntityBase', undefined],
      ['Continue', 1],
      ['Réponse à ta question « Faut-il aussi migrer les dépôts ? » : Oui', undefined]
    ])
    expect(t.host.snapshot().queued).toEqual([])
    t.stop()
  })

  it('hors limite, une réponse tardive part toujours tout de suite (inchangé)', async () => {
    const t = await withQuestion('question-bob')
    await t.host.prompt('Fais un script')
    t.answer('zsh')
    await t.until(() => t.ends().length === 2 && t.host.snapshot().status === 'ready')
    expect(users(t.items())).toEqual([
      'Fais un script',
      'Réponse à ta question « Quel shell veux-tu utiliser pour ton script hello ? » : zsh'
    ])
    t.stop()
  })
})

describe('réponse tardive pendant que le plafond retient la file (fiche 317, F7)', () => {
  it('attend dans la file, visible, puis part quand la file est relancée', async () => {
    let held = false
    const t = await withQuestion('question-bob', { holdQueue: () => held })
    await t.host.prompt('Fais un script')
    // Plafond atteint après ce tour : la file est retenue.
    held = true
    t.answer('zsh')
    await quiet()
    expect(t.ends()).toHaveLength(1)
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual([
      'Réponse à ta question « Quel shell veux-tu utiliser pour ton script hello ? » : zsh'
    ])
    // Plafond relevé (« Continuer », « Aucun ») : la file repart, réponse comprise.
    held = false
    t.host.resumeQueue()
    await t.until(() => t.ends().length === 2 && t.host.snapshot().status === 'ready')
    expect(users(t.items())).toEqual([
      'Fais un script',
      'Réponse à ta question « Quel shell veux-tu utiliser pour ton script hello ? » : zsh'
    ])
    expect(t.host.snapshot().queued).toEqual([])
    t.stop()
  })
})
