/**
 * Effacement des worktrees mis de côté (fiche 316, revue finale C 2, G1 ; revue A du plan) : un
 * dossier `.worktrees/.bobine-purge-*` renommé par `Worktrees.moveAside`, après les vérifications,
 * puis effacé en arrière-plan. Une fermeture de l'app peut l'interrompre : il est repris au
 * démarrage (dépôts connus de Bobine seulement, jamais un balayage du disque) et par le
 * nettoyage d'un orphelin, et montré dans Réglages › Données tant qu'il reste.
 *
 * Avant chaque effacement, tout est revérifié :
 * - le nom commence par `PURGE_PREFIX` et le dossier parent réel est `realpath(dépôt)/.worktrees` ;
 * - c'est un vrai dossier, pas un lien (`lstat`) ;
 * - git ne l'enregistre pas comme worktree, ni comme parent d'un worktree enregistré (un worktree
 *   verrouillé dont le renommage retour aurait échoué ne part jamais).
 */
import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { basename, dirname, join, resolve, sep } from 'node:path'
import type { RunResult } from '../simulator/run'
import { WORKTREES_DIR } from './worktree-folders'

/** Préfixe d'un worktree mis de côté pour être effacé (revue finale C, F1). */
export const PURGE_PREFIX = '.bobine-purge-'

type Git = (cwd: string, args: string[]) => Promise<RunResult>

const real = (path: string) => realpath(path).catch(() => undefined)

/** Les dossiers mis de côté qui restent dans `repo/.worktrees`. */
export async function leftovers(repo: string): Promise<string[]> {
  const dir = join(repo, WORKTREES_DIR)
  const names = await readdir(dir).catch(() => [] as string[])
  return names.filter((n) => n.startsWith(PURGE_PREFIX)).map((n) => join(dir, n))
}

/** Pourquoi un dossier mis de côté n'est pas effacé (montré dans Réglages › Données). */
export type PurgeBlock = 'name' | 'link' | 'outside' | 'registered' | 'unreadable'

/**
 * `aside` peut-il être effacé sans rien emporter d'autre ? `undefined` si oui, sinon la raison.
 * Revue A et C de l'incrément 3 (I1, H1) : un worktree que git enregistre encore — son fichier
 * `.git` pointe vers un `…/worktrees/<id>` qui existe (verrouillé, renommage retour raté) — ou un
 * dépôt entier (`.git` dossier) n'est jamais effacé.
 */
export async function purgeBlock(
  git: Git,
  repo: string,
  aside: string
): Promise<PurgeBlock | undefined> {
  if (!basename(aside).startsWith(PURGE_PREFIX)) return 'name'
  const stat = await lstat(aside).catch(() => undefined)
  if (!stat?.isDirectory() || stat.isSymbolicLink()) return 'link'
  const [parent, home] = await Promise.all([real(dirname(aside)), real(repo)])
  if (!parent || !home || parent !== join(home, WORKTREES_DIR)) return 'outside'
  if (await stillKnownToGit(aside)) return 'registered'
  const listed = await git(repo, ['worktree', 'list', '--porcelain'])
  const target = await real(aside)
  if (listed.code !== 0 || !target) return 'unreadable'
  const registered = listed.stdout
    .toString('utf8')
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))
  for (const path of registered) {
    const at = (await real(path)) ?? path
    if (at === target || at.startsWith(`${target}${sep}`)) return 'registered'
  }
  return undefined
}

/** Le `.git` du dossier : un dépôt (dossier), ou un `gitdir:` vers un enregistrement encore là. */
async function stillKnownToGit(aside: string): Promise<boolean> {
  const dotGit = join(aside, '.git')
  const stat = await lstat(dotGit).catch(() => undefined)
  if (!stat) return false
  if (!stat.isFile()) return true
  const content = await readFile(dotGit, 'utf8').catch(() => undefined)
  const found = content ? /^gitdir:\s*(.+)$/m.exec(content) : null
  if (!found?.[1]) return true
  const gitdir = resolve(aside, found[1].trim())
  return (await lstat(gitdir).catch(() => undefined)) !== undefined
}

export async function safeToPurge(git: Git, repo: string, aside: string): Promise<boolean> {
  return (await purgeBlock(git, repo, aside)) === undefined
}

/**
 * Efface `aside` s'il est sûr (`safeToPurge`) ; rend `true` s'il n'est plus là. Un refus ou un échec
 * le laisse en place : il reste visible, et repris plus tard.
 */
export async function purge(
  git: Git,
  repo: string,
  aside: string,
  removeDir: (path: string) => Promise<void>
): Promise<boolean> {
  if (!(await safeToPurge(git, repo, aside))) return false
  await removeDir(aside).catch(() => {})
  return !(await lstat(aside).catch(() => undefined))
}

/** Reprend les effacements interrompus de `repo` ; rend ceux qui restent. */
export async function purgeLeftovers(
  git: Git,
  repo: string,
  removeDir: (path: string) => Promise<void>
): Promise<string[]> {
  const left: string[] = []
  for (const aside of await leftovers(repo)) {
    if (!(await purge(git, repo, aside, removeDir))) left.push(aside)
  }
  return left
}
