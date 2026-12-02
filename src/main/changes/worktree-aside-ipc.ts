/**
 * Worktrees mis de côté vus de Réglages › Données (fiche 316, revue finale C 2, G1 ; revues de
 * l'incrément 3), sortis de `worktree-ipc.ts` : effacements interrompus à reprendre, et (revue C
 * de 3 bis, J2) worktree verrouillé resté mis de côté, à remettre à sa place ou à ouvrir. Chaque
 * action ne vise qu'un dépôt connu de Bobine (H2) et qu'un dossier mis de côté de ce dépôt.
 */
import { resolve } from 'node:path'
import { t } from 'i18next'
import type { CommitCheck } from '@shared/commit-check'
import type { MainDirty, OrphanRef, OrphanWorktree } from '@shared/worktree-cycle'
import type { WorktreeCycle } from './worktree-cycle'
import type { WorktreeInfo, Worktrees } from './worktrees'
import type { WorktreeHost } from './worktree-ipc'
import { leftovers } from './worktree-purge'
import { samePath } from '../git/git-platform'

/** Même dossier (Windows : sans casse ni `/` contre `\`, CI Windows de la 1.4). */
const same = (a: string, b: string) => samePath(resolve(a), resolve(b))

interface AsideDeps {
  conversations: Pick<WorktreeHost, 'worktreePaths' | 'state'>
  trashed?: () => WorktreeInfo[]
  recentWorkspaces: () => string[]
  worktrees: Pick<Worktrees, 'resumePurge' | 'restoreAside'>
  reveal?: (path: string) => void
}

/**
 * Les dépôts que Bobine connaît (revue C de l'incrément 3, H2) : worktrees tenus (dépôt de départ
 * et dépôt principal), corbeille, dossiers récents, dossiers des conversations (les mêmes que la
 * recherche des orphelins). La reprise d'un effacement ne vise qu'eux, au
 * démarrage comme depuis Réglages › Données ; jamais un dossier venu d'ailleurs.
 */
export function knownRepos(deps: {
  conversations: Pick<WorktreeHost, 'worktreePaths' | 'state'>
  trashed?: () => WorktreeInfo[]
  recentWorkspaces: () => string[]
}): string[] {
  return [
    ...new Set([
      ...deps.conversations.worktreePaths().flatMap((w) => [w.root, w.home ?? w.root]),
      ...(deps.trashed?.() ?? []).flatMap((w) => [w.root, w.home ?? w.root]),
      ...deps.recentWorkspaces(),
      // Les dossiers des conversations, comme la recherche des orphelins.
      ...deps.conversations.state().conversations.map((c) => c.workspace)
    ])
  ].filter(Boolean)
}

/** Les effacements interrompus des dépôts connus, montrés comme des orphelins à reprendre. */
export async function purgesIn(
  worktrees: Pick<Worktrees, 'leftoverPurges'>,
  repos: readonly string[]
): Promise<OrphanWorktree[]> {
  const found = await Promise.all(
    repos.map(async (root) => ({ root, left: await worktrees.leftoverPurges(root) }))
  )
  return found.flatMap(({ root, left }) =>
    left.map(({ path, block, home, homeTaken, erasing }) => ({
      root,
      path,
      branch: '',
      dirty: 0,
      ahead: 0,
      ignored: 0,
      print: '',
      purge: true as const,
      ...(block ? { purgeBlocked: block } : {}),
      ...(home ? { purgeHome: home } : {}),
      ...(homeTaken ? { purgeHomeTaken: true as const } : {}),
      ...(erasing ? { purgeErasing: true as const } : {})
    }))
  )
}

/** H2 : un dépôt connu de Bobine, sinon refusé avec `error`. */
function assertKnown(
  deps: AsideDeps,
  orphan: OrphanRef,
  error: 'settings.data.orphans.purgeFailed' | 'settings.data.orphans.restoreFailed'
): void {
  if (!knownRepos(deps).some((repo) => same(repo, orphan.root))) {
    throw new Error(t(error))
  }
}

/** « Reprendre » un effacement interrompu (revue finale C 2, G1). */
export async function resumeAside(deps: AsideDeps, orphan: OrphanRef): Promise<void> {
  assertKnown(deps, orphan, 'settings.data.orphans.purgeFailed')
  if (!(await deps.worktrees.resumePurge(orphan.root, orphan.path))) {
    throw new Error(t('settings.data.orphans.purgeFailed'))
  }
}

/** J2 : « Remettre à sa place » ; refusé, la raison est dite, rien n'est effacé. */
export async function restoreAsideNow(deps: AsideDeps, orphan: OrphanRef): Promise<void> {
  assertKnown(deps, orphan, 'settings.data.orphans.restoreFailed')
  const done = await deps.worktrees.restoreAside(orphan.root, orphan.path)
  if (done === 'taken') throw new Error(t('settings.data.orphans.restoreTaken'))
  if (done !== 'restored') throw new Error(t('settings.data.orphans.restoreFailed'))
}

/** J2 : « Ouvrir le dossier » mis de côté ; seulement un dossier mis de côté d'un dépôt connu. */
export async function revealAsideNow(deps: AsideDeps, orphan: OrphanRef): Promise<undefined> {
  assertKnown(deps, orphan, 'settings.data.orphans.restoreFailed')
  const found = await leftovers(orphan.root)
  if (!found.some((path) => same(path, orphan.path))) {
    throw new Error(t('settings.data.orphans.restoreFailed'))
  }
  // Electron chargé à part : les essais de ce module ne l'importent pas (ils donnent `reveal`).
  const reveal = deps.reveal ?? (await import('../file-openers')).fileOpeners().reveal
  reveal(orphan.path)
  return undefined
}

/**
 * Revue C de 9017cfab (K2) : « Nettoyer » un enregistrement de git dont le dossier est mis de côté
 * (`purgeHome`) est refusé : « Reprendre » effacerait ensuite ce que « Remettre à sa place » garde.
 */
export async function refuseSetAside(
  worktrees: Pick<Worktrees, 'leftoverPurges'>,
  orphan: OrphanRef
): Promise<void> {
  const left = await worktrees.leftoverPurges(orphan.root)
  if (left.some((aside) => aside.home && same(aside.home, orphan.path))) {
    throw new Error(t('settings.data.orphans.setAside'))
  }
}

/**
 * K2 : une seule ligne par worktree. L'enregistrement de git dont le dossier est mis de côté
 * (`purgeHome`) ne propose pas « Nettoyer » ; seule la ligne mise de côté reste.
 */
export function oneRowPerWorktree(
  found: OrphanWorktree[],
  asides: OrphanWorktree[]
): OrphanWorktree[] {
  const homes = asides.flatMap((a) => (a.purgeHome ? [a.purgeHome] : []))
  return [...found.filter((o) => !homes.some((home) => same(home, o.path))), ...asides]
}

/** « Remettre à sa place » ou « Ouvrir le dossier » (canal `worktree:aside`). */
export async function asideNow(deps: AsideDeps, orphan: OrphanRef, action: unknown): Promise<void> {
  if (action === 'restore') return restoreAsideNow(deps, orphan)
  if (action === 'reveal') {
    await revealAsideNow(deps, orphan)
    return
  }
  throw new Error('Requête invalide')
}

/** G3 : ce qui refuse encore la fusion dans le dossier principal, relu ; `null` : rien. */
export async function mainDirtyNow(
  deps: {
    conversations: Pick<WorktreeHost, 'worktreeOf'>
    cycle: Pick<WorktreeCycle, 'mainDirty'>
  },
  id: string
): Promise<MainDirty | null> {
  const found = deps.conversations.worktreeOf(id)
  return found ? ((await deps.cycle.mainDirty(found)) ?? null) : null
}

/**
 * Règle de la fiche 312 pour « Committer d'abord » : non fusionnés du dépôt et marqueurs des cochés,
 * dans le dossier principal `root`, seulement un dépôt connu de Bobine (H2).
 */
export async function commitCheckMain(
  deps: Omit<AsideDeps, 'worktrees'> & {
    checkCommit?: (root: string, paths: readonly string[]) => Promise<CommitCheck>
  },
  _id: string,
  root: string,
  paths: unknown
): Promise<CommitCheck> {
  if (!knownRepos(deps).some((repo) => same(repo, root))) {
    throw new Error('Requête invalide')
  }
  const list = Array.isArray(paths) ? paths.filter((p): p is string => typeof p === 'string') : []
  return deps.checkCommit ? deps.checkCommit(root, list) : { unmerged: [], markers: [] }
}
