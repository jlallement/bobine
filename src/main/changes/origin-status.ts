/**
 * Le dossier d'origine d'un worktree, lu tel qu'il est (fiche 325, recette 1.4) : le refus de fusion
 * (`mainDirty`) et le bandeau « N modifications non commitées du dossier d'origine » le lisent par
 * la même commande, et comptent donc pareil.
 */
import { t } from 'i18next'
import type { CommitFile } from '@shared/worktree-cycle'
import { isDirectory } from '../agent/process-utils'
import type { GitIn } from './conflict-sides'
import { parseStatus, statusOf } from './git'
import { gitError } from './git-errors'

/**
 * `git status` en lecture seule (`--no-optional-locks` : l'index n'est jamais réécrit) : suivis et
 * non suivis, un par fichier, renommage compris.
 */
const ORIGIN_STATUS = ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '-uall']

/** Les modifications non commitées du dossier, l'ancien nom d'un renommage gardé (affichage). */
export async function originFiles(git: GitIn): Promise<CommitFile[]> {
  const status = await git.run(ORIGIN_STATUS)
  if (status.code !== 0) throw new Error(gitError(status.stderr) || t('git.statusFailed'))
  return parseStatus(status.stdout.toString('utf8')).map((entry) => ({
    path: entry.path,
    status: statusOf(entry),
    ...(entry.from ? { from: entry.from } : {})
  }))
}

/** Combien, maintenant. Dossier disparu : 0 ; illisible : `undefined` (rien n'est affirmé). */
export async function countOriginDirty(git: GitIn): Promise<number | undefined> {
  if (!isDirectory(git.cwd)) return 0
  return originFiles(git).then(
    (files) => files.length,
    () => undefined
  )
}
