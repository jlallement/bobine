/**
 * Zone de saisie qui flotte sur le bas du fil (chasse 1.3) : la barre de défilement du fil descend
 * jusqu'en bas de la fenêtre, et la fin du fil reste atteignable au-dessus de la saisie. jsdom ne
 * fait pas de mise en page mais lit la cascade : les règles qui le garantissent sont là.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

/** Toutes les feuilles du renderer, pour ce qui ne doit être nulle part ailleurs (fiche 347). */
const sheets = import.meta.glob(['./**/*.css'], {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>
const allStyles = Object.values(sheets).join('\n')

function rule(selector: string): CSSStyleDeclaration {
  const style = document.createElement('style')
  style.textContent = styles
  document.head.appendChild(style)
  try {
    const found = [...(style.sheet?.cssRules ?? [])].find(
      (r): r is CSSStyleRule => r instanceof CSSStyleRule && r.selectorText === selector
    )
    if (!found) throw new Error(`règle absente : ${selector}`)
    return found.style
  } finally {
    style.remove()
  }
}

describe('zone de saisie au-dessus du fil (chasse 1.3)', () => {
  it('posée en bas du volet, hors du flux, sur un fond plein', () => {
    const dock = rule('.main > .scroll ~ .thread-dock')
    expect(dock.position).toBe('absolute')
    expect(dock.bottom).toBe('0px')
    expect(dock.left).toBe('0px')
    expect(dock.background).toContain('var(--bg)')
  })

  it('sa hauteur mesurée est réservée en bas de la colonne du fil', () => {
    expect(rule('.main > .scroll > .column').paddingBottom).toBe('var(--thread-dock-height, 0px)')
  })

  it('sa hauteur n’est pas héritée par tout le fil : seules la zone et sa colonne la lisent (fiche 347)', () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(10)
    // Déclarée une seule fois, dans toutes les feuilles du renderer.
    expect(allStyles.match(/@property --thread-dock-height\b/g)).toHaveLength(1)
    const property = /@property --thread-dock-height \{([^}]*)\}/.exec(allStyles)?.[1] ?? ''
    expect(property).toMatch(/inherits:\s*false/)
    expect(property).toMatch(/initial-value:\s*0px/)
    expect(rule('.main > .scroll').getPropertyValue('--thread-dock-height')).toBe('inherit')
    expect(rule('.main > .scroll > .column').getPropertyValue('--thread-dock-height')).toBe(
      'inherit'
    )
    // Personne d'autre ne la lit, dans aucune feuille : un nouvel usage devrait en hériter lui aussi.
    expect(allStyles.match(/var\(--thread-dock-height/g)).toHaveLength(2)
    // Ni ne la pose ailleurs que le volet (style en ligne) et ses deux lecteurs.
    expect(allStyles.match(/--thread-dock-height\s*:/g)).toHaveLength(2)
  })

  it('un élément amené à l’écran (focus, sommaire, recherche) s’arrête au-dessus d’elle', () => {
    expect(rule('.main > .scroll').getPropertyValue('scroll-padding-bottom')).toContain(
      'var(--thread-dock-height, 0px)'
    )
  })

  it('même largeur et même centrage que le fil : la barre de défilement n’est pas couverte', () => {
    const column = rule('.scroll ~ .column, .main > .profile-notices')
    expect(column.maxWidth).toContain('var(--thread-scrollbar, 0px)')
    expect(column.marginLeft).toContain('var(--thread-scrollbar, 0px)')
  })

  it('la flèche « Aller en bas » et le fondu restent posés au-dessus d’elle', () => {
    expect(rule('.scroll-to-bottom').bottom).toBe('calc(100% + 10px)')
    expect(rule('.thread-dock::before').bottom).toBe('100%')
  })

  it('barres superposées : la saisie et le fil laissent la même place au pouce, à droite', () => {
    // jsdom ne lit pas `2 * var(…)` dans `calc()` : la règle est relue dans le texte du CSS.
    const block = (selector: string) => {
      const at = styles.indexOf(`${selector} {`)
      expect(at).toBeGreaterThanOrEqual(0)
      return styles.slice(at, styles.indexOf('}', at)).replace(/\s+/g, ' ')
    }
    const outside = block('.scroll ~ .column,\n.main > .profile-notices')
    expect(outside).toMatch(
      /max-width: min\( var\(--column-width, 740px\), calc\(100% - var\(--thread-scrollbar, 0px\) - 2 \* var\(--thread-overlay-bar, 0px\)\) \);/
    )
    expect(outside).toMatch(/margin-left: max\( var\(--thread-overlay-bar, 0px\),/)
    expect(block('.main > .scroll > .column')).toMatch(
      /max-width: min\(var\(--column-width, 740px\), calc\(100% - 2 \* var\(--thread-overlay-bar, 0px\)\)\);/
    )
  })
})
