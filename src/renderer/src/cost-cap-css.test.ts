/**
 * Plafond de coût (troisième revue UI de la fiche 311) : sur sa ligne, le champ (30 px, règle des
 * champs des Réglages) et les puces « Par défaut » / « Aucun » ont la même hauteur.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'
import guards from './turn-guards.css?raw'

describe('ligne du plafond de coût', () => {
  it('les puces prennent la hauteur du champ (30 px)', () => {
    const flat = guards.replace(/\s+/g, ' ')
    const at = flat.indexOf('.usage-cap-choice {')
    const rule = flat.slice(at, flat.indexOf('}', at))
    expect(rule).toContain('height: 30px;')
    expect(rule).toContain('padding: 0 9px;')
    expect(styles.replace(/\s+/g, ' ')).toMatch(
      /input\.settings-input, select\.settings-input:not\(\[multiple\]\) \{ height: 30px;/
    )
  })
})
