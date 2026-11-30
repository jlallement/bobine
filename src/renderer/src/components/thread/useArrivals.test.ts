/**
 * Message qui se pose (fiche 311, 6) : seulement ce qui arrive sous les yeux. Jamais au chargement
 * d'une conversation, ni en remontant l'historique, ni pour un fil rejoué ; une décision par
 * élément, qui ne change plus.
 */
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import motion from '../../motion.css?raw'
import { animatedRule, stoppedWhenReduced } from '../../motion-test-utils'
import { ARRIVAL_WINDOW_MS, useArrivals } from './useArrivals'

const NOW = 1_000_000
const now = () => NOW
const user = (id: number, extra: Partial<Extract<TranscriptItem, { kind: 'user' }>> = {}) =>
  ({ kind: 'user', id, text: 'q', at: NOW - 100, ...extra }) as TranscriptItem
const agent = (id: number) => ({ kind: 'agent', id, text: 'r' }) as TranscriptItem
const tool = (id: number) =>
  ({ kind: 'tool', id, toolCallId: `t${id}` }) as unknown as TranscriptItem

function hook(initial: TranscriptItem[], streaming = false) {
  return renderHook(({ items, busy }) => useArrivals(items, busy, now), {
    initialProps: { items: initial, busy: streaming }
  })
}

describe('useArrivals (fiche 311, 6)', () => {
  it('conversation chargée : rien de ce qui est là ne bouge, même un tour en cours', () => {
    const old = [user(1, { at: NOW - 60_000 }), agent(2), user(3, { at: NOW - 30_000 }), agent(4)]
    const { result } = hook(old, true)
    expect([...result.current]).toEqual([])
  })

  it('message envoyé ensuite : il se pose ; puis le premier bloc de la réponse, en cours', () => {
    const old = [user(1, { at: NOW - 60_000 }), agent(2)]
    const { result, rerender } = hook(old)
    rerender({ items: [...old, user(3)], busy: true })
    expect(result.current.has(3)).toBe(true)
    rerender({ items: [...old, user(3), agent(4)], busy: true })
    expect(result.current.has(4)).toBe(true)
    // Outil puis second bloc de la même réponse : pas d'animation.
    rerender({ items: [...old, user(3), agent(4), tool(5), agent(6)], busy: true })
    expect(result.current.has(5)).toBe(false)
    expect(result.current.has(6)).toBe(false)
  })

  it('conversation neuve (montée vide) : la première question et sa réponse se posent', () => {
    const { result, rerender } = hook([])
    expect(result.current.size).toBe(0)
    rerender({ items: [user(1)], busy: true })
    expect(result.current.has(1)).toBe(true)
    rerender({ items: [user(1), agent(2)], busy: true })
    expect(result.current.has(2)).toBe(true)
  })

  it('montée vide puis fil chargé d’un coup : rien ne bouge', () => {
    const { result, rerender } = hook([])
    rerender({
      items: [user(1, { at: NOW - 90_000 }), agent(2), user(3, { at: undefined })],
      busy: true
    })
    expect(result.current.size).toBe(0)
  })

  it('remonter l’historique : les éléments plus anciens ne bougent pas', () => {
    const { result, rerender } = hook([user(10, { at: NOW - 60_000 }), agent(11)])
    rerender({ items: [user(4), agent(5), user(10, { at: NOW - 60_000 }), agent(11)], busy: true })
    expect(result.current.size).toBe(0)
  })

  it('message ancien, sans heure, réveil, consigne de l’app, compaction : pas d’animation', () => {
    const { result, rerender } = hook([agent(1)])
    rerender({
      items: [
        agent(1),
        user(2, { at: NOW - ARRIVAL_WINDOW_MS }),
        user(3, { at: undefined }),
        user(4, { from: { kind: 'wake' } as never }),
        user(5, { compaction: true }),
        user(6, { at: NOW + 5000 })
      ],
      busy: false
    })
    expect(result.current.size).toBe(0)
  })

  it('réponse hors d’un tour en cours (rejeu) : pas d’animation', () => {
    const { result, rerender } = hook([user(1, { at: NOW - 60_000 })])
    rerender({ items: [user(1, { at: NOW - 60_000 }), agent(2)], busy: false })
    expect(result.current.has(2)).toBe(false)
  })

  it('réponse finie : la marque part (l’animation est jouée), aucune autre ne la prend', () => {
    const { result, rerender } = hook([agent(1)])
    rerender({ items: [agent(1), user(2), agent(3)], busy: true })
    expect(result.current.has(3)).toBe(true)
    rerender({ items: [agent(1), user(2), agent(3)], busy: false })
    expect(result.current.has(3)).toBe(false)
  })
})

describe('message qui se pose : CSS (fiche 311, 6)', () => {
  it.each([
    ['.msg-user-group.arrive', 'msg-sent'],
    ['.msg-agent-group.arrive > .msg-agent', 'reply-in']
  ])('%s : %s, une fois, arrêté quand on réduit les animations', (selector, name) => {
    const animation = animatedRule(motion, selector)
    expect(animation).toContain(name)
    expect(animation).not.toContain('infinite')
    expect(stoppedWhenReduced(motion, selector)).toBe(true)
  })

  it('aucune propriété qui change la hauteur du fil (suivi du bas, fiche 250)', () => {
    const frames = motion.slice(
      motion.indexOf('@keyframes msg-sent'),
      motion.indexOf('.msg-user-group.arrive')
    )
    expect(frames).not.toMatch(/height|margin|padding|max-height/)
  })
})
