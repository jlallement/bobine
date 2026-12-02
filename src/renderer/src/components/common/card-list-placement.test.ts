import { describe, expect, it } from 'vitest'
import { cardListPlacement, LIST_HEAD, LIST_ROW } from './card-list-placement'

/** Spec v5 de la fiche 323 : où ouvrir la liste des modèles depuis la carte d'un modèle refusé. */
describe('placement de la liste ouverte depuis la carte (spec v5)', () => {
  const rows = (n: number) => LIST_HEAD + n * LIST_ROW
  // Place sous le bouton = fenêtre − bas du bouton − 8 − 12 ; au-dessus = haut de la carte − 8 − 12.
  const at = (below: number, above: number) =>
    cardListPlacement({ triggerBottom: 1000 - below - 20, cardTop: above + 20, viewport: 1000 })

  it('sous le bouton si 4 lignes y tiennent', () => {
    expect(at(rows(4), rows(8))).toBe('below')
  })

  it('sinon au-dessus de la carte, si 4 lignes y tiennent', () => {
    expect(at(rows(3), rows(4))).toBe('above')
  })

  it('ni l’un ni l’autre : le côté le plus grand', () => {
    expect(at(rows(3.5), rows(3))).toBe('below')
    expect(at(rows(2), rows(3.2))).toBe('above')
    // Moins de 3 lignes des deux côtés : le plus grand quand même (défilement).
    expect(at(rows(1), rows(2))).toBe('above')
  })
})
