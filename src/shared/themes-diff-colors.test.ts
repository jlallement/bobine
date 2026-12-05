/**
 * Fiche 327, incrément 4 : couleurs d'ajout et de suppression, une seule palette vert et rouge,
 * séparés par la luminosité et réglés pour la protanopie (décision de Jérôme, 2026-12-05). Mesurés
 * sur le fond de chaque palette, en vision normale et en protanopie et deutéranopie simulées
 * (matrices de Machado, sévérité 1,0, appliquées en RVB linéaire).
 */
import { describe, expect, it } from 'vitest'
import { contrastRatio } from './contrast'
import { ACCENTS, PALETTES, themeTokens } from './themes'

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const gamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const PROTAN = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998]
]
const DEUTAN = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881]
]
/** La couleur vue avec ce défaut de la vision des couleurs (Machado, sévérité 1,0). */
function seen(hex: string, matrix: number[][]): string {
  const rgb = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
  return `#${matrix
    .map((row) => row.reduce((n, k, i) => n + k * (rgb[i] ?? 0), 0))
    .map((v) => Math.round(Math.min(1, Math.max(0, gamma(Math.min(1, Math.max(0, v))))) * 255))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`
}

describe('jetons d’ajout et de suppression (fiche 327, inc. 4)', () => {
  it('les valeurs de la planche, en Clair et en Sombre', () => {
    const light = themeTokens('light', 'orange')
    expect([
      light.add,
      light.del,
      light.addText,
      light.delText,
      light.diffNew,
      light.diffOld
    ]).toEqual(['#419e2e', '#7f1919', '#2f7a20', '#9b1f1f', '#e0f1d8', '#f2d9d7'])
    const dark = themeTokens('dark', 'orange')
    expect([dark.add, dark.del, dark.addText, dark.delText, dark.diffNew, dark.diffOld]).toEqual([
      '#b6f3a8',
      '#e0526e',
      '#b6f3a8',
      '#ff94a6',
      '#284a24',
      '#3a1d1a'
    ])
  })

  it('posés en variables CSS : --add, --del, --add-text, --del-text', async () => {
    const { cssVariables } = await import('./themes')
    const variables = cssVariables(themeTokens('light', 'orange'))
    expect(variables['--add']).toBe('#419e2e')
    expect(variables['--del-text']).toBe('#9b1f1f')
  })

  for (const palette of PALETTES) {
    describe(palette, () => {
      const t = themeTokens(palette, 'orange')
      it('cases ≥ 3:1 sur le fond et la surface ; chiffres ≥ 4,5:1, aussi sur les fonds de diff', () => {
        for (const ground of [t.bg, t.surface]) {
          expect(contrastRatio(t.add, ground)).toBeGreaterThanOrEqual(3)
          expect(contrastRatio(t.del, ground)).toBeGreaterThanOrEqual(3)
          expect(contrastRatio(t.addText, ground)).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(t.delText, ground)).toBeGreaterThanOrEqual(4.5)
        }
        expect(contrastRatio(t.addText, t.diffNew)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(t.delText, t.diffOld)).toBeGreaterThanOrEqual(4.5)
      })

      it('vert contre rouge : ≥ 3,5:1 en protanopie, ≥ 2,4:1 en vision normale et en deutéranopie', () => {
        expect(contrastRatio(seen(t.add, PROTAN), seen(t.del, PROTAN))).toBeGreaterThanOrEqual(3.5)
        expect(contrastRatio(t.add, t.del)).toBeGreaterThanOrEqual(2.4)
        expect(contrastRatio(seen(t.add, DEUTAN), seen(t.del, DEUTAN))).toBeGreaterThanOrEqual(2.4)
      })

      it('le texte ordinaire et la coloration syntaxique restent lisibles sur les fonds de diff', () => {
        for (const ground of [t.diffNew, t.diffOld]) {
          expect(contrastRatio(t.text, ground)).toBeGreaterThanOrEqual(4.5)
        }
      })
    })
  }
})

describe('point « nouveau » (lot de la fiche 327)', () => {
  it('l’accent reste à 3:1 sur les fonds, chaque palette et chaque accent, en protanopie et en deutéranopie', () => {
    for (const palette of PALETTES) {
      for (const accent of ACCENTS) {
        const t = themeTokens(palette, accent)
        for (const bg of [t.bg, t.surface, t.surface2]) {
          for (const m of [PROTAN, DEUTAN]) {
            const ratio = contrastRatio(seen(t.accent, m), seen(bg, m))
            expect(ratio, `${palette} ${accent} ${t.accent} sur ${bg}`).toBeGreaterThanOrEqual(3)
          }
        }
      }
    }
  })
})
