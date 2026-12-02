/**
 * « Défaire » le dernier commit en gardant ses modifications (fiches 110, 123, 312). Rien de perdu
 * sans annonce (revue A) :
 * - jamais un commit de fusion (ses autres parents deviendraient inatteignables) ni le premier
 *   commit (rien à quoi revenir) : refus, avec une phrase claire ;
 * - jamais un commit déjà dans `keep` (la base d'un worktree) **ni** dans la branche suivie (les
 *   deux, fiche 316), ni publié sur n'importe quelle branche distante connue (`for-each-ref
 *   --contains` : poussé par l'agent ou un terminal, même sans `-u`) ;
 * - l'écriture compare et échange d'un seul coup (`update-ref HEAD <parent> <hash>`) : si un autre
 *   commit (l'agent) est arrivé entre la vérification et l'écriture, git refuse, rien ne bouge.
 * Comme `reset --soft` : l'index et le dossier ne changent pas.
 */
import { realpathSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { t } from 'i18next'
import { nativeGitPath } from '../git/git-platform'
import { shortHash, type CommitOutcome } from '@shared/worktree-cycle'
import type { RunResult } from '../simulator/run'

type Git = (args: string[]) => Promise<RunResult>

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** Référence dont un commit ne se défait plus, et ce qu'on dit alors. */
export interface UndoGuard {
  ref: string
  error: string
}

export async function undoLastCommit(
  git: Git,
  hash: string,
  keep: UndoGuard | undefined
): Promise<void> {
  const parents = text((await git(['rev-list', '--parents', '-n', '1', hash])).stdout)
    .split(/\s+/)
    .filter(Boolean)
  if (parents[0] !== hash) throw new Error(t('worktreeCycle.error.notLast'))
  if (parents.length === 1) throw new Error(t('worktreeCycle.error.rootCommit'))
  if (parents.length > 2) throw new Error(t('worktreeCycle.error.mergeCommit'))
  const parent = parents[1] ?? ''
  const head = await git(['rev-parse', 'HEAD'])
  if (head.code !== 0 || text(head.stdout) !== hash) {
    throw new Error(t('worktreeCycle.error.notLast'))
  }
  // Fiche 316 : la base **et** la branche suivie, jamais l'une à la place de l'autre.
  for (const guard of [keep, await upstream(git)]) {
    if (guard && (await git(['merge-base', '--is-ancestor', hash, guard.ref])).code === 0) {
      throw new Error(guard.error)
    }
  }
  const published = await git([
    'for-each-ref',
    '--contains',
    hash,
    '--format=%(refname)',
    'refs/remotes'
  ])
  if (published.code !== 0 || text(published.stdout)) {
    throw new Error(t('worktreeCycle.error.pushed'))
  }
  const moved = await git(['update-ref', '-m', 'bobine: undo', 'HEAD', parent, hash])
  if (moved.code !== 0) throw new Error(t('worktreeCycle.error.notLast'))
}

/** Branche suivie de la branche courante (`@{u}`), si elle en a une. */
async function upstream(git: Git): Promise<UndoGuard | undefined> {
  const found = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
  const ref = text(found.stdout)
  return found.code === 0 && ref ? { ref, error: t('worktreeCycle.error.pushed') } : undefined
}

/**
 * Chemin réel d'un fichier coché : son dossier réel, puis son nom. Le fichier lui-même n'est jamais
 * résolu : un lien symbolique coché est committé comme lien, pas comme sa cible (seconde revue A,
 * 3c). Vaut aussi pour un fichier supprimé.
 */
function realFile(path: string): string {
  try {
    return join(realpathSync.native(dirname(path)), basename(path))
  } catch {
    return path
  }
}

function realDir(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

/**
 * Fichiers entrés dans le commit sans avoir été cochés (revue A) : un crochet `pre-commit` qui
 * ajoute des fichiers (`git add -u`). Chemins depuis la racine du dépôt ; vide si rien de plus.
 */
export async function extraFiles(
  git: Git,
  chosen: readonly string[],
  hash: string
): Promise<string[]> {
  const top = await git(['rev-parse', '--show-toplevel'])
  const files = await git([
    'diff-tree',
    '--root',
    '--no-commit-id',
    '--name-only',
    '-r',
    '-z',
    hash
  ])
  if (top.code !== 0 || files.code !== 0) return []
  const root = realDir(nativeGitPath(text(top.stdout)))
  const picked = new Set(chosen.map((p) => relative(root, realFile(p)).split(sep).join('/')))
  return files.stdout
    .toString('utf8')
    .split('\0')
    .filter((f) => f && !picked.has(f))
}

/** `HEAD`, ou `undefined` dans un dépôt sans commit. */
export async function headOf(git: Git): Promise<string | undefined> {
  const read = await git(['rev-parse', '--verify', '--quiet', 'HEAD'])
  return read.code === 0 ? read.stdout.toString('utf8').trim() || undefined : undefined
}

/**
 * Le commit que `git commit` vient de faire (contre-revue v3, 4) : sur la lignée de `HEAD`, celui
 * dont le premier parent est la tête d'avant (sans parent dans un dépôt vide). Un crochet
 * `post-commit` ou un agent a pu committer derrière : `HEAD` n'est alors plus lui. `undefined`
 * s'il n'y est pas (la tête a bougé entre la lecture et le commit).
 */
export async function commitMadeAfter(
  git: Git,
  before: string | undefined
): Promise<string | undefined> {
  const lineage = await git(['rev-list', '--first-parent', '--parents', '--max-count=50', 'HEAD'])
  if (lineage.code !== 0) return undefined
  for (const line of lineage.stdout.toString('utf8').split('\n')) {
    const [commit, parent] = line.trim().split(' ')
    if (commit && parent === before) return commit
  }
  return undefined
}

/**
 * Ce que dit un commit fait par la vue : son hash, ce qui y est entré sans être coché (revue A), et
 * s'il peut être défait. Un autre commit venu derrière (crochet post-commit, agent) : « Défaire »
 * viserait le sien (contre-revue v3, 4).
 */
export async function madeCommit(
  git: Git,
  before: string | undefined,
  paths: string[],
  head: string
): Promise<CommitOutcome> {
  const made = await commitMadeAfter(git, before)
  const hash = made ?? head
  const extra = await extraFiles(git, paths, hash)
  return {
    hash,
    short: shortHash(hash),
    ...(extra.length > 0 ? { extra } : {}),
    // Commit introuvable (la tête a bougé avant lui) ou venu derrière : pas de « Défaire »
    // (contre-revue v4).
    ...(made !== head ? { undoable: false as const } : {})
  }
}
