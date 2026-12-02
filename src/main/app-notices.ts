/**
 * Retours après coup sans conversation où se poser (fiche 316, revue C v3 D5) : un worktree gardé à
 * la suppression d'une conversation, une conversation archivée qui laisse son worktree partagé.
 * Un relais sans `electron` (les essais du gestionnaire et des canaux le chargent) : l'app y branche
 * ses avis en haut de la fenêtre (`app-failures.ts`, `AppAlerts.notice`) ; sans branchement, rien.
 */
import type { NoticeLink } from '@shared/agent'
import type { Message } from '@shared/i18n/message'

let sink: ((message: Message, link?: NoticeLink) => void) | undefined

/** Branché une fois par l'app. */
export function setAppNoticeSink(next: (message: Message, link?: NoticeLink) => void): void {
  sink = next
}

/** Dit un retour après coup en haut de la fenêtre. */
export function appNotice(message: Message, link?: NoticeLink): void {
  sink?.(message, link)
}

/**
 * L'app installée ? Electron met `process.defaultApp` quand l'app est lancée par l'exécutable
 * d'Electron (développement, essais) ; hors d'Electron (essais unitaires), non plus.
 */
export function packagedApp(): boolean {
  return !!process.versions['electron'] && !(process as { defaultApp?: boolean }).defaultApp
}
