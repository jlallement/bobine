/**
 * « Mettre de côté » le dossier principal le temps d'une fusion (fiche 123), sorti de
 * `worktree-cycle.ts` (fiche 301). L'entrée de Bobine est repérée par son hash, relu avant et après
 * `git stash push` : si git n'a rien mis de côté (« No local changes to save », code 0 — un
 * sous-module modifié dedans, par exemple), `refs/stash` désigne une **ancienne** entrée de
 * l'utilisateur, que Bobine ne doit ni appliquer ni supprimer.
 */
import { shortHash, type StashOutcome } from '@shared/worktree-cycle'
import { unmergedFiles, type GitIn } from './conflict-sides'

/** Modifications du dossier principal mises de côté (`git stash -u`), à remettre après la fusion. */
export interface StashHandle {
  id?: string
  root: string
  /** Hash de l'entrée : elle est retrouvée par lui, jamais par sa place dans la pile. */
  hash: string
  count: number
}

const lines = (buffer: Buffer) => buffer.toString('utf8').trim().split('\n').filter(Boolean)

/** Tête de la pile des stash ; `''` : pile vide. */
async function stashTop(git: Pick<GitIn, 'run'>): Promise<string> {
  const top = await git.run(['rev-parse', '-q', '--verify', 'refs/stash'])
  return top.code === 0 ? top.stdout.toString('utf8').trim() : ''
}

/**
 * Met de côté (`git stash push -u`) ; `undefined` si git n'a créé aucune entrée — rien n'est alors
 * à remettre, et la pile de l'utilisateur reste telle quelle.
 */
export async function stashPush(
  git: GitIn,
  root: string,
  id: string | undefined,
  message: string,
  count: number
): Promise<StashHandle | undefined> {
  const before = await stashTop(git)
  await git.exec(['stash', 'push', '--include-untracked', '-m', message], 60_000)
  const after = await stashTop(git)
  if (!after || after === before) return undefined
  return { ...(id ? { id } : {}), root, hash: after, count }
}

/**
 * Remet ce qui a été mis de côté, puis retire cette entrée de la pile ; si la remise échoue
 * (conflit avec ce que la fusion a apporté), l'entrée reste dans `git stash`.
 */
export async function stashRestore(git: GitIn, handle: StashHandle): Promise<StashOutcome> {
  const { hash, count } = handle
  let applied = await git.run(['stash', 'apply', '--index', hash], 60_000)
  // L'index ne revient pas tel quel, mais rien n'a bougé : sans l'index.
  if (applied.code !== 0 && lines((await git.run(['status', '--porcelain'])).stdout).length === 0) {
    applied = await git.run(['stash', 'apply', hash], 60_000)
  }
  if (applied.code !== 0) {
    return { restored: false, count, ref: shortHash(hash), conflicts: await unmergedFiles(git) }
  }
  const stack = lines((await git.run(['stash', 'list', '--format=%H'])).stdout)
  const index = stack.indexOf(hash)
  if (index >= 0) await git.run(['stash', 'drop', '-q', `stash@{${index}}`])
  return { restored: true, count }
}
