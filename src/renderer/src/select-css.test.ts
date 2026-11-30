/**
 * Listes déroulantes habillées (fiche 311, 10). jsdom ne dessine rien : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import motion from './motion.css?raw'
import { rulesOf, stoppedWhenReduced } from './motion-test-utils'

const rules = rulesOf(styles)
const find = (selector: string) => rules.find((r) => r.selector === selector)?.style

describe('listes déroulantes (fiche 311, 10)', () => {
  const closed = 'select.settings-input:not([multiple])'

  it('boîte fermée : sans flèche du système, 30 px comme les boutons, chevron du thème', () => {
    const style = find(closed)
    expect(style?.getPropertyValue('appearance')).toBe('none')
    expect(style?.height).toBe('30px')
    expect(style?.backgroundImage).toContain('var(--muted)')
    expect(style?.backgroundImage).not.toContain('url(')
    // La place du chevron à droite : le texte ne passe pas dessous.
    expect(style?.paddingRight).toBe('28px')
  })

  it('survol en bordure forte, jamais sur une liste désactivée', () => {
    expect(find('select.settings-input:not([multiple]):hover:not(:disabled)')?.borderColor).toBe(
      'var(--border-strong)'
    )
  })

  it('une liste à choix multiples garde l’apparence du système', () => {
    expect(styles).not.toMatch(/select\.settings-input\[multiple\][^{]*\{[^}]*appearance: none/)
  })

  it('les largeurs existantes ne changent pas', () => {
    expect(find('.settings-input')?.width).toBe('220px')
    expect(find('.settings-input.settings-input-wide')?.width).toBe('280px')
  })

  it('transition coupée quand on réduit les animations', () => {
    expect(stoppedWhenReduced(motion, closed, 'transition')).toBe(true)
  })
})
