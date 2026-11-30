/**
 * Infobulles (seconde revue UI de la fiche 311) : couleurs prises dans les jetons `--tooltip-*`,
 * le liseré sans changer leur taille.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

describe('infobulles', () => {
  it('fond, texte et liseré des jetons, inversées par défaut', () => {
    const flat = styles.replace(/\s+/g, ' ')
    const at = flat.indexOf(' .tooltip {')
    const rule = flat.slice(at, flat.indexOf('}', at))
    expect(rule).toContain('background: var(--tooltip-bg, var(--text));')
    expect(rule).toContain('color: var(--tooltip-fg, var(--bg));')
    expect(rule).toContain('box-shadow: inset 0 0 0 1px var(--tooltip-border, transparent);')
    expect(rule).not.toMatch(/border: /)
  })
})
