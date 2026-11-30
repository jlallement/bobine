import * as Tooltip from '@radix-ui/react-tooltip'
import { act, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ThreadDock } from './ThreadDock'

/** ResizeObserver factice : rappels déclenchés à la main, éléments observés connus. */
const callbacks: (() => void)[] = []
const observed: Element[] = []
beforeEach(() => {
  callbacks.length = 0
  observed.length = 0
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        callbacks.push(callback)
      }
      observe(el: Element) {
        observed.push(el)
      }
      unobserve() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

/** Volet de la conversation : la zone qui défile, puis la zone de saisie (comme `App.tsx`). */
function Pane({ atBottom }: { atBottom: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  return (
    <main className="main" data-testid="main">
      <div className="scroll" ref={scroller} data-testid="scroller" />
      <ThreadDock
        conversationId="c1"
        items={[]}
        atBottom={atBottom}
        onScrollDown={() => {}}
        pinnedPlan={undefined}
        aside={null}
        composer={<textarea data-testid="composer-input" />}
        conversations={[]}
        attention={{}}
        scroller={scroller}
        onReveal={() => {}}
      />
    </main>
  )
}
function pane(atBottom: boolean) {
  const view = render(
    <Tooltip.Provider>
      <Pane atBottom={atBottom} />
    </Tooltip.Provider>
  )
  return { main: view.getByTestId('main'), scroller: view.getByTestId('scroller'), view }
}

it('la hauteur de la zone de saisie est posée sur le volet, et suivie (chasse 1.3)', () => {
  const { main, view } = pane(true)
  const dock = view.getByTestId('thread-dock')
  expect(dock.classList.contains('thread-dock')).toBe(true)
  expect(observed).toContain(dock)
  Object.defineProperty(dock, 'offsetHeight', { configurable: true, value: 188 })
  act(() => callbacks.forEach((notify) => notify()))
  expect(main.style.getPropertyValue('--thread-dock-height')).toBe('188px')
})

it('la zone de saisie vient après le fil, dans le même volet (sélecteur de la règle qui la pose)', () => {
  const { main, scroller, view } = pane(true)
  const dock = view.getByTestId('thread-dock')
  expect(dock.parentElement).toBe(main)
  expect(dock.matches('.main > .scroll ~ .thread-dock')).toBe(true)
  expect(scroller.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

it('« Aller en bas » toujours dans la zone de saisie, fil remonté seulement', () => {
  const up = pane(false)
  expect(
    up.view.getByTestId('thread-dock').querySelector('[data-testid=scroll-to-bottom]')
  ).not.toBeNull()
  up.view.unmount()
  document.body.replaceChildren()
  const down = pane(true)
  expect(down.view.queryByTestId('scroll-to-bottom')).toBeNull()
})

it('démontée (accueil) : plus de hauteur réservée en bas du fil', () => {
  const { main, view } = pane(true)
  expect(main.style.getPropertyValue('--thread-dock-height')).not.toBe('')
  view.unmount()
  expect(main.style.getPropertyValue('--thread-dock-height')).toBe('')
})
