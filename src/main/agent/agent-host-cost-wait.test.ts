/**
 * Attente de la lecture du coût avant d'envoyer la file (fiche 317, seconde revue), contre l'agent
 * factice « comme Bob » : coût écrit dans sa base après le tour, relu par l'app ; un plafond suit
 * la conversation (`costWatched`).
 *
 * Aucun ordre n'est laissé à la vitesse de la machine (fiche 345) : le tour est tenu par
 * `--verrou-fin-de-tour` tant que l'essai n'a pas mis ses messages en file, et le coût par
 * `--cout-bob-verrou` tant que l'essai n'a pas vu la lecture en cours. Avant, des délais de
 * l'agent (300 ms par étape, coût à 2 s) devaient couvrir ces fenêtres, et les deux tours complets
 * prenaient 12 s sur 20 à vide, plus de 20 sous charge.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AppToolServer } from '../mcp/tool-server'
import { AgentHost } from './agent-host'
import { bobDbCosts } from './bob-costs'
import { eventLog } from './test-events'

async function bobLike(scenario: string) {
  const dir = mkdtempSync(join(tmpdir(), 'cout-attente-'))
  const bobDb = join(dir, 'bob.db')
  // Verrous posés avant le lancement : le premier tour et son coût sont tenus.
  const turnLock = join(dir, 'tour')
  const costLock = join(dir, 'cout')
  writeFileSync(turnLock, '')
  writeFileSync(costLock, '')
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
        '5',
        '--bob-db',
        bobDb,
        '--cout-bob',
        '--cout-bob-delai',
        '0',
        '--cout-bob-verrou',
        costLock,
        '--verrou-fin-de-tour',
        turnLock
      ],
      env: {},
      costSource: bobDbCosts(bobDb)
    },
    workspace: process.cwd(),
    emit,
    toolServer,
    askUserWaitMs: 100,
    costWatched: () => true
  })
  await host.start()
  const sent = () =>
    events
      .reduce(reduceTranscript, emptyTranscript)
      .items.flatMap((i) => (i.kind === 'user' ? [i.text] : []))
  const reading = () => {
    const last = events.findLast((e) => e.type === 'cost-reading')
    return last?.type === 'cost-reading' && last.active
  }
  const ready = () => host.snapshot().status === 'ready'
  return {
    host,
    events,
    until,
    sent,
    reading,
    ready,
    releaseTurn: () => rmSync(turnLock, { force: true }),
    releaseCost: () => rmSync(costLock, { force: true }),
    stop: () => (host.stop(), toolServer.stop())
  }
}

describe('pendant l’attente du coût du tour (fiche 317, seconde revue)', () => {
  it('un message tapé rejoint la file, derrière elle, et attend le coût avec elle (R1)', async () => {
    const t = await bobLike('streaming-texte')
    const turn = t.host.prompt('Premier')
    await t.until(() => t.host.snapshot().status === 'busy')
    // Tour tenu : le message part forcément dans la file.
    await t.host.send('En file (plus ancien)')
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual(['En file (plus ancien)'])
    t.releaseTurn()
    await turn
    // Tour fini, coût tenu donc pas encore lu : la file attend la lecture.
    await t.until(() => t.ready() && t.reading())
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual(['En file (plus ancien)'])
    await t.host.send('Tapé ensuite (plus récent)')
    expect(t.sent()).toEqual(['Premier'])
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual([
      'En file (plus ancien)',
      'Tapé ensuite (plus récent)'
    ])
    // Coût écrit puis lu : tout part ensemble, dans l'ordre.
    t.releaseCost()
    await t.until(() => t.sent().length === 2 && t.ready())
    expect(t.sent()).toEqual(['Premier', 'En file (plus ancien)\n\nTapé ensuite (plus récent)'])
    t.stop()
  }, 20_000)

  it('« Envoyer maintenant » : la réponse tardive retenue part en tête, avant le message', async () => {
    const t = await bobLike('question-bob')
    const question = () =>
      t.events.find(
        (e): e is Extract<AgentEvent, { type: 'elicitation-request' }> =>
          e.type === 'elicitation-request'
      )
    const turn = t.host.prompt('Fais un script')
    await t.until(() => !!question())
    // La question expire (100 ms) ; le tour est tenu : réponse tardive, puis un message en file.
    await t.until(() =>
      t.events.some(
        (e) =>
          e.type === 'update' &&
          e.update.sessionUpdate === 'tool_call_update' &&
          e.update.status === 'completed'
      )
    )
    t.host.respondElicitation(question()?.requestId ?? '', {
      action: 'accept',
      content: { answer: 'zsh' }
    })
    await t.host.send('Et ajoute un test')
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual(['Et ajoute un test'])
    t.releaseTurn()
    await turn
    // Coût tenu : la lecture dure, la file et la réponse tardive l'attendent.
    await t.until(() => t.ready() && t.reading() && t.host.snapshot().queued.length === 1)
    const [queued] = t.host.snapshot().queued
    await t.host.sendNow(queued?.id ?? '')
    await t.until(() => t.sent().length === 2)
    t.releaseCost()
    expect(t.sent()[1]).toBe(
      'Réponse à ta question « Quel shell veux-tu utiliser pour ton script hello ? » : zsh\n\nEt ajoute un test'
    )
    await t.until(() => t.ready())
    t.stop()
  }, 20_000)
})
