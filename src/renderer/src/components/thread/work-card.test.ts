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
  it('retire un paragraphe qui redit l’avis sans aucun mot nouveau (ponctuation, Markdown, ordre)', () => {
    expect(
      withoutSummary(`Les six fichiers ont été relus, rien de bloquant.\n\nDétail.`, summary)
    ).toBe('Détail.')
    expect(withoutSummary('**Rien de bloquant** : les six fichiers ont été relus !', summary)).toBe(
      ''
    )
  })

  // Revue du lot A : jamais une réserve, un nom ou un chiffre cachés.
  it('garde tout paragraphe qui apporte un mot, un chiffre ou une réserve', () => {
    const keep = (reply: string, said: string) => expect(withoutSummary(reply, said)).toBe(reply)
    keep('Rien à signaler, sauf test lent.', 'Rien à signaler.')
    keep('Une remarque haute : fuite mémoire.', 'Une remarque haute.')
    keep('Les six fichiers ont été relus : retry absent.', summary)
    keep('Les 6 fichiers ont été relus : rien de bloquant.', summary)
    keep('Les six fichiers ont été relus : rien de bloquant (ligne 42).', summary)
    keep(
      'Deux remarques rendues : une remarque haute à corriger.',
      'Une remarque haute à corriger.'
    )
  })

  it('ne touche jamais à un bloc de code, même fait des mots de l’avis', () => {
    const reply = 'Rien à signaler.\n\n```\nrien à signaler\n\nrien\n```\n\n    rien à signaler'
    expect(withoutSummary(reply, 'Rien à signaler.')).toBe(
      '```\nrien à signaler\n\nrien\n```\n\n    rien à signaler'
    )
  })

  it('garde une réponse différente, et tout sans avis', () => {
    const reply = 'J’ai relu le jeu.\n\nLes six fichiers vont bien.'
    expect(withoutSummary(reply, summary)).toBe(reply)
    expect(withoutSummary(reply, undefined)).toBe(reply)
    expect(withoutSummary(reply, '  ')).toBe(reply)
  })
})
