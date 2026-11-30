/**
 * Listes déroulantes habillées (fiche 311, 10). jsdom ne dessine rien : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import motion from './motion.css?raw'
import board from './usage-board.css?raw'
import { rulesOf, stoppedWhenReduced } from './motion-test-utils'

const block = (css: string, selector: string) => {
  const at = css.indexOf(`\n${selector} {`)
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at)).replace(/\s+/g, ' ')
}

describe('listes déroulantes (fiche 311, 10 ; revue UI)', () => {
  const closed = 'select.settings-input:not([multiple])'

  it('boîte fermée : sans flèche du système, chevron en trait du thème, place à droite', () => {
    const rule = block(styles, closed)
    expect(rule).toContain('appearance: none;')
    expect(rule).toContain('background-image: var(--select-chevron);')
    expect(rule).toContain('padding: 0 30px 0 10px;')
    expect(rule).not.toContain('linear-gradient')
  })

  it('de la famille des boutons : 32 px (`.btn`), bordure forte, fond au survol', () => {
    const rule = block(styles, closed)
    expect(rule).toContain('height: 32px;')
    expect(block(styles, '.btn')).toContain('min-height: 32px;')
    expect(rule).toContain('border-color: var(--border-strong);')
    expect(block(styles, '.btn')).toContain('border: 1px solid var(--border-strong);')
    expect(block(styles, `${closed}:hover:not(:disabled)`)).toContain(
      'background-color: var(--surface-2);'
    )
  })

  it('Mon activité : même police que « Exporter… » (`.btn.small`, 12 px)', () => {
    expect(block(board, '.activity-filters select.settings-input')).toContain('font-size: 12px;')
    expect(block(styles, '.btn.small')).toContain('font-size: 12px;')
  })

  it('une liste à choix multiples garde l’apparence du système', () => {
    expect(styles).not.toMatch(/select\.settings-input\[multiple\][^{]*\{[^}]*appearance: none/)
  })

  it('les largeurs existantes ne changent pas', () => {
    expect(rulesOf(styles).find((r) => r.selector === '.settings-input')?.style.width).toBe('220px')
  })

  it('transition coupée quand on réduit les animations', () => {
    expect(stoppedWhenReduced(motion, closed, 'transition')).toBe(true)
  })
})
