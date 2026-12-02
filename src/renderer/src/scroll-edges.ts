/**
 * Bords d'une zone qui défile derrière lesquels il reste à lire (revue UI de la fiche 314) : classes
 * `more-above` et `more-below`, qui estompent ce bord (zone d'avis de l'accueil, liste des modèles).
 */
export function hiddenEdges(el: HTMLElement): string {
  const above = el.scrollTop > 1
  const below = el.scrollTop + el.clientHeight < el.scrollHeight - 1
  return `${above ? ' more-above' : ''}${below ? ' more-below' : ''}`
}
