import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SubagentRun } from '@shared/subagent'
import type { TranscriptItem } from '@shared/transcript'
import type { SubagentCost } from './adapters'
import { FOLLOW_FAILURES, FOLLOW_MS, SubagentTracker } from './subagent-tracker'
import { SubagentMarker } from './subagent-marks'
import { BOB_SUBAGENT_FORMAT } from './bob-subagents'
import { OPENCODE_SUBAGENT_FORMAT } from './opencode-subagents'
import { OPENCODE_SUBAGENT_STREAM } from './opencode-contract'

/**
 * Le suivi ne lit que la marque posée par l'hôte (fiche 140) : les mises à jour passent d'abord par
 * le marqueur, avec les formats de Bob et d'OpenCode (comme l'agent factice).
 */
function marked(tracker: SubagentTracker): SubagentTracker {
  const marker = new SubagentMarker({
    summary: () => '',
    subagentOf: (title, rawInput) =>
      OPENCODE_SUBAGENT_FORMAT.subagentOf(title, rawInput) ??
      BOB_SUBAGENT_FORMAT.subagentOf(title, rawInput),
    sessionId: OPENCODE_SUBAGENT_FORMAT.sessionId
  })
  const note = tracker.note.bind(tracker)
  tracker.note = (update) => note(marker.mark(update))
  // L'hôte oublie aussi ses marques à l'arrêt.
  const reset = tracker.reset.bind(tracker)
  tracker.reset = () => {
    marker.clear()
    reset()
  }
  return tracker
}

/** Formats relevés sur Bob 2.0.6 et OpenCode 1.19 (fiches 010, 053). */
const bobCall = (id: string, task: string): SessionUpdate => ({
  sessionUpdate: 'tool_call',
  toolCallId: id,
  title: `Running subagent: ${task}`,
  kind: 'other',
  status: 'pending',
  rawInput: { description: task, name: 'explore' }
})
const status = (id: string, s: 'in_progress' | 'completed' | 'failed'): SessionUpdate => ({
  sessionUpdate: 'tool_call_update',
  toolCallId: id,
  status: s
})

function setup(options: { rows?: () => SubagentCost[] | undefined; replay?: boolean } = {}) {
  let now = 1_000
  const events: [string, SubagentRun][] = []
  const onPoll = vi.fn()
  const tracker = marked(
    new SubagentTracker({
      emit: (id, run) => events.push([id, run]),
      ...(options.rows ? { costs: { read: options.rows, currency: 'bobcoins' }, onPoll } : {}),
      replay: options.replay ?? false,
      now: () => now,
      pollMs: 2000,
      settleMs: 1500
    })
  )
  return { tracker, events, onPoll, advance: (ms: number) => (now += ms) }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('sous-agents suivis en direct (fiche 053)', () => {
  it('début au premier in_progress, fin à completed ; les autres outils sont ignorés', () => {
    const { tracker, events, advance } = setup()
    tracker.note({ sessionUpdate: 'tool_call', toolCallId: 'read', title: 'Read a.txt' })
    tracker.note(bobCall('s1', 'Lis a.txt'))
    advance(500)
    tracker.note(status('s1', 'in_progress'))
    tracker.note(status('read', 'completed'))
    advance(12_000)
    tracker.note(status('s1', 'completed'))
    expect(events).toEqual([
      ['s1', { startedAt: 1_500 }],
      ['s1', { endedAt: 13_500 }]
    ])
  })

  it('OpenCode : reconnu sur la mise à jour qui porte la consigne ; session à rejouer', () => {
    const { tracker, events } = setup({ replay: true })
    tracker.note({ sessionUpdate: 'tool_call', toolCallId: 't', title: 'task', status: 'pending' })
    tracker.note({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't',
      title: 'Read notes',
      status: 'in_progress',
      rawInput: { description: 'Read notes', prompt: 'Read notes.txt', subagent_type: 'general' }
    })
    tracker.note({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't',
      status: 'completed',
      content: [
        {
          type: 'content',
          content: {
            type: 'text',
            text: '<task id="ses_enfant1" state="completed">\n<task_result>ok</task_result>\n</task>'
          }
        }
      ]
    })
    expect(events.map(([, run]) => Object.keys(run)[0])).toEqual([
      'startedAt',
      'endedAt',
      'sessionId'
    ])
    expect(events.at(-1)).toEqual(['t', { sessionId: 'ses_enfant1' }])
  })

  it('sans rejeu déclaré : pas de session, même si la réponse en nomme une', () => {
    const { tracker, events } = setup()
    tracker.note({
      sessionUpdate: 'tool_call',
      toolCallId: 't',
      title: 'Lire',
      status: 'completed',
      rawInput: { description: 'Lire', subagent_type: 'general' },
      content: [{ type: 'content', content: { type: 'text', text: '<task id="ses_x">' } }]
    })
    expect(events).toEqual([])
  })

  it('fin du tour : un sous-agent resté en cours se termine avec lui', () => {
    const { tracker, events, advance } = setup()
    tracker.note(bobCall('s1', 'Lis a.txt'))
    tracker.note(status('s1', 'in_progress'))
    advance(3_000)
    tracker.settle()
    expect(events.at(-1)).toEqual(['s1', { endedAt: 4_000 }])
    tracker.settle()
    expect(events).toHaveLength(2)
  })

  it('Bob : coût relu toutes les 2 s pendant le travail, puis à la fin et 1,5 s après', () => {
    let rows: SubagentCost[] = []
    const { tracker, events, onPoll, advance } = setup({ rows: () => rows })
    tracker.note(bobCall('s1', 'Lis a.txt'))
    tracker.note(status('s1', 'in_progress'))
    rows = [{ id: 'row1', title: 'Lis a.txt', createdAt: 1_100, cost: 0.002 }]
    vi.advanceTimersByTime(2000)
    rows = [{ id: 'row1', title: 'Lis a.txt', createdAt: 1_100, cost: 0.004 }]
    vi.advanceTimersByTime(2000)
    vi.advanceTimersByTime(2000) // inchangé : rien de plus
    advance(6_000)
    rows = [{ id: 'row1', title: 'Lis a.txt', createdAt: 1_100, cost: 0.0055 }]
    tracker.note(status('s1', 'completed'))
    rows = [{ id: 'row1', title: 'Lis a.txt', createdAt: 1_100, cost: 0.0058 }]
    vi.advanceTimersByTime(1500)
    const costs = events.flatMap(([, run]) => (run.cost ? [run.cost.amount] : []))
    expect(costs).toEqual([0.002, 0.004, 0.0055, 0.0058])
    expect(events.find(([, run]) => run.cost)?.[1].cost?.currency).toBe('bobcoins')
    expect(onPoll).toHaveBeenCalled()
    // Plus rien ne travaille : la relecture s'arrête.
    const calls = onPoll.mock.calls.length
    vi.advanceTimersByTime(10_000)
    expect(onPoll.mock.calls.length).toBe(calls)
  })

  it('Bob : ligne ↔ carte par la consigne, sinon par l’ordre de création ; sinon pas de coût', () => {
    const rows: SubagentCost[] = [
      // Sous-agent d'un tour précédent, même consigne : jamais rattaché.
      { id: 'ancienne', title: 'Lis b.txt', createdAt: 10, cost: 9 },
      // Titre différent de la consigne (`mask` de Bob) : rattaché par l'ordre de création.
      { id: 'masquée', title: 'résumé masqué', createdAt: 100_200, cost: 0.03 },
      { id: 'b', title: 'Lis b.txt', createdAt: 100_300, cost: 0.02 }
    ]
    const { tracker, events, advance } = setup({ rows: () => rows })
    advance(99_000)
    tracker.note(bobCall('s1', 'Lis a.txt'))
    tracker.note(bobCall('s2', 'Lis b.txt'))
    tracker.poll()
    expect(events).toEqual([
      ['s1', { cost: { amount: 0.03, currency: 'bobcoins' } }],
      ['s2', { cost: { amount: 0.02, currency: 'bobcoins' } }]
    ])
  })

  it('base illisible : aucun coût, aucune erreur', () => {
    const { tracker, events } = setup({ rows: () => undefined })
    tracker.note(bobCall('s1', 'Lis a.txt'))
    tracker.poll()
    expect(events).toEqual([])
  })

  it('reset : plus rien n’est suivi ni relu', () => {
    const { tracker, events, onPoll } = setup({ rows: () => [] })
    tracker.note(bobCall('s1', 'Lis a.txt'))
    tracker.reset()
    vi.advanceTimersByTime(10_000)
    tracker.note(status('s1', 'in_progress'))
    expect(events).toEqual([])
    expect(onPoll).not.toHaveBeenCalled()
  })

  it('OpenCode 2 : travail rattaché à la carte de même consigne, sinon à la plus ancienne', () => {
    const { tracker, events } = setup({ replay: true })
    const open = (id: string, description: string) => {
      tracker.note({ sessionUpdate: 'tool_call', toolCallId: id, title: 'subagent', rawInput: {} })
      tracker.note({
        sessionUpdate: 'tool_call_update',
        toolCallId: id,
        title: 'subagent',
        status: 'in_progress',
        rawInput: { agent: 'explore', description, prompt: `${description}, en détail` }
      })
    }
    open('a', 'Lire a.txt')
    open('b', 'Lire b.txt')
    // Même consigne que la carte b, bien qu'elle soit plus récente.
    expect(tracker.cardFor({ id: 'ses_b', parentId: 'p', depth: 1, title: 'Lire b.txt' })).toBe('b')
    // Déjà connu ; et un sous-agent qu'il lance va sous la même carte.
    expect(tracker.cardFor({ id: 'ses_b', parentId: 'p', depth: 1 })).toBe('b')
    expect(tracker.cardFor({ id: 'ses_b2', parentId: 'ses_b', depth: 2 })).toBe('b')
    // Titre inconnu : la plus ancienne carte libre.
    expect(tracker.cardFor({ id: 'ses_x', parentId: 'p', depth: 1, title: 'Autre' })).toBe('a')
    // Plus de carte libre.
    expect(tracker.cardFor({ id: 'ses_y', parentId: 'p', depth: 1 })).toBeUndefined()
    expect(events.filter(([, run]) => run.sessionId)).toEqual([
      ['b', { sessionId: 'ses_b' }],
      ['a', { sessionId: 'ses_x' }]
    ])
    // Fin : session lue aussi dans rawOutput.metadata.
    tracker.note({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'a',
      status: 'completed',
      content: [{ type: 'content', content: { type: 'text', text: 'ok' } }],
      rawOutput: { metadata: { sessionID: 'ses_x', status: 'completed' } }
    })
    expect(events.at(-1)).toEqual(['a', { sessionId: 'ses_x' }])
  })

  it('OpenCode 2 : carte terminée, plus de rattachement', () => {
    const { tracker } = setup()
    tracker.cardFor({ id: 'ses_z', parentId: 'p', depth: 1 })
    expect(tracker.cardFor({ id: 'ses_z', parentId: 'p', depth: 1 })).toBeUndefined()
  })
})

describe('sous-agent lancé en arrière-plan (OpenCode 2, fiche 122)', () => {
  /** Relevé sur OpenCode 2.0.32 (recette du 2026-10-22) : l'outil rend la main tout de suite. */
  const launched = (id: string): SessionUpdate => ({
    sessionUpdate: 'tool_call_update',
    toolCallId: id,
    status: 'completed',
    content: [
      {
        type: 'content',
        content: {
          type: 'text',
          text: 'The subagent is working in the background (sessionID: ses_fond).'
        }
      }
    ],
    rawOutput: { metadata: { sessionID: 'ses_fond', status: 'running', truncated: false } }
  })
  const call = (id: string): SessionUpdate => ({
    sessionUpdate: 'tool_call_update',
    toolCallId: id,
    title: 'subagent',
    status: 'in_progress',
    rawInput: { agent: 'general', description: 'Audit', prompt: 'Audite server.js' }
  })
  const tool = (status: 'in_progress' | 'completed'): TranscriptItem => ({
    kind: 'tool',
    id: 2,
    toolCallId: 'r',
    title: 'read',
    status,
    content: [],
    locations: []
  })
  const answer = (text: string): TranscriptItem => ({ kind: 'agent', id: 3, text })

  function setupBackground(replays: TranscriptItem[][]) {
    let now = 1_000
    const events: [string, SubagentRun][] = []
    const follow = vi.fn(async () => replays.shift() ?? replays.at(-1) ?? [])
    const tracker = marked(
      new SubagentTracker({
        emit: (id, run) => events.push([id, run]),
        replay: true,
        now: () => now,
        background: (update) =>
          update.sessionUpdate === 'tool_call_update' &&
          (update.rawOutput as { metadata?: { status?: string } } | undefined)?.metadata?.status ===
            'running',
        follow
      })
    )
    return { tracker, events, follow, advance: (ms: number) => (now += ms) }
  }

  it('reste en cours après son outil et la fin du tour ; fini avec sa réponse quand sa session a fini', async () => {
    const final = '8 problèmes de sécurité.'
    const t = setupBackground([
      [tool('in_progress')],
      [tool('completed'), answer('Je vérifie encore les chemins.'), tool('in_progress')],
      [tool('completed'), answer(final)],
      [tool('completed'), answer(final)]
    ])
    t.tracker.note(call('s1'))
    t.advance(300)
    t.tracker.note(launched('s1'))
    t.tracker.settle()
    expect(t.events).toEqual([
      ['s1', { startedAt: 1_000 }],
      ['s1', { sessionId: 'ses_fond', background: true }]
    ])
    // Relu à intervalle croissant ; une réponse sans outil en cours, deux fois de suite : fini.
    for (let i = 0; i < 6 && t.events.length < 3; i++) {
      t.advance(10_000)
      await vi.advanceTimersByTimeAsync(10_000)
    }
    expect(t.follow).toHaveBeenCalledWith('ses_fond')
    expect(t.events.at(-1)).toEqual(['s1', { endedAt: expect.any(Number), answer: final }])
    const calls = t.follow.mock.calls.length
    await vi.advanceTimersByTimeAsync(120_000)
    expect(t.follow.mock.calls.length).toBe(calls)
  })

  it('relectures de l’app : 2 s, 3 s, 5 s… ; remplaçables par le constructeur (harnais)', async () => {
    expect(FOLLOW_MS).toEqual([2000, 3000, 5000, 8000, 13_000, 20_000, 30_000])
    const t = setupBackground([[answer('Fini.')]])
    t.tracker.note(call('s1'))
    t.tracker.note(launched('s1'))
    t.tracker.settle()
    await vi.advanceTimersByTimeAsync(1_999)
    expect(t.follow).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(t.follow).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2_999)
    expect(t.follow).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(t.follow).toHaveBeenCalledTimes(2)

    const follow = vi.fn(async () => [answer('Fini.')])
    const events: [string, SubagentRun][] = []
    const fast = marked(
      new SubagentTracker({
        emit: (id, run) => events.push([id, run]),
        replay: true,
        background: (update) =>
          update.sessionUpdate === 'tool_call_update' &&
          (update.rawOutput as { metadata?: { status?: string } } | undefined)?.metadata?.status ===
            'running',
        follow,
        followMs: [200, 300]
      })
    )
    fast.note(call('s2'))
    fast.note(launched('s2'))
    fast.settle()
    await vi.advanceTimersByTimeAsync(500)
    expect(follow).toHaveBeenCalledTimes(2)
    expect(events.at(-1)).toEqual(['s2', { endedAt: expect.any(Number), answer: 'Fini.' }])
  })

  it('travail encore relayé en direct : pas encore fini', async () => {
    const t = setupBackground([[answer('Fini.')]])
    t.tracker.note(call('s1'))
    t.tracker.note(launched('s1'))
    const card = t.tracker.cardFor({
      id: 'ses_fond',
      parentId: 'ses_parent',
      depth: 1,
      title: 'Audit'
    })
    expect(card).toBe('s1')
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(2_000)
      t.tracker.cardFor({ id: 'ses_fond', parentId: 'ses_parent', depth: 1 })
    }
    expect(t.events.some(([, run]) => run.endedAt !== undefined)).toBe(false)
  })

  it('un autre message part avant sa fin : sa session reste à sa carte, il finit quand même (D25)', async () => {
    const final = 'Rapport : 4 problèmes.'
    const t = setupBackground([[tool('in_progress')], [answer(final)], [answer(final)]])
    t.tracker.note(call('s1'))
    t.tracker.note(launched('s1'))
    t.tracker.settle()
    // Tour suivant : un autre sous-agent, attendu celui-là, dont la session relaie sans titre.
    t.tracker.note({
      sessionUpdate: 'tool_call_update',
      toolCallId: 's2',
      title: 'subagent',
      status: 'in_progress',
      rawInput: { agent: 'general', description: 'Routes', prompt: 'Liste les routes' }
    })
    expect(t.tracker.cardFor({ id: 'ses_routes', parentId: 'ses_parent', depth: 1 })).toBe('s2')
    // Le travail de sa session, relayé pendant ce tour, va à sa carte à lui.
    expect(
      t.tracker.cardFor({
        id: 'ses_fond',
        parentId: 'ses_parent',
        depth: 1,
        title: 'Audit (@general)'
      })
    ).toBe('s1')
    t.tracker.note(status('s2', 'completed'))
    t.tracker.settle()
    for (let i = 0; i < 6 && !t.events.some(([id, run]) => id === 's1' && run.endedAt); i++) {
      await vi.advanceTimersByTimeAsync(10_000)
    }
    expect(t.events.filter(([id]) => id === 's1').at(-1)).toEqual([
      's1',
      { endedAt: expect.any(Number), answer: final }
    ])
  })

  it('agent arrêté ou nouvelle session : suivi perdu, plus de relecture', async () => {
    const t = setupBackground([[tool('in_progress')]])
    t.tracker.note(call('s1'))
    t.tracker.note(launched('s1'))
    t.tracker.reset()
    expect(t.events.at(-1)).toEqual(['s1', { lost: true }])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(t.follow).not.toHaveBeenCalled()
  })

  it('sans relecture possible (pas de `follow`) : fini comme avant, avec sa session', () => {
    const { tracker, events } = setup({ replay: true })
    tracker.note(call('s1'))
    tracker.note(launched('s1'))
    expect(events.at(-1)).toEqual(['s1', { sessionId: 'ses_fond' }])
  })

  describe('borne des relectures (fiche 303)', () => {
    const failed: TranscriptItem = {
      kind: 'tool',
      id: 2,
      toolCallId: 'r',
      title: 'read',
      status: 'failed',
      content: [],
      locations: []
    }
    const ended = (t: ReturnType<typeof setupBackground>) =>
      t.events.filter(([, run]) => run.endedAt !== undefined || run.lost)
    const start = (t: ReturnType<typeof setupBackground>) => {
      t.tracker.note(call('s1'))
      t.tracker.note(launched('s1'))
      t.tracker.settle()
    }

    it('caractérisation : sous-agent qui avance 40 min puis répond : fini avec sa réponse', async () => {
      // Chaque relecture voit un travail différent (un outil de plus), puis la réponse deux fois.
      const steps: TranscriptItem[][] = Array.from({ length: 90 }, (_, i) =>
        Array.from({ length: i + 1 }, (_, j) => ({ ...tool('completed'), id: j + 10 }))
      )
      const t = setupBackground([...steps, [answer('Fini.')], [answer('Fini.')]])
      start(t)
      await vi.advanceTimersByTimeAsync(40 * 60_000)
      expect(ended(t)).toEqual([])
      await vi.advanceTimersByTimeAsync(10 * 60_000)
      expect(ended(t)).toEqual([['s1', { endedAt: expect.any(Number), answer: 'Fini.' }]])
    })

    it('caractérisation : réponse qui change à chaque relecture : pas fini', async () => {
      const t = setupBackground(
        Array.from({ length: 20 }, (_, i) => [answer(`Étape ${i}`), tool('in_progress')])
      )
      start(t)
      await vi.advanceTimersByTimeAsync(5 * 60_000)
      expect(ended(t)).toEqual([])
    })

    it('session finie sur un outil en échec, rien en cours : fini sans rapport, relectures bornées', async () => {
      const t = setupBackground([])
      t.follow.mockImplementation(async () => [answer('Je lance la commande.'), failed])
      start(t)
      await vi.advanceTimersByTimeAsync(3_600_000)
      expect(ended(t)).toEqual([['s1', { endedAt: expect.any(Number) }]])
      const calls = t.follow.mock.calls.length
      expect(calls).toBeLessThanOrEqual(40)
      await vi.advanceTimersByTimeAsync(3_600_000)
      expect(t.follow.mock.calls.length).toBe(calls)
    })

    it('relecture toujours refusée : suivi en échec, borné (chasse 1.4, F1)', async () => {
      const t = setupBackground([])
      t.follow.mockImplementation(async () => {
        throw new Error('session illisible')
      })
      start(t)
      await vi.advanceTimersByTimeAsync(3_600_000)
      expect(ended(t)).toEqual([['s1', { endedAt: expect.any(Number), followFailed: true }]])
      expect(t.follow).toHaveBeenCalledTimes(FOLLOW_FAILURES)
    })

    it('chasse 1.4, F1 : refus réel « does not belong to cwd », l’agent qui parle et relaie : jamais plus de N relectures', async () => {
      // Le cas de la chasse : chaque relecture refusée, mais le parent parle hors tour (`nudge`) et
      // le travail du sous-agent est relayé (`cardFor`) entre deux : 111 lancements en 18 min.
      const t = setupBackground([])
      const at: number[] = []
      t.follow.mockImplementation(async () => {
        at.push(Date.now())
        throw new Error('Invalid params: session ses_fond does not belong to cwd: /tmp/projet')
      })
      start(t)
      for (let i = 0; i < 120; i++) {
        t.tracker.nudge()
        t.tracker.cardFor({ id: 'ses_fond', parentId: 'ses_parent', depth: 1 })
        await vi.advanceTimersByTimeAsync(10_000)
      }
      expect(FOLLOW_FAILURES).toBeLessThanOrEqual(5)
      expect(t.follow.mock.calls.length).toBeLessThanOrEqual(FOLLOW_FAILURES)
      expect(ended(t)).toEqual([['s1', { endedAt: expect.any(Number), followFailed: true }]])
      // Attente croissante entre deux tentatives, même relancées par l'agent qui parle.
      const gaps = at.slice(1).map((time, i) => time - (at[i] ?? 0))
      for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThanOrEqual(gaps[i - 1] ?? 0)
      const calls = t.follow.mock.calls.length
      await vi.advanceTimersByTimeAsync(3_600_000)
      expect(t.follow.mock.calls.length).toBe(calls)
    })

    it('une relecture réussie remet le compte des refus à zéro', async () => {
      const t = setupBackground([])
      let n = 0
      t.follow.mockImplementation(async () => {
        n++
        if (n % 3 === 0) return [tool('in_progress'), { ...tool('completed'), id: n + 10 }]
        throw new Error('refus passager')
      })
      start(t)
      await vi.advanceTimersByTimeAsync(10 * 60_000)
      expect(ended(t)).toEqual([])
    })

    it('outil figé « en cours » : borne plus longue, puis fini sans rapport', async () => {
      const t = setupBackground([])
      t.follow.mockImplementation(async () => [
        answer('Je lance la compilation.'),
        tool('in_progress')
      ])
      start(t)
      await vi.advanceTimersByTimeAsync(30 * 60_000)
      expect(ended(t)).toEqual([])
      await vi.advanceTimersByTimeAsync(60 * 60_000)
      expect(ended(t)).toEqual([['s1', { endedAt: expect.any(Number) }]])
    })

    it('travail relayé en direct pendant l’attente : la borne repart de zéro', async () => {
      const t = setupBackground([])
      t.follow.mockImplementation(async () => [answer('Je lance la commande.'), failed])
      start(t)
      t.tracker.cardFor({ id: 'ses_fond', parentId: 'ses_parent', depth: 1 })
      for (let i = 0; i < 6; i++) {
        await vi.advanceTimersByTimeAsync(10 * 60_000)
        t.tracker.cardFor({ id: 'ses_fond', parentId: 'ses_parent', depth: 1 })
      }
      expect(ended(t)).toEqual([])
    })

    it('« nudge » (l’agent parle) relance les relectures rapides sans repousser la borne', async () => {
      const t = setupBackground([])
      t.follow.mockImplementation(async () => [answer('Je lance la commande.'), failed])
      start(t)
      await vi.advanceTimersByTimeAsync(10 * 60_000)
      t.tracker.nudge()
      await vi.advanceTimersByTimeAsync(10 * 60_000)
      expect(ended(t)).toEqual([['s1', { endedAt: expect.any(Number) }]])
    })

    it('borne remplaçable par le constructeur (harnais)', async () => {
      const follow = vi.fn(async () => [failed])
      const events: [string, SubagentRun][] = []
      const tracker = marked(
        new SubagentTracker({
          emit: (id, run) => events.push([id, run]),
          replay: true,
          background: (update) =>
            update.sessionUpdate === 'tool_call_update' &&
            (update.rawOutput as { metadata?: { status?: string } } | undefined)?.metadata
              ?.status === 'running',
          follow,
          followMs: [100],
          followStallMs: 1_000
        })
      )
      tracker.note(call('s3'))
      tracker.note(launched('s3'))
      tracker.settle()
      await vi.advanceTimersByTimeAsync(1_500)
      expect(events.at(-1)).toEqual(['s3', { endedAt: expect.any(Number) }])
    })
  })
})

describe('OpenCode 2.3.0 : rapport hors tour et travail relu (fiche 232)', () => {
  /** Relevé sur OpenCode 2.3.0 (2026-11-16) : toujours en arrière-plan. */
  const launch = (tracker: SubagentTracker, id: string, session: string) => {
    tracker.note({
      sessionUpdate: 'tool_call_update',
      toolCallId: id,
      title: 'subagent',
      status: 'in_progress',
      rawInput: { agent: 'explore', description: `Lire ${id}`, prompt: `Lis ${id}` }
    })
    tracker.note({
      sessionUpdate: 'tool_call_update',
      toolCallId: id,
      status: 'completed',
      rawOutput: { metadata: { sessionID: session, status: 'running', truncated: false } }
    })
  }
  const read = (status: 'in_progress' | 'completed'): TranscriptItem => ({
    kind: 'tool',
    id: 1,
    toolCallId: 'read',
    title: 'read',
    status,
    content: [],
    locations: []
  })
  const word = (text: string): TranscriptItem => ({ kind: 'agent', id: 2, text })

  function setup23(sessions: Record<string, TranscriptItem[]>) {
    const events: [string, SubagentRun, TranscriptItem[] | undefined][] = []
    const follow = vi.fn(async (id: string) => sessions[id] ?? [])
    const tracker = marked(
      new SubagentTracker({
        emit: (id, run, work) => events.push([id, run, work]),
        replay: true,
        background: (update) =>
          update.sessionUpdate === 'tool_call_update' &&
          (update.rawOutput as { metadata?: { status?: string } } | undefined)?.metadata?.status ===
            'running',
        follow
      })
    )
    const ended = (id: string) => events.find(([i, run]) => i === id && run.endedAt !== undefined)
    return { tracker, events, follow, ended }
  }

  it('deux en parallèle : chacun fini avec sa réponse et son travail relu dans sa session', async () => {
    const sessions = {
      ses_a: [read('completed'), word('KANGOUROU')],
      ses_b: [read('in_progress')]
    }
    const t = setup23(sessions)
    launch(t.tracker, 'a', 'ses_a')
    launch(t.tracker, 'b', 'ses_b')
    t.tracker.settle()
    await vi.advanceTimersByTimeAsync(6_000)
    expect(t.ended('a')?.slice(1)).toEqual([
      { endedAt: expect.any(Number), answer: 'KANGOUROU' },
      [read('completed'), word('KANGOUROU')]
    ])
    expect(t.ended('b')).toBeUndefined()
    sessions.ses_b = [read('completed'), word('ZEBRE')]
    await vi.advanceTimersByTimeAsync(30_000)
    expect(t.ended('b')?.[1].answer).toBe('ZEBRE')
    expect(t.follow.mock.calls.every(([id]) => id === 'ses_a' || id === 'ses_b')).toBe(true)
  })

  it('l’agent parle hors tour : relecture avancée au premier délai, sans rafale', async () => {
    const sessions: Record<string, TranscriptItem[]> = { ses_a: [read('in_progress')] }
    const t = setup23(sessions)
    launch(t.tracker, 'a', 'ses_a')
    t.tracker.settle()
    // Relectures à 2, 5, 10, 18 s : toujours au travail ; la suivante est prévue à 31 s.
    await vi.advanceTimersByTimeAsync(18_000)
    expect(t.follow).toHaveBeenCalledTimes(4)
    sessions['ses_a'] = [read('completed'), word('KANGOUROU')]
    // Le rapport arrive : le parent répond hors tour, morceau après morceau.
    for (let i = 0; i < 10; i++) t.tracker.nudge()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(t.follow).toHaveBeenCalledTimes(5)
    // Confirmée à la relecture suivante (3 s), bien avant les 31 s prévues.
    await vi.advanceTimersByTimeAsync(3_000)
    expect(t.ended('a')?.[1].answer).toBe('KANGOUROU')
  })

  it('rien en arrière-plan : nudge ne relit rien', async () => {
    const t = setup23({})
    t.tracker.nudge()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(t.follow).not.toHaveBeenCalled()
  })
})

describe('sous-agent déplacé dans un worktree (chasse 1.4, F1)', () => {
  /** L'appel relayé de l'essai réel du 2026-12-02 (OpenCode 2.3.0), sans la marque. */
  const moved = (directory: string): SessionUpdate => ({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'ses_fond:call_move',
    status: 'completed',
    content: [
      {
        type: 'content',
        content: { type: 'text', text: JSON.stringify({ sessionID: 'ses_fond', directory }) }
      }
    ],
    rawOutput: {
      metadata: {
        toolCalls: [{ tool: 'opencode.session_move', status: 'completed', input: { directory } }],
        truncated: false
      }
    }
  })

  it('relu dans le dossier annoncé par le déplacement, et la carte le garde (« Voir son travail »)', async () => {
    vi.useFakeTimers()
    try {
      const events: [string, SubagentRun][] = []
      const follow = vi.fn(async () => [{ kind: 'agent', id: 1, text: 'Fini.' } as TranscriptItem])
      const tracker = marked(
        new SubagentTracker({
          emit: (id, run) => events.push([id, run]),
          replay: true,
          background: (update) =>
            update.sessionUpdate === 'tool_call_update' &&
            (update.rawOutput as { metadata?: { status?: string } } | undefined)?.metadata
              ?.status === 'running',
          movedTo: OPENCODE_SUBAGENT_STREAM.movedTo,
          follow
        })
      )
      tracker.note({
        sessionUpdate: 'tool_call_update',
        toolCallId: 's1',
        title: 'subagent',
        status: 'in_progress',
        rawInput: { agent: 'general', description: 'Worktree', prompt: 'Va dans le worktree' }
      })
      tracker.note({
        sessionUpdate: 'tool_call_update',
        toolCallId: 's1',
        status: 'completed',
        rawOutput: { metadata: { sessionID: 'ses_fond', status: 'running', truncated: false } }
      })
      const child = { id: 'ses_fond', parentId: 'ses_parent', depth: 1, title: 'Worktree' }
      expect(tracker.cardFor(child, moved('/tmp/essai-a'))).toBe('s1')
      tracker.settle()
      expect(events).toContainEqual(['s1', { cwd: '/tmp/essai-a' }])
      await vi.advanceTimersByTimeAsync(60_000)
      expect(follow).toHaveBeenCalledWith('ses_fond', '/tmp/essai-a')
      expect(follow).not.toHaveBeenCalledWith('ses_fond')
    } finally {
      vi.useRealTimers()
    }
  })
})
