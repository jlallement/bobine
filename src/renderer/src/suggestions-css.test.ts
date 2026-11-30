/**
 * Suggestions de l'accueil équilibrées (fiche 311, 14 ; seuil décidé sur le contenu, revue UI). jsdom ne fait pas de mise en page : la
 * cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import motion from './motion.css?raw'
import { rulesOf, stoppedWhenReduced } from './motion-test-utils'

describe('suggestions de l’accueil (fiche 311, 14)', () => {
  it('étroit : deux colonnes égales (2 × 2) sur `data-grid`, posé selon le contenu', () => {
    const grid = rulesOf(styles).find((r) => r.selector === '.suggestions[data-grid]')?.style
    expect(grid?.display).toBe('grid')
    expect(grid?.getPropertyValue('grid-template-columns')).toBe('repeat(2, max-content)')
  })

  it('large : la rangée d’avant, inchangée', () => {
    const base = rulesOf(styles).find((r) => r.selector === '.suggestions')?.style
    expect(base?.display).toBe('flex')
    expect(base?.flexWrap).toBe('wrap')
  })

  it('appui : la puce s’enfonce, sauf quand on réduit les animations', () => {
    expect(rulesOf(styles).find((r) => r.selector === '.suggestion:active')?.style.transform).toBe(
      'scale(0.97)'
    )
    expect(stoppedWhenReduced(motion, '.suggestion', 'transition')).toBe(true)
  })
})
