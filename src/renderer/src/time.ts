import i18next from 'i18next'
import { currentLocale, dateFormat } from '@shared/i18n/format'
import { durationParts } from '@shared/turn-duration'

// Formats de l'heure d'un message (fiche 347 : créés une fois par langue, `dateFormat`).
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
const DAY_YEAR: Intl.DateTimeFormatOptions = { ...DAY, year: 'numeric' }
const FULL: Intl.DateTimeFormatOptions = { dateStyle: 'full', timeStyle: 'short' }

/** Même jour du calendrier local. */
const sameDay = (a: Date, b: Date) =>
  a.getDate() === b.getDate() &&
  a.getMonth() === b.getMonth() &&
  a.getFullYear() === b.getFullYear()

/** Heure d'un message : « 14:32 » aujourd'hui, « 12 oct., 14:32 » avant, l'année si elle diffère. */
export function messageTime(at: number, now = new Date()): string {
  const date = new Date(at)
  const time = dateFormat(TIME).format(date)
  if (sameDay(date, now)) return time
  const day = dateFormat(date.getFullYear() !== now.getFullYear() ? DAY_YEAR : DAY).format(date)
  return `${day}, ${time}`
}

/** Date et heure complètes, pour l'infobulle. */
export function fullTime(at: number): string {
  return dateFormat(FULL).format(new Date(at))
}

/**
 * Jour d'une conversation dans la barre latérale (fiche 131) : rien aujourd'hui (la liste est
 * triée par activité), « hier », le jour de la semaine dans les six jours, sinon « 12 oct. »
 * (l'année si elle diffère).
 */
export function rowDay(at: string | number, yesterday: string, now = new Date()): string {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000)
  if (days <= 0) return ''
  if (days === 1) return yesterday
  if (days < 7) return date.toLocaleDateString(currentLocale(), { weekday: 'short' })
  return date.toLocaleDateString(currentLocale(), {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {})
  })
}

/**
 * Durée d'un tour (fiche 156) : « < 1 s », « 8 s », « 2 min 14 s », « 1 h 05 min ». Jamais « 0 s »
 * (fiche 266) : sous la seconde, « < 1 s », comme le pied de la réponse (fiche 261).
 */
export function turnDuration(ms: number): string {
  if (ms < 1000) return i18next.t('transcript.duration.underSecond')
  const { hours, minutes, seconds } = durationParts(ms)
  if (hours > 0) {
    return i18next.t('transcript.duration.hours', {
      hours,
      minutes: String(minutes).padStart(2, '0')
    })
  }
  if (minutes > 0) return i18next.t('transcript.duration.minutes', { minutes, seconds })
  return i18next.t('transcript.duration.seconds', { seconds })
}
