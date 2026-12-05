/**
 * Worktrees de Bobine sans conversation (fiche 110), sortis de `worktree-cycle.ts` (fiche 301) :
 * liste du dépôt, orphelins, et leur suppression à la demande — jamais celle d'un worktree qui en
 * contient un autre encore sur le disque (une fille partie de lui), que `git worktree remove`
 * emporterait avec ses fichiers.
 */
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { t } from 'i18next'
import type { OrphanRef, OrphanWorktree } from '@shared/worktree-cycle'
import { isDirectory } from '../agent/process-utils'
import { nativeGitPath, samePathIn } from '../git/git-platform'
import { gitError } from './git-errors'
import { WORKTREES_DIR } from './worktree-folders'
import { dirtyOf, lossMessage, measureLoss, nothingToLose, type GitAt } from './worktree-loss'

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
    // Revue A D5 : la branche que Bobine a créée pour ce dossier (celle que « Nettoyer » supprime),
    // pas forcément celle qui y est extraite.
    const branch = await ownBranch(git, repo, entry.path)
    // Le même compte que partout (fiche 316), avec son empreinte ; dossier disparu : rien sur le
    // disque, seuls ses commits comptent (revue B, P3-3). Illisible : proposé quand même, dit,
    // jamais « 0 », et sa suppression refusée (`unreadable`).
    const target = { root: repo, path: entry.path, branch }
    const loss = await measureLoss(git, target).catch(() => undefined)
    if (!loss) {
      found.push({
        root: repo,
        path: entry.path,
        branch,
        dirty: 0,
        ahead: 0,
        ignored: 0,
        print: '',
        unreadable: true
      })
      continue
    }
    found.push({
      root: repo,
      path: entry.path,
      branch,
      dirty: dirtyOf(loss.changes),
      ahead: loss.commits.length,
      ignored: loss.ignored.length,
      ...(loss.ignored.length ? { ignoredNames: loss.ignored } : {}),
      print: loss.print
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
  held: ReadonlySet<string>,
  starts: ReadonlySet<string> = new Set(),
  /**
   * Revue C (G5) : met le dossier vérifié de côté et fait oublier son enregistrement (`Worktrees.
   * setAside`), l'effacement se faisant après la file ; `false` : rien n'a bougé.
   */
  setAside?: (root: string, path: string) => Promise<boolean>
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
  // Remesuré au moment de supprimer : exactement ce que la liste a montré (empreinte, fiche 316).
  const target = {
    root: orphan.root,
    path: orphan.path,
    branch: await ownBranch(git, orphan.root, orphan.path)
  }
  // Un worktree encore là rangé dedans (fille de fille d'avant la fiche 316) : jamais emporté.
  const nested = (await listWorktrees(git, orphan.root)).filter(
    (w) => isInside(orphan.path, w.path) && isDirectory(w.path)
  )
  if (nested.length > 0) throw new Error(t('worktrees.nested', { count: nested.length }))
  const loss = await measureLoss(git, target)
  if (!nothingToLose(loss) && loss.print !== orphan.print) {
    throw new Error(await lossMessage(git, target, loss, orphan.print !== undefined))
  }
  // Jamais `worktree prune` (revue finale A 2, G1) : il oublierait aussi tout autre worktree absent
  // à ce moment. `remove --force` vaut aussi pour un dossier déjà parti ; un refus est dit.
  // Un gros dossier (`node_modules`) ne retient pas la file : mis de côté, effacé ensuite.
  if (await setAside?.(orphan.root, orphan.path)) {
    const own = await ownBranch(git, orphan.root, orphan.path)
    if (own) await git(orphan.root, ['branch', '-D', own])
    return
  }
  const removed = await git(orphan.root, ['worktree', 'remove', '--force', orphan.path])
  if (removed.code !== 0) {
    throw new Error(gitError(removed.stderr) || t('worktrees.gitFailed', { command: 'worktree' }))
  }
  // Revue A D5 : seulement la branche que Bobine a créée pour ce dossier, jamais celle qui y est
  // extraite si c'en est une autre (celle de l'utilisateur, que l'agent a prise).
  const own = await ownBranch(git, orphan.root, orphan.path)
  if (own) await git(orphan.root, ['branch', '-D', own])
}

/**
 * La branche créée par Bobine pour un worktree, retrouvée par le nom de son dossier
 * (`.worktrees/<nom>` → `bobine/<nom>`, ou `bob/<nom>` d'avant la fiche 096), si elle existe ;
 * sinon aucune (rien n'est supprimé).
 */
async function ownBranch(git: GitAt, repo: string, path: string): Promise<string> {
  const name = path.split(/[/\\]/).filter(Boolean).at(-1) ?? ''
  if (!/^[A-Za-z0-9._-]+$/.test(name)) return ''
  for (const branch of [`bobine/${name}`, `bob/${name}`]) {
    const found = await git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
    if (found.code === 0) return branch
  }
  return ''
}
