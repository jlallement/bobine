/**
 * Le commit que la vue vient de faire (fiches 110, 123, 312) : son hash, retrouvé sur la lignée de
 * `HEAD` même si un crochet ou l'agent a committé derrière, et les fichiers entrés sans être cochés.
 * « Défaire » est parti avec git light (fiche 329, ADR-0085) : l'agent ou un terminal le font.
 */
import { realpathSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { nativeGitPath } from '../git/git-platform'
import { shortHash, type CommitOutcome } from '@shared/worktree-cycle'
import type { RunResult } from '../simulator/run'

type Git = (args: string[]) => Promise<RunResult>

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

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
 * Ce que dit un commit fait par la vue : son hash, et ce qui y est entré sans être coché (revue A).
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
    ...(extra.length > 0 ? { extra } : {})
  }
}
