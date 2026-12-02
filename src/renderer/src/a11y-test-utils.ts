/**
 * Lecture des états accessibles d'un champ dans les essais de composants (fiche 321), à la façon
 * de `toBeInvalid()` et `toHaveAccessibleDescription()` de jest-dom, sans en ajouter la
 * dépendance : le champ est invalide (`aria-invalid`), et sa description est le texte des
 * éléments que vise `aria-describedby`.
 */
export const isInvalid = (field: Element): boolean => field.getAttribute('aria-invalid') === 'true'

export function accessibleDescription(field: Element): string {
  return (field.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}
