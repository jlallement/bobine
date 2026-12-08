import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GestureFeed, LONG_PRESS_MS } from '../../screen-gestures'
import { AGENT_MS, RELEASED_MS } from '../../gesture-overlay'
import { GestureOverlay, type AgentMark } from './GestureOverlay'

/** Calque du pointeur (fiche 341) : ce qu'il dessine, et combien de temps. */

const SCREEN = { width: 402, height: 874 }

function show(feed: GestureFeed, options: { longPress?: boolean; agent?: AgentMark | null } = {}) {
  return render(
    <GestureOverlay
      feed={feed}
      scale={0.5}
      screen={SCREEN}
      longPress={options.longPress ?? true}
      agent={options.agent ?? null}
    />
  )
}

describe('calque du pointeur', () => {
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance'
      ]
    })
  )
  afterEach(() => vi.useRealTimers())

  it('muet, à la taille de l’écran affiché', () => {
    show(new GestureFeed())
    const overlay = screen.getByTestId('gesture-overlay')
    expect(overlay.getAttribute('aria-hidden')).toBe('true')
    expect(overlay.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 201 437')
  })

  it('appui tenu : anneau après 150 ms, complet (double anneau) au seuil de l’appui long', () => {
    const feed = new GestureFeed()
    show(feed)
    act(() => feed.set({ press: { at: { x: 100, y: 100 }, since: performance.now() } }))
    expect(screen.getByTestId('gesture-press')).toBeTruthy()
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByTestId('gesture-hold').hasAttribute('data-done')).toBe(false)
    act(() => vi.advanceTimersByTime(LONG_PRESS_MS))
    expect(screen.getByTestId('gesture-hold').getAttribute('data-done')).toBe('true')
  })

  it('appareil sans appui long : l’appui reste un appui, sans anneau', () => {
    const feed = new GestureFeed()
    show(feed, { longPress: false })
    act(() => feed.set({ press: { at: { x: 100, y: 100 }, since: performance.now() } }))
    act(() => vi.advanceTimersByTime(LONG_PRESS_MS * 2))
    expect(screen.getByTestId('gesture-press')).toBeTruthy()
    expect(screen.queryByTestId('gesture-hold')).toBeNull()
  })

  it('trace relâchée et molette : montrées 600 ms, puis retirées', () => {
    const feed = new GestureFeed()
    show(feed)
    act(() =>
      feed.set({
        released: {
          trail: [
            { x: 10, y: 400 },
            { x: 10, y: 100 }
          ],
          id: feed.next()
        },
        wheel: { from: { x: 50, y: 300 }, to: { x: 50, y: 200 }, id: feed.next() }
      })
    )
    expect(screen.getByTestId('gesture-released')).toBeTruthy()
    expect(screen.getByTestId('gesture-wheel')).toBeTruthy()
    act(() => vi.advanceTimersByTime(RELEASED_MS))
    expect(screen.queryByTestId('gesture-released')).toBeNull()
    expect(screen.queryByTestId('gesture-wheel')).toBeNull()
  })

  it('geste de l’agent : 1,5 s, avec l’étiquette traduite ; un nouveau geste repart de zéro', () => {
    const feed = new GestureFeed()
    const view = show(feed, { agent: { id: 1, kind: 'tap', at: { x: 300, y: 400 }, holdMs: 800 } })
    expect(screen.getByTestId('gesture-agent-label').textContent).toBe('Agent')
    // Moitié droite : étiquette à gauche du point ; appui long : second anneau.
    expect(screen.getByTestId('gesture-agent-label').classList.contains('left')).toBe(true)
    expect(screen.getByTestId('gesture-agent').querySelectorAll('circle.go-line')).toHaveLength(2)
    act(() => vi.advanceTimersByTime(AGENT_MS - 100))
    view.rerender(
      <GestureOverlay
        feed={feed}
        scale={0.5}
        screen={SCREEN}
        longPress
        agent={{ id: 2, kind: 'swipe', from: { x: 100, y: 700 }, to: { x: 100, y: 300 } }}
      />
    )
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByTestId('gesture-agent')).toBeTruthy()
    act(() => vi.advanceTimersByTime(AGENT_MS))
    expect(screen.queryByTestId('gesture-agent')).toBeNull()
    expect(screen.queryByTestId('gesture-agent-label')).toBeNull()
  })

  it('le geste de l’agent ne remplace jamais le survol de l’utilisateur (deux calques)', () => {
    const feed = new GestureFeed()
    show(feed, { agent: { id: 1, kind: 'tap', at: { x: 50, y: 50 } } })
    act(() => feed.set({ hover: { x: 200, y: 200 } }))
    expect(screen.getByTestId('gesture-hover')).toBeTruthy()
    expect(screen.getByTestId('gesture-agent')).toBeTruthy()
  })
})
