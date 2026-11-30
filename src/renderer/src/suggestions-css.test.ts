/**
 * Suggestions de l'accueil équilibrées (fiche 311, 14). jsdom ne fait pas de mise en page : la
 * cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import motion from './motion.css?raw'
import { rulesOf, stoppedWhenReduced } from './motion-test-utils'

/** Texte de la requête de conteneur `welcome`, espaces réduits. */
function containerBlock(): string {
  const at = styles.indexOf('@container welcome')
  return at < 0 ? '' : styles.slice(at, styles.indexOf('\n}', at)).replace(/\s+/g, ' ')
}

describe('suggestions de l’accueil (fiche 311, 14)', () => {
  it('l’accueil est le conteneur mesuré', () => {
    expect(styles).toMatch(/\n\.welcome \{[^}]*container: welcome \/ inline-size;/)
  })

  it('étroit : deux colonnes égales (2 × 2), jamais 3 + 1', () => {
    const block = containerBlock()
    expect(block).toContain('(max-width: 680px)')
    expect(block).toContain('.suggestions:has(> .suggestion:nth-child(4):last-child)')
    expect(block).toContain('display: grid;')
    expect(block).toContain('grid-template-columns: repeat(2, max-content);')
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
