/**
 * Nom de l'agent au pied de la barre latérale (troisième revue UI de la fiche 311) : à 700 px, il
 * passait sur deux lignes (« Agent / factice »). Une ligne, ellipse ; le nom entier en infobulle.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

describe('pied de la barre latérale', () => {
  it('nom de l’agent sur une ligne, coupé d’une ellipse', () => {
    const flat = styles.replace(/\s+/g, ' ')
    const at = flat.indexOf(' .sidebar-footer .who .name {')
    const rule = flat.slice(at, flat.indexOf('}', at))
    expect(rule).toContain('overflow: hidden;')
    expect(rule).toContain('text-overflow: ellipsis;')
    expect(rule).toContain('white-space: nowrap;')
    // Le bloc peut rétrécir sous la largeur de son texte.
    const who = flat.slice(flat.indexOf(' .sidebar-footer .who {'))
    expect(who.slice(0, who.indexOf('}'))).toContain('min-width: 0;')
  })

  it('écart de 8 px entre avatar, nom et boutons : 6 px de plus pour le nom (quatrième revue)', () => {
    const flat = styles.replace(/\s+/g, ' ')
    const at = flat.indexOf(' .sidebar-footer {')
    expect(flat.slice(at, flat.indexOf('}', at))).toContain('gap: 8px;')
  })
})
