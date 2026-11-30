import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APPEARANCE_APPLIED } from './appearance-event'
import { useTextareaLayout } from './useTextareaLayout'

/** ResizeObserver factice : on déclenche son rappel à la main. */
let notify: () => void = () => {}
const disconnect = vi.fn()
const originalObserver = globalThis.ResizeObserver

beforeEach(() => {
  disconnect.mockReset()
  globalThis.ResizeObserver = class {
    constructor(callback: () => void) {
      notify = callback
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect
  } as unknown as typeof ResizeObserver
})
afterEach(() => {
  globalThis.ResizeObserver = originalObserver
})

function Zone({ text }: { text: string }) {
  const { textarea } = useTextareaLayout(text)
  return <textarea ref={textarea} value={text} readOnly data-testid="zone" />
}

/** Zone dont la hauteur de contenu dépend de la largeur : 24 px par tranche de 100 px manquants. */
function layout(el: HTMLElement, box: { width: number }) {
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => box.width })
  Object.defineProperty(el, 'scrollHeight', {
    configurable: true,
    get: () => 24 * Math.max(1, Math.ceil(400 / box.width))
  })
}

describe('hauteur de la zone de saisie (fiches 089, 167)', () => {
  it('suit la largeur : une ligne de plus quand la zone rétrécit, sans attendre le texte', () => {
    const box = { width: 400 }
    const { getByTestId, rerender } = render(<Zone text="" />)
    const el = getByTestId('zone')
    layout(el, box)
    rerender(<Zone text="Bonjour" />)
    expect(el.style.height).toBe('24px')
    box.width = 250
    act(() => notify())
    expect(el.style.height).toBe('48px')
  })

  it('ignore les rappels sans changement de largeur (ceux de sa propre hauteur)', () => {
    const box = { width: 400 }
    const { getByTestId } = render(<Zone text="" />)
    const el = getByTestId('zone')
    layout(el, box)
    act(() => notify())
    el.style.height = '99px'
    act(() => notify())
    expect(el.style.height).toBe('99px')
  })

  it('suit la taille du texte : recalculée quand l’apparence change, texte et largeur inchangés (fiche 294)', () => {
    const line = { height: 21 }
    const { getByTestId, rerender } = render(<Zone text="" />)
    const el = getByTestId('zone')
    Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => 400 })
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 3 * line.height })
    rerender(<Zone text={'un\ndeux\ntrois'} />)
    expect(el.style.height).toBe('63px')
    line.height = 31.5
    act(() => {
      window.dispatchEvent(new Event(APPEARANCE_APPLIED))
    })
    expect(el.style.height).toBe('94.5px')
  })

  it('cesse d’observer une fois la zone retirée', () => {
    const { unmount } = render(<Zone text="" />)
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('n’écoute plus l’apparence une fois retirée', () => {
    const remove = vi.spyOn(window, 'removeEventListener')
    const { unmount } = render(<Zone text="" />)
    unmount()
    expect(remove).toHaveBeenCalledWith(APPEARANCE_APPLIED, expect.any(Function))
    remove.mockRestore()
  })
})

describe('invite qui change, zone vide (revue UI de la fiche 311)', () => {
  function Prompted({ text, prompt }: { text: string; prompt: string }) {
    const { textarea } = useTextareaLayout(text)
    return <textarea ref={textarea} value={text} placeholder={prompt} readOnly data-testid="zone" />
  }

  /** Hauteur de contenu : une ligne de 24 px par tranche de 40 caractères de l'invite (zone vide). */
  function promptLayout(el: HTMLTextAreaElement) {
    Object.defineProperty(el, 'scrollHeight', {
      configurable: true,
      get: () => 24 * Math.max(1, Math.ceil((el.value || el.placeholder).length / 40))
    })
  }

  it('invite plus longue (carte en attente) : la zone grandit, la seconde ligne n’est pas coupée', async () => {
    const { getByTestId, rerender } = render(<Prompted text="" prompt="Répondre…" />)
    const el = getByTestId('zone') as HTMLTextAreaElement
    promptLayout(el)
    rerender(<Prompted text="" prompt="Répondre…" />)
    const long = 'Répondez dans la carte ci-dessus (⇧⇥), ou ajoutez une suite…'
    await act(async () => {
      rerender(<Prompted text="" prompt={long} />)
      await Promise.resolve()
    })
    expect(el.style.height).toBe('48px')
    await act(async () => {
      rerender(<Prompted text="" prompt="Répondre…" />)
      await Promise.resolve()
    })
    expect(el.style.height).toBe('24px')
  })

  it('un texte tapé : l’invite cachée ne change plus la hauteur', async () => {
    const { getByTestId, rerender } = render(<Prompted text="ok" prompt="Répondre…" />)
    const el = getByTestId('zone') as HTMLTextAreaElement
    promptLayout(el)
    await act(async () => {
      rerender(<Prompted text="ok" prompt="Répondre…" />)
      await Promise.resolve()
    })
    const before = el.style.height
    await act(async () => {
      rerender(<Prompted text="ok" prompt={'x'.repeat(200)} />)
      await Promise.resolve()
    })
    expect(el.style.height).toBe(before)
  })
})
