/**
 * Canaux IPC du cycle complet d'un worktree (fiche 110), branchés par `ipc.ts` (à son plafond de
 * lignes), comme `childHandlers`. Les arguments viennent du renderer : vérifiés ici. « Committer »
 * hors worktree (`changes:commit`), par le même code, dans le dossier de la conversation. Fiche
 * 329 : Bobine ne fusionne plus ; « Demander à l'agent de fusionner » (`worktree:askMerge`).
 */
import { t } from 'i18next'
import { askMerge } from './ask-merge'
import type { IpcHandlers } from '@shared/ipc'
import type { OrphanWorktree } from '@shared/worktree-cycle'
import type { ConversationManager } from '../conversations/manager'
import { agentLog } from '../log'
import type { ConversationTrash } from '../conversations/trash'
import type { Run } from '../simulator/run'
import type { WorktreeInfo } from './worktrees'
import { samePath } from '../git/git-platform'
import { inTurn } from './folder-turn'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { assertIdle, busyIn } from './folder-busy'

/** Ce que le cycle demande au gestionnaire de conversations. */
export type WorktreeHost = Pick<
  ConversationManager,
  'worktreeOf' | 'worktreePaths' | 'prompt' | 'post' | 'state' | 'workspaceOf'
>

export interface WorktreeCycleDeps {
  cycle: Pick<
    WorktreeCycle,
    'info' | 'commit' | 'commitIn' | 'top' | 'baseBranch' | 'inRepoQueue' | 'orphans'
  >
  conversations: WorktreeHost
  /** Dossiers récents (Réglages) : des dépôts où chercher des orphelins. */
  recentWorkspaces: () => string[]
  /** Worktrees des conversations de la corbeille : gardés avec elles, jamais orphelins (fiche 228). */
  trashed?: () => WorktreeInfo[]
  /** « Ouvrir le terminal » d'un worktree sans conversation (fiche 329). */
  openTerminal?: (path: string) => Promise<void>
}

export function worktreeCycleDeps(
  run: Run,
  conversations: WorktreeHost,
  settings: { current: { recentWorkspaces: string[] } },
  /** Le profil : sa corbeille tient des worktrees (fiche 228). */
  profile?: { trash: Pick<ConversationTrash, 'worktrees'> },
  openTerminal?: (path: string) => Promise<void>
): WorktreeCycleDeps {
  const log = (id: string | undefined, line: string) =>
    agentLog.line({ ...(id ? { conversation: id } : {}), agent: 'git' }, line)
  const trash = profile?.trash
  return {
    cycle: new WorktreeCycle(run, { log }),
    conversations,
    recentWorkspaces: () => settings.current.recentWorkspaces,
    ...(trash ? { trashed: () => trash.worktrees() } : {}),
    ...(openTerminal ? { openTerminal } : {})
  }
}

type WorktreeChannel =
  Extract<keyof IpcHandlers, `worktree:${string}`> | 'changes:commit' | 'changes:folderTurn'

const str = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !value) throw new Error(`Paramètre invalide : ${name}`)
  return value
}

export function worktreeHandlers(
  deps: WorktreeCycleDeps | undefined
): Pick<IpcHandlers, WorktreeChannel> {
  const available = () => {
    if (!deps) throw new Error(t('ipc.unavailable.worktree'))
    return deps
  }
  /** Worktrees dont la consigne de fusion attend ou suit son tour (fiche 329) : une seule à la fois. */
  const asking = new Set<string>()
  const target = (id: unknown): CycleTarget => {
    const found = available().conversations.worktreeOf(str(id, 'id'))
    if (!found) throw new Error(t('worktreeCycle.error.noWorktree'))
    return found
  }
  /** Worktrees tenus en ce moment : conversations de l'historique et de la corbeille. */
  const held = (): WorktreeInfo[] => {
    const { conversations, trashed } = available()
    return [...conversations.worktreePaths(), ...(trashed?.() ?? [])]
  }
  const orphans = async (): Promise<OrphanWorktree[]> => {
    const { cycle, conversations, recentWorkspaces } = available()
    const holding = held()
    const roots = [
      ...holding.map((w) => w.root),
      // Fiche 316 : worktrees rangés sous le dépôt principal, même ceux des filles de filles.
      ...holding.flatMap((w) => w.home ?? []),
      ...recentWorkspaces(),
      ...conversations.state().conversations.map((c) => c.workspace)
    ]
    return cycle.orphans([...new Set(roots)], new Set(holding.map((w) => w.path)))
  }
  /**
   * La conversation du worktree est-elle au travail (tour en cours, accord attendu) ? Un agent qui
   * démarre (`starting`, au redémarrage de l'app) n'écrit rien : ce n'est pas un tour (rc.2 : sur un
   * Mac lent, la vue Git lue à ce moment restait grisée).
   */
  const ownTurn = (found: CycleTarget) => {
    const { conversations } = available()
    // Fiche 316 (revue P7) : toute conversation qui travaille dans ce worktree (« Repartir »).
    const here = (c: { id: string }) =>
      c.id === found.id ||
      (found.sharedWith !== undefined &&
        conversations.worktreeOf(c.id)?.worktree.path === found.worktree.path)
    return conversations
      .state()
      .conversations.find((c) => here(c) && c.status !== 'starting' && inTurn(c))
  }
  /** Pas de commit pendant un tour de la conversation du worktree (fiche 289). */
  const assertOwnIdle = (found: CycleTarget) => {
    const busy = ownTurn(found)
    if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
  }

  return {
    'worktree:info': (id) => {
      const found = available().conversations.worktreeOf(str(id, 'id'))
      if (!found) return Promise.resolve(null)
      return available()
        .cycle.info(found)
        .then((view) => {
          const busy = ownTurn(found)
          // Revue C F4 : nommer l'autre conversation dont le tour retient le commit.
          const turn = busy
            ? { turn: true as const, ...(busy.id !== found.id ? { turnBy: busy.title } : {}) }
            : {}
          return {
            ...view,
            ...turn,
            ...(asking.has(found.worktree.path) ? { asked: true as const } : {})
          }
        })
    },
    'worktree:commit': (id, request) => {
      const found = target(id)
      const commit = parseCommit(request)
      const { cycle, conversations } = available()
      // Fiche 312 (revue B, 2) : dans la file du dépôt ; E1 vérifié là, au moment même. Fiche 316 :
      // aussi les tours de qui partage ce worktree.
      return cycle.inRepoQueue(found.worktree.path, async () => {
        assertIdle(conversations.state().conversations, found.worktree.path, found.id)
        assertOwnIdle(target(id))
        return cycle.commit(found, commit)
      })
    },
    'worktree:askMerge': async (ids) => {
      if (!Array.isArray(ids) || ids.length === 0) throw new Error('Paramètre invalide : ids')
      const { conversations, cycle } = available()
      await askMerge(
        conversations,
        // Chasse rc.1 : les mêmes refus que la barre du worktree, relus au clic (carte de groupe).
        async (found) => {
          const view = await cycle.info(found)
          return { ...view, base: view.baseBranch, ...(ownTurn(found) ? { turn: true } : {}) }
        },
        ids.map((id) => str(id, 'id')),
        asking
      )
      return undefined
    },
    ...folderHandlers(available),
    'worktree:orphans': orphans,
    // Fiche 329 : le renderer désigne un dossier ; seul un orphelin relu à l'instant est ouvert.
    'worktree:openTerminal': async (path) => {
      const wanted = str(path, 'path')
      const found = (await orphans()).find((o) => samePath(o.path, wanted) && !o.missing)
      if (!found) throw new Error(t('worktreeCycle.error.noWorktree'))
      const open = available().openTerminal
      if (!open) throw new Error(t('ipc.unavailable.worktree'))
      await open(found.path)
      return undefined
    }
  }
}

/**
 * Conversation hors worktree (fiches 123, 312) : « Committer », dans la file du dépôt ; un tour
 * dans le dossier, vérifié au moment même, le refuse.
 */
function folderHandlers(
  available: () => WorktreeCycleDeps
): Pick<IpcHandlers, 'changes:commit' | 'changes:folderTurn'> {
  /** Dossier d'une conversation ordinaire : où « Committer » hors worktree committe. */
  const folder = (id: unknown) => {
    const conversation = str(id, 'id')
    const workspace = available().conversations.workspaceOf(conversation)
    return { id: conversation, workspace, cwd: workspace }
  }
  return {
    'changes:commit': async (id, request) => {
      const place = folder(id)
      const commit = parseCommit(request)
      const { cycle, conversations } = available()
      const top = (await cycle.top(place.cwd)) ?? place.cwd
      // E1 vérifié dans la file du dépôt, au moment même : pas de commit pendant un tour qui écrit
      // dans ce dépôt.
      return cycle.inRepoQueue(place.cwd, async () => {
        assertIdle(conversations.state().conversations, top, place.id)
        return cycle.commitIn(place, commit)
      })
    },
    'changes:folderTurn': async (id) => {
      const place = folder(id)
      const { cycle, conversations } = available()
      // Worktree : sa barre dit le tour de sa conversation ; ici, les conversations ordinaires.
      if (conversations.worktreeOf(place.id) || !place.cwd) return null
      const top = (await cycle.top(place.cwd)) ?? place.cwd
      return busyIn(conversations.state().conversations, top, place.id)?.title ?? null
    }
  }
}

function parseCommit(value: unknown): { message: string; files: string[] } {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { message, files } = value as Record<string, unknown>
  if (typeof message !== 'string') throw new Error('Paramètre invalide : message')
  if (!Array.isArray(files) || !files.every((f) => typeof f === 'string' && f)) {
    throw new Error('Paramètre invalide : files')
  }
  return { message, files: files as string[] }
}
