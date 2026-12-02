import type { NoticeLink } from './agent'
import type { Message } from './i18n/message'

/**
 * Avis de l'app en haut de la fenêtre (fiche 194) : ce qui n'appartient à aucune conversation.
 * Le main les garde ; la fenêtre les lit au chargement puis suit leurs changements.
 */
export type AppAlert =
  /** Exceptions non rattrapées dans le main depuis le lancement : leur nombre, la première. */
  | { kind: 'internal-error'; count: number; detail: string }
  /** Le lancement précédent s'est arrêté sans quitter : rapport local rangé dans ce dossier. */
  | { kind: 'crashed'; report: string }
  /**
   * Un retour après coup qui n'a pas de conversation où se poser (fiche 316, revue C v3 D5) :
   * worktree gardé à la suppression d'une conversation (à la corbeille), conversation archivée qui
   * laisse son worktree partagé à une autre. `link` : la section des Réglages à ouvrir.
   */
  | { kind: 'notice'; message: Message; link?: NoticeLink }

export type AppAlertKind = AppAlert['kind']

export const APP_ALERT_KINDS: readonly AppAlertKind[] = ['internal-error', 'crashed', 'notice']

export const isAppAlertKind = (value: unknown): value is AppAlertKind =>
  typeof value === 'string' && (APP_ALERT_KINDS as readonly string[]).includes(value)
