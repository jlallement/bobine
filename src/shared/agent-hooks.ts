/**
 * Hooks actifs d'un agent (fiche 354), en lecture seule : une liste neutre, lue côté main par
 * l'adaptateur que déclare le profil (Bob : `bob-hooks.ts`). L'interface n'en sait rien d'autre.
 */

/** D'où vient un hook : réglages de l'utilisateur, du dossier ouvert, ou imposé par l'organisation. */
export type AgentHookScope = 'enforced' | 'global' | 'folder'

/** Un gestionnaire de hook, tel que les réglages de l'agent le déclarent. */
export interface AgentHookView {
  /** Événement, tel quel (`PreToolUse`, `SessionEnd`…). */
  event: string
  scope: AgentHookScope
  /** `command` : ligne de shell ; `http` : adresse appelée. */
  kind: 'command' | 'http'
  /** La commande ou l'adresse, telle quelle. */
  target: string
  /** Filtre du groupe (expression régulière), s'il y en a un autre que « tout ». */
  matcher?: string
  /** Délai en secondes, s'il est donné. */
  timeoutSec?: number
}

/** État d'une source de hooks : lue, absente, illisible ou mal formée. */
export interface AgentHookSource {
  scope: AgentHookScope
  /**
   * Où elle se lit, pour l'affichage (`~` pour le dossier personnel, chemin relatif au dossier
   * ouvert pour la portée du dossier) ; absent si sans objet.
   */
  where?: string
  /** Chemin complet, quand `where` est raccourci (bulle d'aide). */
  path?: string
  state: 'read' | 'absent' | 'unreadable' | 'invalid' | 'no-folder'
}

export type AgentHooksRead =
  | { ok: true; hooks: AgentHookView[]; sources: AgentHookSource[] }
  | { ok: false; error: { code: 'unsupported' } }
