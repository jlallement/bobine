import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GestureFeed,
  LIVE_HOLD_MS,
  extendTrail,
  useScreenGestures,
  type Gesture,
  type LivePhase
} from './screen-gestures'

/** `useScreenGestures` monté dans un composant : doigt en direct et démontage (fiche 336). */

function Screen({ live }: { live: (phase: LivePhase) => void }) {
  const gestures = useScreenGestures({
    screen: { width: 100, height: 200 },
    scale: 1,
    enabled: true,
    perform: () => {},
    live: (phase) => live(phase)
  })
  return <div data-testid="screen" {...gestures} />
}

describe('useScreenGestures : doigt en direct', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    HTMLElement.prototype.setPointerCapture = () => {}
  })
  afterEach(() => vi.useRealTimers())

  it('démonté pendant un appui : le minuteur de l’appui long ne pose plus de doigt', () => {
    const live = vi.fn()
    const view = render(<Screen live={live} />)
    fireEvent.pointerDown(view.getByTestId('screen'), { button: 0, pointerId: 1 })
    view.unmount()
    vi.advanceTimersByTime(LIVE_HOLD_MS + 50)
    expect(live).not.toHaveBeenCalled()
  })

  it('démonté doigt posé : il se relève', () => {
    const live = vi.fn()
    const view = render(<Screen live={live} />)
    fireEvent.pointerDown(view.getByTestId('screen'), { button: 0, pointerId: 1 })
    vi.advanceTimersByTime(LIVE_HOLD_MS + 50)
    view.unmount()
    expect(live.mock.calls.map(([phase]) => phase)).toEqual(['down', 'up'])
  })
})

/** Fil du calque du pointeur (fiche 341) : ce qu'il reçoit, sans rien changer aux gestes. */
function Fed({
  feed,
  enabled = true,
  perform
}: {
  feed: GestureFeed
  enabled?: boolean
  perform: (g: Gesture) => void
}) {
  const gestures = useScreenGestures({
    screen: { width: 100, height: 200 },
    scale: 1,
    enabled,
    perform,
    feed
  })
  return <div data-testid="screen" {...gestures} />
}

function boxed(el: HTMLElement) {
  el.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 100,
      height: 200,
      right: 100,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({})
    }) as DOMRect
  return el
}

describe('useScreenGestures : fil du calque du pointeur', () => {
  beforeEach(() => {
    HTMLElement.prototype.setPointerCapture = () => {}
  })

  it('survol, appui, glissé puis relâché ; le geste envoyé reste le même balayage', () => {
    const feed = new GestureFeed()
    const perform = vi.fn()
    const view = render(<Fed feed={feed} perform={perform} />)
    const el = boxed(view.getByTestId('screen'))
    fireEvent.pointerEnter(el, { clientX: 10, clientY: 20 })
    expect(feed.get().hover).toEqual({ x: 10, y: 20 })
    fireEvent.pointerDown(el, { button: 0, pointerId: 1, clientX: 50, clientY: 150 })
    expect(feed.get().press?.at).toEqual({ x: 50, y: 150 })
    fireEvent.pointerMove(el, { pointerId: 1, clientX: 50, clientY: 147 })
    expect(feed.get().trail).toBeNull()
    fireEvent.pointerMove(el, { pointerId: 1, clientX: 50, clientY: 100 })
    expect(feed.get().trail).toEqual([
      { x: 50, y: 150 },
      { x: 50, y: 100 }
    ])
    fireEvent.pointerUp(el, { pointerId: 1, clientX: 50, clientY: 50 })
    expect(feed.get()).toMatchObject({ press: null, trail: null })
    expect(feed.get().released?.trail).toHaveLength(2)
    expect(perform).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'swipe', from: { x: 50, y: 150 }, to: { x: 50, y: 50 } })
    )
    fireEvent.pointerLeave(el)
    expect(feed.get().hover).toBeNull()
  })

  it('simple clic : pas de trace relâchée ; geste annulé : plus d’appui', () => {
    const feed = new GestureFeed()
    const view = render(<Fed feed={feed} perform={() => {}} />)
    const el = boxed(view.getByTestId('screen'))
    fireEvent.pointerDown(el, { button: 0, pointerId: 1, clientX: 50, clientY: 50 })
    fireEvent.pointerUp(el, { pointerId: 1, clientX: 50, clientY: 50 })
    expect(feed.get().released).toBeNull()
    fireEvent.pointerDown(el, { button: 0, pointerId: 2, clientX: 50, clientY: 50 })
    fireEvent.pointerCancel(el, { pointerId: 2 })
    expect(feed.get().press).toBeNull()
  })

  it('écran non tactile : rien n’est dessiné', () => {
    const feed = new GestureFeed()
    const view = render(<Fed feed={feed} enabled={false} perform={() => {}} />)
    const el = boxed(view.getByTestId('screen'))
    fireEvent.pointerEnter(el, { clientX: 10, clientY: 20 })
    fireEvent.pointerMove(el, { clientX: 12, clientY: 20 })
    fireEvent.pointerDown(el, { button: 0, pointerId: 1, clientX: 10, clientY: 20 })
    expect(feed.get()).toMatchObject({ hover: null, press: null })
  })

  it('vue agrandie qui défile sous une souris immobile : le point survolé est recalculé', () => {
    const feed = new GestureFeed()
    const view = render(<Fed feed={feed} perform={() => {}} />)
    const el = view.getByTestId('screen')
    let top = 0
    el.getBoundingClientRect = () =>
      ({ left: 0, top, width: 100, height: 200, right: 100, bottom: top + 200 }) as DOMRect
    fireEvent.pointerMove(el, { clientX: 50, clientY: 100 })
    expect(feed.get().hover).toEqual({ x: 50, y: 100 })
    // La vue défile de 40 px vers le haut : sous la souris, 40 points plus bas dans l'appareil.
    top = -40
    fireEvent.scroll(document.body)
    expect(feed.get().hover).toEqual({ x: 50, y: 140 })
    // Défilée au point que l'écran n'est plus sous la souris : plus de survol.
    top = 150
    fireEvent.scroll(document.body)
    expect(feed.get().hover).toBeNull()
  })

  it('survol périmé : effacé quand la fenêtre perd le focus et quand l’écran change de tactile', () => {
    const feed = new GestureFeed()
    const view = render(<Fed feed={feed} perform={() => {}} />)
    const el = boxed(view.getByTestId('screen'))
    fireEvent.pointerMove(el, { clientX: 10, clientY: 20 })
    expect(feed.get().hover).toEqual({ x: 10, y: 20 })
    fireEvent.blur(window)
    expect(feed.get().hover).toBeNull()
    // Un défilement après la perte du focus ne fait pas revenir l'ancien survol.
    fireEvent.scroll(document.body)
    expect(feed.get().hover).toBeNull()

    fireEvent.pointerMove(el, { clientX: 10, clientY: 20 })
    view.rerender(<Fed feed={feed} enabled={false} perform={() => {}} />)
    expect(feed.get().hover).toBeNull()
    view.rerender(<Fed feed={feed} enabled perform={() => {}} />)
    expect(feed.get().hover).toBeNull()
  })

  it('traînée : un point par point de l’appareil au moins, longueur bornée', () => {
    let trail = [{ x: 0, y: 0 }]
    trail = extendTrail(trail, { x: 0.5, y: 0 })
    expect(trail).toHaveLength(1)
    for (let i = 1; i <= 1000; i++) trail = extendTrail(trail, { x: i, y: 0 })
    expect(trail.length).toBeLessThanOrEqual(400)
    expect(trail.at(-1)).toEqual({ x: 1000, y: 0 })
    expect(trail[0]).toEqual({ x: 0, y: 0 })
  })
})
