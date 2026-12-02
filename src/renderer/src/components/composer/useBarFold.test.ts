import { describe, expect, it } from 'vitest'
import { FOLD_STEPS, modelMin, planFold, type FoldStep } from './useBarFold'

/** Barre simulée : largeur des éléments, et ce que chaque étape fait gagner. */
const SAVES: Record<FoldStep, number> = {
  capture: 30,
  percent: 30,
  options: 60,
  agent: 70,
  mode: 40
}
const bar = (content: number, room: number) => (steps: ReadonlySet<FoldStep>) =>
  content - [...steps].reduce((sum, s) => sum + SAVES[s], 0) <= room

describe('repli de la barre de saisie (fiche 092, chasse 1.4)', () => {
  it('rien à replier quand tout tient', () => {
    expect([...planFold(bar(500, 600))]).toEqual([])
  })

  it('dans l’ordre : capture, pourcentage, réglages, agent, mode', () => {
    expect(FOLD_STEPS).toEqual(['capture', 'percent', 'options', 'agent', 'mode'])
    expect([...planFold(bar(600, 570))]).toEqual(['capture'])
    expect([...planFold(bar(600, 540))].sort()).toEqual(['capture', 'percent'])
  })

  it('une étape prise est rendue si la place libérée ensuite suffit (revue UI, n° 9)', () => {
    // 75 px de trop : capture + pourcentage (60) ne suffisent pas, les réglages (60) en plus, si ;
    // alors le pourcentage revient (capture + réglages = 90 suffisent).
    expect([...planFold(bar(675, 600))].sort()).toEqual(['capture', 'options'])
    // 140 px de trop : il faut l'agent en icône (70) ; le pourcentage revient ensuite.
    expect([...planFold(bar(740, 600))].sort()).toEqual(['agent', 'capture', 'options'])
  })

  it('le mode passe en icône avant que le modèle ne soit coupé', () => {
    const steps = planFold(bar(800, 600))
    expect(steps.has('mode')).toBe(true)
    // Le modèle (le reste à couper) ne cède qu'après : 30 px de trop encore, il descend de 30 px.
    expect(modelMin(180, 30)).toEqual({ min: 150, fits: true })
  })

  it('le modèle descend jusqu’à 56 px, jamais plus que son nom ; au-delà, deux lignes', () => {
    expect(modelMin(180, 0)).toEqual({ min: 180, fits: true })
    expect(modelMin(180, 124)).toEqual({ min: 56, fits: true })
    expect(modelMin(180, 125)).toEqual({ min: 56, fits: false })
    expect(modelMin(40, 0)).toEqual({ min: 40, fits: true })
  })
})
