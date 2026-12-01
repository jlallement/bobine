/**
 * Deux garde-fous de la fusion (fiche 316, audit de la 1.3.0), sortis de `worktree-cycle.ts` :
 * - la base qui avance en `--ff-only` dans le dossier principal n'écrase jamais un fichier
 *   **ignoré** qui s'y trouve (git l'écrase sans rien dire, contrairement à un fichier non suivi) ;
 * - « Abandonner » une fusion dont la résolution a commencé (un fichier de la fusion écrit après
 *   son arrêt, ou une résolution confiée à l'agent) demande une confirmation.
 */
import { statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { t } from 'i18next'
import type { GitIn } from './conflict-sides'

/** « Abandonner » refusé faute de confirmation : la résolution a commencé (fiche 316). */
export class ResolutionStarted extends Error {}

const zPaths = (buffer: Buffer) => buffer.toString('utf8').split('\0').filter(Boolean)

/**
 * Chemins que l'avance de `from` à `to` écrirait et qui sont des fichiers ignorés présents dans le
 * dossier de `git` : la fusion les écraserait.
 */
export async function ignoredInTheWay(git: GitIn, from: string, to: string): Promise<string[]> {
  // Illisible : la fusion est refusée (revue B, P2-1), jamais « rien sur le chemin ».
  const diff = await git.run(['diff', '--name-only', '-z', '--no-renames', from, to])
  if (diff.code !== 0) throw new Error(t('worktrees.gitFailed', { command: 'diff' }))
  const paths = zPaths(diff.stdout)
  if (paths.length === 0) return []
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
