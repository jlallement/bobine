/**
 * Diff compact de la vue Git (fiche 312, 2b). jsdom ne fait pas de mise en page ni de `color-mix` :
 * la cascade est relue dans le texte de la feuille.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

/** Les corps des règles dont le sélecteur est exactement `selector`, mis bout à bout. */
const body = (selector: string): string => {
  const parts: string[] = []
  for (let at = styles.indexOf(`\n${selector} {`); at >= 0;) {
    parts.push(styles.slice(at, styles.indexOf('}', at)))
    at = styles.indexOf(`\n${selector} {`, at + 1)
  }
  if (parts.length === 0) throw new Error(`règle absente : ${selector}`)
  return parts.join('\n')
}

describe('surligné dans la ligne (revue UX, 3 et 4)', () => {
  it('des jetons dérivés pour toutes les palettes, à 25 % (jamais au-delà de 30 %)', () => {
    const tokens = body('.diff-table')
    // Les jetons d'ajout et de suppression (fiche 327, inc. 4).
    expect(tokens).toContain('--diff-mark-old: color-mix(in srgb, var(--del) 25%, var(--diff-old))')
    expect(tokens).toContain('--diff-mark-new: color-mix(in srgb, var(--add) 25%, var(--diff-new))')
  })

  it('un seul style : les fonds viennent des jetons, sans couleur en dur', () => {
    const del = body('.diff-table del.diff-changed')
    const ins = body('.diff-table ins.diff-changed')
    expect(del).toContain('background: var(--diff-mark-old)')
    expect(ins).toContain('background: var(--diff-mark-new)')
    for (const rule of [del, ins, body('.diff-table .diff-changed')]) {
      expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i)
    }
    // L'ancien surlignage de F13 (`mark`, accent) n'existe plus : un seul style dans la vue.
    expect(styles).not.toMatch(/mark\.diff-changed/)
  })

  it('pas la couleur seule : barré côté retiré, souligné côté ajouté', () => {
    expect(body('.diff-table del.diff-changed')).toContain(
      'text-decoration: line-through 1px var(--del-text)'
    )
    expect(body('.diff-table ins.diff-changed')).toContain(
      'text-decoration: underline 2px var(--add-text)'
    )
  })
})

describe('mise en page compacte (revue UX, 2, 5, 6, 9)', () => {
  it('un seul défilement : celui du panneau', () => {
    const table = body('.diff-table.compact')
    expect(table).toContain('max-height: none')
    expect(table).toContain('overflow: visible')
  })

  it('numéros lisibles : 11 px, sans opacité, --text-2 sur les lignes colorées', () => {
    const gutter = body('.diff-table.compact td.diff-gutter-c')
    expect(gutter).toContain('font-size: 11px')
    expect(gutter).not.toContain('opacity')
    expect(body('.diff-table.compact tr.diff-del td.diff-gutter-c')).toContain(
      'color: var(--text-2)'
    )
    expect(body('.diff-table.compact tr.diff-add td.diff-gutter-c')).toContain(
      'color: var(--text-2)'
    )
  })

  it('la colonne des numéros a sa largeur par `<col>`, pas par la première rangée', () => {
    // Une ligne « ⋯ » en tête (colspan) partageait la table en deux (revue du build v3, 2) ; la
    // largeur mesurée est vérifiée par l'e2e `git`.
    expect(body('.diff-table.compact col.diff-col-gutter')).toContain(
      'width: calc(var(--diff-no-digits, 3) * 1ch + 14px + 2ch)'
    )
  })

  it('ligne coupée (fiche 327, inc. 2) : « ↪ » et le signe, discrets, hors de la sélection', () => {
    expect(body('.diff-table.compact .diff-wrap')).toContain('color: var(--muted)')
    expect(body('.diff-table.compact .diff-wrap')).toContain('display: block')
    // La gouttière ne se sélectionne pas : ni « ↪ » ni signe dans le texte copié.
    expect(body('.diff-table.compact td.diff-gutter-c')).toContain('user-select: none')
  })

  it('lignes repliées : retrait suspendu, tabulation de 4', () => {
    const code = body('.diff-table.compact td.diff-code')
    expect(code).toContain('white-space: pre-wrap')
    expect(code).toContain('tab-size: 4')
    // Coupé aux espaces, pas au milieu d'un jeton (`overflow-wrap: anywhere` coupait `account.id`).
    expect(code).toContain('overflow-wrap: break-word')
    expect(code).toContain('text-indent: calc(-1 * var(--hang))')
  })

  it('une ligne amenée par programme ne passe pas sous l’en-tête collé', () => {
    expect(body('.diff-table.compact tr')).toMatch(/scroll-margin-top: calc\(var\(--sticky-top/)
  })
})
