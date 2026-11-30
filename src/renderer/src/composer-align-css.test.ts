/**
 * Lignes sous la saisie alignées sur son texte (revue UI de la fiche 311) : « Mode Plan : … » et la
 * ligne du dossier commençaient ni sur le texte ni sur le bord du cadre. jsdom ne fait pas de mise
 * en page : la cascade est relue, et l'arithmétique des marges vérifiée.
 */
import { describe, expect, it } from 'vitest'
import styles from './styles.css?raw'

const flat = styles.replace(/\s+/g, ' ')
function block(selector: string): string {
  const at = flat.indexOf(` ${selector} {`)
  return at < 0 ? '' : flat.slice(at, flat.indexOf('}', at))
}
const px = (value: string | undefined) => Number(/(-?\d+(?:\.\d+)?)px/.exec(value ?? '')?.[1])

describe('lignes sous la saisie (revue UI de la fiche 311)', () => {
  it('le retrait du texte = bord du cadre + sa marge intérieure gauche', () => {
    const inset = px(/--composer-text-inset: (\d+px)/.exec(block('.composer-dock'))?.[1])
    const padding = /padding: (\d+)px (\d+)px .+ (\d+)px;/.exec(block('.composer')) ?? []
    expect(inset).toBe(1 + Number(padding[3]))
  })

  it('mode Plan : son texte commence sur celui de la saisie', () => {
    expect(block('.composer-plan-hint')).toContain(
      'margin: 6px 0 0 var(--composer-text-inset, 17px);'
    )
  })

  it('ligne du dossier : l’icône de la première puce sur le texte (sa marge de 7 px retirée)', () => {
    expect(block('.composer-context')).toContain(
      'margin: 6px 0 0 calc(var(--composer-text-inset, 17px) - 7px);'
    )
    expect(block('.composer-context .chip')).toContain('padding: 0 7px;')
  })

  it('pas de mot seul en dernière ligne : aide du mode Plan et texte d’aide du plan (seconde revue)', () => {
    expect(block('.composer-plan-hint')).toContain('text-wrap: pretty;')
    expect(block('.plan-document-hint')).toContain('text-wrap: pretty;')
  })
})
