/**
 * Worktrees de Bobine sans conversation (fiche 110), sortis de `worktree-cycle.ts` (fiche 301) :
 * liste du dépôt, orphelins, et leur suppression à la demande — jamais celle d'un worktree qui en
 * contient un autre encore sur le disque (une fille partie de lui), que `git worktree remove`
 * emporterait avec ses fichiers.
 */
import { join } from 'node:path'
import { t } from 'i18next'
import type { OrphanRef, OrphanWorktree } from '@shared/worktree-cycle'
import { isDirectory } from '../agent/process-utils'
import { nativeGitPath, samePathIn } from '../git/git-platform'
import { gitError } from './git-errors'
import { isInside } from './git-text'
import { WORKTREES_DIR } from './worktree-folders'
import { countDirty, countLost, ignoredEntries, type GitAt } from './worktree-loss'

export type { GitAt } from './worktree-loss'

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** `git worktree list` du dépôt : dossier et branche de chacun. */
export async function listWorktrees(
  git: GitAt,
  root: string
): Promise<{ path: string; branch?: string }[]> {
  const result = await git(root, ['worktree', 'list', '--porcelain'])
  if (result.code !== 0) return []
  const entries: { path: string; branch?: string }[] = []
  for (const line of text(result.stdout).split('\n')) {
    if (line.startsWith('worktree ')) {
      entries.push({ path: nativeGitPath(line.slice('worktree '.length)) })
    } else if (line.startsWith('branch ')) {
      const current = entries.at(-1)
      if (current) current.branch = line.slice('branch '.length).replace(/^refs\/heads\//, '')
    }
  }
  return entries
}

/**
 * Worktrees de Bobine (`<dépôt>/.worktrees/`) sans conversation, dans ces dépôts. `known` :
 * dossiers des worktrees que des conversations tiennent encore.
 */
export async function findOrphans(
  git: GitAt,
  roots: readonly string[],
  known: ReadonlySet<string>
): Promise<OrphanWorktree[]> {
  const found: OrphanWorktree[] = []
  const seen = new Set<string>()
  for (const root of roots) {
    const top = await git(root, ['rev-parse', '--show-toplevel'])
    if (top.code !== 0) continue
    const listed = await listWorktrees(git, root)
    // Fiche 316 : rangés sous le dépôt principal (le premier de la liste) ; ceux d'avant, aussi dans
    // le worktree d'où ils partaient.
    const repos = [nativeGitPath(text(top.stdout)), ...listed.slice(0, 1).map((w) => w.path)]
    for (const repo of repos) {
      if (seen.has(repo)) continue
      seen.add(repo)
      // Un worktree imbriqué d'avant est aussi sous le dépôt principal : une seule fois.
      const fresh = (await orphansIn(git, repo, listed, known)).filter(
        (orphan) => !found.some((f) => f.path === orphan.path)
      )
      found.push(...fresh)
    }
  }
  return found
}

/** Worktrees rangés dans `<repo>/.worktrees/`, parmi ceux de la liste, sans conversation. */
async function orphansIn(
  git: GitAt,
  repo: string,
  listed: readonly { path: string; branch?: string }[],
  known: ReadonlySet<string>
): Promise<OrphanWorktree[]> {
  const found: OrphanWorktree[] = []
  for (const entry of listed) {
    if (!isInside(join(repo, WORKTREES_DIR), entry.path)) continue
    if (samePathIn(known, entry.path)) continue
    const branch = entry.branch ?? ''
    // Le même compte que partout (fiche 316) : la tête du worktree comprise (HEAD détachée,
    // audit 1.3.0 n° 2) ; illisible, l'orphelin n'est pas proposé (jamais « 0 » par défaut).
    const target = { root: repo, path: entry.path, branch }
    const counts = await Promise.all([
      countDirty(git, entry.path),
      countLost(git, target),
      ignoredEntries(git, target)
    ]).catch(() => undefined)
    if (!counts) continue
    const [dirty, ahead, ignored] = counts
    found.push({ root: repo, path: entry.path, branch, dirty, ahead, ignored: ignored.length })
  }
  return found
}

/**
 * Supprime un worktree orphelin et sa branche, quoi qu'il contienne (l'utilisateur l'a demandé).
 * `held` : les worktrees que des conversations tiennent au moment même (corbeille comprise),
 * relus par l'appelant ; l'un d'eux est refusé, même désigné par une liste périmée. Fiche 301 :
 * refusé aussi s'il contient un autre worktree encore sur le disque.
 */
export async function removeOrphan(
  git: GitAt,
  orphan: OrphanRef,
  held: ReadonlySet<string>,
  starts: ReadonlySet<string> = new Set()
): Promise<void> {
  if (!isInside(join(orphan.root, WORKTREES_DIR), orphan.path)) {
    throw new Error(t('worktrees.outside', { root: WORKTREES_DIR, path: orphan.path }))
  }
  if (samePathIn(held, orphan.path))
    throw new Error(t('worktrees.orphanHeld', { path: orphan.path }))
  // Fiche 316 : d'où part le worktree d'une conversation tenue (fille de fille) — pas un orphelin.
  if (samePathIn(starts, orphan.path)) {
    throw new Error(t('worktrees.baseOfOthers', { count: 1, branch: orphan.branch }))
  }
  // Recompté au moment de supprimer : jamais plus que ce que la liste a montré (fiche 316).
  const target = { root: orphan.root, path: orphan.path, branch: orphan.branch }
  const lost = await countLost(git, target)
  if (lost > (orphan.ahead ?? 0)) {
    throw new Error(
      orphan.branch
        ? t('worktrees.lostCommits', { count: lost, branch: orphan.branch })
        : t('worktrees.lostCommitsHere', { count: lost })
    )
  }
  if (isDirectory(orphan.path)) {
    const dirty = await countDirty(git, orphan.path)
    if (dirty > (orphan.dirty ?? 0)) throw new Error(t('worktrees.dirtyUnseen', { count: dirty }))
    const ignored = await ignoredEntries(git, target)
    if (ignored.length > (orphan.ignored ?? 0)) {
      throw new Error(
        t('worktrees.ignoredUnseen', {
          count: ignored.length,
          files: ignored.slice(0, 3).join(', ')
        })
      )
    }
  }
  const nested = (await listWorktrees(git, orphan.root)).filter(
    (w) => isInside(orphan.path, w.path) && isDirectory(w.path)
  )
  if (nested.length > 0) throw new Error(t('worktrees.nested', { count: nested.length }))
  const removed = await git(orphan.root, ['worktree', 'remove', '--force', orphan.path])
  if (removed.code !== 0) {
    const pruned = await git(orphan.root, ['worktree', 'prune'])
    if (pruned.code !== 0) {
      throw new Error(gitError(pruned.stderr) || t('worktrees.gitFailed', { command: 'worktree' }))
    }
  }
  if (orphan.branch) await git(orphan.root, ['branch', '-D', orphan.branch])
}
