import { act, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DOCK_HEIGHT_VAR,
  setIfChanged,
  threadBottomInset,
  useThreadDockInset
} from './useThreadDockInset'

/** ResizeObserver factice : on déclenche son rappel à la main, et on sait ce qu'il observe. */
let notify: () => void = () => {}
const observed: Element[] = []
const disconnect = vi.fn()
const originalObserver = globalThis.ResizeObserver

beforeEach(() => {
  disconnect.mockReset()
  observed.length = 0
  globalThis.ResizeObserver = class {
    constructor(callback: () => void) {
      notify = callback
    }
    observe(el: Element) {
      observed.push(el)
    }
    unobserve() {}
    disconnect = disconnect
  } as unknown as typeof ResizeObserver
})
afterEach(() => {
  globalThis.ResizeObserver = originalObserver
})

/** Volet : la zone qui défile, puis la zone de saisie dont la hauteur est réglable. */
const dockBox = { height: 140 }
function Pane({ withScroller = true }: { withScroller?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  useThreadDockInset(dock, scroller)
  return (
    <section data-testid="pane">
      {withScroller && <div className="scroll" ref={scroller} />}
      <div
        className="thread-dock"
        data-testid="dock"
        ref={(el) => {
          if (!el) return
          Object.defineProperty(el, 'offsetHeight', {
            configurable: true,
            get: () => dockBox.height
          })
          dock.current = el
        }}
      />
    </section>
  )
}

describe('hauteur de la zone de saisie qui flotte sur le fil (chasse 1.3)', () => {
  it('posée sur le volet dès le premier rendu, et la zone de saisie est observée', () => {
    dockBox.height = 140
    const { getByTestId } = render(<Pane />)
    expect(getByTestId('pane').style.getPropertyValue(DOCK_HEIGHT_VAR)).toBe('140px')
    expect(observed).toEqual([getByTestId('dock')])
  })

  it('suit la saisie qui grandit (plusieurs lignes) puis rétrécit (envoyée), deux fois de suite', () => {
    dockBox.height = 140
    const { getByTestId } = render(<Pane />)
    const pane = getByTestId('pane')
    for (const height of [212, 212, 140, 96]) {
      dockBox.height = height
      act(() => notify())
      expect(pane.style.getPropertyValue(DOCK_HEIGHT_VAR)).toBe(`${height}px`)
    }
  })

  it('retirée avec la zone de saisie (accueil), et plus d’observation', () => {
    const { getByTestId, unmount } = render(<Pane />)
    const pane = getByTestId('pane')
    unmount()
    expect(pane.style.getPropertyValue(DOCK_HEIGHT_VAR)).toBe('')
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('sans zone qui défile : rien n’est posé ni observé', () => {
    const { getByTestId } = render(<Pane withScroller={false} />)
    expect(getByTestId('pane').style.getPropertyValue(DOCK_HEIGHT_VAR)).toBe('')
    expect(observed).toEqual([])
  })

  it('sans ResizeObserver : la hauteur du moment est quand même posée', () => {
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver
    dockBox.height = 120
    const { getByTestId, unmount } = render(<Pane />)
    expect(getByTestId('pane').style.getPropertyValue(DOCK_HEIGHT_VAR)).toBe('120px')
    unmount()
  })
})

describe('bas du fil caché par la zone de saisie', () => {
  const scrollerIn = (value: string | null) => {
    const pane = document.createElement('section')
    if (value !== null) pane.style.setProperty(DOCK_HEIGHT_VAR, value)
    const scroller = document.createElement('div')
    pane.appendChild(scroller)
    return scroller
  }

  it('la hauteur posée, en px (décimales comprises)', () => {
    expect(threadBottomInset(scrollerIn('140px'))).toBe(140)
    expect(threadBottomInset(scrollerIn('96.5px'))).toBe(96.5)
  })

  it('rien, nulle, négative ou illisible : 0', () => {
    for (const value of [null, '', '0px', '-12px', 'auto', 'NaNpx']) {
      expect(threadBottomInset(scrollerIn(value))).toBe(0)
    }
    expect(threadBottomInset(null)).toBe(0)
    expect(threadBottomInset(document.createElement('div'))).toBe(0)
  })
})

describe('setIfChanged (fiche 347)', () => {
  it('même valeur : le style en ligne n’est pas réécrit (tout le fil restylé sinon)', () => {
    const pane = document.createElement('div')
    const write = vi.spyOn(pane.style, 'setProperty')
    setIfChanged(pane, DOCK_HEIGHT_VAR, '120px')
    setIfChanged(pane, DOCK_HEIGHT_VAR, '120px')
    expect(write).toHaveBeenCalledTimes(1)
    setIfChanged(pane, DOCK_HEIGHT_VAR, '140px')
    expect(write).toHaveBeenCalledTimes(2)
    expect(pane.style.getPropertyValue(DOCK_HEIGHT_VAR)).toBe('140px')
  })
})
