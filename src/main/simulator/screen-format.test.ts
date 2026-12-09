import { describe, expect, it } from 'vitest'
import type { UiElement } from './driver'
import { formatScreen } from './screen-format'

/** Extrait réel d'un écran lu sur Réglages (iOS 26.5, fiche 008), allégé. */
const SCREEN: UiElement[] = [
  {
    type: 'Application',
    AXLabel: 'Réglages',
    frame: { x: 0, y: 0, width: 402, height: 874 },
    children: [
      {
        type: 'Group',
        frame: { x: 0, y: 0, width: 402, height: 874 },
        children: [
          {
            type: 'Heading',
            AXLabel: 'Réglages',
            frame: { x: 16, y: 120, width: 147, height: 41 }
          },
          {
            type: 'Button',
            AXLabel: 'Général',
            frame: { x: 16, y: 398, width: 370, height: 52 },
            children: [
              {
                type: 'StaticText',
                AXLabel: 'Général',
                frame: { x: 30, y: 410, width: 102, height: 29 }
              }
            ]
          },
          {
            type: 'TextField',
            AXLabel: 'Rechercher',
            AXValue: 'wifi',
            AXUniqueId: 'search',
            frame: { x: 16, y: 800, width: 370, height: 36 }
          },
          {
            type: 'Button',
            AXLabel: 'Désactivé',
            enabled: false,
            frame: { x: 0, y: 0, width: 10, height: 10 }
          }
        ]
      }
    ]
  }
]

describe('lecture de l’écran du simulateur', () => {
  it('une ligne par élément nommé, référence = centre du cadre, texte répété omis', () => {
    const centers: { x: number; y: number }[] = []
    const { lines, screen } = formatScreen(SCREEN, 10_000, (c) => {
      centers.push(c)
      return `ref_${centers.length}`
    })
    expect(screen).toEqual({ width: 402, height: 874 })
    expect(lines).toEqual([
      '- Heading "Réglages" [ref_1]',
      '- Button "Général" [ref_2]',
      '- TextField "Rechercher" valeur="wifi" id=search [ref_3]',
      '- Button "Désactivé" (désactivé) [ref_4]'
    ])
    expect(centers[1]).toEqual({ x: 201, y: 424 })
  })

  it('champ de saisie vide et sans nom : « (vide) », touchable ; jamais un champ de mot de passe', () => {
    const frame = { x: 16, y: 780, width: 300, height: 40 }
    const inputs: UiElement[] = [
      {
        type: 'Application',
        AXLabel: 'Réglages',
        frame: { x: 0, y: 0, width: 402, height: 874 },
        children: [
          { type: 'SearchField', frame },
          { type: 'TextField', AXLabel: '', AXValue: '', frame },
          { type: 'TextArea', frame, enabled: false },
          { type: 'TextView', frame },
          { type: 'SecureTextField', frame },
          // Caché (cadre nul) ou sans cadre : rien à toucher.
          { type: 'TextField', frame: { x: 0, y: 0, width: 0, height: 0 } },
          { type: 'TextField' },
          // Un groupe sans nom reste caché, comme avant.
          { type: 'Group', frame }
        ]
      }
    ]
    const centers: { x: number; y: number }[] = []
    const { lines } = formatScreen(inputs, 10_000, (c) => {
      centers.push(c)
      return `ref_${centers.length}`
    })
    expect(lines).toEqual([
      '- SearchField (vide) [ref_1]',
      '- TextField (vide) [ref_2]',
      '- TextArea (vide) (désactivé) [ref_3]',
      '- TextView (vide) [ref_4]'
    ])
    expect(centers[0]).toEqual({ x: 166, y: 800 })
    // Même budget que les autres lignes : coupé au-delà.
    const short = formatScreen(inputs, 60, () => 'ref_1')
    expect(short.truncated).toBe(true)
    expect(short.lines).toEqual(['- SearchField (vide) [ref_1]', '- TextField (vide) [ref_1]'])
  })

  it('tronqué au-delà de la taille demandée', () => {
    const { lines, truncated } = formatScreen(SCREEN, 40, () => 'ref')
    expect(truncated).toBe(true)
    expect(lines).toHaveLength(1)
  })
})
