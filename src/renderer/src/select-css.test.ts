/**
 * Listes déroulantes habillées (fiche 311, 10). jsdom ne dessine rien : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import motion from './motion.css?raw'
import board from './usage-board.css?raw'
import { rulesOf, stoppedWhenReduced } from './motion-test-utils'

const block = (css: string, selector: string) => {
  const flat = css.replace(/\s+/g, ' ')
  // Règle qui commence par ce sélecteur (après une règle ou un commentaire), pas une liste qui le contient.
  const wanted = ` ${selector.replace(/\s+/g, ' ')} {`
  let at = flat.indexOf(wanted)
  while (at >= 0 && !/(\}|\*\/)$/.test(flat.slice(0, at))) at = flat.indexOf(wanted, at + 1)
  return at < 0 ? '' : flat.slice(at, flat.indexOf('}', at))
}

describe('listes déroulantes (fiche 311, 10 ; revue UI)', () => {
  const closed = 'select.settings-input:not([multiple])'

  it('boîte fermée : sans flèche du système, chevron en trait du thème, place à droite', () => {
    const rule = block(styles, closed)
    expect(rule).toContain('appearance: none;')
    expect(rule).toContain('background-image: var(--select-chevron);')
    expect(rule).toContain('padding: 0 30px 0 9px;')
    expect(rule).not.toContain('linear-gradient')
  })

  it('champ texte et liste, une famille : même hauteur, même bordure, même fond (seconde revue)', () => {
    expect(block(styles, `input.settings-input,\n${closed}`)).toContain('height: 30px;')
    const field = block(styles, '.settings-input')
    expect(field).toContain('border: 1px solid var(--border);')
    expect(field).toContain('background: var(--bg);')
    // La liste ne change ni sa bordure ni son fond hors d'une rangée à bouton.
    const select = block(styles, closed)
    expect(select).not.toContain('border-color:')
    expect(select).not.toContain('background-color:')
    expect(block(styles, `${closed}:hover:not(:disabled)`)).toContain(
      'border-color: var(--border-strong);'
    )
  })

  it('à côté d’un bouton : la famille du bouton (32 px, bordure forte, fond --surface)', () => {
    const toolbar = block(
      styles,
      ':is(.activity-filters, .approvals-add, .approvals-edit) :is(input.settings-input, select.settings-input:not([multiple]))'
    )
    expect(toolbar).toContain('height: 32px;')
    expect(toolbar).toContain('border-color: var(--border-strong);')
    expect(toolbar).toContain('background-color: var(--surface);')
    expect(block(styles, '.btn')).toContain('min-height: 32px;')
    expect(block(styles, '.btn')).toContain('border: 1px solid var(--border-strong);')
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

  it('rangées de champs à côté d’un bouton, toutes : barre de Mon activité, ajout et modification d’une règle (troisième revue)', () => {
    const selector = /:is\(([^)]*)\)\s*:is\(input\.settings-input/.exec(styles)?.[1] ?? ''
    expect(selector.split(',').map((s) => s.trim())).toEqual([
      '.activity-filters',
      '.approvals-add',
      '.approvals-edit'
    ])
  })
})
