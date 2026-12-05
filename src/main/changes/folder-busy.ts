/**
 * Un tour en cours dans un dossier (fiche 312, E1 ; ADR-0081, D6) : pas de commit pendant qu'un agent
 * y travaille. Sorti de `folder-push-ipc.ts` (fiche 329, git light).
 */
import { realpathSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { t } from 'i18next'
import type { ConversationSummary } from '@shared/agent'
import type { AttentionState } from '@shared/attention'
import { inTurn, turnInFolder } from './folder-turn'

export type Listed = Pick<
  ConversationSummary,
  'id' | 'title' | 'workspace' | 'status' | 'turnStopped' | 'branch' | 'archived' | 'modelRefused'
>

/**
 * Conversation dont le tour écrit dans ce dossier (E1) : la conversation elle-même (son agent
 * travaille ou attend un accord), ou une autre dont le dossier est dedans. Un agent qui démarre
 * n'écrit rien.
 */
export function busyIn<C extends Listed>(
  conversations: readonly C[],
  folder: string,
  ownId?: string,
  attention: AttentionState = {}
): C | undefined {
  const own = ownId ? conversations.find((c) => c.id === ownId) : undefined
  if (own && own.status !== 'starting' && inTurn(own, attention)) return own
  // Chemins réels des deux côtés (revue B, 12 ; revue A, F1) : un dossier ouvert par un lien, ou
  // avec une autre casse sur un volume qui l'ignore, compte aussi. Seules les conversations au
  // travail sont résolues : rarement plus d'une ou deux (seconde revue B, R3).
  const working = conversations.filter(
    (c) => !c.archived && !!c.workspace && c.status !== 'starting' && inTurn(c, attention)
  )
  if (working.length === 0) return undefined
  const real = working.map((c) => ({ ...c, workspace: realPath(c.workspace) }))
  const found = turnInFolder(real, realPath(folder), attention)
  return found && working.find((c) => c.id === found.id)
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
export function assertIdle(
  conversations: readonly Listed[],
  folder: string,
  ownId?: string,
  attention: AttentionState = {}
) {
  const busy = busyIn(conversations, folder, ownId, attention)
  if (busy) throw new Error(t('worktreeCycle.error.turnRunning', { title: busy.title }))
}
