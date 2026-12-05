/**
 * Diff pleine largeur dans les réponses (fiche 311, 9). jsdom ne fait pas de mise en page : la
 * cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import syntax from './syntax.css?raw'
import styles from './styles.css?raw'
import { rulesOf } from './motion-test-utils'

const rule = (selector: string) => rulesOf(syntax).find((r) => r.selector === selector)?.style

describe('diff pleine largeur (fiche 311, 9)', () => {
  const lines =
    '.markdown pre code.language-diff .hljs-addition, .markdown pre code.language-diff .hljs-deletion'

  it('chaque ligne + et − va d’un bord à l’autre du bloc (le retrait du code compensé)', () => {
    const style = rule(lines)
    expect(style?.display).toBe('inline-block')
    expect(style?.minWidth).toBe('calc(100% + 32px)')
    expect(style?.margin).toBe('0px -16px')
    // Le retrait compensé est celui du bloc de code.
    expect(styles).toMatch(/\.markdown pre code\.hljs \{[^}]*padding: 14px 16px;/)
  })

  it('seulement dans un bloc ```diff : la coloration des autres langages ne change pas', () => {
    for (const r of rulesOf(syntax)) {
      if (r.style.display === 'inline-block') expect(r.selector).toContain('language-diff')
    }
    expect(rule('.hljs-addition')?.background).toBe('var(--diff-new)')
    expect(rule('.hljs-deletion')?.background).toBe('var(--diff-old)')
  })

  it('un liseré dans la couleur de la ligne (jetons d’ajout et de suppression, fiche 327, inc. 4)', () => {
    expect(rule('.markdown pre code.language-diff .hljs-addition')?.borderLeftColor).toContain(
      'var(--add)'
    )
    expect(rule('.markdown pre code.language-diff .hljs-deletion')?.borderLeftColor).toContain(
      'var(--del)'
    )
  })

  it('lignes longues : le bloc prend la largeur de la plus longue, le cadre défile (revue UI)', () => {
    const code = rule('.markdown pre code.language-diff')
    expect(code?.width).toBe('max-content')
    expect(code?.minWidth).toBe('100%')
    expect(code?.overflowX).toBe('visible')
    // Le cadre défile (fiche 311 : rien ne déborde de la colonne).
    expect(styles).toMatch(/\n\.markdown pre \{[^}]*overflow: auto;/)
    // Les bandes se mesurent sur le bloc entier, pas sur sa partie visible.
    expect(rule(lines)?.minWidth).toBe('calc(100% + 32px)')
  })
})
