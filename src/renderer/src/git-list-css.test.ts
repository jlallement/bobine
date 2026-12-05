/**
 * La liste de la vue Git, maquette A (fiche 327, inc. 2). jsdom ne fait pas de mise en page : la
 * cascade est relue dans le texte de la feuille ; les mesures (collé, aligné, opaque) sont dans l'e2e
 * `git`.
 */
import { describe, expect, it } from 'vitest'
import css from './git-view.css?raw'

/** Les corps des règles dont le sélecteur est exactement `selector`, mis bout à bout. */
const body = (selector: string): string => {
  const parts: string[] = []
  for (let at = css.indexOf(`\n${selector} {`); at >= 0;) {
    parts.push(css.slice(at, css.indexOf('}', at)))
    at = css.indexOf(`\n${selector} {`, at + 1)
  }
  if (parts.length === 0) throw new Error(`règle absente : ${selector}`)
  return parts.join('\n')
}

describe('titres de groupe (fiche 327, inc. 2)', () => {
  it('collés en haut, opaques, au-dessus des lignes', () => {
    const head = body('.git-section-head')
    expect(head).toContain('position: sticky')
    // Sous « Tout cocher », collé lui aussi (maquette A, scène 3).
    expect(head).toContain('top: calc(var(--sticky-top, 52px) + 30px)')
    const toolbar = body('.git-toolbar')
    expect(toolbar).toContain('position: sticky')
    expect(toolbar).toContain('top: var(--sticky-top, 52px)')
    expect(toolbar).toContain('background: var(--bg)')
    expect(head).toContain('background: var(--bg)')
    expect(head).toContain('height: 30px')
  })

  it('les rangées collées restent sous la poignée du panneau (empilées dans l’onglet)', () => {
    expect(body('.changes-tab:has(.git-view)')).toContain('isolation: isolate')
  })

  it('empilement : le pupitre au-dessus de « Tout cocher », des titres et de la ligne ouverte', () => {
    const z = (selector: string) => Number(/z-index: (\d+)/.exec(body(selector))?.[1])
    expect(z('.git-dock')).toBeGreaterThan(z('.git-toolbar'))
    expect(z('.git-toolbar')).toBeGreaterThan(z('.git-section-head'))
    expect(z('.git-section-head')).toBeGreaterThan(z('.git-file.open > .git-row'))
  })

  it('un filet et une ombre une fois collés', () => {
    expect(css).toMatch(
      /@container scroll-state\(stuck: top\) \{\s*\.git-section-title::after \{[^}]*border-bottom: 1px solid var\(--border\);[^}]*box-shadow:/
    )
  })

  it('en casse normale : plus de capitales ni d’espacement de lettres', () => {
    expect(css).not.toMatch(/text-transform:\s*uppercase/)
    expect(body('.git-section-title')).toContain('font-size: 13px')
  })
})

describe('la ligne (fiche 327, inc. 2)', () => {
  it('une seule graisse : cocher ne met pas le nom en gras', () => {
    expect(css).not.toContain('.git-file.on .git-name')
    expect(body('.git-name')).not.toContain('font-weight')
  })

  it('les chiffres sur la ligne à partir de 400 px de panneau', () => {
    expect(css).toMatch(
      /@container gitview \(min-width: 400px\) \{\s*\.git-num \{\s*display: inline;/
    )
    expect(body('.git-num')).toContain('display: none')
  })

  it('« Ouvrir » et « Finder » au survol ou au focus de la ligne seulement', () => {
    expect(body('.git-row-actions')).toContain('opacity: 0')
    expect(
      body('.git-row:hover .git-row-actions,\n.git-row:focus-within .git-row-actions')
    ).toContain('opacity: 1')
  })

  it('boutons montrés : les chiffres cachés ensemble, jamais « +N » seul', () => {
    expect(
      body(
        '.git-row:has(.git-row-actions):hover .git-num,\n.git-row:has(.git-row-actions):focus-within .git-num'
      )
    ).toContain('visibility: hidden')
  })

  it('ligne ouverte : fond léger, collée au diff, sans décalage du diff', () => {
    expect(body('.git-file.open > .git-row')).toContain('background: var(--surface-2)')
    expect(body('.changes-diff.git-diff')).toMatch(/margin: 0 0 8px;/)
    expect(body('.changes-diff.git-diff')).not.toMatch(/margin-left: 22px/)
  })
})
