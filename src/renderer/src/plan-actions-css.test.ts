/**
 * Barre d'actions du plan (fiches 040, 124) : ses boutons ne bougent pas quand le texte d'aide
 * change de nombre de lignes (« 1 remarque » → « Sélectionnez un passage… » sur deux ou trois
 * lignes en fenêtre étroite). Centrés, ils montaient avec lui jusqu'à quitter le pointeur (rc.2,
 * e2e `plan`, 29 px). jsdom ne fait pas de mise en page : la règle est relue dans le CSS.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

function block(selector: string): string {
  const at = styles.indexOf(`\n${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return styles.slice(at, styles.indexOf('}', at)).replace(/\s+/g, ' ')
}

describe('barre d’actions du plan', () => {
  it('boutons posés en bas de la barre, jamais centrés sur le texte d’aide', () => {
    const bar = block('.plan-document-actions')
    expect(bar).toContain('display: flex;')
    expect(bar).toContain('align-items: flex-end;')
    expect(bar).not.toContain('align-items: center;')
  })

  it('ancrés à droite et jamais rétrécis (fiche 124)', () => {
    const buttons = block('.plan-document-buttons')
    expect(buttons).toContain('margin-left: auto;')
    expect(buttons).toContain('flex-shrink: 0;')
  })

  it('colonne étroite : les boutons passent à la ligne, le texte garde au moins 16ch (revue UI 311)', () => {
    expect(block('.plan-document-actions')).toContain('flex-wrap: wrap;')
    const hint = block('.plan-document-hint')
    expect(hint).toContain('flex: 1 1 16ch;')
    expect(hint).toContain('min-width: 16ch;')
    expect(hint).not.toContain('min-width: 0;')
  })

  it('le passage à la ligne ne dépend pas de la longueur du texte : base fixe, pas `auto`', () => {
    expect(block('.plan-document-hint')).not.toMatch(/flex: 1 1 auto|flex-basis: auto|flex: auto/)
  })
})
