/**
 * Panneau de la conversation et pages de l'app (Mon activité, Tâches planifiées : fiche 185, F3 ;
 * recette de la rc.2, D7). Une page masque le panneau : il n'y est ni montré, ni agrandi, et ses
 * commandes (raccourcis, menu) n'y font rien, plutôt que de changer un état invisible. Un panneau
 * agrandi avant d'ouvrir la page ne rend donc jamais la page inerte ; il revient tel quel avec la
 * conversation.
 */
export function pagePanel(pageOpen: boolean, panel: { open: boolean; maximized: boolean }) {
  return {
    /** Le panneau est affiché à côté de la zone principale. */
    shown: panel.open && !pageOpen,
    /** Agrandi : la zone principale est inerte (jamais une page de l'app). */
    maximized: panel.maximized && !pageOpen
  }
}

/** Commandes du panneau, sans effet quand une page de l'app est ouverte. */
export function panelCommandsOutsidePages<K extends string>(
  pageOpen: boolean,
  commands: Record<K, () => unknown>
): Record<K, () => void> {
  const guarded = {} as Record<K, () => void>
  for (const key of Object.keys(commands) as K[]) {
    guarded[key] = () => {
      if (!pageOpen) commands[key]()
    }
  }
  return guarded
}
