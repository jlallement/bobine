import { describe, expect, it } from 'vitest'
import {
  MAX_FOLD,
  MODE_FOLD,
  OPTIONS_FOLD,
  WRAPPED,
  fitFold,
  foldFits,
  squeeze
} from './useBarFold'

describe('repli de la barre de saisie (fiche 092)', () => {
  it('premier niveau auquel la barre tient', () => {
    expect(fitFold(() => true)).toBe(0)
    expect(fitFold((level) => level >= 2)).toBe(2)
  })

  it('le dernier niveau si rien ne tient (le modèle se tronque, l’agent passe à son icône)', () => {
    expect(fitFold(() => false)).toBe(MAX_FOLD)
  })

  it('essaie les niveaux dans l’ordre, sans dépasser le dernier', () => {
    const tried: number[] = []
    fitFold((level) => {
      tried.push(level)
      return false
    })
    expect(tried).toEqual([0, 1, 2, 3])
  })

  it('les réglages de la session passent sous 📎 avant que le modèle ne cède (fiche 276, T10)', () => {
    // Le modèle ne cède qu'à partir du niveau des réglages repliés.
    expect(foldFits(OPTIONS_FOLD - 1, 30, 200)).toBe(false)
    expect(foldFits(OPTIONS_FOLD, 30, 200)).toBe(true)
    expect(fitFold((level) => foldFits(level, 30, 200))).toBe(OPTIONS_FOLD)
  })

  it('le mode garde son nom tant que le modèle peut céder jusqu’à 110 px (chasse 1.4, n° 9)', () => {
    expect(MODE_FOLD).toBeGreaterThan(OPTIONS_FOLD)
    expect(MODE_FOLD).toBe(MAX_FOLD)
    // Modèle de 200 px : 90 px à céder ; au-delà seulement, le mode passe à son icône.
    expect(fitFold((level) => foldFits(level, 90, 200))).toBe(OPTIONS_FOLD)
    expect(fitFold((level) => foldFits(level, 91, 200))).toBe(MODE_FOLD)
    // Modèle déjà court (90 px) : rien à céder.
    expect(fitFold((level) => foldFits(level, 1, 90))).toBe(MODE_FOLD)
    // Mais l'agent peut passer à son icône (nom de 82 px → 14 px) : 68 px de plus, le mode garde
    // son nom (capture 640 px de la chasse, « Factice rapide » court).
    expect(fitFold((level) => foldFits(level, 68, 90, 82))).toBe(OPTIONS_FOLD)
    expect(fitFold((level) => foldFits(level, 69, 90, 82))).toBe(MODE_FOLD)
  })

  const agent = { width: 120, label: 82 }

  it('le modèle cède d’abord (110 px au plus serré, jamais plus que son nom) ; l’agent reste entier', () => {
    expect(squeeze(180, agent, 0)).toEqual({ model: 110, agent: 120, agentIcon: false, fits: true })
    expect(squeeze(90, { width: 50, label: 12 }, 0)).toMatchObject({ model: 90, agent: 50 })
    expect(squeeze(180, agent, 70)).toMatchObject({ model: 110, agent: 120, agentIcon: false })
  })

  it('plus étroit : l’agent passe à son icône et son chevron, jamais un bout de nom (fiche 185, D26)', () => {
    // Icône : 120 - 82 + 14 = 52 px ; puis le modèle descend jusqu'à 56 px.
    expect(squeeze(180, agent, 71)).toEqual({ model: 110, agent: 52, agentIcon: true, fits: true })
    expect(squeeze(180, agent, 158)).toMatchObject({ model: 90, agent: 52, fits: true })
    expect(squeeze(180, agent, 192)).toMatchObject({ model: 56, fits: true })
  })

  it('même au plus serré, rien ne tient : la barre passe sur deux lignes', () => {
    expect(squeeze(180, agent, 193).fits).toBe(false)
    expect(WRAPPED).toBeGreaterThan(MAX_FOLD)
  })
})
