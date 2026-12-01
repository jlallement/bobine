import { beforeEach, describe, expect, it } from 'vitest'
import {
  launchRestore,
  loadReading,
  MAX_OFFSET,
  parseReading,
  READING_KEY,
  readingAnchor,
  readingOf,
  saveReading
} from './reading-position'

/** Zone qui défile, haut à 100 px, et ses éléments du fil aux hauts donnés (`[id, haut]`). */
function thread(items: [number, number][]): HTMLElement {
  const scroller = document.createElement('div')
  scroller.getBoundingClientRect = () => ({ top: 100 }) as DOMRect
  for (const [id, top] of items) {
    const el = document.createElement('div')
    el.dataset['itemId'] = String(id)
    el.getBoundingClientRect = () => ({ top, bottom: top + 50 }) as DOMRect
    scroller.append(el)
  }
  return scroller
}

describe('position de lecture retenue (fiche 319)', () => {
  beforeEach(() => localStorage.clear())

  it('relue seulement si elle a la forme attendue', () => {
    expect(parseReading(null)).toBeNull()
    expect(parseReading('pas du json')).toBeNull()
    expect(parseReading('42')).toBeNull()
    expect(parseReading('{"bottom":true}')).toBeNull()
    expect(parseReading('{"conversation":"","bottom":true}')).toBeNull()
    expect(parseReading('{"conversation":"a","itemId":"3","offset":0}')).toBeNull()
    expect(parseReading('{"conversation":"a","itemId":3.5,"offset":0}')).toBeNull()
    expect(parseReading('{"conversation":"a","itemId":3}')).toBeNull()
    expect(parseReading('{"conversation":"a","bottom":true}')).toEqual({
      conversation: 'a',
      bottom: true
    })
    expect(parseReading('{"conversation":"a","itemId":3,"offset":-12.4}')).toEqual({
      conversation: 'a',
      bottom: false,
      itemId: 3,
      offset: -12
    })
  })

  it('valeurs aberrantes : rien (décalage borné, identifiant positif)', () => {
    const at = (itemId: unknown, offset: unknown) =>
      parseReading(JSON.stringify({ conversation: 'a', itemId, offset }))
    expect(at(3, MAX_OFFSET)).toMatchObject({ itemId: 3, offset: MAX_OFFSET })
    expect(at(3, -MAX_OFFSET - 1)).toBeNull()
    expect(at(3, 1e9)).toBeNull()
    expect(at(0, 10)).toBeNull()
    expect(at(-4, 10)).toBeNull()
    expect(parseReading('{"conversation":"a","bottom":true,"lastItemId":-2}')).toEqual({
      conversation: 'a',
      bottom: true
    })
    expect(parseReading('{"conversation":"a","bottom":true,"lastItemId":12}')).toEqual({
      conversation: 'a',
      bottom: true,
      lastItemId: 12
    })
  })

  it('écrite puis relue ; stockage abîmé : rien', () => {
    saveReading({ conversation: 'a', bottom: false, itemId: 7, offset: 40 })
    expect(loadReading()).toEqual({ conversation: 'a', bottom: false, itemId: 7, offset: 40 })
    localStorage.setItem(READING_KEY, '{')
    expect(loadReading()).toBeNull()
  })

  it('repère : l’élément dont le haut est le plus près du haut de la zone visible', () => {
    // Au-dessus de 30 px, en dessous de 80 px : celui du dessus.
    expect(
      readingAnchor(
        thread([
          [1, -500],
          [5, 70],
          [9, 180]
        ])
      )
    ).toEqual({
      itemId: 5,
      offset: -30
    })
    // Au-dessus de 400 px (longue réponse), en dessous de 20 px : celui du dessous.
    expect(
      readingAnchor(
        thread([
          [1, -300],
          [5, 120],
          [9, 600]
        ])
      )
    ).toEqual({
      itemId: 5,
      offset: 20
    })
    // Au milieu de la dernière réponse : le message qui l'a demandée, plus haut.
    expect(
      readingAnchor(
        thread([
          [1, -2000],
          [5, -900]
        ])
      )
    ).toEqual({ itemId: 5, offset: -1000 })
    expect(readingAnchor(thread([]))).toBeNull()
  })

  it('fil qui suit le bas : retenu en bas ; sinon son repère', () => {
    const scroller = thread([[4, 130]])
    expect(readingOf('a', scroller, true)).toEqual({ conversation: 'a', bottom: true })
    expect(readingOf('a', scroller, false)).toEqual({
      conversation: 'a',
      bottom: false,
      itemId: 4,
      offset: 30
    })
    // Rien de rendu (accueil) : en bas.
    expect(readingOf('a', null, false)).toEqual({ conversation: 'a', bottom: true })
  })

  it('au lancement : rendue seulement pour la même conversation, l’élément dans le fil', () => {
    const saved = { conversation: 'a', bottom: false as const, itemId: 3, offset: 12 }
    expect(launchRestore(saved, { conversation: null, itemIds: [] })).toEqual({ kind: 'wait' })
    // Fil pas encore arrivé.
    expect(launchRestore(saved, { conversation: 'a', itemIds: [] })).toEqual({ kind: 'wait' })
    expect(launchRestore(saved, { conversation: 'a', itemIds: [1, 2, 3] })).toEqual({
      kind: 'restore',
      itemId: 3,
      offset: 12
    })
    // Autre conversation (nouvelle, `bobine <dossier>`, rouverte supprimée), élément disparu.
    expect(launchRestore(saved, { conversation: 'b', itemIds: [3] })).toEqual({ kind: 'none' })
    expect(launchRestore(saved, { conversation: 'a', itemIds: [1, 2] })).toEqual({ kind: 'none' })
    // Rien de retenu (profil neuf), ou retenue en bas : le fil s'ouvre en bas, comme avant.
    expect(launchRestore(null, { conversation: 'a', itemIds: [3] })).toEqual({ kind: 'none' })
    expect(
      launchRestore({ conversation: 'a', bottom: true }, { conversation: 'a', itemIds: [3] })
    ).toEqual({ kind: 'none' })
  })
})
