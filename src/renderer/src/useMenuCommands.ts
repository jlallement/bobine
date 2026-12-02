import { useEffect, useRef } from 'react'
import type { MenuCommand } from '@shared/shortcuts'

/**
 * Commandes du menu macOS et de leurs raccourcis (fiche 027) : un seul abonnement pour la fenêtre,
 * et chaque commande faite avec ce que le dernier rendu lui a donné (l'état courant).
 */
export function useMenuCommands(commands: Record<MenuCommand, () => void>): void {
  const latest = useRef(commands)
  useEffect(() => {
    latest.current = commands
  })
  // Une commande inconnue (autre version du main) ne fait rien.
  useEffect(() => window.api.app.onCommand((command) => latest.current[command]?.()), [])
  // La même commande demandée depuis l'interface (« Agrandir » d'un gros diff, fiche 312, 2b).
  useEffect(() => {
    const run = (event: Event) => latest.current[(event as CustomEvent<MenuCommand>).detail]?.()
    window.addEventListener(MENU_COMMAND_EVENT, run)
    return () => window.removeEventListener(MENU_COMMAND_EVENT, run)
  }, [])
}

const MENU_COMMAND_EVENT = 'bobine:menu-command'

/** Fait une commande du menu depuis l'interface, comme son raccourci. */
export function runMenuCommand(command: MenuCommand): void {
  window.dispatchEvent(new CustomEvent(MENU_COMMAND_EVENT, { detail: command }))
}
