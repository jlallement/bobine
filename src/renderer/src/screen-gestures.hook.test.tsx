import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIVE_HOLD_MS, useScreenGestures, type LivePhase } from './screen-gestures'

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
