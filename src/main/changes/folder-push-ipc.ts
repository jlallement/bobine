/**
 * Canaux de « Pousser » et « Publier la branche » (fiche 312, ADR-0081), et le refus d'un commit
 * pendant un tour (E1), pour les conversations ordinaires ; branchés par `worktreeHandlers`.
 * Les arguments viennent du renderer : vérifiés ici.
 */
import { realpathSync } from 'node:fs'
import { t } from 'i18next'
import type { IpcHandlers } from '@shared/ipc'
import type { PushState } from '@shared/git-push'
import type { ConversationSummary } from '@shared/agent'
import { inTurn, turnInFolder } from './folder-turn'
import type { FolderPush } from './folder-push'

export type FolderPushChannel = 'changes:pushState' | 'changes:push' | 'changes:publish'

type Listed = Pick<
  ConversationSummary,
  'id' | 'title' | 'workspace' | 'status' | 'turnStopped' | 'branch' | 'archived'
>

export interface FolderPushDeps {
  push: Pick<FolderPush, 'state' | 'push' | 'publish' | 'top'>
  /** Dossier d'une conversation ordinaire ; `undefined` pour une conversation en worktree. */
  folderOf: (id: string) => string | undefined
  conversations: () => readonly Listed[]
}

/**
 * Conversation dont le tour écrit dans ce dossier (E1) : la conversation elle-même (son agent
 * travaille ou attend un accord), ou une autre dont le dossier est dedans. Un agent qui démarre
 * n'écrit rien.
 */
export function busyIn(
  conversations: readonly Listed[],
  folder: string,
  ownId?: string
): Listed | undefined {
  const own = ownId ? conversations.find((c) => c.id === ownId) : undefined
  if (own && own.status !== 'starting' && inTurn(own)) return own
  // Chemins réels des deux côtés (revue B, 12 ; revue A, F1) : un dossier ouvert par un lien, ou
  // avec une autre casse sous macOS, compte aussi.
  const real = conversations.map((c) =>
    c.workspace ? { ...c, workspace: realPath(c.workspace) } : c
  )
  return turnInFolder(real, realPath(folder))
}

/**
 * Chemin réel, tel quel s'il n'existe pas ; en minuscules sous macOS, dont le système de fichiers
 * ignore la casse par défaut (`realpath` y garde la casse demandée).
 */
function realPath(path: string): string {
  let real = path
  try {
    real = realpathSync.native(path)
  } catch {
    // Dossier absent : le chemin tel quel.
  }
  return process.platform === 'darwin' ? real.toLowerCase() : real
}

/** Refuse tant qu'un tour écrit dans ce dossier : « Committer », « Pousser », « Publier » (E1). */
export function assertIdle(conversations: readonly Listed[], folder: string, ownId?: string) {
  const busy = busyIn(conversations, folder, ownId)
  if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
}

const str = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !value) throw new Error(`Paramètre invalide : ${name}`)
  return value
}

function parsePublish(value: unknown): { remote: string; branch: string; confirmed: boolean } {
  if (typeof value !== 'object' || value === null) throw new Error('Requête invalide')
  const { remote, branch, confirmed } = value as Record<string, unknown>
  return {
    remote: str(remote, 'remote'),
    branch: str(branch, 'branch'),
    confirmed: confirmed === true
  }
}

export function folderPushHandlers(
  deps: () => FolderPushDeps
): Pick<IpcHandlers, FolderPushChannel> {
  /** Dossier d'une conversation ordinaire, et la racine de son dépôt (là où un tour compte). */
  const place = async (id: unknown) => {
    const conversation = str(id, 'id')
    const folder = deps().folderOf(conversation)
    if (!folder) throw new Error(t('changes.push.error.worktree'))
    const top = (await deps().push.top(folder)) ?? folder
    return { conversation, folder, top }
  }
  return {
    'changes:pushState': async (id): Promise<PushState | null> => {
      const conversation = str(id, 'id')
      const folder = deps().folderOf(conversation)
      // Worktree : la barre du cycle pousse pour la PR ; « Pousser » reste aux conversations
      // ordinaires (Q8).
      if (!folder) return null
      const state = await deps().push.state(folder)
      if (!state) return null
      const top = (await deps().push.top(folder)) ?? folder
      const busy = busyIn(deps().conversations(), top, conversation)
      return busy ? { ...state, turn: busy.title } : state
    },
    'changes:push': async (id) => {
      const { conversation, folder, top } = await place(id)
      const idle = () => assertIdle(deps().conversations(), top, conversation)
      idle()
      // Revérifié dans la file, au moment même (revue B, 12).
      return deps().push.push(folder, conversation, idle)
    },
    'changes:publish': async (id, request) => {
      const { conversation, folder, top } = await place(id)
      const publish = parsePublish(request)
      const idle = () => assertIdle(deps().conversations(), top, conversation)
      idle()
      return deps().push.publish(folder, publish, conversation, idle)
    }
  }
}
