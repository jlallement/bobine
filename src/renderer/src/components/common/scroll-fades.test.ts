import { describe, expect, it } from 'vitest'
import { halfRowCut, scrollFades } from './scroll-fades'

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

/** Revue v5 de la fiche 323 : une demi-ligne dépasse sous le dernier modèle entier. */
describe('hauteur coupée à mi-ligne', () => {
  // En-tête de 40 px, puis des lignes de 36 px.
  const rows = Array.from({ length: 8 }, (_, i) => ({ top: 40 + 36 * i, height: 36 }))
  const full = 40 + 36 * 8

  it('tout tient : aucune coupe', () => {
    expect(halfRowCut({ natural: full, scrollHeight: full, rows })).toBeUndefined()
  })
  it('la ligne suivante est coupée à sa moitié', () => {
    // 200 px : lignes entières jusqu'à 184 (4 lignes), la 5e (184–220) coupée à 202 > 200 :
    // on recule d'une ligne, la 4e (148–184) coupée à 166.
    expect(halfRowCut({ natural: 200, scrollHeight: full, rows })).toBe(166)
    // 210 px : la 5e coupée à 202.
    expect(halfRowCut({ natural: 210, scrollHeight: full, rows })).toBe(202)
  })
  it('un intertitre pousse la ligne suivante hors de vue : la dernière entière est coupée', () => {
    const grouped = [
      { top: 40, height: 36 },
      { top: 76, height: 36 },
      { top: 150, height: 36 }
    ]
    expect(halfRowCut({ natural: 140, scrollHeight: 186, rows: grouped })).toBe(94)
  })
})
