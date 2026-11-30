import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import css from '../../usage-board.css?raw'
import { periodLabel } from '../../usage-board'
import { ActivityFilters, type ActivityView } from './ActivityFilters'

/**
 * Ligne de filtres de « Mon activité » (fiche 144) : libellé de la période et flèches, à une date
 * du jour fixée. Les semaines à cheval sur deux mois ou deux années donnent les libellés les plus
 * longs : à 205 px de large, ils débordaient de la page (fiche 144, correction du 30 novembre).
 */
const nb = (text: string | null | undefined) => (text ?? '').replace(/\s/g, ' ')

function show(view: ActivityView, onView = vi.fn()) {
  render(
    <ActivityFilters
      view={view}
      onView={onView}
      agents={[{ profileId: 'mock', label: 'Agent factice' }]}
      profileId={undefined}
      onProfile={() => {}}
      onExport={() => {}}
    />
  )
  return onView
}

const period = () => screen.getByTestId('activity-period')
const parts = () =>
  [...period().querySelectorAll('.activity-period-part')].map((p) => nb(p.textContent))

async function inEnglish(run: () => void) {
  const i18next = (await import('i18next')).default
  await i18next.changeLanguage('en')
  try {
    run()
  } finally {
    await i18next.changeLanguage('fr')
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('libellé de la période, horloge fixée (caractérisation)', () => {
  it('semaine dans un seul mois : libellé, flèche suivante grisée sur la semaine en cours', () => {
    vi.setSystemTime(new Date(2026, 9, 24, 15))
    show({ scope: 'week', date: '2026-10-24' })
    expect(nb(period().textContent)).toBe('19–25 oct. 2026')
    expect(period().tagName).toBe('B')
    expect(screen.getByTestId('activity-next')).toHaveProperty('disabled', true)
    expect(screen.getByTestId('activity-previous')).toHaveProperty('disabled', false)
  })

  it('semaine passée : flèche suivante active, un clic avance de sept jours', () => {
    vi.setSystemTime(new Date(2026, 9, 24, 15))
    const onView = show({ scope: 'week', date: '2026-10-10' })
    expect(nb(period().textContent)).toBe('5–11 oct. 2026')
    fireEvent.click(screen.getByTestId('activity-next'))
    expect(onView).toHaveBeenCalledWith({ scope: 'week', date: '2026-10-17' })
  })

  it('mois, année, jour : le libellé de periodLabel', () => {
    vi.setSystemTime(new Date(2026, 9, 24, 15))
    for (const scope of ['month', 'year', 'day'] as const) {
      show({ scope, date: '2026-10-20' })
      expect(nb(period().textContent)).toBe(nb(periodLabel(scope, '2026-10-20')))
      cleanup()
    }
    show({ scope: 'month', date: '2026-10-20' })
    expect(period().textContent).toBe('octobre 2026')
    cleanup()
    show({ scope: 'day', date: '2026-10-20' })
    expect(period().textContent).toBe('mardi 20 octobre 2026')
    expect(screen.getByTestId('activity-day-close')).toBeTruthy()
  })

  it('le 30 novembre 2026 : « 30 nov. – 6 déc. 2026 », semaine en cours', () => {
    vi.setSystemTime(new Date(2026, 10, 30, 0, 43))
    show({ scope: 'week', date: '2026-11-30' })
    expect(nb(period().textContent)).toBe('30 nov. – 6 déc. 2026')
    expect(screen.getByTestId('activity-next')).toHaveProperty('disabled', true)
  })

  it('du 29 décembre au 4 janvier : deux années dans le libellé', () => {
    vi.setSystemTime(new Date(2026, 0, 2, 12))
    show({ scope: 'week', date: '2026-01-02' })
    expect(nb(period().textContent)).toBe('29 déc. 2025 – 4 janv. 2026')
    expect(screen.getByTestId('activity-next')).toHaveProperty('disabled', true)
  })

  it('en anglais : mêmes semaines piégées', async () => {
    vi.setSystemTime(new Date(2026, 10, 30, 0, 43))
    await inEnglish(() => {
      show({ scope: 'week', date: '2026-11-30' })
      expect(nb(period().textContent)).toBe('Nov 30 – Dec 6, 2026')
      cleanup()
      show({ scope: 'week', date: '2026-12-31' })
      expect(nb(period().textContent)).toBe('Dec 28, 2026 – Jan 3, 2027')
      cleanup()
      show({ scope: 'month', date: '2026-09-15' })
      expect(period().textContent).toBe('September 2026')
    })
  })
})

describe('libellé long en colonne étroite (fiche 144, correction du 30 novembre)', () => {
  it('semaine sur deux mois : deux morceaux insécables, la ligne peut se couper entre eux', () => {
    vi.setSystemTime(new Date(2026, 10, 30, 0, 43))
    show({ scope: 'week', date: '2026-11-30' })
    expect(parts()).toEqual(['30 nov. –', '6 déc. 2026'])
    // Le texte lu (lecteur d'écran, essais) ne change pas.
    expect(nb(period().textContent)).toBe('30 nov. – 6 déc. 2026')
  })

  it('semaine sur deux années, en français et en anglais', async () => {
    vi.setSystemTime(new Date(2026, 0, 2, 12))
    show({ scope: 'week', date: '2026-01-01' })
    expect(parts()).toEqual(['29 déc. 2025 –', '4 janv. 2026'])
    cleanup()
    await inEnglish(() => {
      show({ scope: 'week', date: '2026-01-01' })
      expect(parts()).toEqual(['Dec 29, 2025 –', 'Jan 4, 2026'])
      cleanup()
      show({ scope: 'week', date: '2026-11-30' })
      expect(parts()).toEqual(['Nov 30 –', 'Dec 6, 2026'])
      expect(nb(period().textContent)).toBe('Nov 30 – Dec 6, 2026')
    })
  })

  it('année glissante et semaine d’un seul mois : coupure au même endroit', () => {
    vi.setSystemTime(new Date(2026, 9, 24, 15))
    show({ scope: 'year', date: '2026-10-24' })
    expect(parts()).toEqual(['nov. 2025 –', 'oct. 2026'])
    cleanup()
    show({ scope: 'week', date: '2026-10-24' })
    expect(parts()).toEqual(['19–', '25 oct. 2026'])
  })

  it('mois et jour : texte ordinaire, qui peut se couper entre ses mots', () => {
    vi.setSystemTime(new Date(2026, 9, 24, 15))
    show({ scope: 'month', date: '2026-09-15' })
    expect(parts()).toEqual([])
    expect(period().textContent).toBe('septembre 2026')
    cleanup()
    show({ scope: 'day', date: '2026-09-30' })
    expect(parts()).toEqual([])
    expect(period().textContent).toBe('mercredi 30 septembre 2026')
  })

  it('feuille de style : le libellé peut passer à la ligne, pas ses morceaux ni la pastille du jour', () => {
    const rule = (selector: string) => {
      const at = css.indexOf(`\n${selector} {`)
      expect(at, selector).toBeGreaterThanOrEqual(0)
      return css.slice(at, css.indexOf('}', at))
    }
    expect(rule('.activity-nav b')).not.toMatch(/white-space:\s*nowrap/)
    expect(rule('.activity-period-part')).toMatch(/white-space:\s*nowrap/)
    expect(rule('.activity-day-chip')).not.toMatch(/white-space:\s*nowrap/)
    expect(rule('.activity-day-chip')).not.toMatch(/\n\s*height:\s*28px/)
  })
})
