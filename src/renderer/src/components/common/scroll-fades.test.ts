import { describe, expect, it } from 'vitest'
import { scrollFades } from './scroll-fades'

/** Spec v5 de la fiche 323, point 9 : un fondu seulement là où il reste à voir. */
describe('fondus d’une liste qui défile', () => {
  it('non défilée, des lignes en dessous : fondu du bas seulement', () => {
    expect(scrollFades({ scrollTop: 0, clientHeight: 200, scrollHeight: 400 })).toEqual({
      top: false,
      bottom: true
    })
  })
  it('défilée au milieu : les deux', () => {
    expect(scrollFades({ scrollTop: 100, clientHeight: 200, scrollHeight: 400 })).toEqual({
      top: true,
      bottom: true
    })
  })
  it('au bout : fondu du haut seulement ; tout tient : aucun', () => {
    expect(scrollFades({ scrollTop: 200, clientHeight: 200, scrollHeight: 400 })).toEqual({
      top: true,
      bottom: false
    })
    expect(scrollFades({ scrollTop: 0, clientHeight: 400, scrollHeight: 400 })).toEqual({
      top: false,
      bottom: false
    })
  })
})
