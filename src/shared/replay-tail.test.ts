import { describe, expect, it } from 'vitest'
import { markResent, replayTail } from './replay-tail'
import type { AgentEvent } from './agent'
import { emptyTranscript, reduceTranscript, type TranscriptItem } from './transcript'

const user = (id: number, text: string): TranscriptItem => ({ kind: 'user', id, text })
const agent = (id: number, text: string): TranscriptItem => ({ kind: 'agent', id, text })
const notice = (id: number): TranscriptItem => ({ kind: 'notice', id, level: 'info', text: 'avis' })

describe('replayTail (fil gardé face au rejeu, fiche 103)', () => {
  it('rien à ajouter quand le rejeu ne dépasse pas le fil', () => {
    const stored = [user(1, 'Un'), agent(2, 'A'), notice(3)]
    expect(replayTail(stored, [user(1, 'Un'), agent(2, 'A')])).toEqual([])
    expect(replayTail(stored, [])).toEqual([])
  })

  it('session continuée ailleurs : la fin du rejeu, à partir du premier message inconnu', () => {
    const stored = [user(1, 'Un'), agent(2, 'A'), notice(3)]
    const replayed = [user(1, 'Un'), agent(2, 'A'), user(3, 'Deux'), agent(4, 'B')]
    expect(replayTail(stored, replayed)).toEqual([user(3, 'Deux'), agent(4, 'B')])
  })

  it('fil sans message utilisateur (un avis seul) : tout le rejeu', () => {
    const replayed = [user(1, 'Un'), agent(2, 'A')]
    expect(replayTail([notice(1)], replayed)).toEqual(replayed)
    expect(replayTail([], replayed)).toEqual(replayed)
  })

  it('les éléments du rejeu avant le premier message inconnu ne comptent pas, même différents', () => {
    const stored = [user(1, 'Un'), agent(2, 'A')]
    const replayed = [user(1, 'Un'), agent(2, 'A, refaite autrement'), user(3, 'Deux')]
    expect(replayTail(stored, replayed)).toEqual([user(3, 'Deux')])
  })
})

describe('replayTail après une bascule vers un autre agent (fiche 108)', () => {
  const handover = (id: number): TranscriptItem => ({
    kind: 'handover',
    id,
    from: { profileId: 'bob', label: 'IBM Bob' },
    to: { profileId: 'opencode', label: 'OpenCode' }
  })

  it('seuls comptent les messages de la session en cours, après la dernière bascule', () => {
    const stored = [user(1, 'Un'), agent(2, 'A'), user(3, 'Deux'), handover(4), user(5, 'Trois')]
    // La nouvelle session ne connaît que « Trois » ; elle a continué ailleurs avec « Quatre ».
    const replayed = [user(1, 'Trois'), agent(2, 'C'), user(3, 'Quatre'), agent(4, 'D')]
    expect(replayTail(stored, replayed)).toEqual([user(3, 'Quatre'), agent(4, 'D')])
    expect(replayTail(stored, replayed.slice(0, 2))).toEqual([])
  })

  it('bascule sans message depuis : tout le rejeu de la nouvelle session est nouveau', () => {
    const stored = [user(1, 'Un'), agent(2, 'A'), handover(3)]
    expect(replayTail(stored, [user(1, 'Ailleurs')])).toEqual([user(1, 'Ailleurs')])
  })

  it('message renvoyé après un refus de connexion (D10) : que l’agent l’ait gardé une fois ou deux', () => {
    const state = { items: [user(1, 'Un'), notice(2), agent(3, 'A')], nextId: 4 }
    const stored = markResent(state, false).items
    expect(stored[0]).toMatchObject({ kind: 'user', resent: 1 })
    // Gardé deux fois (refusé puis renvoyé), ou une seule : rien de venu d'ailleurs.
    expect(replayTail(stored, [user(1, 'Un'), user(2, 'Un'), agent(3, 'A')])).toEqual([])
    expect(replayTail(stored, [user(1, 'Un'), agent(2, 'A')])).toEqual([])
    // Un vrai message d'ailleurs, après : ajouté dans les deux cas.
    expect(replayTail(stored, [user(1, 'Un'), user(2, 'Un'), user(3, 'Deux')])).toEqual([
      user(3, 'Deux')
    ])
    expect(replayTail(stored, [user(1, 'Un'), user(2, 'Deux')])).toEqual([user(2, 'Deux')])
    // Sans marque, une répétition reste un tour d'ailleurs.
    expect(replayTail(state.items, [user(1, 'Un'), user(2, 'Un')])).toEqual([user(2, 'Un')])
  })

  it('renvoi dans une session neuve (ADR-0030) : compté sur la bascule, visible une seule fois', () => {
    const handover: TranscriptItem = {
      kind: 'handover',
      id: 3,
      from: { profileId: 'mock', label: 'M' },
      to: { profileId: 'mock', label: 'M' },
      reason: 'no-resume'
    } as TranscriptItem
    const state = { items: [user(1, 'Un'), notice(2), handover], nextId: 4 }
    const stored = markResent(state, true).items
    expect(stored.filter((item) => item.kind === 'user')).toHaveLength(1)
    expect(stored.at(-1)).toMatchObject({ kind: 'handover', resent: 1 })
    // La session neuve ne l'a reçu qu'une fois : rien d'ajouté ; un message d'ailleurs, oui.
    expect(replayTail(stored, [user(1, 'Un'), agent(2, 'A')])).toEqual([])
    expect(replayTail(stored, [user(1, 'Un'), user(2, 'Deux')])).toEqual([user(2, 'Deux')])
  })
})

describe('nouvelles tentatives d’un tour (fiche 142) face au rejeu (fiche 303)', () => {
  /** Fil vu en direct : « Bonjour », puis `failures` tentatives ratées suivies d'un renvoi. */
  function live(failures: number, ended: 'error' | 'success') {
    const events: AgentEvent[] = [
      { type: 'user-message', text: 'Bonjour', at: 1 },
      ...Array.from({ length: failures }, (): AgentEvent => ({ type: 'attempt-failed' })),
      ended === 'error'
        ? { type: 'turn-error', message: 'réseau' }
        : { type: 'turn-end', stopReason: 'end_turn', at: 2 }
    ]
    return events.reduce(reduceTranscript, emptyTranscript)
  }
  /** Ce que rejoue l'agent : le message gardé à chaque envoi, avec un début de réponse. */
  const copies = (count: number): TranscriptItem[] =>
    Array.from({ length: count }, (_, i) => [
      user(2 * i + 1, 'Bonjour'),
      agent(2 * i + 2, '…')
    ]).flat()

  it('caractérisation : une tentative ratée ferme les outils en cours, sans avis ni message de plus', () => {
    const state = [
      { type: 'user-message', text: 'Bonjour', at: 1 },
      {
        type: 'update',
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 't',
          title: 'read',
          status: 'in_progress'
        }
      },
      { type: 'attempt-failed' }
    ] satisfies AgentEvent[]
    const items = state.reduce(reduceTranscript, emptyTranscript).items
    expect(items.map((i) => i.kind)).toEqual(['user', 'tool'])
    expect(items[1]).toMatchObject({ status: 'cancelled' })
  })

  it('cinq tentatives puis l’échec : les six copies gardées par l’agent ne viennent pas d’ailleurs', () => {
    const stored = live(5, 'error').items
    expect(replayTail(stored, copies(6))).toEqual([])
    // Gardé moins de fois (l'agent n'enregistre pas un message en échec) : rien non plus.
    expect(replayTail(stored, copies(1))).toEqual([])
    expect(replayTail(stored, copies(3))).toEqual([])
  })

  it('deux tentatives puis la réussite : trois copies, rien d’ailleurs', () => {
    expect(replayTail(live(2, 'success').items, copies(3))).toEqual([])
  })

  it('un vrai message d’ailleurs après les copies : ajouté, une fois', () => {
    const stored = live(2, 'error').items
    const replayed = [...copies(3), user(7, 'Suite ailleurs'), agent(8, 'B')]
    expect(replayTail(stored, replayed)).toEqual([user(7, 'Suite ailleurs'), agent(8, 'B')])
  })

  it('le même texte renvoyé ailleurs au-delà des tentatives : compté comme venu d’ailleurs', () => {
    const stored = live(1, 'error').items
    // Deux envois de l'app (1 tentative ratée) ; une troisième copie vient d'ailleurs.
    expect(replayTail(stored, copies(3))).toEqual([user(5, 'Bonjour'), agent(6, '…')])
  })

  it('tentatives d’un tour précédent : n’absorbent pas les copies d’un message suivant', () => {
    const first = live(2, 'error')
    const state = [
      { type: 'user-message', text: 'Deux', at: 3 } as AgentEvent,
      { type: 'turn-end', stopReason: 'end_turn', at: 4 } as AgentEvent
    ].reduce(reduceTranscript, first)
    const replayed = [...copies(3), user(7, 'Deux'), user(8, 'Deux')]
    expect(replayTail(state.items, replayed)).toEqual([user(8, 'Deux')])
  })
})
