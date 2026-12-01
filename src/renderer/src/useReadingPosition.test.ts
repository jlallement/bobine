import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadReading, saveReading } from './reading-position'
import { useReadingPosition } from './useReadingPosition'

/**
 * Fil factice : la zone qui défile (haut à 100 px) et un message par identifiant, à 200 px d'écart
 * dans le contenu ; leur place à l'écran suit `scrollTop`.
 */
function fakeThread(ids: number[]) {
  const scroller = document.createElement('div')
  scroller.getBoundingClientRect = () => ({ top: 100 }) as DOMRect
  ids.forEach((id, index) => {
    const el = document.createElement('div')
    el.dataset['itemId'] = String(id)
    el.getBoundingClientRect = () => {
      const top = 100 + index * 200 - scroller.scrollTop
      return { top, bottom: top + 150 } as DOMRect
    }
    scroller.append(el)
  })
  document.body.append(scroller)
  return { current: scroller }
}

const items = (ids: number[]) => ids.map((id) => ({ id }))

interface Props {
  conversation: string | null
  ids: number[]
  atBottom: boolean
  id?: number
}

function setup(initial: { conversation: string | null; ids: number[] }) {
  const scroller = fakeThread([1, 2, 3, 4, 5, 6])
  const go = vi.fn()
  const initialProps: Props = { ...initial, atBottom: true }
  const hook = renderHook(
    (props: Props) =>
      useReadingPosition({
        conversation: props.conversation,
        items: items(props.ids),
        empty: props.ids.length === 0,
        scroller,
        atBottom: props.atBottom,
        reveal: { id: props.id, go }
      }),
    { initialProps }
  )
  return { ...hook, scroller, go }
}

/** Les images (requestAnimationFrame) et délais en attente. */
const flush = () => act(() => vi.advanceTimersByTime(2000))

describe('reprendre où on en était au lancement (fiche 319)', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'Date',
        'requestAnimationFrame',
        'cancelAnimationFrame'
      ]
    })
  })
  afterEach(() => vi.useRealTimers())

  it('la conversation rouverte revient à son message, au pixel près, une fois son fil arrivé', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { rerender, scroller, go } = setup({ conversation: null, ids: [] })
    rerender({ conversation: 'a', ids: [], atBottom: true })
    flush()
    // Fil pas encore arrivé : rien ne bouge, et rien n'est écrit par-dessus.
    expect(go).not.toHaveBeenCalled()
    expect(loadReading()).toMatchObject({ itemId: 4, offset: 12 })
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: true })
    expect(go).toHaveBeenCalledWith(4)
    flush()
    // Message 4 à 600 px dans le contenu : 12 px sous le haut de la zone.
    expect(scroller.current.scrollTop).toBe(588)
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('position rendue, puis le défilement retenu ; en bas, retenu en bas', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { rerender, scroller } = setup({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6] })
    flush()
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: false })
    act(() => {
      scroller.current.scrollTop = 190
      scroller.current.dispatchEvent(new Event('scroll'))
    })
    flush()
    expect(loadReading()).toEqual({ conversation: 'a', bottom: false, itemId: 2, offset: 10 })
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: true })
    expect(loadReading()).toEqual({ conversation: 'a', bottom: true })
  })

  it('autre conversation au lancement (nouvelle, `bobine <dossier>`) : rien ne bouge, elle est retenue', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { go } = setup({ conversation: 'b', ids: [] })
    flush()
    expect(go).not.toHaveBeenCalled()
    expect(loadReading()).toEqual({ conversation: 'b', bottom: true })
  })

  it('fil jamais arrivé : on cesse d’attendre, la position affichée est de nouveau retenue', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { go } = setup({ conversation: 'a', ids: [] })
    act(() => vi.advanceTimersByTime(9_000))
    expect(loadReading()).toMatchObject({ itemId: 4 })
    act(() => vi.advanceTimersByTime(2_000))
    expect(go).not.toHaveBeenCalled()
    expect(loadReading()).toEqual({ conversation: 'a', bottom: true })
  })

  it('« aller à un message » limité à la visite : revenue plus tard, la conversation s’ouvre en bas', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { result, rerender } = setup({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6] })
    flush()
    // `useThreadScroll` garde la demande (4) pour la conversation `a`.
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: false, id: 4 })
    expect(result.current.id).toBe(4)
    rerender({ conversation: 'b', ids: [7], atBottom: true })
    expect(result.current.id).toBeUndefined()
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: true, id: 4 })
    expect(result.current.id).toBeUndefined()
    // Une nouvelle demande (sommaire) vaut de nouveau.
    act(() => result.current.go(2))
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: false, id: 2 })
    expect(result.current.id).toBe(2)
  })

  it('la page s’en va : la position du moment, sans attendre le délai', () => {
    const { rerender, scroller } = setup({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6] })
    flush()
    rerender({ conversation: 'a', ids: [1, 2, 3, 4, 5, 6], atBottom: false })
    scroller.current.scrollTop = 400
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    expect(loadReading()).toEqual({ conversation: 'a', bottom: false, itemId: 3, offset: 0 })
  })
})
