import { act, render } from '@testing-library/react'
import { useRef, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOP_FADE_ATTR, useTopFade } from './useTopFade'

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
      disconnect() {
        observed.length = 0
      }
    }
  )
})
afterEach(() => vi.unstubAllGlobals())

/** Hauteurs des zones de page (jsdom n'en calcule pas), par `data-testid`. */
const sizes: Record<string, { scroll: number; client: number }> = {}
function Zone({ id, children }: { id: string; children?: ReactNode }) {
  return (
    <div
      className="page-scroll"
      data-testid={id}
      ref={(el) => {
        if (!el) return
        Object.defineProperty(el, 'scrollHeight', {
          configurable: true,
          get: () => sizes[id]?.scroll ?? 0
        })
        Object.defineProperty(el, 'clientHeight', {
          configurable: true,
          get: () => sizes[id]?.client ?? 0
        })
      }}
    >
      <section>{children}</section>
    </div>
  )
}

type Page = 'fil' | 'activite' | 'accueil'
function Pane({ page }: { page: Page }) {
  const main = useRef<HTMLElement>(null)
  useTopFade(main)
  return (
    <main className="main" ref={main} data-testid="main">
      <header className="main-header" />
      {page === 'fil' && <Zone key="fil" id="fil" />}
      {page === 'activite' && <Zone key="activite" id="activite" />}
    </main>
  )
}

const state = (main: HTMLElement) => main.getAttribute(TOP_FADE_ATTR)
/** Laisse passer le rappel du MutationObserver (microtâche). */
const flush = () => act(async () => {})

describe('fondus de la page affichée (fiche 310)', () => {
  it('fil qui défile : fondus actifs ; zone qui ne défile pas : aucun', async () => {
    sizes['fil'] = { scroll: 2000, client: 600 }
    const { getByTestId } = render(<Pane page="fil" />)
    expect(state(getByTestId('main'))).toBe('on')
    sizes['fil'] = { scroll: 600, client: 600 }
    act(() => callbacks.forEach((notify) => notify()))
    expect(state(getByTestId('main'))).toBe('off')
  })

  it('discussion défilée puis page courte (Tâches planifiées) : aucun fondu', async () => {
    sizes['fil'] = { scroll: 2000, client: 600 }
    sizes['activite'] = { scroll: 600, client: 600 }
    const { getByTestId, rerender } = render(<Pane page="fil" />)
    expect(state(getByTestId('main'))).toBe('on')
    rerender(<Pane page="activite" />)
    await flush()
    expect(state(getByTestId('main'))).toBe('off')
    // La nouvelle zone est observée (son contenu qui arrive la rendra peut-être défilante).
    expect(observed).toContain(getByTestId('activite'))
  })

  it('discussion défilée puis page longue : l’animation est retirée, puis recréée pour elle', async () => {
    sizes['fil'] = { scroll: 2000, client: 600 }
    sizes['activite'] = { scroll: 1800, client: 600 }
    const { getByTestId, rerender } = render(<Pane page="fil" />)
    const main = getByTestId('main')
    const seen: (string | null)[] = []
    const watch = new MutationObserver((records) => records.forEach((r) => seen.push(r.oldValue)))
    watch.observe(main, {
      attributes: true,
      attributeOldValue: true,
      attributeFilter: [TOP_FADE_ATTR]
    })
    rerender(<Pane page="activite" />)
    await flush()
    await flush()
    watch.disconnect()
    expect(state(main)).toBe('on')
    // Passée par « off » (ancienne valeur du retour à « on ») : animation retirée puis recréée.
    expect(seen).toEqual(['on', 'off'])
  })

  it('page qui devient défilante (contenu arrivé) : fondus actifs ; accueil : aucun', async () => {
    sizes['fil'] = { scroll: 2000, client: 600 }
    sizes['activite'] = { scroll: 600, client: 600 }
    const { getByTestId, rerender } = render(<Pane page="fil" />)
    rerender(<Pane page="activite" />)
    await flush()
    sizes['activite'] = { scroll: 1600, client: 600 }
    act(() => callbacks.forEach((notify) => notify()))
    expect(state(getByTestId('main'))).toBe('on')
    rerender(<Pane page="accueil" />)
    await flush()
    expect(state(getByTestId('main'))).toBe('off')
  })

  it('démonté : l’attribut est retiré', () => {
    sizes['fil'] = { scroll: 2000, client: 600 }
    const { getByTestId, unmount } = render(<Pane page="fil" />)
    const main = getByTestId('main')
    unmount()
    expect(state(main)).toBeNull()
  })
})
