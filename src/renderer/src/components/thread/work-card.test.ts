import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { relayOf, withoutSummary } from './work-card'

type Report = Extract<TranscriptItem, { kind: 'child-report' }>

const report = { kind: 'child-report', id: 2, childId: 'a' } as unknown as Report
const user = (id: number, extra: Partial<Extract<TranscriptItem, { kind: 'user' }>> = {}) =>
  ({ kind: 'user', id, text: 'x', at: id * 1000, ...extra }) as TranscriptItem
const answer = (id: number) => ({ kind: 'agent', id, text: 'ok' }) as TranscriptItem

describe('transmission d’une réponse de travail (fiche 272)', () => {
  it('une compaction ne la transmet pas : elle attend le prochain vrai message', () => {
    const items = [user(1), report, user(3, { text: '/compact', compaction: true }), answer(4)]
    expect(relayOf(report, items)).toEqual({ sent: false })
    expect(relayOf(report, [...items, user(5), answer(6)])).toEqual({ sent: true, at: 5000 })
  })
})

describe('withoutSummary (fiche 330)', () => {
  const summary = 'Les six fichiers ont été relus : rien de bloquant.'
  it('retire le paragraphe qui redit l’avis, à la ponctuation ou à un mot près', () => {
    expect(
      withoutSummary(`Les six fichiers ont été relus, rien de bloquant.\n\nDétail.`, summary)
    ).toBe('Détail.')
    expect(withoutSummary('**Les 6 fichiers ont été relus** : rien de bloquant.', summary)).toBe('')
    // Tout l'avis, précédé de quelques mots (agent factice, capture 265-relecture-remarques).
    expect(
      withoutSummary(
        'Deux remarques rendues : une remarque haute à corriger.',
        'Une remarque haute à corriger.'
      )
    ).toBe('')
  })
  it('garde une réponse différente, et tout sans avis', () => {
    const reply = 'J’ai relu le jeu.\n\nLes six fichiers vont bien.'
    expect(withoutSummary(reply, summary)).toBe(reply)
    expect(withoutSummary(reply, undefined)).toBe(reply)
    expect(withoutSummary(reply, '  ')).toBe(reply)
  })
})
