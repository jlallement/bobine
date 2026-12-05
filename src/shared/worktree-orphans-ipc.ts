/**
 * Canaux IPC des worktrees sans conversation (Réglages › Données, fiches 110, 329) : en lecture
 * seule. Sortis de `ipc.ts` (à son plafond de lignes), comme ceux du tour de table.
 */
import type { OrphanWorktree } from './worktree-cycle'

export interface WorktreeOrphansIpcContract {
  /** Worktrees de Bobine sans conversation, d'après `git worktree list`. */
  'worktree:orphans': { args: []; result: OrphanWorktree[] }
  /** « Ouvrir le terminal » dans l'un d'eux, relu dans la liste au moment même. */
  'worktree:openTerminal': { args: [path: string]; result: undefined }
}

export const WORKTREE_ORPHANS_CHANNELS = ['worktree:orphans', 'worktree:openTerminal'] as const
