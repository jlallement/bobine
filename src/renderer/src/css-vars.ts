/**
 * Pose une variable CSS sur le style en ligne de `el` seulement si sa valeur change (fiche 347) :
 * une écriture inutile marque l'élément à restyler, et des rappels d'observateurs de taille en font
 * à chaque morceau d'une réponse.
 */
export function setIfChanged(el: HTMLElement, name: string, value: string): void {
  if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value)
}
