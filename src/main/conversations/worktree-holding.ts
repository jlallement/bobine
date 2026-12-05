/**
 * Les worktrees des conversations, côté gestionnaire (fiche 316), sortis de `manager.ts` (1 050
 * lignes au plus, revue B, P4-2) : la cible du cycle (`worktreeOf`), ce que sa suppression
 * perdrait, la liste des worktrees tenus (historique et corbeille) que `Worktrees` relit avant toute
 * suppression, et la suppression du worktree d'une conversation supprimée — agent vraiment arrêté,
 * ce que la boîte a montré (empreinte), par les seuls refus de git (fiche 329), jamais en silence.
 */
import type { DeleteOptions, WorktreeStatusView } from '@shared/agent'
import type { Message } from '@shared/i18n/message'
import { messageOf } from '@shared/errors'
import { t } from 'i18next'
import type { CycleTarget } from '../changes/worktree-cycle'
import type { HeldWorktree, Worktrees } from '../changes/worktrees'
import { log } from '../log'
import type { Conversation } from './conversation'
import { sharesWorktree, sharingWith } from './helpers'

/**
 * Conversation en worktree (fiche 110) : dossier et worktree ; `null` sinon. Fiche 316 : un
 * worktree partagé (« Repartir ») garde son cycle (commit), avec `sharedWith`.
 */
export function worktreeTarget(
  conversation: Conversation,
  all: Iterable<Conversation>
): CycleTarget | null {
  const { id, worktree, workspace, title } = conversation.record
  if (!worktree) return null
  const other = sharingWith(conversation, all)
  return {
    id,
    title,
    workspace,
    worktree,
    ...(other ? { sharedWith: other.title, sharedWithId: other.id } : {})
  }
}

/** Ce qui serait perdu en supprimant le worktree d'une conversation ; `null` sans worktree. */
export async function worktreeStatusOf(
  target: CycleTarget | null,
  worktrees: Pick<Worktrees, 'status'> | undefined
): Promise<WorktreeStatusView | null> {
  // Partagé (fiche 316) : la suppression le garde à l'autre conversation, rien à annoncer.
  if (!target || target.sharedWith !== undefined || !worktrees) return null
  return worktrees.status(target.worktree)
}

/** Les worktrees tenus : conversations de l'historique (brouillons compris) et de la corbeille. */
export function heldWorktrees(
  conversations: Iterable<Conversation>,
  trash: { heldWorktrees(): HeldWorktree[] }
): HeldWorktree[] {
  return [
    ...[...conversations].flatMap((c) =>
      c.record.worktree ? [{ id: c.record.id, worktree: c.record.worktree }] : []
    ),
    ...trash.heldWorktrees()
  ]
}

/**
 * Supprime le worktree d'une conversation qu'on supprime, si c'est demandé et qu'il n'est pas
 * partagé : son agent d'abord vraiment arrêté (revue B, P3-1), puis ce que la boîte a montré
 * (`worktreeSeen`, empreinte), remesuré. Refusé : le worktree reste, et l'avis à poser est rendu.
 */
export async function removeDeletedWorktree(
  conversation: Conversation,
  context: {
    all: Iterable<Conversation>
    worktrees: Pick<Worktrees, 'remove'> | undefined
    options: DeleteOptions
    /** Titre d'une conversation au travail dans ce dossier, s'il y en a une (relu au moment même). */
    busy?: (path: string) => string | undefined
  }
): Promise<Message | undefined> {
  const { worktree } = conversation.record
  if (!context.options.removeWorktree || !worktree || !context.worktrees) return undefined
  if (sharesWorktree(conversation, context.all)) return undefined
  // Revue B v3 D7 : un agent qui ne s'arrête pas dans le délai peut encore écrire : rien n'est
  // supprimé, et c'est dit.
  if (conversation.host && !(await conversation.host.stopAndWait())) {
    log.warn('Worktree non supprimé : l’agent ne s’est pas arrêté à temps')
    return {
      key: 'conversations.notice.worktreeKeptRunning',
      params: { title: conversation.record.title }
    }
  }
  const seen = context.options.worktreeSeen
  try {
    const removed = await context.worktrees.remove(worktree, {
      ...(seen ? { seen } : {}),
      by: conversation.record.id,
      // Fiche 316 : relu dans la file du dépôt, juste avant de supprimer — une autre conversation
      // qui le partage désormais, ou qui travaille dedans, le garde.
      idle: () => {
        const other = [...context.all].find(
          (c) => c !== conversation && !c.draft && c.record.worktree?.path === worktree.path
        )
        if (other) {
          throw new Error(t('worktreeCycle.cleanup.shared', { title: other.record.title }))
        }
        const title = context.busy?.(worktree.path)
        if (title) throw new Error(t('worktreeCycle.error.turnRunning', { title }))
      }
    })
    // Revue M2 : la branche que git dit non fusionnée reste, et c'est dit.
    if (removed.branchKept) {
      return {
        key: 'conversations.notice.branchKept',
        params: { title: conversation.record.title, branch: removed.branchKept }
      }
    }
    return undefined
  } catch (error) {
    log.warn('Worktree non supprimé :', error)
    return {
      key: 'conversations.notice.worktreeKept',
      params: { title: conversation.record.title, reason: messageOf(error) }
    }
  }
}

/** Le titre d'une autre conversation qui travaille dans le même worktree (« Repartir »), s'il y en a. */
export function sharedTitle(
  conversation: Conversation,
  all: Iterable<Conversation>
): string | undefined {
  const path = conversation.record.worktree?.path
  if (!path) return undefined
  for (const c of all) {
    if (c !== conversation && !c.draft && c.record.worktree?.path === path) return c.record.title
  }
  return undefined
}
