/**
 * Actions au survol d'une réponse (copier, heure), posées sous elle sans prendre de place dans le
 * fil. En densité compacte, elles chevauchaient le résumé replié des outils qui suit (« 4 lectures
 * et 4 commandes », rc.1). jsdom ne fait pas de mise en page : la règle est relue dans le CSS, et
 * l'arithmétique de la place est refaite pour chaque densité, à partir des mêmes jetons.
 */
import { describe, expect, it } from 'vitest'
import { DENSITY_TOKENS } from '@shared/themes'
import styles from './styles.css?raw'

/** Bloc d'une règle, espaces réduits. */
function block(selector: string): string {
  const at = styles.indexOf(`\n${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return styles.slice(at, styles.indexOf('}', at)).replace(/\s+/g, ' ')
}

const px = (value: string) => Number.parseFloat(value)
/** Hauteur des actions, lue dans le CSS (`--msg-actions-height`). */
const height = () =>
  px(/--msg-actions-height: ([\d.]+)px;/.exec(block('.msg-agent-group'))?.[1] ?? 'NaN')
/** La place réservée, comme le CSS la calcule. */
const room = (density: keyof typeof DENSITY_TOKENS) => {
  const t = DENSITY_TOKENS[density]
  return Math.max(0, height() - px(t.threadGap) - px(t.toolPad))
}

describe('actions au survol d’une réponse, sous elle (rc.1, densité compacte)', () => {
  it('la place manquante est calculée d’après l’écart du fil et la marge de la ligne d’outils', () => {
    expect(height()).toBe(24)
    expect(block('.msg-agent-group')).toContain(
      '--msg-actions-room: max( 0px, calc(var(--msg-actions-height) - var(--density-thread-gap) - var(--density-tool-pad)) );'
    )
  })

  it('réservée sous une réponse qui a ces actions, jamais sous le pied d’un tour (dans le flux)', () => {
    expect(block('.msg-agent-group:has(> .msg-agent-actions:not(.reply-foot))')).toContain(
      'padding-bottom: var(--msg-actions-room);'
    )
  })

  it('les actions restent collées sous le texte, dans la place réservée', () => {
    expect(block('.msg-agent-actions')).toContain(
      'bottom: calc(var(--msg-actions-room) - var(--msg-actions-height));'
    )
  })

  it('chaque densité : les actions finissent au plus au haut du texte de la ligne suivante', () => {
    for (const density of Object.keys(DENSITY_TOKENS) as (keyof typeof DENSITY_TOKENS)[]) {
      const t = DENSITY_TOKENS[density]
      const nextText = px(t.threadGap) + room(density) + px(t.toolPad)
      expect(nextText, density).toBeGreaterThanOrEqual(height())
    }
  })

  it('densité normale : rien n’est réservé, le fil ne bouge pas ; compacte : 11 px', () => {
    expect(room('normal')).toBe(0)
    expect(room('compact')).toBe(11)
  })
})
