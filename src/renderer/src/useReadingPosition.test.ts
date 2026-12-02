import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadReading, saveReading } from './reading-position'
import {
  isBottomKey,
  LOADING_LIMIT_MS,
  useReadingPosition,
  useThreadLoading
} from './useReadingPosition'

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
const ALL = [1, 2, 3, 4, 5, 6]

interface Props {
  conversation: string | null
  ids: number[]
  atBottom: boolean
  draft?: boolean
  id?: number
}

function setup(initial: { conversation: string | null; ids: number[]; draft?: boolean }) {
  const scroller = fakeThread(ALL)
  const go = vi.fn()
  const leave = vi.fn()
  const initialProps: Props = { ...initial, atBottom: true }
  const hook = renderHook(
    (props: Props) =>
      useReadingPosition({
        conversation: props.conversation,
        items: items(props.ids),
        empty: props.ids.length === 0,
        draft: props.draft ?? false,
        scroller,
        atBottom: props.atBottom,
        leave,
        reveal: { id: props.id, go }
      }),
    { initialProps }
  )
  return { ...hook, scroller, go, leave }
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

  it('le fil arrivé, le message retenu est à sa place avant la première image', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { result, rerender, scroller, go, leave } = setup({ conversation: null, ids: [] })
    rerender({ conversation: 'a', ids: [], atBottom: true })
    flush()
    // Fil pas encore arrivé : rien ne bouge, et rien n'est écrit par-dessus.
    expect(leave).not.toHaveBeenCalled()
    expect(loadReading()).toMatchObject({ itemId: 4, offset: 12 })
    rerender({ conversation: 'a', ids: ALL, atBottom: true })
    // Sans attendre une image : message 4 à 600 px dans le contenu, 12 px sous le haut de la zone.
    expect(scroller.current.scrollTop).toBe(588)
    expect(leave).toHaveBeenCalled()
    // Le fil s'ouvre autour du message (`around`), pas par « aller à » (tout jusqu'à la fin).
    expect(result.current.around).toBe(4)
    expect(go).not.toHaveBeenCalled()
    flush()
    expect(scroller.current.scrollTop).toBe(588)
    expect(result.current.around).toBeUndefined()
    // Position rendue : pas réécrite « en bas » (seule une autre conversation s'ouvre en bas).
    expect(loadReading()).toMatchObject({ bottom: false, itemId: 4, offset: 12 })
    rerender({ conversation: 'a', ids: [...ALL, 7], atBottom: false })
    flush()
    expect(loadReading()).toMatchObject({ bottom: false, itemId: 4, offset: 12 })
  })

  it('premier geste de l’utilisateur (molette, clavier) : la position n’est plus tenue', () => {
    for (const gesture of ['wheel', 'keydown'] as const) {
      localStorage.clear()
      document.body.innerHTML = ''
      saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
      const { rerender, scroller, unmount } = setup({ conversation: null, ids: [] })
      rerender({ conversation: 'a', ids: ALL, atBottom: true })
      expect(scroller.current.scrollTop).toBe(588)
      const target = gesture === 'wheel' ? scroller.current : window
      act(() => {
        target.dispatchEvent(new Event(gesture))
      })
      // L'utilisateur défile : rien ne le ramène.
      scroller.current.scrollTop = 300
      flush()
      expect(scroller.current.scrollTop).toBe(300)
      unmount()
    }
  })

  it('position rendue, puis le défilement retenu ; en bas, retenu en bas', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { rerender, scroller } = setup({ conversation: 'a', ids: ALL })
    flush()
    rerender({ conversation: 'a', ids: ALL, atBottom: false })
    act(() => {
      scroller.current.scrollTop = 190
      scroller.current.dispatchEvent(new Event('scroll'))
    })
    flush()
    expect(loadReading()).toEqual({
      conversation: 'a',
      bottom: false,
      itemId: 2,
      offset: 10,
      lastItemId: 6
    })
    rerender({ conversation: 'a', ids: ALL, atBottom: true })
    expect(loadReading()).toEqual({ conversation: 'a', bottom: true, lastItemId: 6 })
  })

  it('autre conversation affichée : retenue en bas, même avant que le fil ne le dise', () => {
    const { rerender, scroller } = setup({ conversation: 'a', ids: ALL })
    flush()
    rerender({ conversation: 'a', ids: ALL, atBottom: false })
    scroller.current.scrollTop = 400
    // `atBottom` encore celui de la conversation d'avant (faux) : en bas quand même.
    rerender({ conversation: 'b', ids: [7, 8], atBottom: false })
    expect(loadReading()).toEqual({ conversation: 'b', bottom: true, lastItemId: 8 })
  })

  it('autre conversation au lancement (`bobine <dossier>`) : rien ne bouge, elle est retenue', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { leave } = setup({ conversation: 'b', ids: [9] })
    flush()
    expect(leave).not.toHaveBeenCalled()
    expect(loadReading()).toEqual({ conversation: 'b', bottom: true, lastItemId: 9 })
  })

  it('brouillon (celui du lancement, dossier disparu) : la position retenue n’est pas écrasée', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { rerender } = setup({ conversation: 'brouillon', ids: [], draft: true })
    flush()
    rerender({ conversation: 'brouillon', ids: [1], atBottom: true, draft: true })
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    expect(loadReading()).toEqual({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
  })

  it('fil jamais arrivé : on cesse d’attendre, la position affichée est de nouveau retenue', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12 })
    const { leave } = setup({ conversation: 'a', ids: [] })
    act(() => vi.advanceTimersByTime(9_000))
    expect(loadReading()).toMatchObject({ itemId: 4 })
    act(() => vi.advanceTimersByTime(2_000))
    expect(leave).not.toHaveBeenCalled()
    expect(loadReading()).toEqual({ conversation: 'a', bottom: true })
  })

  it('du nouveau depuis la position retenue : pastille, jusqu’en bas', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12, lastItemId: 5 })
    // Le suivi du bas lâché (`leave`) dit `atBottom` faux en même temps que la reprise.
    const { result, rerender } = setup({ conversation: null, ids: [] })
    rerender({ conversation: 'a', ids: ALL, atBottom: false })
    expect(result.current.news).toBe(true)
    flush()
    expect(result.current.news).toBe(true)
    rerender({ conversation: 'a', ids: ALL, atBottom: true })
    expect(result.current.news).toBe(false)
    rerender({ conversation: 'a', ids: [...ALL, 7], atBottom: false })
    expect(result.current.news).toBe(false)
  })

  it('rien de nouveau depuis : pas de pastille', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 4, offset: 12, lastItemId: 6 })
    const { result, rerender } = setup({ conversation: null, ids: [] })
    rerender({ conversation: 'a', ids: ALL, atBottom: false })
    expect(result.current.news).toBe(false)
  })

  it('« aller à un message » (sommaire) limité à la visite : revenue plus tard, en bas', () => {
    const { result, rerender } = setup({ conversation: 'a', ids: ALL })
    flush()
    act(() => result.current.go(4))
    // `useThreadScroll` garde la demande (4) pour la conversation `a`.
    rerender({ conversation: 'a', ids: ALL, atBottom: false, id: 4 })
    expect(result.current.request?.id).toBe(4)
    rerender({ conversation: 'b', ids: [7], atBottom: true })
    expect(result.current.request?.id).toBeUndefined()
    rerender({ conversation: 'a', ids: ALL, atBottom: true, id: 4 })
    expect(result.current.request?.id).toBeUndefined()
    // Le même message demandé de nouveau, deux fois : deux demandes (numéros différents).
    act(() => result.current.go(4))
    rerender({ conversation: 'a', ids: ALL, atBottom: false, id: 4 })
    const once = result.current.request
    act(() => result.current.go(4))
    rerender({ conversation: 'a', ids: ALL, atBottom: false, id: 4 })
    expect(once?.id).toBe(4)
    expect(result.current.request?.id).toBe(4)
    expect(result.current.request?.seq).toBe((once?.seq ?? 0) + 1)
    // Une nouvelle demande vaut de nouveau.
    act(() => result.current.go(2))
    rerender({ conversation: 'a', ids: ALL, atBottom: false, id: 2 })
    expect(result.current.request?.id).toBe(2)
  })

  it('la page s’en va : la position du moment, sans attendre le délai', () => {
    const { rerender, scroller } = setup({ conversation: 'a', ids: ALL })
    flush()
    rerender({ conversation: 'a', ids: ALL, atBottom: false })
    scroller.current.scrollTop = 400
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    expect(loadReading()).toEqual({
      conversation: 'a',
      bottom: false,
      itemId: 3,
      offset: 0,
      lastItemId: 6
    })
  })
})

describe('zone neutre du lancement, bornée (fiche 319)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('fil pas arrivé au bout de la limite : on cesse d’attendre ; un nouveau chargement repart', () => {
    const { result, rerender } = renderHook((loading: boolean) => useThreadLoading(loading), {
      initialProps: true
    })
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(LOADING_LIMIT_MS - 1))
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(false)
    rerender(false)
    expect(result.current).toBe(false)
    rerender(true)
    expect(result.current).toBe(true)
  })
})

describe('touches du bas (fiche 319, troisième relecture)', () => {
  it('Fin, ⌘↓, Ctrl+Fin ; pas Maj, Alt, ⌘Fin, ni ↓ seul', () => {
    const key = (
      k: string,
      mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}
    ) =>
      isBottomKey({
        key: k,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        ...mods
      })
    expect(key('End')).toBe(true)
    expect(key('ArrowDown', { metaKey: true })).toBe(true)
    expect(key('End', { ctrlKey: true })).toBe(true)
    expect(key('End', { shiftKey: true })).toBe(false)
    expect(key('End', { altKey: true })).toBe(false)
    expect(key('End', { metaKey: true })).toBe(false)
    expect(key('ArrowDown')).toBe(false)
    expect(key('PageDown')).toBe(false)
  })
})
