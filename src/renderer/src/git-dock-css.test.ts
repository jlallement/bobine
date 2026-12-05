/**
 * Le pupitre de la vue Git, maquette A, scène 5 (fiche 327, inc. 3). La cascade est relue dans le
 * texte de la feuille ; les mesures (contraste, une ligne à 320 px) sont dans l'e2e.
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

describe('le pupitre (fiche 327, inc. 3)', () => {
  it('le champ a l’air d’un champ : bordure, texte d’exemple en sourdine', () => {
    expect(body('.git-subject')).toContain('border: 1px solid var(--border)')
    expect(body('.git-subject::placeholder')).toContain('color: var(--muted)')
  })

  it('un seul anneau : il remplace la bordure, sans s’y ajouter', () => {
    const focus = body('.git-compose .git-subject:focus-visible,\n.git-compose .git-subject:focus')
    expect(focus).toContain('border-color: transparent')
    expect(focus).toContain('outline: 2px solid var(--focus-ring)')
    expect(focus).toContain('outline-offset: -1px')
  })

  it('pendant la rédaction, le champ en lecture seule se voit', () => {
    expect(body('.git-subject:read-only')).toContain('background: var(--surface-2)')
  })

  it('⌘↩ sans opacité dans « Committer »', () => {
    expect(body('.git-dock-foot .btn kbd')).not.toMatch(/opacity/)
  })

  it('rédaction : l’indicateur sur une ligne, « Committer » passe dessous à droite', () => {
    expect(body('.git-drafting')).toContain('white-space: nowrap')
    expect(body('.git-dock-foot')).toContain('flex-wrap: wrap')
    expect(body('.git-dock-foot > .btn')).toContain('margin-left: auto')
  })

  it('plus de jeton de format', () => {
    expect(css).not.toContain('.git-format')
  })

  it('la branche après l’étiquette : une ligne, coupée avec « … »', () => {
    expect(body('.git-compose-head')).toContain('white-space: nowrap')
    expect(body('.git-compose-label')).toContain('flex-shrink: 0')
    expect(body('.git-compose-branch')).toContain('min-width: 0')
    expect(body('.git-compose-branch')).not.toMatch(/font-weight/)
  })
})
