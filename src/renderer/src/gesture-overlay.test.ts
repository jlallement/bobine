import { describe, expect, it } from 'vitest'
import {
  AGENT_MS,
  HOLD_SHOW_MS,
  RELEASED_MS,
  arcPath,
  arrowHead,
  fingerRadius,
  holdProgress,
  labelPlacement,
  toPx
} from './gesture-overlay'
import { LONG_PRESS_MS } from './screen-gestures'

/** Géométrie du calque du pointeur (fiche 341). */
describe('calque du pointeur : géométrie', () => {
  it('doigt de 40 pt à l’échelle affichée, borné entre 20 et 36 px', () => {
    expect(fingerRadius(0.67)).toBeCloseTo(13.4)
    expect(fingerRadius(0.3)).toBe(10)
    expect(fingerRadius(1)).toBe(18)
    expect(fingerRadius(3)).toBe(18)
  })

  it('positions en points → px ; mesures du dessin, elles, ne suivent pas le zoom', () => {
    expect(toPx({ x: 201, y: 437 }, 2)).toEqual({ x: 402, y: 874 })
  })

  it('anneau d’appui long : rien pour un clic, puis complet au seuil de l’appui long', () => {
    expect(holdProgress(HOLD_SHOW_MS - 1)).toBeNull()
    expect(holdProgress(LONG_PRESS_MS / 2)).toBeCloseTo(0.5)
    expect(holdProgress(LONG_PRESS_MS)).toBe(1)
    expect(holdProgress(LONG_PRESS_MS * 3)).toBe(1)
  })

  it('arc partant du haut ; grand arc au-delà de la moitié', () => {
    expect(arcPath({ x: 10, y: 10 }, 5, 0.25)).toBe('M 10 5 A 5 5 0 0 1 15 10')
    expect(arcPath({ x: 10, y: 10 }, 5, 0.75)).toMatch(/ 0 1 1 5 10$/)
    // Complet : presque tout le cercle, jamais un arc vide.
    expect(arcPath({ x: 10, y: 10 }, 5, 1)).toMatch(/ 0 1 1 /)
  })

  it('flèche : deux branches de part et d’autre du bout', () => {
    const [a, tip, b] = arrowHead({ x: 0, y: 100 }, { x: 0, y: 0 }, 10)
    expect(tip).toEqual({ x: 0, y: 0 })
    expect(a?.y).toBeGreaterThan(0)
    expect(b?.y).toBeGreaterThan(0)
    expect(Math.sign(a?.x ?? 0)).toBe(-Math.sign(b?.x ?? 0))
  })

  it('étiquette « Agent » du côté le moins chargé, gardée dans la hauteur de l’écran', () => {
    const size = { width: 200, height: 400 }
    expect(labelPlacement({ x: 40, y: 100 }, 10, size)).toEqual({ x: 56, y: 100, side: 'right' })
    expect(labelPlacement({ x: 160, y: 100 }, 10, size)).toEqual({ x: 144, y: 100, side: 'left' })
    expect(labelPlacement({ x: 40, y: 2 }, 10, size).y).toBe(12)
    expect(labelPlacement({ x: 40, y: 399 }, 10, size).y).toBe(388)
  })

  it('durées : trace relâchée 600 ms, geste de l’agent 1,5 s', () => {
    expect(RELEASED_MS).toBe(600)
    expect(AGENT_MS).toBe(1500)
  })
})
