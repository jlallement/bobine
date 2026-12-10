import { describe, expect, it } from 'vitest'
import { CLOCK_ARG, clockArguments, clockFromArgv, clockNow, parseFixedClock } from './clock'

describe('horloge de l’interface (fiche 349)', () => {
  it('accepte HH:MM et AAAA-MM-JJTHH:MM, refuse le reste', () => {
    expect(parseFixedClock('15:00')).toBe('15:00')
    expect(parseFixedClock(' 09:05 ')).toBe('09:05')
    expect(parseFixedClock('2026-12-10T15:00')).toBe('2026-12-10T15:00')
    for (const bad of [
      undefined,
      '',
      '9:05',
      '24:00',
      '12:60',
      '15h',
      '15:00:00',
      '2026-13-10T15:00',
      '2026-12-10',
      '2026-12-10T15:00Z'
    ]) {
      expect(parseFixedClock(bad)).toBeUndefined()
    }
  })

  it('passe BOBINE_CLOCK au renderer, et rien sans elle', () => {
    expect(clockArguments({ BOBINE_CLOCK: '15:00' })).toEqual([`${CLOCK_ARG}15:00`])
    expect(clockArguments({})).toEqual([])
    expect(clockArguments({ BOBINE_CLOCK: 'midi' })).toEqual([])
    expect(clockFromArgv(['electron', `${CLOCK_ARG}15:00`])).toBe('15:00')
    expect(clockFromArgv(['electron'])).toBe('')
  })

  it('fixe l’heure (et la date si elle est donnée)', () => {
    const real = () => new Date(2026, 11, 10, 8, 42, 17)
    const fixed = clockNow('15:00', real)
    expect([fixed.getFullYear(), fixed.getMonth(), fixed.getDate()]).toEqual([2026, 11, 10])
    expect([fixed.getHours(), fixed.getMinutes(), fixed.getSeconds()]).toEqual([15, 0, 0])
    expect(clockNow('', real).getHours()).toBe(8)
    const day = clockNow('2027-01-31T09:30', real)
    expect([
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      day.getHours(),
      day.getMinutes()
    ]).toEqual([2027, 0, 31, 9, 30])
  })
})
