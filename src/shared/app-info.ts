/**
 * Ce que l'app dit d'elle-même au renderer (À propos, polices, erreurs de l'interface), sorti de
 * `ipc.ts` (taille bornée, fiche 089).
 */
import type { FreshStartInfo } from './fresh-start'
import type { Language } from './i18n/language'

/** Erreur survenue dans l'interface (renderer), pour le journal. */
export interface UiErrorReport {
  /** `error`, `unhandledrejection`, `react`. */
  source: string
  message: string
  stack?: string
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  platform: string
  /** Jour du build, `AAAA-MM-JJ` (fiche 116) ; en développement, le jour du lancement. */
  buildDate: string
  /** Commit court du build (`dev` en développement) : copié, jamais affiché (fiche 116). */
  commit: string
  /**
   * Langue des fenêtres de macOS et de Chromium pour ce lancement (fiche 074) ; absente quand
   * l'app ne la règle pas (développement).
   */
  nativeLanguage?: Language
  /** Profil temporaire, `--reinitialiser` (fiche 148). */
  freshStart?: FreshStartInfo
  /** Système encore en préversion (Windows, fiche 229) : dit dans l'À propos. */
  preview?: 'windows'
}

/** Polices installées sur le Mac (fiche 136) : toutes les familles, et celles à chasse fixe. */
export interface InstalledFonts {
  families: string[]
  monospace: string[]
}
