/**
 * Worktrees de Bobine sans conversation (fiche 110), sortis de `worktree-cycle.ts` (fiche 301) :
 * liste du dépôt, orphelins, et leur suppression à la demande — jamais celle d'un worktree qui en
 * contient un autre encore sur le disque (une fille partie de lui), que `git worktree remove`
 * emporterait avec ses fichiers.
 */
import { join } from 'node:path'
import { t } from 'i18next'
import type { OrphanRef, OrphanWorktree } from '@shared/worktree-cycle'
import type { RunResult } from '../simulator/run'
import { isDirectory } from '../agent/process-utils'
import { nativeGitPath, samePathIn } from '../git/git-platform'
import { gitError } from './git-errors'
import { isInside } from './git-text'
import { lostRevisions, WORKTREES_DIR } from './worktrees'

/** Git lancé dans un dossier, journalisé par l'appelant. */
export type GitAt = (cwd: string, args: string[]) => Promise<RunResult>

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
    const porcelain = await git(entry.path, ['status', '--porcelain', '-uall'])
    const lost = branch
      ? await git(repo, ['rev-list', '--count', ...lostRevisions(branch)])
      : undefined
    found.push({
      root: repo,
      path: entry.path,
      branch,
      dirty: porcelain.code === 0 ? text(porcelain.stdout).split('\n').filter(Boolean).length : 0,
      // Compte illisible : affiché comme 0, comme avant (la liste reste lisible).
      ahead: lost?.code === 0 ? Number(text(lost.stdout)) || 0 : 0
    })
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
  held: ReadonlySet<string>
): Promise<void> {
  if (!isInside(join(orphan.root, WORKTREES_DIR), orphan.path)) {
    throw new Error(t('worktrees.outside', { root: WORKTREES_DIR, path: orphan.path }))
  }
  if (samePathIn(held, orphan.path))
    throw new Error(t('worktrees.orphanHeld', { path: orphan.path }))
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
