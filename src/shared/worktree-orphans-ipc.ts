/**
 * Canaux IPC des worktrees orphelins et mis de côté (Réglages › Données, fiches 110, 316), et du
 * refus « dossier principal non commité » relu (revue C, G3) : sortis de `ipc.ts` (à son plafond
 * de lignes), comme ceux du tour de table.
 */
import type { CommitCheck } from './commit-check'
import type { AsideAction, MainDirty, OrphanRef, OrphanWorktree } from './worktree-cycle'

export interface WorktreeOrphansIpcContract {
  /** Ce qui refuse encore la fusion dans le dossier principal, relu ; `null` : rien. */
  'worktree:mainDirty': { args: [id: string]; result: MainDirty | null }
  /**
   * Règle de la fiche 312 pour « Committer d'abord » : non fusionnés du dépôt et marqueurs des
   * cochés, dans le dossier principal `root` (un dépôt connu de Bobine).
   */
  'worktree:commitCheckMain': {
    args: [id: string, root: string, paths: string[]]
    result: CommitCheck
  }
  /** Worktrees de Bobine sans conversation (Réglages › Agents et dossiers). */
  'worktree:orphans': { args: []; result: OrphanWorktree[] }
  /** Supprime un worktree orphelin et sa branche ; rend la liste à jour. */
  'worktree:removeOrphan': { args: [orphan: OrphanRef]; result: OrphanWorktree[] }
  /** Mis de côté : « Remettre à sa place », ou « Ouvrir le dossier » ; la liste relue. */
  'worktree:aside': { args: [orphan: OrphanRef, action: AsideAction]; result: OrphanWorktree[] }
}

export const WORKTREE_ORPHANS_CHANNELS = [
  'worktree:mainDirty',
  'worktree:commitCheckMain',
  'worktree:orphans',
  'worktree:removeOrphan',
  'worktree:aside'
] as const
