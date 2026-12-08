import { describe, expect, it } from 'vitest'
import { LIVE_HOLD_MS, LiveGesture, releasedGesture, wheelSwipe } from './screen-gestures'

describe('releasedGesture', () => {
  const a = { x: 100, y: 400 }
  const b = { x: 100, y: 150 }

  it('a short click is a tap, wherever the pointer ended', () => {
    expect(releasedGesture(a, b, 3, 120, true)).toEqual({ kind: 'tap', at: a })
  })

  it('a click held still is a long press only where the device supports it', () => {
    expect(releasedGesture(a, a, 2, 820.4, true)).toEqual({ kind: 'tap', at: a, holdMs: 820 })
    expect(releasedGesture(a, a, 2, 820, false)).toEqual({ kind: 'tap', at: a })
    expect(releasedGesture(a, a, 0, 60_000, true)).toMatchObject({ holdMs: 5000 })
  })

  it('a drag is a swipe lasting as long as the gesture, within bounds', () => {
    expect(releasedGesture(a, b, 120, 300, true)).toEqual({
      kind: 'swipe',
      from: a,
      to: b,
      ms: 300
    })
    expect(releasedGesture(a, b, 120, 10, false)).toMatchObject({ ms: 50 })
    expect(releasedGesture(a, b, 120, 9000, false)).toMatchObject({ ms: 1500 })
  })
})

describe('wheelSwipe', () => {
  const screen = { width: 411, height: 914 }

  it('scrolling down pushes the content up from the pointer, away from the edges', () => {
    expect(wheelSwipe({ x: 200, y: 500 }, { dx: 0, dy: 120 }, 0.5, screen)).toEqual({
      kind: 'swipe',
      from: { x: 200, y: 500 },
      to: { x: 200, y: 260 },
      ms: 250
    })
    expect(wheelSwipe({ x: 2, y: 10 }, { dx: 0, dy: -100 }, 0.5, screen)).toMatchObject({
      from: { x: 24, y: 24 },
      to: { x: 24, y: 224 }
    })
    // Déjà en butée : rien.
    expect(wheelSwipe({ x: 200, y: 900 }, { dx: 0, dy: -400 }, 0.5, screen)).toBeNull()
  })

  it('ignores tiny wheel moves', () => {
    expect(wheelSwipe({ x: 200, y: 500 }, { dx: 1, dy: 1 }, 1, screen)).toBeNull()
  })
})

describe('LiveGesture : doigt en direct (fiche 336)', () => {
  const setup = () => {
    const sent: string[] = []
    let fire: (() => void) | undefined
    let delayMs = 0
    const g = new LiveGesture(
      { x: 10, y: 10 },
      (phase, at) => sent.push(`${phase} ${at.x},${at.y}`),
      (run, ms) => {
        fire = run
        delayMs = ms
        return 0 as unknown as ReturnType<typeof setTimeout>
      },
      () => {}
    )
    return { g, sent, hold: () => fire?.(), delay: () => delayMs }
  }

  it('un clic bref reste un toucher ordinaire', () => {
    const { g, sent } = setup()
    g.move({ x: 11, y: 10 }, 2)
    expect(g.release({ x: 11, y: 10 })).toBe(false)
    expect(sent).toEqual([])
  })

  it('un glisser pose le doigt au point de départ, le suit (pas en deçà d’un point), le relève', () => {
    const { g, sent } = setup()
    g.move({ x: 10, y: 20 }, 30)
    g.move({ x: 10, y: 20.5 }, 31)
    g.move({ x: 10, y: 30 }, 60)
    expect(g.release({ x: 10, y: 31 })).toBe(true)
    expect(sent).toEqual(['down 10,10', 'move 10,20', 'move 10,30', 'up 10,31'])
  })

  it(`tenu ${LIVE_HOLD_MS} ms : le doigt se pose sans bouger (appui long) ; annulé, il se relève`, () => {
    const { g, sent, hold, delay } = setup()
    expect(delay()).toBe(LIVE_HOLD_MS)
    hold()
    g.cancel()
    expect(sent).toEqual(['down 10,10', 'up 10,10'])
  })
})
