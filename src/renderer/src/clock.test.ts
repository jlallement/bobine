import { afterEach, describe, expect, it } from 'vitest'
import { appNow } from './clock'
import { greeting } from './components/Welcome'
import i18next from 'i18next'

describe('horloge de l’app dans le renderer (fiche 349)', () => {
  const app = window.api.app as { clock?: string }
  afterEach(() => {
    delete app.clock
  })

  it('suit l’heure fixée par le main, et la salutation avec elle', () => {
    app.clock = '15:00'
    expect(appNow().getHours()).toBe(15)
    expect(greeting('')).toContain(i18next.t('home.hello.afternoon'))
    app.clock = '08:30'
    expect(greeting('')).toContain(i18next.t('home.hello.morning'))
  })

  it('suit l’heure réelle sans heure fixée', () => {
    expect(Math.abs(appNow().getTime() - Date.now())).toBeLessThan(5000)
  })
})
