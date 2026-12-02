import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AROUND_BEFORE, INITIAL_ENTRIES, PAGE_ENTRIES, useEntryWindow } from './useEntryWindow'

/** Entrées du fil : un identifiant (premier élément), ou un groupe d'outils (plusieurs). */
type Entry = number[]
const idOf = (entry: Entry) => entry[0] ?? 0
const thread = (n: number, step = 1): Entry[] => Array.from({ length: n }, (_, i) => [1 + i * step])

interface Props {
  entries: Entry[]
  complete: boolean
  reveal?: number
  /** Numéro de la demande ; par défaut, l'identifiant (une nouvelle demande par élément). */
  seq?: number
  around?: number
  toEnd?: number
}

function hook(
  initial: Entry[],
  options: { complete?: boolean; reveal?: number; around?: number } = {}
) {
  const initialProps: Props = { entries: initial, complete: options.complete ?? false }
  if (options.reveal !== undefined) initialProps.reveal = options.reveal
  if (options.around !== undefined) initialProps.around = options.around
  return renderHook(
    (props: Props) =>
      useEntryWindow(props.entries, idOf, {
        complete: props.complete,
        reveal:
          props.reveal === undefined
            ? undefined
            : { id: props.reveal, seq: props.seq ?? props.reveal },
        around: props.around,
        toEnd: props.toEnd
      }),
    { initialProps }
  )
}

describe('useEntryWindow (fiche 193)', () => {
  it('fil vide, puis arrivée du fil : ouvert par la fin', () => {
    const { result, rerender } = hook([])
    expect(result.current.start).toBe(0)
    rerender({ entries: thread(500), complete: false })
    expect(result.current.start).toBe(500 - INITIAL_ENTRIES)
  })

  it('court : tout rendu ; le fil qui grandit garde le même début', () => {
    const { result, rerender } = hook(thread(50))
    expect(result.current.start).toBe(0)
    rerender({ entries: thread(400), complete: false })
    expect(result.current.start).toBe(0)
    const long = hook(thread(300))
    const at = long.result.current.start
    long.rerender({ entries: thread(310), complete: false })
    expect(long.result.current.start).toBe(at)
  })

  it('recherche ouverte : tout le fil', () => {
    const { result, rerender } = hook(thread(500))
    expect(result.current.start).toBeGreaterThan(0)
    rerender({ entries: thread(500), complete: true })
    expect(result.current.start).toBe(0)
  })

  it('élément à montrer dans un groupe d’outils, identifiants non contigus', () => {
    // Identifiants de 10 en 10, l'entrée 50 est un groupe de trois outils (501, 502, 503).
    const entries = thread(400, 10)
    entries[50] = [501, 502, 503]
    const { result, rerender } = hook(entries)
    expect(result.current.start).toBe(400 - INITIAL_ENTRIES)
    // Une tranche autour de l'entrée qui le contient (fiche 319 : plus tout le fil jusqu'à la fin).
    rerender({ entries, complete: false, reveal: 502 })
    expect(result.current.start).toBe(50 - AROUND_BEFORE)
    expect(result.current.end).toBe(50 + 1 + PAGE_ENTRIES)
    // Un identifiant entre deux entrées : celle qui le précède. Sur un crochet neuf (fil ouvert par
    // la fin, l'entrée pas rendue) : une tranche exactement autour d'elle.
    const fresh = hook(entries)
    expect(fresh.result.current.start).toBe(400 - INITIAL_ENTRIES)
    fresh.rerender({ entries, complete: false, reveal: 605 }) // entre 601 (entrée 60) et 611
    expect(fresh.result.current.start).toBe(60 - AROUND_BEFORE)
    expect(fresh.result.current.end).toBe(60 + 1 + PAGE_ENTRIES)
    // Près du début : la tranche commence au début du fil.
    const top = hook(entries)
    top.rerender({ entries, complete: false, reveal: 125 }) // entrée 12
    expect(top.result.current.start).toBe(0)
    expect(top.result.current.end).toBe(12 + 1 + PAGE_ENTRIES)
  })

  it('fil raccourci sous le début rendu : repart de la fin', () => {
    const { result, rerender } = hook(thread(500))
    rerender({ entries: thread(100), complete: false })
    expect(result.current.start).toBe(0)
    const shrunk = hook(thread(500))
    shrunk.rerender({ entries: thread(300), complete: false })
    expect(shrunk.result.current.start).toBe(300 - INITIAL_ENTRIES)
  })

  it('conversation suivante (fil remonté) : de nouveau par la fin', () => {
    const first = hook(thread(500), { complete: true })
    expect(first.result.current.start).toBe(0)
    first.unmount()
    const next = hook(thread(500))
    expect(next.result.current.start).toBe(500 - INITIAL_ENTRIES)
  })

  it('ouvert au milieu (fiche 319) : une tranche autour de l’élément, bornée vers le bas', () => {
    // 5 000 entrées, reprise près du haut : jamais tout le fil d'un coup.
    const { result, rerender } = hook(thread(5000), { around: 101 })
    expect(result.current.start).toBe(100 - AROUND_BEFORE)
    expect(result.current.end).toBe(100 + 1 + PAGE_ENTRIES)
    expect(result.current.end - result.current.start).toBeLessThan(INITIAL_ENTRIES * 2)
    // `around` ne compte qu'à l'ouverture.
    rerender({ entries: thread(5000), complete: false })
    expect(result.current.start).toBe(100 - AROUND_BEFORE)
    expect(result.current.end).toBe(100 + 1 + PAGE_ENTRIES)
  })

  it('ouvert au milieu : un fil arrivé après, près du bord, ou qui grandit', () => {
    const late = hook([], { around: 20 })
    late.rerender({ entries: thread(500), complete: false, around: 20 })
    expect(late.result.current.start).toBe(0)
    expect(late.result.current.end).toBe(20 + PAGE_ENTRIES)
    // Près de la fin : jusqu'à la fin, comme avant.
    const near = hook(thread(500), { around: 450 })
    expect(near.result.current.end).toBe(500)
    // Ce qui arrive à la fin n'est pas rendu tant qu'on n'y descend pas.
    const middle = hook(thread(500), { around: 101 })
    middle.rerender({ entries: thread(510), complete: false })
    expect(middle.result.current.end).toBe(100 + 1 + PAGE_ENTRIES)
  })

  it('ouvert au milieu : la recherche rend tout ; un élément plus bas, une tranche autour de lui', () => {
    const find = hook(thread(5000), { around: 101 })
    find.rerender({ entries: thread(5000), complete: true })
    expect([find.result.current.start, find.result.current.end]).toEqual([0, 5000])
    // Plus bas que la tranche (sommaire) : une tranche autour de lui, pas toute la suite.
    const below = hook(thread(5000), { around: 101 })
    below.rerender({ entries: thread(5000), complete: false, reveal: 4000 })
    expect(below.result.current.start).toBe(3999 - AROUND_BEFORE)
    expect(below.result.current.end).toBe(3999 + 1 + PAGE_ENTRIES)
  })

  it('ouvert au milieu, le bas demandé (envoi, « Aller en bas ») : la dernière page seulement', () => {
    const { result, rerender } = hook(thread(5000), { around: 101 })
    rerender({ entries: thread(5000), complete: false, toEnd: 1 })
    expect([result.current.start, result.current.end]).toEqual([5000 - INITIAL_ENTRIES, 5000])
    // Ce qui arrive ensuite à la fin est rendu (plus de borne en bas).
    rerender({ entries: thread(5002), complete: false, toEnd: 1 })
    expect(result.current.end).toBe(5002)
  })

  it('le bas demandé sans borne en bas : rien ne change', () => {
    const { result, rerender } = hook(thread(5000))
    const at = result.current.start
    rerender({ entries: thread(5000), complete: false, toEnd: 3 })
    expect([result.current.start, result.current.end]).toEqual([at, 5000])
  })

  it('sommaire sous la tranche, puis le bas demandé : la dernière page reste (troisième relecture)', () => {
    const { result, rerender } = hook(thread(5000), { around: 101 })
    rerender({ entries: thread(5000), complete: false, reveal: 2401 })
    expect(result.current.start).toBe(2400 - AROUND_BEFORE)
    // « Aller en bas » ou envoi : la demande du sommaire, toujours posée, ne reprend pas la main.
    rerender({ entries: thread(5000), complete: false, reveal: 2401, toEnd: 1 })
    expect([result.current.start, result.current.end]).toEqual([5000 - INITIAL_ENTRIES, 5000])
    rerender({ entries: thread(5001), complete: false, reveal: 2401, toEnd: 1 })
    expect([result.current.start, result.current.end]).toEqual([5000 - INITIAL_ENTRIES, 5001])
    // Une nouvelle demande du sommaire vaut de nouveau.
    rerender({ entries: thread(5001), complete: false, reveal: 3001, toEnd: 1 })
    expect(result.current.start).toBe(3000 - AROUND_BEFORE)
  })

  it('le même message demandé de nouveau après le bas : une nouvelle demande (contre-revue)', () => {
    const { result, rerender } = hook(thread(5000), { around: 101 })
    rerender({ entries: thread(5000), complete: false, reveal: 4001, seq: 1 })
    expect(result.current.start).toBe(4000 - AROUND_BEFORE)
    rerender({ entries: thread(5000), complete: false, reveal: 4001, seq: 1, toEnd: 1 })
    expect(result.current.start).toBe(5000 - INITIAL_ENTRIES)
    // Même message, nouvelle demande : la tranche revient autour de lui.
    rerender({ entries: thread(5000), complete: false, reveal: 4001, seq: 2, toEnd: 1 })
    expect(result.current.start).toBe(4000 - AROUND_BEFORE)
    // Même demande rejouée (rendu suivant) : rien ne change.
    rerender({ entries: thread(5000), complete: false, reveal: 4001, seq: 2, toEnd: 2 })
    expect(result.current.start).toBe(5000 - INITIAL_ENTRIES)
  })
})
