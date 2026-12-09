/**
 * Dates et nombres dans la langue de l'interface (fiche 074). Chaque processus a sa langue
 * courante (i18next) ; avant toute initialisation, c'est celle de départ (les tests unitaires).
 */
import i18next from 'i18next'
import { DEFAULT_LANGUAGE, isLanguage, type Language } from './language'

/** Région de formatage de chaque langue (`Intl`). */
const LOCALES: Record<Language, string> = { fr: 'fr-FR', en: 'en-US' }

/** Langue courante pour `Intl` et `toLocale…String` : « fr-FR », « en-US ». */
export function currentLocale(): string {
  const language = i18next.resolvedLanguage
  return LOCALES[isLanguage(language) ? language : DEFAULT_LANGUAGE]
}

/** Formats de nombres déjà créés, par langue et options (leur création coûte plus que l'usage). */
const numberFormats = new Map<string, Intl.NumberFormat>()

export function numberFormat(options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const locale = currentLocale()
  const key = `${locale} ${JSON.stringify(options)}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, options)
    numberFormats.set(key, format)
  }
  return format
}

/**
 * Formats de dates déjà créés, par langue et options (fiche 347) : `toLocale…String` en crée un à
 * chaque appel, et l'heure de chaque message se formatait ainsi à chaque rendu du fil.
 */
const dateFormats = new Map<string, Intl.DateTimeFormat>()

/**
 * Fuseau horaire du système. Un formateur garde celui de sa création : il fait partie de la clé,
 * sans quoi un changement de fuseau (voyage, réglage du Mac) laissait les heures dans l'ancien.
 * Le lire crée un formateur : il est relu au plus une fois par tâche (un fil de milliers de
 * messages qui s'affiche le demande des milliers de fois dans la même tâche).
 */
let zone: string | undefined
function currentZone(): string {
  if (zone === undefined) {
    zone = new Intl.DateTimeFormat().resolvedOptions().timeZone
    setTimeout(() => (zone = undefined))
  }
  return zone
}

export function dateFormat(options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const locale = currentLocale()
  const key = `${locale} ${currentZone()} ${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options)
    dateFormats.set(key, format)
  }
  return format
}

/** Nombre entier au format de la langue : « 20 000 », « 20,000 » (fiche 192). */
export const countText = (n: number): string => numberFormat().format(n)
