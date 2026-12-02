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

async function withQuestion(
  scenario: string,
  options: Partial<AgentHostOptions> = {},
  delayMs = 0
) {
  const store = mkdtempSync(join(tmpdir(), 'host-late-'))
  const toolServer = new AppToolServer()
  await toolServer.start()
  const { events, emit, until } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [
        MOCK_AGENT_ENTRY,
        '--scenario',
        scenario,
        '--delay',
        String(delayMs),
        '--store',
        store
      ],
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

describe('réponse tardive quand le modèle est à choisir (fiche 314, revue finale)', () => {
  it('attend dans la file, jamais perdue, puis part au choix du modèle', async () => {
    const t = await withQuestion('modele-absent-question')
    await t.host.prompt('Fais un script')
    // Le tour a annoncé un modèle absent de la liste : rien ne part avant un choix.
    t.answer('zsh')
    await quiet()
    expect(t.ends()).toHaveLength(1)
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual([
      'Réponse à ta question « Quel shell ? » : zsh'
    ])
    await t.host.setControl('model', 'interne/qwen3-32b')
    await t.until(() => t.ends().length === 2 && t.host.snapshot().status === 'ready')
    expect(users(t.items())).toEqual([
      'Fais un script',
      'Réponse à ta question « Quel shell ? » : zsh'
    ])
    expect(t.host.snapshot().queued).toEqual([])
    t.stop()
  })
})

const SHELL = 'Réponse à ta question « Quel shell veux-tu utiliser pour ton script hello ? » : zsh'

describe('réponse tardive rendue à l’hôte suivant à « Relancer » (fiche 317, revue)', () => {
  it('reçue pendant un tour : rendue par takeQueued, avant la file', async () => {
    const t = await withQuestion('question-bob', {}, 400)
    const turn = t.host.prompt('Fais un script')
    await t.until(() => !!t.question())
    // La question expire (100 ms) ; l'agent écrit encore (400 ms par morceau) : réponse tardive.
    await t.until(() =>
      t.items().some((i) => i.kind === 'agent' && i.text.includes('Résultat de l’outil'))
    )
    expect(t.host.snapshot().status).toBe('busy')
    await t.host.send('En file')
    t.answer('zsh')
    await t.until(() => t.events.some((e) => e.type === 'elicitation-resolved'))
    await quiet(50)
    // Ce que fait « Relancer » (`ConversationManager.restart`) : file reprise, hôte arrêté.
    const handedOver = t.host.takeQueued()
    t.stop()
    await turn
    expect(handedOver.map((m) => m.text)).toEqual([SHELL, 'En file'])
    expect(t.host.takeQueued()).toEqual([])
  })

  it('en préparation : rendue à l’hôte suivant, jamais envoyée par l’ancien', async () => {
    let release: (value: string | undefined) => void = () => {}
    let held = false
    const t = await withQuestion('question-compactee', {
      // Après la compaction, le message suivant attend le contexte de session : la réponse
      // tardive reste en préparation tant qu'il n'est pas rendu.
      sessionContext: (_tools, moment) => {
        if (moment !== 'compacted') return undefined
        held = true
        return new Promise((resolve) => (release = resolve))
      }
    })
    await t.host.prompt('Fais un script')
    t.answer('zsh')
    await new Promise<void>((resolve) => {
      const check = () => (held ? resolve() : setTimeout(check, 10))
      check()
    })
    const handedOver = t.host.takeQueued()
    t.stop()
    release(undefined)
    await quiet()
    expect(handedOver.map((m) => m.text)).toEqual([
      'Réponse à ta question « Quel shell veux-tu utiliser ? » : zsh'
    ])
    expect(users(t.items())).toEqual(['Fais un script'])
    expect(t.events.some((e) => e.type === 'notice' && e.level === 'error')).toBe(false)
  })
})

describe('réponse tardive et file pleine (fiche 317, revue)', () => {
  it('file retenue pleine : la réponse la rejoint quand même, en dernier, et rien ne reste coincé', async () => {
    let held = false
    const t = await withQuestion('question-bob', { holdQueue: () => held }, 150)
    const turn = t.host.prompt('Fais un script')
    await t.until(() => t.host.snapshot().status === 'busy')
    for (let i = 1; i <= 20; i++) await t.host.send(`Message ${i}`)
    await t.until(() => !!t.question())
    held = true
    await turn
    await t.until(() => t.host.snapshot().status === 'ready')
    t.answer('zsh')
    await t.until(() => t.host.snapshot().queued.length === 21)
    expect(
      t.host
        .snapshot()
        .queued.map((m) => m.text)
        .at(-1)
    ).toBe(SHELL)
    expect(t.host.restartable).toBe(false)
    // Plafond relevé : tout part, dans l'ordre, sans rien laisser derrière.
    held = false
    t.host.resumeQueue()
    await t.until(() => users(t.items()).length === 2 && t.host.snapshot().status === 'ready')
    expect(t.host.snapshot().queued).toEqual([])
    // Un seul message (la file part en un lot) : les 20 messages, puis la réponse.
    const last = users(t.items()).at(-1) ?? ''
    expect(last.startsWith('Message 1\n\n')).toBe(true)
    expect(last.endsWith(`Message 20\n\n${SHELL}`)).toBe(true)
    await t.until(() => t.host.restartable)
    t.stop()
  })
})

describe('« Envoyer maintenant » une réponse retenue à la limite d’étapes (fiche 317, revue)', () => {
  it('choix de l’utilisateur : elle part, est refusée, et devient le message à renvoyer', async () => {
    const t = await withQuestion('limite-etapes-question')
    await t.host.prompt('Passe à PanacheEntityBase')
    await t.host.prompt('Continue')
    t.answer('Oui')
    await t.until(() => t.host.snapshot().queued.length === 1)
    const [queued] = t.host.snapshot().queued
    await t.host.sendNow(queued?.id ?? '')
    await t.until(() => t.ends().length === 3 && t.host.snapshot().status === 'ready')
    expect(t.ends().at(-1)?.limit).toEqual({ refused: true, reopen: true })
    // « Rouvrir » renvoie alors la réponse : c'est le dernier message envoyé, par choix.
    await t.host.afterTurnLimit('reopen')
    await t.until(() => t.ends().length === 4 && t.host.snapshot().status === 'ready')
    const resent = t.items().flatMap((i) => (i.kind === 'user' && i.resent ? [i.text] : []))
    expect(resent).toEqual(['Réponse à ta question « Faut-il aussi migrer les dépôts ? » : Oui'])
    t.stop()
  })
})
