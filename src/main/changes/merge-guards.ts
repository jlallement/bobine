/**
 * Deux garde-fous de la fusion (fiche 316, audit de la 1.3.0), sortis de `worktree-cycle.ts` :
 * - la base qui avance en `--ff-only` dans le dossier principal n'écrase jamais un fichier
 *   **ignoré** qui s'y trouve (git l'écrase sans rien dire, contrairement à un fichier non suivi) ;
 * - « Abandonner » une fusion dont la résolution a commencé (un fichier de la fusion écrit après
 *   son arrêt, ou une résolution confiée à l'agent) demande une confirmation.
 */
import { lstatSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { t } from 'i18next'
import type { GitIn } from './conflict-sides'

/** « Abandonner » refusé faute de confirmation : la résolution a commencé (fiche 316). */
export class ResolutionStarted extends Error {}

const zPaths = (buffer: Buffer) => buffer.toString('utf8').split('\0').filter(Boolean)

/**
 * Chemins que l'avance de `from` à `to` écrirait et qui sont des fichiers ignorés présents dans le
 * dossier de `git` : la fusion les écraserait. Revue A v3 (P1, P1b) : aussi un fichier ignoré qui
 * porte le nom d'un **dossier** que la fusion crée (`data` pour `data/x.txt`), et, dans l'autre
 * sens, un dossier ignoré à la place d'un fichier de la fusion (ses éléments ignorés).
 */
export async function ignoredInTheWay(git: GitIn, from: string, to: string): Promise<string[]> {
  // Illisible : la fusion est refusée (revue B, P2-1), jamais « rien sur le chemin ».
  const diff = await git.run(['diff', '--name-only', '-z', '--no-renames', from, to])
  if (diff.code !== 0) throw new Error(t('worktrees.gitFailed', { command: 'diff' }))
  const written = zPaths(diff.stdout)
  if (written.length === 0) return []
  const top = await git.run(['rev-parse', '--show-toplevel'])
  if (top.code !== 0) throw new Error(t('worktrees.gitFailed', { command: 'rev-parse' }))
  const root = top.stdout.toString('utf8').trim()
  const paths = [...new Set([...written, ...blockingParents(root, written)])]
  const ignored = await git.run([
    '--literal-pathspecs',
    'ls-files',
    '-z',
    '--others',
    '--ignored',
    '--exclude-standard',
    '--',
    ...paths
  ])
  if (ignored.code !== 0) throw new Error(t('worktrees.gitFailed', { command: 'ls-files' }))
  return zPaths(ignored.stdout)
}

/** Date de modification (ms), ou `undefined`. */
function modified(path: string): number | undefined {
  try {
    return statSync(path).mtimeMs
  } catch {
    return undefined
  }
}

/**
 * La résolution d'une fusion arrêtée a-t-elle commencé ? Un fichier en conflit ou de la fusion
 * modifié après l'arrêt (`MERGE_HEAD`). Dans le doute (date illisible), oui.
 */
export async function resolutionStarted(git: GitIn): Promise<boolean> {
  const marker = await git.run(['rev-parse', '--git-path', 'MERGE_HEAD'])
  if (marker.code !== 0) return true
  const raw = marker.stdout.toString('utf8').trim()
  const stopped = modified(isAbsolute(raw) ? raw : resolve(git.cwd, raw))
  if (stopped === undefined) return true
  const changed = await git.run(['diff', '--name-only', '-z', 'HEAD'])
  const unmerged = await git.run(['diff', '--name-only', '-z', '--diff-filter=U'])
  const files = new Set([...zPaths(changed.stdout), ...zPaths(unmerged.stdout)])
  const top = await git.run(['rev-parse', '--show-toplevel'])
  const root = top.code === 0 ? top.stdout.toString('utf8').trim() : git.cwd
  for (const file of files) {
    const at = modified(join(root, file))
    // Effacé à la main après l'arrêt : une décision prise, comme une modification.
    if (at === undefined || at > stopped) return true
  }
  return false
}

/**
 * Dossiers parents des chemins écrits qui existent sur le disque sans être des dossiers (fichier,
 * lien) : la fusion devrait les remplacer par un dossier. Suivis ou non, `ls-files --ignored` dit
 * ensuite lesquels sont des fichiers ignorés (un fichier non suivi et non ignoré, git refuse seul).
 */
function blockingParents(root: string, written: readonly string[]): string[] {
  const found = new Set<string>()
  for (const path of written) {
    const parts = path.split('/')
    for (let n = 1; n < parts.length; n++) {
      const parent = parts.slice(0, n).join('/')
      if (found.has(parent)) continue
      try {
        if (!lstatSync(join(root, parent)).isDirectory()) found.add(parent)
      } catch {
        // Absent : rien sur le chemin à ce niveau.
      }
    }
  }
  return [...found]
}

/**
 * Revue finale A de la 316 (F1, F2) : avant `merge --abort`, les entrées de l'index qui diffèrent
 * de `HEAD` hors des chemins de la fusion (`HEAD` contre `MERGE_HEAD`) — un fichier neuf, ou
 * ignoré et ajouté par `git add -f` — sont désindexées : `reset --merge` les effacerait du disque,
 * il les y laisse non suivies. Rien n'est jugé d'après les dates.
 */
export async function keepOutsideMerge(git: GitIn): Promise<string[]> {
  const staged = await git.run(['diff', '--cached', '--name-only', '-z', 'HEAD'])
  const merged = await git.run(['diff', '--name-only', '-z', 'HEAD', 'MERGE_HEAD'])
  if (staged.code !== 0 || merged.code !== 0) return []
  const inMerge = new Set(zPaths(merged.stdout))
  const outside = zPaths(staged.stdout).filter((path) => !inMerge.has(path))
  if (outside.length === 0) return []
  await git.exec(['--literal-pathspecs', 'reset', '-q', 'HEAD', '--', ...outside])
  return outside
}

/**
 * Chemins que la base écrirait en avançant jusqu'à `branch` dans le dossier principal (`HEAD`
 * contre la branche) ; `undefined` si illisible (tout fichier non suivi compte alors).
 */
export async function writtenByMerge(git: GitIn, branch: string): Promise<Set<string> | undefined> {
  const diff = await git.run(['diff', '--no-renames', '--name-only', '-z', 'HEAD', branch])
  return diff.code === 0 ? new Set(zPaths(diff.stdout)) : undefined
}

/**
 * Le fichier non suivi `path` est-il sur le chemin d'une écriture (lui, un parent, un enfant) ?
 * G2 de la revue A : sans tenir compte de la casse (« readme » face au « README » de la fusion, sur
 * un disque qui ne la distingue pas) ; dans le doute, il refuse.
 */
export function blocks(path: string, written: ReadonlySet<string>): boolean {
  // Un dépôt imbriqué non suivi vient de `status` avec un « / » final (`vendor/`).
  const mine = path.replace(/\/+$/, '').toLowerCase()
  for (const raw of written) {
    const target = raw.toLowerCase()
    if (target === mine || target.startsWith(`${mine}/`) || mine.startsWith(`${target}/`)) {
      return true
    }
  }
  return false
}
