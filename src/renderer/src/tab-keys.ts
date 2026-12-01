import type { KeyboardEvent } from 'react'

/**
 * Motif d'onglets à activation manuelle (fiche 321) pour une liste d'onglets : les flèches, Début
 * et Fin déplacent le focus d'un `[role=tab]` à l'autre de la liste, sans rien choisir ; Entrée
 * ou Espace (le clic du bouton) choisit. Seul l'onglet choisi est dans l'ordre de Tab
 * (`tabIndex` 0, les autres -1), à poser par le composant.
 */
export function moveTabFocus(event: KeyboardEvent<HTMLElement>): void {
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
  const at = tabs.findIndex((tab) => tab === document.activeElement)
  if (at < 0 || tabs.length < 2) return
  const last = tabs.length - 1
  const next =
    event.key === 'ArrowRight' || event.key === 'ArrowDown'
      ? (at + 1) % tabs.length
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
        ? (at + last) % tabs.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : -1
  if (next < 0) return
  event.preventDefault()
  tabs[next]?.focus()
}
