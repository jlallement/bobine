/**
 * Suggestions en 2 × 2 décidées sur le contenu (fiche 311, 14 ; revue UI) : le seuil en pixels
 * ratait l'anglais, un texte plus grand, et imposait la grille quand la rangée tenait.
 */
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import styles from './styles.css?raw'
import { placeSuggestions, suggestionGrid, useSuggestionGrid } from './useSuggestionGrid'

/** Rangée de `n` puces ; `tops` : leur haut en rangée (jsdom ne fait pas de mise en page). */
function row(n: number, tops: number[]) {
  const el = document.createElement('div')
  el.className = 'suggestions'
  for (let i = 0; i < n; i++) {
    const chip = document.createElement('button')
    chip.className = 'suggestion'
    Object.defineProperty(chip, 'offsetTop', {
      configurable: true,
      get: () => (el.dataset['grid'] === undefined ? (tops[i] ?? 0) : 999)
    })
    el.append(chip)
  }
  return el
}

describe('suggestionGrid', () => {
  it('quatre sur une ligne : rangée', () => {
    expect(suggestionGrid(row(4, [0, 0, 0, 0]))).toBe(false)
  })

  it('la quatrième passe à la ligne (3 + 1) : grille 2 × 2', () => {
    expect(suggestionGrid(row(4, [0, 0, 0, 40]))).toBe(true)
  })

  it('mesuré en rangée même quand la grille est posée (pas d’oscillation)', () => {
    const el = row(4, [0, 0, 0, 0])
    el.dataset['grid'] = ''
    placeSuggestions(el)
    expect(el.dataset['grid']).toBeUndefined()
    const narrow = row(4, [0, 0, 40, 40])
    narrow.dataset['grid'] = ''
    placeSuggestions(narrow)
    expect(narrow.dataset['grid']).toBe('')
  })

  it.each([3, 5])('%i suggestions : toujours en rangée', (n) => {
    expect(suggestionGrid(row(n, [0, 0, 0, 40, 40]))).toBe(false)
  })
})

describe('useSuggestionGrid', () => {
  let notify: () => void = () => {}
  const original = globalThis.ResizeObserver
  beforeEach(() => {
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        notify = callback
      }
      observe() {}
      disconnect = vi.fn()
    } as unknown as typeof ResizeObserver
  })
  afterEach(() => {
    globalThis.ResizeObserver = original
  })

  it('suit la largeur : étroite, grille ; élargie, rangée', () => {
    const tops = [0, 0, 0, 40]
    let width = 500
    function Row() {
      const ref = useSuggestionGrid()
      return (
        <div className="suggestions" ref={ref} data-testid="row">
          {tops.map((_, i) => (
            <button key={i} className="suggestion" />
          ))}
        </div>
      )
    }
    const view = render(<Row />)
    const el = view.getByTestId('row')
    Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => width })
    ;[...el.children].forEach((chip, i) =>
      Object.defineProperty(chip, 'offsetTop', { configurable: true, get: () => tops[i] ?? 0 })
    )
    act(() => {
      width = 480
      notify()
    })
    expect(el.dataset['grid']).toBe('')
    act(() => {
      tops[3] = 0
      width = 900
      notify()
    })
    expect(el.dataset['grid']).toBeUndefined()
  })
})

describe('CSS', () => {
  it('grille de deux colonnes seulement avec `data-grid` ; plus de seuil en pixels', () => {
    expect(styles).toMatch(
      /\n\.suggestions\[data-grid\] \{\s*display: grid;\s*grid-template-columns: repeat\(2, max-content\);/
    )
    expect(styles).not.toContain('@container welcome')
  })
})

describe('textes changés, même largeur', () => {
  it('une suggestion qui s’allonge (langue) : la grille suit sans redimensionnement', async () => {
    const tops = [0, 0, 0, 0]
    const labels = ['a', 'b', 'c', 'd']
    function Row({ texts }: { texts: string[] }) {
      const ref = useSuggestionGrid()
      return (
        <div className="suggestions" ref={ref} data-testid="row">
          {texts.map((text, i) => (
            <button key={i} className="suggestion">
              {text}
            </button>
          ))}
        </div>
      )
    }
    const view = render(<Row texts={labels} />)
    const el = view.getByTestId('row')
    ;[...el.children].forEach((chip, i) =>
      Object.defineProperty(chip, 'offsetTop', { configurable: true, get: () => tops[i] ?? 0 })
    )
    tops[3] = 40
    await act(async () => {
      view.rerender(<Row texts={['a', 'b', 'c', 'une suggestion bien plus longue']} />)
      await Promise.resolve()
    })
    expect(el.dataset['grid']).toBe('')
  })
})
