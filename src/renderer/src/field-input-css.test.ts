/**
 * Formulaires de dialogue à `.field-input` (troisième revue UI de la fiche 311) : même règle que les
 * champs à côté d'un bouton — 32 px, chevron de thème sur les listes — et le commentaire de la
 * règle dit vrai. jsdom ne fait pas de mise en page : la cascade est relue.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

const flat = styles.replace(/\s+/g, ' ')
function block(selector: string): string {
  const wanted = ` ${selector} {`
  let at = flat.indexOf(wanted)
  while (at >= 0 && !/(\}|\*\/)$/.test(flat.slice(0, at))) at = flat.indexOf(wanted, at + 1)
  return at < 0 ? '' : flat.slice(at, flat.indexOf('}', at))
}

describe('formulaires de dialogue (troisième revue UI)', () => {
  const oneLine =
    "input.field-input:not([type='checkbox'], [type='radio'], [type='range']), select.field-input:not([multiple])"

  it('champs d’une ligne et listes à 32 px, comme les boutons des dialogues', () => {
    const rule = block(oneLine)
    expect(rule).toContain('height: 32px;')
    expect(rule).toContain('padding-top: 0;')
    expect(rule).toContain('padding-bottom: 0;')
    expect(block('.btn')).toContain('min-height: 32px;')
  })

  it('zones de texte et cases exclues : elles gardent leur hauteur', () => {
    expect(oneLine).not.toContain('textarea')
    expect(oneLine).toContain("[type='checkbox']")
  })

  it('listes : chevron de thème, sans flèche du système', () => {
    const rule = block('select.field-input:not([multiple])')
    expect(rule).toContain('appearance: none;')
    expect(rule).toContain('background-image: var(--select-chevron);')
    expect(rule).toContain('padding-right: 30px;')
  })

  it('même famille que les champs à côté d’un bouton : bordure forte, fond --surface', () => {
    const base = block('.field-input')
    expect(base).toContain('border: 1px solid var(--border-strong);')
    expect(base).toContain('background: var(--surface);')
  })

  it('le commentaire de la règle nomme les formulaires de dialogue', () => {
    const at = styles.indexOf(' * Champs des formulaires (fiche 311')
    const comment = styles.slice(at, styles.indexOf('*/', at))
    expect(comment).toContain('`.field-input`')
    expect(comment).toContain('tâche planifiée')
    expect(comment).toContain("questions de l'agent")
  })
})
