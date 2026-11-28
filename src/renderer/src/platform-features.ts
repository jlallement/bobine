/**
 * Capacités de la plateforme (fiche 145, ADR-0032), passées par le main à la création de la
 * fenêtre. Le renderer masque ce qui manque ; il ne lit jamais le nom du système.
 */
import { ALL_FEATURES, type PlatformFeatures } from '@shared/platform'

/** Capacités de cette fenêtre ; toutes quand le preload n'en donne pas (tests de composants). */
export function platformFeatures(): PlatformFeatures {
  return (window.api as Partial<Window['api']>).app?.features ?? ALL_FEATURES
}

/** Libellé « Afficher dans… » : le Finder, l'Explorateur (Windows), sinon le gestionnaire de fichiers. */
export function revealLabelKey(
  features: Pick<PlatformFeatures, 'finder' | 'explorer'>
): 'workspaceMenu.revealFinder' | 'workspaceMenu.revealExplorer' | 'workspaceMenu.revealFiles' {
  if (features.finder) return 'workspaceMenu.revealFinder'
  return features.explorer ? 'workspaceMenu.revealExplorer' : 'workspaceMenu.revealFiles'
}

/**
 * Touche des raccourcis tenue (fiche 145) : ⌘ sur macOS, Ctrl ailleurs, comme les accélérateurs
 * `CmdOrCtrl` du menu. Pour les raccourcis que l'interface gère elle-même.
 */
export function commandPressed(event: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return platformFeatures().commandKey ? event.metaKey : event.ctrlKey
}

/**
 * Canaux des skills Office (fiche 296) ; absents quand le preload ne les donne pas (essais de
 * composants qui ne les simulent pas) : la ligne n'affiche alors aucun état.
 */
export function officeSkillsApi(): Window['api']['officeSkills'] | undefined {
  return (window.api as Partial<Window['api']> | undefined)?.officeSkills
}
