/**
 * Worktrees de Bobine sans conversation (fiche 110), sortis de `worktree-cycle.ts` (fiche 301) :
 * fiche 329, en lecture seule — la liste de `git worktree list`, rien n'est supprimé d'ici.
 */
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { OrphanWorktree } from '@shared/worktree-cycle'
import { isDirectory } from '../agent/process-utils'
import { nativeGitPath, samePathIn } from '../git/git-platform'
import { WORKTREES_DIR } from './worktree-folders'
import type { GitAt } from './worktree-loss'

export type { GitAt } from './worktree-loss'

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** `child` est-il strictement dans `parent` (un worktree rangé dans un autre) ? */
function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel) && !rel.includes(`..${sep}`)
}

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
      const fresh = (await orphansIn(repo, listed, known)).filter(
        (orphan) => !found.some((f) => f.path === orphan.path)
      )
      found.push(...fresh)
    }
  }
  return found
}

/** Worktrees rangés dans `<repo>/.worktrees/`, parmi ceux de la liste, sans conversation. */
async function orphansIn(
  repo: string,
  listed: readonly { path: string; branch?: string }[],
  known: ReadonlySet<string>
): Promise<OrphanWorktree[]> {
  return listed
    .filter((entry) => isInside(join(repo, WORKTREES_DIR), entry.path))
    .filter((entry) => !samePathIn(known, entry.path))
    .map((entry) => ({
      root: repo,
      path: entry.path,
      branch: entry.branch ?? '',
      ...(isDirectory(entry.path) ? {} : { missing: true as const })
    }))
}
