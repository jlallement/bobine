import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import {
  HIGH_CONTRAST,
  HIGH_CONTRAST_VARIABLES,
  highContrastTokens,
  highContrastVariables,
  toward
} from './theme-contrast'
import { ACCENTS, PALETTES, themeTokens } from './themes'
import { pairs } from './theme-pairs'

/** Contraste élevé du système (fiche 321, Ac4). */
describe('contraste élevé (fiche 321)', () => {
  for (const palette of PALETTES) {
    for (const accent of ACCENTS) {
      const t = themeTokens(palette, accent)
      const hc = highContrastTokens(t)
      it(`${palette}, accent ${accent} : contrastes AA toujours tenus`, () => {
        const failures = pairs(hc)
          .map(([fg, color, bg, background, min]) => ({
            pair: `${fg} ${color} sur ${bg} ${background}`,
            ratio: contrastRatio(color, background),
            min
          }))
          .filter(({ ratio, min }) => ratio < min)
        expect(failures).toEqual([])
      })

      it(`${palette}, accent ${accent} : textes, bordures et focus renforcés`, () => {
        for (const bg of [t.bg, t.sidebar, t.surface, t.surface2]) {
          expect(contrastRatio(hc.text2, bg)).toBeGreaterThanOrEqual(HIGH_CONTRAST.text2)
          expect(contrastRatio(hc.muted, bg)).toBeGreaterThanOrEqual(HIGH_CONTRAST.muted)
          expect(contrastRatio(hc.focusRing, bg)).toBeGreaterThanOrEqual(7)
        }
        for (const bg of [t.bg, t.surface]) {
          expect(contrastRatio(hc.borderStrong, bg)).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(hc.border, bg)).toBeGreaterThanOrEqual(2)
        }
        // Jamais plus faible qu'au réglage ordinaire.
        for (const role of ['text2', 'muted', 'border', 'borderStrong'] as const) {
          expect(contrastRatio(hc[role], t.surface)).toBeGreaterThanOrEqual(
            contrastRatio(t[role], t.surface)
          )
        }
        // Le reste du thème ne bouge pas : accent, fonds, couleurs d'état.
        expect(hc.accent).toBe(t.accent)
        expect(hc.bg).toBe(t.bg)
        expect(hc.err).toBe(t.err)
      })
    }
  }

  it('toujours le même jeu de variables (la cascade du CSS généré en dépend)', () => {
    for (const palette of PALETTES) {
      for (const accent of ACCENTS) {
        expect(Object.keys(highContrastVariables(themeTokens(palette, accent)))).toEqual([
          ...HIGH_CONTRAST_VARIABLES
        ])
      }
    }
  })

  it('toward : la couleur d’origine quand elle suffit, sinon vers la cible', () => {
    expect(toward('#000000', '#000000', ['#ffffff'], 7)).toBe('#000000')
    const moved = toward('#bbbbbb', '#000000', ['#ffffff'], 7)
    expect(contrastRatio(moved, '#ffffff')).toBeGreaterThanOrEqual(7)
    expect(moved).not.toBe('#000000')
  })
})
