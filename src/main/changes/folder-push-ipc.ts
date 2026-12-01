/**
 * Canaux de « Pousser » et « Publier la branche » (fiche 312, ADR-0081), et le refus d'un commit
 * pendant un tour (E1), pour les conversations ordinaires ; branchés par `worktreeHandlers`.
 * Les arguments viennent du renderer : vérifiés ici.
 */
import { realpathSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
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
 * Chemin réel, tel quel s'il n'existe pas ; en minuscules seulement sur un volume qui ignore la
 * casse (`realpath` y garde la casse demandée). Sur un volume sensible à la casse, `Repo` et `repo`
 * restent deux dossiers (seconde revue A, 3d).
 */
function realPath(path: string): string {
  // Dossier absent : son plus proche parent existant, résolu, puis le reste tel quel.
  let base = path
  let rest = ''
  for (;;) {
    try {
      const real = realpathSync.native(base)
      const full = rest ? join(real, rest) : real
      return ignoresCase(real) ? full.toLowerCase() : full
    } catch {
      const parent = dirname(base)
      if (parent === base) return path
      rest = rest ? join(basename(base), rest) : basename(base)
      base = parent
    }
  }
}

/**
 * Le volume de ce chemin ignore-t-il la casse ? Oui si le même chemin, casse inversée, désigne le
 * même fichier (même volume, même inode). Chemin absent ou sans lettre : non.
 */
export function ignoresCase(path: string, stat: typeof statSync = statSync): boolean {
  const other = [...path]
    .map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))
    .join('')
  if (other === path) return false
  try {
    const a = stat(path)
    const b = stat(other)
    return a.dev === b.dev && a.ino === b.ino
  } catch {
    return false
  }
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
