/**
 * « Défaire » le dernier commit en gardant ses modifications (fiches 110, 123, 312). Rien de perdu
 * sans annonce (revue A) :
 * - jamais un commit de fusion (ses autres parents deviendraient inatteignables) ni le premier
 *   commit (rien à quoi revenir) : refus, avec une phrase claire ;
 * - jamais un commit déjà dans `keep` (la base d'un worktree, ou la branche suivie), ni publié sur
 *   n'importe quelle branche distante connue (`for-each-ref --contains`) ;
 * - l'écriture compare et échange d'un seul coup (`update-ref HEAD <parent> <hash>`) : si un autre
 *   commit (l'agent) est arrivé entre la vérification et l'écriture, git refuse, rien ne bouge.
 * Comme `reset --soft` : l'index et le dossier ne changent pas.
 */
import { realpathSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { t } from 'i18next'
import { nativeGitPath } from '../git/git-platform'
import type { RunResult } from '../simulator/run'

type Git = (args: string[]) => Promise<RunResult>

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

export async function undoLastCommit(
  git: Git,
  hash: string,
  keep: { ref: string; error: string } | undefined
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
  if (keep && (await git(['merge-base', '--is-ancestor', hash, keep.ref])).code === 0) {
    throw new Error(keep.error)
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

/**
 * Chemin réel d'un fichier coché : son dossier réel, puis son nom. Le fichier lui-même n'est jamais
 * résolu : un lien symbolique coché est committé comme lien, pas comme sa cible (seconde revue A,
 * 3c). Vaut aussi pour un fichier supprimé.
 */
function realFile(path: string): string {
  try {
    return join(realpathSync(dirname(path)), basename(path))
  } catch {
    return path
  }
}

function realDir(path: string): string {
  try {
    return realpathSync(path)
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
