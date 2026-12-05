/**
 * Canaux IPC des worktrees orphelins et mis de côté (Réglages › Données, fiches 110, 316) : sortis
 * de `ipc.ts` (à son plafond de lignes), comme ceux du tour de table.
 */
import type { AsideAction, OrphanRef, OrphanWorktree } from './worktree-cycle'

export interface WorktreeOrphansIpcContract {
  /** Worktrees de Bobine sans conversation (Réglages › Agents et dossiers). */
  'worktree:orphans': { args: []; result: OrphanWorktree[] }
  /** Supprime un worktree orphelin et sa branche ; rend la liste à jour. */
  'worktree:removeOrphan': { args: [orphan: OrphanRef]; result: OrphanWorktree[] }
  /** Mis de côté : « Remettre à sa place », ou « Ouvrir le dossier » ; la liste relue. */
  'worktree:aside': { args: [orphan: OrphanRef, action: AsideAction]; result: OrphanWorktree[] }
}

export const WORKTREE_ORPHANS_CHANNELS = [
  'worktree:orphans',
  'worktree:removeOrphan',
  'worktree:aside'
] as const
