import i18next from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'
import { fullTime, messageTime, rowDay, turnDuration } from './time'

describe('messageTime, fullTime : formats réutilisés, mêmes textes (fiche 347)', () => {
  const language = i18next.language
  afterEach(() => i18next.changeLanguage(language))
  const now = new Date(2026, 9, 23, 18, 5)
  const old = (at: number, locale: string) => {
    const date = new Date(at)
    const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    if (date.toDateString() === now.toDateString()) return time
    const day = date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {})
    })
    return `${day}, ${time}`
  }

  it('aujourd’hui, avant, une autre année : comme `toLocale…String`, en français et en anglais', async () => {
    const times = [
      new Date(2026, 9, 23, 0, 1),
      new Date(2026, 9, 23, 14, 32),
      new Date(2026, 9, 22, 23, 59),
      new Date(2025, 9, 12, 9, 7)
    ].map((d) => d.getTime())
    for (const [lang, locale] of [
      ['fr', 'fr-FR'],
      ['en', 'en-US']
    ] as const) {
      await i18next.changeLanguage(lang)
      for (const at of times) {
        expect(messageTime(at, now)).toBe(old(at, locale))
        expect(fullTime(at)).toBe(
          new Date(at).toLocaleString(locale, { dateStyle: 'full', timeStyle: 'short' })
        )
      }
    }
  })
})

describe('rowDay : jour d’une conversation dans la barre latérale (fiche 131)', () => {
  const now = new Date(2026, 9, 23, 9, 0)
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).toISOString()

  it('rien aujourd’hui, « hier » la veille même tard le soir', () => {
    expect(rowDay(at(2026, 9, 23, 0), 'hier', now)).toBe('')
    expect(rowDay(at(2026, 9, 22, 23), 'hier', now)).toBe('hier')
  })

  it('le jour de la semaine dans les six jours, puis la date ; l’année si elle diffère', () => {
    // Lundi 19 : son nom, pas sa date.
    const monday = rowDay(at(2026, 9, 19), 'hier', now)
    expect(monday).not.toBe('')
    expect(monday).not.toMatch(/19|hier/)
    expect(rowDay(at(2026, 9, 12), 'hier', now)).toMatch(/12/)
    expect(rowDay(at(2025, 9, 12), 'hier', now)).toMatch(/2025/)
    expect(rowDay('pas une date', 'hier', now)).toBe('')
  })
})

describe('turnDuration : jamais « 0 s » (fiche 266)', () => {
  it('sous la seconde, « < 1 s » ; au-delà, secondes, minutes, heures', () => {
    expect(turnDuration(0)).toBe('< 1 s')
    expect(turnDuration(999)).toBe('< 1 s')
    expect(turnDuration(1000)).toBe('1 s')
    expect(turnDuration(134_000)).toBe('2 min 14 s')
    expect(turnDuration(3_900_000)).toBe('1 h 05 min')
  })
})
