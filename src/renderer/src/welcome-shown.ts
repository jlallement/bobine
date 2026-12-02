import type { TranscriptItem } from '@shared/transcript'

/**
 * La page d'accueil à la place du fil : conversation sans message. Des avis seuls (modèle à
 * choisir, modèle plus proposé) ne la remplacent pas : ils s'affichent au-dessus de la saisie,
 * l'accueil garde ses suggestions et sa zone de dépôt (fiche 314 ; décision changée à la chasse
 * de la 1.4 : avant, seul l'accueil du premier lancement les gardait). Dès le premier message,
 * le fil, avis à leur place.
 */
export function welcomeShown(items: readonly TranscriptItem[]): boolean {
  return items.every((item) => item.kind === 'notice')
}

/**
 * Avis d'une conversation qui n'a encore que des avis : ceux que l'accueil montre. Un avis réglé
 * (« Modèle choisi : … ») n'y est plus : il ne reste, comme trace, que dans le fil (revue UI v2).
 */
export function welcomeNotices(
  items: readonly TranscriptItem[]
): Extract<TranscriptItem, { kind: 'notice' }>[] {
  return items.flatMap((item) => (item.kind === 'notice' && !item.resolved ? [item] : []))
}
