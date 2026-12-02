import { describe, expect, it } from 'vitest'
import { t } from 'i18next'
import { WAKE_TEXT } from '@shared/children'
import { heldByApp, heldPreview } from './cost-cap'

/**
 * Message retenu au plafond (fiche 157) : une consigne interne de l'app ne se montre jamais comme
 * « votre message » (chasse 1.4, n° 4).
 */
describe('aperçu du message retenu au plafond', () => {
  it('réveil de la mère : un libellé traduit, jamais la consigne anglaise', () => {
    const wake = { text: WAKE_TEXT, attachments: [], options: { from: { kind: 'wake' as const } } }
    expect(heldPreview(wake)).toBe(t('turnGuards.cap.heldWake'))
    expect(heldPreview(wake)).not.toMatch(/child conversations|Never merge/i)
    expect(heldByApp(wake)).toBe(true)
  })

  it('consigne de fusion : un libellé traduit avec la conversation d’origine', () => {
    const merge = {
      text: 'Resolve the merge conflict in src/a.ts, then commit.',
      attachments: [],
      options: { from: { kind: 'merge' as const, id: 'm', title: 'Carnet' } }
    }
    expect(heldPreview(merge)).toBe(t('children.from.merge', { title: 'Carnet' }))
    expect(heldByApp(merge)).toBe(true)
  })

  it('message tapé, question d’un tour de table, message d’une autre conversation : le vôtre', () => {
    const typed = { text: ' Encore un module ', attachments: [], options: {} }
    expect(heldPreview(typed)).toBe('Encore un module')
    expect(heldByApp(typed)).toBe(false)
    expect(heldByApp({ ...typed, options: { roundtableQuestion: 'r1' } })).toBe(false)
    const child = { kind: 'child' as const, id: 'f', title: 'Fille' }
    expect(heldByApp({ ...typed, options: { from: child } })).toBe(false)
    const synthesis = {
      kind: 'roundtable' as const,
      id: 'r',
      title: 'Q',
      step: 'synthesis' as const
    }
    expect(heldByApp({ ...typed, options: { from: synthesis } })).toBe(true)
  })
})
