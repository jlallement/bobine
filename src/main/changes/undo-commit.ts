/**
 * « Défaire » le dernier commit en gardant ses modifications (fiches 110, 123), sorti de
 * `worktree-cycle.ts` (fiche 316, 800 lignes au plus). Refusé s'il n'est plus le dernier, s'il est
 * déjà dans `keep` (la base d'un worktree), dans la branche suivie, **ou** sur n'importe quelle
 * branche distante connue ici (déjà poussé, par l'agent ou un terminal, même sans `-u` : fiche 316).
 */
import { t } from 'i18next'
import type { GitIn } from './conflict-sides'

/** Référence dont un commit ne se défait plus, et ce qu'on dit alors. */
export interface UndoGuard {
  ref: string
  error: string
}

export async function undoLastCommit(git: GitIn, hash: string, keep?: UndoGuard): Promise<void> {
  const head = await git.exec(['rev-parse', 'HEAD'])
  if (head !== hash) throw new Error(t('worktreeCycle.error.notLast'))
  for (const guard of [keep, await upstream(git)]) {
    if (!guard) continue
    const kept = await git.run(['merge-base', '--is-ancestor', hash, guard.ref])
    if (kept.code === 0) throw new Error(guard.error)
  }
  // Fiche 316 (revue P5) : poussé sans branche suivie (`git push origin HEAD`) : sur un distant
  // connu ici, il est publié. Illisible : dans le doute, refusé.
  const remote = await git.run([
    'for-each-ref',
    '--contains',
    hash,
    '--format=%(refname)',
    'refs/remotes'
  ])
  if (remote.code !== 0 || remote.stdout.toString('utf8').trim()) {
    throw new Error(t('worktreeCycle.error.pushed'))
  }
  await git.exec(['reset', '-q', '--soft', 'HEAD~1'])
}

/** Branche suivie de la branche courante (`@{u}`), si elle en a une. */
async function upstream(git: GitIn): Promise<UndoGuard | undefined> {
  const found = await git.run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
  const ref = found.stdout.toString('utf8').trim()
  return found.code === 0 && ref ? { ref, error: t('worktreeCycle.error.pushed') } : undefined
}
