import type { AgentSnapshot } from '@shared/agent'
import type { BranchRequest } from './components/dialogs/AppDialogs'
import { ipcErrorText } from './ipc-errors'
import type { Conversations } from './useConversations'

/**
 * Actions sur les messages du fil (fiche 023) : modifier ou réessayer un message (une branche, avec
 * confirmation si des fichiers ont changé depuis ce point), ouvrir la conversation d'origine.
 * Sorti d'`App.tsx` tel quel ; `undefined` sans conversation active.
 */
export function messageActionsFor(
  c: Pick<
    Conversations,
    'activeId' | 'activeSummary' | 'branchPreview' | 'branch' | 'warn' | 'select'
  >,
  snapshot: AgentSnapshot | null,
  setBranching: (request: BranchRequest) => void
) {
  // Modifier / réessayer un message (fiche 023) : branche, avec confirmation si des fichiers ont
  // changé depuis ce point.
  const editMessage = async (itemId: number, text: string) => {
    try {
      const preview = await c.branchPreview(itemId)
      const ask = preview.commands > 0 || preview.files.some((f) => f.status !== 'unchanged')
      if (ask) setBranching({ itemId, text, preview })
      else await c.branch(itemId, text)
    } catch (error) {
      c.warn(ipcErrorText(error))
    }
  }
  return c.activeId
    ? {
        busy: snapshot?.status === 'busy' || snapshot?.status === 'starting',
        // Tour fini, travail encore en cours (fiche 255) : pas encore de bilan.
        background: c.activeSummary?.backgroundWork === true,
        // Message refusé, carte en attente (fiche 210) : pas de « Réessayer » en branche.
        refused:
          snapshot?.status === 'needs-action' &&
          snapshot.blocker?.kind === 'auth' &&
          snapshot.blocker.atTurn === true,
        onEdit: (itemId: number, text: string) => void editMessage(itemId, text),
        onOpenConversation: (id: string) => c.select(id)
      }
    : undefined
}
