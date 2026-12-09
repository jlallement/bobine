import i18next from 'i18next'
import { describe, expect, it, vi } from 'vitest'
import { currentLocale, numberFormat } from './format'
import { i18nOptions } from './index'

describe('formats de la langue courante', () => {
  it('français par défaut', () => {
    expect(currentLocale()).toBe('fr-FR')
    expect(numberFormat().format(16748)).toBe('16 748')
  })

  it('suit la langue d’i18next', async () => {
    await i18next.init(i18nOptions('en'))
    expect(currentLocale()).toBe('en-US')
    expect(numberFormat().format(16748)).toBe('16,748')
    await i18next.changeLanguage('fr')
    expect(numberFormat({ maximumFractionDigits: 1 }).format(1.25)).toBe('1,3')
  })
})

describe('dateFormat : fuseau du système dans la clé (fiche 347)', () => {
  it('le fuseau change : l’heure suit, pas celle du formateur gardé', async () => {
    const at = Date.UTC(2026, 11, 9, 12, 0)
    const { dateFormat } = await import('./format')
    const hour = () => dateFormat({ hour: '2-digit', hour12: false }).format(at)
    try {
      // `TZ` posé change le fuseau du processus (Node), comme un réglage du Mac pour Chromium.
      vi.stubEnv('TZ', 'Europe/Paris')
      // Le fuseau est relu à la tâche suivante.
      await new Promise((resolve) => setTimeout(resolve))
      expect(hour()).toMatch(/^13\b/)
      vi.stubEnv('TZ', 'Asia/Tokyo')
      await new Promise((resolve) => setTimeout(resolve))
      expect(hour()).toMatch(/^21\b/)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
