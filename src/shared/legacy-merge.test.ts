/**
 * Anciens fils (fiche 329) : un évènement `children-merge` d'une ancienne version, même sans `merge`
 * ou abîmé, n'empêche pas d'ouvrir la conversation.
 */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from './agent'
import { legacyMergedCount } from './legacy-merge'
import { emptyTranscript, reduceTranscript, type TranscriptItem } from './transcript'

const replay = (events: unknown[]) =>
  events.reduce<typeof emptyTranscript>(
    (state, event) => reduceTranscript(state, event as AgentEvent),
    emptyTranscript
  )

describe('reduceLegacyMerge : anciens évènements relus sans planter', () => {
  it('sans `merge`, `merge` nul ou d’un autre type : ignoré, la suite du fil relue', () => {
    const state = replay([
      { type: 'children-merge' },
      { type: 'children-merge', merge: null },
      { type: 'children-merge', merge: 'abîmé' },
      { type: 'user-message', text: 'après' }
    ])
    expect(state.items.some((i) => i.kind === 'children-merge')).toBe(false)
    expect(state.items.map((i) => i.kind)).toEqual(['user'])
  })

  it('lignes absentes ou abîmées : une ligne inerte, compte juste', () => {
    const state = replay([
      { type: 'children-merge', merge: { runId: 'r1', base: 'main' } },
      {
        type: 'children-merge',
        merge: {
          runId: 'r1',
          base: 'main',
          rows: [null, 3, { childId: 'a', title: 'A', state: 'merged' }]
        }
      }
    ])
    const merges = state.items.filter(
      (i): i is Extract<TranscriptItem, { kind: 'children-merge' }> => i.kind === 'children-merge'
    )
    expect(merges).toHaveLength(1)
    expect(merges[0]?.rows).toEqual([{ childId: 'a', title: 'A', state: 'merged' }])
    expect(legacyMergedCount(merges[0] ?? { rows: [] })).toBe(1)
  })
})
