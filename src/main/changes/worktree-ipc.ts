/**
 * Canaux IPC du cycle complet d'un worktree (fiche 110), branchés par `ipc.ts` (à son plafond de
 * lignes), comme `childHandlers`. Les arguments viennent du renderer : vérifiés ici. « Committer »
 * hors worktree (`changes:commit`), par le même code, dans le dossier de la conversation. Fiche
 * 329 : Bobine ne fusionne plus ; « Demander à l'agent de fusionner » (`worktree:askMerge`).
 */
import { appNotice } from '../app-notices'
import type { Message } from '@shared/i18n/message'
import { t } from 'i18next'
import { askMerge } from './ask-merge'
import type { IpcEventContract, IpcHandlers } from '@shared/ipc'
import { type OrphanWorktree, type OrphanRef } from '@shared/worktree-cycle'
import type { ConversationManager } from '../conversations/manager'
import { agentLog } from '../log'
import type { ConversationTrash } from '../conversations/trash'
import type { Run } from '../simulator/run'
import type { WorktreeInfo, Worktrees } from './worktrees'
import {
  knownRepos,
  oneRowPerWorktree,
  purgesIn,
  refuseSetAside,
  resumeAside,
  asideNow
} from './worktree-aside-ipc'
import { inTurn } from './folder-turn'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { assertIdle, busyIn } from './folder-busy'

/** Ce que le cycle demande au gestionnaire de conversations. */
export type WorktreeHost = Pick<
  ConversationManager,
  | 'worktreeOf'
  | 'worktreePaths'
  | 'leaveWorktree'
  | 'canLeaveWorktree'
  | 'prompt'
  | 'state'
  | 'workspaceOf'
  | 'view'
  | 'post'
>

export interface WorktreeCycleDeps {
  cycle: Pick<
    WorktreeCycle,
    | 'info'
    | 'commit'
    | 'commitIn'
    | 'top'
    | 'baseBranch'
    | 'inRepoQueue'
    | 'orphans'
    | 'removeOrphan'
  >
  conversations: WorktreeHost
  /** Suppression d'un worktree et de sa branche (fiche 036), et son garde-fou (fiche 301). */
  worktrees: Pick<
    Worktrees,
    | 'remove'
    | 'assertRemovable'
    | 'dependentsOf'
    | 'purgeLeftovers'
    | 'resumePurge'
    | 'leftoverPurges'
    | 'restoreAside'
    | 'setAside'
  >
  /** « Ouvrir le dossier » (Finder) ; absent : celui de l’app (`file-openers.ts`). */
  reveal?: (path: string) => void
  /** Dossiers récents (Réglages) : des dépôts où chercher des orphelins. */
  recentWorkspaces: () => string[]
  /** Worktrees des conversations de la corbeille : gardés avec elles, jamais orphelins (fiche 228). */
  trashed?: () => WorktreeInfo[]
  /** Retour après coup sans conversation affichée où se poser (avis en haut de la fenêtre). */
  appNotice?: (message: Message) => void
}

export function worktreeCycleDeps(
  run: Run,
  conversations: WorktreeHost,
  worktrees: Pick<
    Worktrees,
    | 'remove'
    | 'assertRemovable'
    | 'dependentsOf'
    | 'purgeLeftovers'
    | 'resumePurge'
    | 'leftoverPurges'
    | 'restoreAside'
    | 'setAside'
  >,
  settings: { current: { recentWorkspaces: string[] } },
  /** Évènements vers les fenêtres (liste des orphelins à relire). */
  send?: <C extends 'worktree:orphansChanged'>(channel: C, change: IpcEventContract[C]) => void,
  /** Le profil : sa corbeille tient des worktrees, et dit quand elle change (fiche 228). */
  profile?: { trash: Pick<ConversationTrash, 'worktrees' | 'onChange'> }
): WorktreeCycleDeps {
  const log = (id: string | undefined, line: string) =>
    agentLog.line({ ...(id ? { conversation: id } : {}), agent: 'git' }, line)
  const cycle = new WorktreeCycle(run, { log })
  // Conversation mise à la corbeille, restaurée ou effacée : la liste des orphelins est à relire.
  const trash = profile?.trash
  trash?.onChange(() => send?.('worktree:orphansChanged', null))
  // Revue finale C 2 (G1) : au démarrage, les effacements interrompus des dépôts connus de Bobine
  // (conversations, corbeille, dossiers récents ; jamais un balayage du disque) sont repris.
  const known = knownRepos({
    conversations,
    ...(trash ? { trashed: () => trash.worktrees() } : {}),
    recentWorkspaces: () => settings.current.recentWorkspaces
  })
  void Promise.all(known.map((repo) => worktrees.purgeLeftovers(repo))).then(
    () => send?.('worktree:orphansChanged', null),
    () => {}
  )
  return {
    cycle,
    conversations,
    worktrees,
    recentWorkspaces: () => settings.current.recentWorkspaces,
    ...(trash ? { trashed: () => trash.worktrees() } : {})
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
    const known = [...new Set(roots)]
    const found = await cycle.orphans(known, new Set(holding.map((w) => w.path)))
    // Revue finale C 2 (G1) : les effacements interrompus restent visibles, à reprendre.
    return oneRowPerWorktree(found, await purgesIn(available().worktrees, known))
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
  /** Titres des conversations dont le worktree part de celui-ci (fille de fille, fiche 316). */
  const dependentTitles = (found: CycleTarget): string[] => {
    const { conversations, worktrees } = available()
    const starts = new Set(worktrees.dependentsOf(found.worktree, found.id).map((w) => w.path))
    if (starts.size === 0) return []
    return conversations
      .state()
      .conversations.filter((c) => {
        const path = conversations.worktreeOf(c.id)?.worktree.path
        return !!path && starts.has(path)
      })
      .map((c) => c.title)
  }
  /** Pas de commit ni de nettoyage pendant un tour de la conversation du worktree (fiche 289). */
  const assertOwnIdle = (found: CycleTarget) => {
    const busy = ownTurn(found)
    if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
  }
  /**
   * Relu dans la file du dépôt, juste avant une commande qui supprime ou réécrit (fiche 316) :
   * aucun tour de cette conversation, de qui partage son worktree, ni de qui travaille dedans.
   */
  const idleNow = (id: string) => () => {
    const { conversations } = available()
    const now = conversations.worktreeOf(id)
    if (!now) return
    assertOwnIdle(now)
    assertIdle(conversations.state().conversations, now.worktree.path, id)
  }
  /** Worktrees en cours de nettoyage (revue B v4 N3). */
  const cleaning = new Set<string>()
  /** « Nettoyer » (fiches 110, 301, 316) : le corps du canal, appelé un seul à la fois par worktree. */
  async function cleanupNow(
    conversation: string,
    found: ReturnType<WorktreeHost['worktreeOf']>,
    options: unknown
  ) {
    const { conversations, worktrees } = available()
    // Fiche 301 : tout ce qui refuserait le nettoyage est vérifié avant d'y toucher — un tour
    // dans ce worktree (fiche 316 : de toute conversation qui le partage), des commits, des
    // modifications ou des fichiers ignorés au-delà de ce que l'utilisateur a vu.
    const guard = {
      ...seenOf(options),
      by: conversation,
      idle: idleNow(conversation)
    }
    // Fiche 316 : partagé (« Repartir »), cette conversation le quitte, il reste à l'autre.
    const shared = found?.sharedWith !== undefined
    if (found) {
      assertOwnIdle(found)
      // Revue B v3 D5 : la conversation pourra-t-elle quitter le worktree (une fille qui répond
      // ailleurs refuse l'archivage) ? Vérifié avant toute suppression ; `remove` vérifie le reste.
      conversations.canLeaveWorktree(conversation)
    }
    // Revue A D4 : supprimé d'abord ; la conversation ne quitte son worktree qu'en cas de succès
    // (un refus de git la laisse telle quelle). ADR-0083 : rien sur le distant.
    if (found && !shared) await worktrees.remove(found.worktree, guard)
    conversations.leaveWorktree(conversation)
    if (found && shared) {
      // Revue C M5, v3 D5 : dit dans la conversation qui garde le worktree, et en haut de la
      // fenêtre (la conversation affichée ensuite n'y est pour rien).
      const message: Message = {
        key: 'worktreeCycle.cleanup.sharedDone',
        params: { title: found.title }
      }
      if (found.sharedWithId) {
        conversations.post(found.sharedWithId, { type: 'notice', level: 'info', message })
      }
      const notify = available().appNotice ?? appNotice
      notify(message)
    }
    return { state: conversations.state() }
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
          // Revue C M6 : « Nettoyer » grisé d'avance quand une conversation part de ce worktree.
          const dependents = dependentTitles(found)
          const extra = { ...turn, ...(dependents.length ? { dependents } : {}) }
          return { ...view, ...extra }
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
        (found) => cycle.baseBranch(found),
        ids.map((id) => str(id, 'id'))
      )
      return undefined
    },
    'worktree:cleanup': async (id, options) => {
      const conversation = str(id, 'id')
      const found = available().conversations.worktreeOf(conversation)
      // Revue B v4 N3 : un seul nettoyage à la fois par worktree (double clic) ; le second est refusé.
      const key = found?.worktree.path ?? conversation
      if (cleaning.has(key)) throw new Error(t('worktreeCycle.cleanup.already'))
      cleaning.add(key)
      try {
        return await cleanupNow(conversation, found, options)
      } finally {
        cleaning.delete(key)
      }
    },
    ...folderHandlers(available),
    'worktree:orphans': orphans,
    'worktree:removeOrphan': async (value) => {
      await removeOrphanNow(available(), parseOrphan(value), held)
      return orphans()
    },
    // Revue C de 3 bis (J2) : un worktree verrouillé resté mis de côté.
    'worktree:aside': async (value, action) => {
      await asideNow(available(), parseOrphan(value), action)
      return orphans()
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

/**
 * L'empreinte de ce que l'utilisateur a vu et confirmé (fiche 316, revue B, P1-1) : remesurée au
 * moment de supprimer ; différente, refusé. Tout le reste : absente.
 */
const seenOf = (options: unknown): { seen?: string } => {
  if (typeof options !== 'object' || options === null) return {}
  const { seen } = options as Record<string, unknown>
  return typeof seen === 'string' && /^[0-9a-f]{8,64}$/.test(seen) ? { seen } : {}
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

function parseOrphan(value: unknown): OrphanRef {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { root, path, branch, print, purge } = value as Record<string, unknown>
  return {
    root: str(root, 'root'),
    path: str(path, 'path'),
    branch: typeof branch === 'string' ? branch : '',
    ...(purge === true ? { purge: true as const } : {}),
    // Fiche 316 : l'empreinte de ce que la liste a montré ; différente, la suppression est refusée.
    ...(typeof print === 'string' && /^[0-9a-f]{8,64}$/.test(print) ? { print } : {})
  }
}

/**
 * « Nettoyer » un orphelin (Réglages › Données), ou reprendre un effacement interrompu (revue
 * finale C 2, G1). Les worktrees tenus et les dossiers d'où ils partent sont relus dans la file du
 * dépôt, au moment de supprimer : la liste de l'interface a pu vieillir (restauration).
 */
async function removeOrphanNow(
  deps: WorktreeCycleDeps,
  orphan: OrphanRef,
  held: () => WorktreeInfo[]
): Promise<void> {
  const { cycle, worktrees } = deps
  if (orphan.purge) return resumeAside(deps, orphan)
  await refuseSetAside(worktrees, orphan)
  await cycle.removeOrphan(
    orphan,
    () => ({
      holding: new Set(held().map((w) => w.path)),
      starts: new Set(held().map((w) => w.root))
    }),
    (root, path) => worktrees.setAside(root, path)
  )
  // Les effacements interrompus du même dépôt sont repris au passage, sans les attendre : la
  // liste rendue montre l'effacement en cours (revue C, G5).
  void worktrees.purgeLeftovers(orphan.root).catch(() => [])
}
