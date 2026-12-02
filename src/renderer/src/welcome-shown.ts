import type { TranscriptItem } from '@shared/transcript'

/**
 * La page d'accueil à la place du fil : conversation vide. Pendant l'accueil du premier lancement,
 * des avis seuls (modèle à choisir, fiche 314) ne la remplacent pas : sinon l'accueil disparaissait
 * au milieu de ses étapes. Ils se voient dans le fil une fois l'accueil fini ou passé.
 */
export function welcomeShown(items: readonly TranscriptItem[], onboarding: boolean): boolean {
  return items.length === 0 || (onboarding && items.every((item) => item.kind === 'notice'))
}
