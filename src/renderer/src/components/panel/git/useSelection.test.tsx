/**
 * Les cases de la vue Git, à la source (fiche 327, revue de l'incrément 1, B1) : un fichier en
 * conflit n'entre jamais dans la sélection, même demandé directement ; résolu, il n'est pas coché.
 */
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GitFileChange } from '@shared/changes'
import { useSelection } from './useSelection'

const f = (path: string, conflict = false): GitFileChange => ({
  path,
  status: 'modified',
  added: 1,
  removed: 0,
  ...(conflict ? { conflict: true } : {})
})

describe('useSelection : un conflit n’entre jamais dans les cases', () => {
  it('check() d’un conflit n’écrit rien ; résolu ensuite, il reste décoché', () => {
    const { result, rerender } = renderHook(({ files }) => useSelection('sel-1', files, false, 0), {
      initialProps: { files: [f('todo.js', true), f('a.txt')] }
    })
    act(() => result.current.check(['todo.js', 'a.txt'], true))
    expect([...result.current.checked]).toEqual(['a.txt'])
    act(() => result.current.checkRead(['todo.js'], true))
    rerender({ files: [f('todo.js'), f('a.txt')] })
    expect([...result.current.checked]).toEqual(['a.txt'])
  })
})
