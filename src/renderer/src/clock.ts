import { clockNow } from '@shared/clock'

/**
 * Maintenant, selon l'horloge de l'app (fiche 349) : l'heure du Mac, ou l'heure fixée par
 * `BOBINE_CLOCK` pour les captures de la vitrine. Pour ce que l'interface affiche selon l'heure
 * ou le jour (salutation et astuce du jour de l'accueil).
 */
export function appNow(): Date {
  return clockNow(window.api?.app?.clock ?? '')
}
