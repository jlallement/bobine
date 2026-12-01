/**
 * « Défaire » le dernier commit en gardant ses modifications (fiches 110, 123), sorti de
 * `worktree-cycle.ts` (fiche 316, 800 lignes au plus). Refusé s'il n'est plus le dernier, s'il est
 * déjà dans `keep` (la base d'un worktree) **ou** dans la branche suivie (déjà poussé, par
 * l'agent ou un terminal : fiche 316 — avant, un worktree ne vérifiait que sa base).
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
  await git.exec(['reset', '-q', '--soft', 'HEAD~1'])
}

/** Branche suivie de la branche courante (`@{u}`), si elle en a une. */
async function upstream(git: GitIn): Promise<UndoGuard | undefined> {
  const found = await git.run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
  const ref = found.stdout.toString('utf8').trim()
  return found.code === 0 && ref ? { ref, error: t('worktreeCycle.error.pushed') } : undefined
}
