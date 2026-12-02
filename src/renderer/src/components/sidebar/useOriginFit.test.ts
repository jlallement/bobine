import { describe, expect, it } from 'vitest'
import { ORIGIN_MIN, originFits } from './useOriginFit'

/** Origine d'une branche dans l'en-tête (revue UI de la chasse 1.4, v3) : à la place mesurée. */
describe('origine d’une branche selon la place', () => {
  it('se montre entière quand elle tient', () => {
    expect(originFits(180, 180)).toBe(true)
  })
  it('se montre coupée tant qu’il reste au moins le début', () => {
    expect(originFits(ORIGIN_MIN, 300)).toBe(true)
  })
  it('se cache quand il ne resterait presque rien', () => {
    expect(originFits(ORIGIN_MIN - 30, 300)).toBe(false)
  })
  it('une origine courte n’a besoin que de sa largeur', () => {
    expect(originFits(80, 80)).toBe(true)
    expect(originFits(70, 80)).toBe(false)
  })
})
