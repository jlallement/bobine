/**
 * « Mettre de côté » le dossier principal le temps d'une fusion (fiche 123), sorti de
 * `worktree-cycle.ts` (fiche 301). L'entrée de Bobine est repérée par son hash, relu avant et après
 * `git stash push` : si git n'a rien mis de côté (« No local changes to save », code 0 — un
 * sous-module modifié dedans, par exemple), `refs/stash` désigne une **ancienne** entrée de
 * l'utilisateur, que Bobine ne doit ni appliquer ni supprimer.
 */
import { t } from 'i18next'
import { shortHash, type MainDirty, type StashOutcome } from '@shared/worktree-cycle'
import { log } from '../log'
import { unmergedFiles, type GitIn } from './conflict-sides'
import { blocks, writtenByMerge } from './merge-guards'
import { rollbackApply, snapshotBeforeApply, type StashSnapshot } from './stash-rollback'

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
  count: number,
  /**
   * G2 de la revue A : fichiers non suivis laissés en place (la fusion ne les écrit pas). Exclus
   * par chemin littéral depuis la racine : un renommage indexé part entier, ses deux chemins avec
   * son index (un `stash push -- <chemins>` le coupait en deux).
   */
  keep: readonly string[] = []
): Promise<StashHandle | undefined> {
  const before = await stashTop(git)
  const only = keep.length
    ? ['--', ':(top)', ...keep.map((path) => `:(exclude,top,literal)${path}`)]
    : []
  await git.exec(['stash', 'push', '--include-untracked', '-m', message, ...only], 60_000)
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
  // Chasse 1.4 dev (F2) : relevé avant d'appliquer, pour défaire une remise en conflit.
  const snapshot = await snapshotBeforeApply(git, handle.root, hash)
  let applied = await git.run(['stash', 'apply', '--index', hash], 60_000)
  // L'index ne revient pas tel quel, mais rien n'a bougé : sans l'index.
  if (applied.code !== 0 && (await unchanged(git, snapshot))) {
    applied = await git.run(['stash', 'apply', hash], 60_000)
  }
  if (applied.code !== 0) {
    // Recette 1.4 finale (f1) : sans conflit, c'est un fichier déjà là (non suivi, écrit par la
    // fusion) qui bloque la remise ; il est nommé.
    const unmerged = await unmergedFiles(git)
    const conflicts = unmerged.length > 0 ? unmerged : await inTheWay(git, hash, snapshot)
    // Jamais de fichier non fusionné ni de marqueurs laissés sur le disque : le dossier revient à
    // son état d'après la fusion ; tout reste dans l'entrée, intacte, à reprendre à la main.
    const clean = snapshot ? await rollbackApply(git, snapshot) : await unchanged(git, snapshot)
    return {
      restored: false,
      count,
      ref: shortHash(hash),
      conflicts,
      command: `git stash apply ${hash}`,
      ...(clean ? {} : { dirty: true as const })
    }
  }
  await dropEntry(git, hash)
  return { restored: true, count }
}

/**
 * Retire de la pile l'entrée `hash`, et elle seule (revue A finale de la 316) : une mise de côté
 * faite entre la lecture de `stash list` et le `drop` décale les places ; la place est donc relue
 * (`rev-parse stash@{N}`) juste avant, et le `drop` ne part que si elle désigne encore ce hash.
 * Introuvable : rien n'est supprimé, c'est noté au journal (l'entrée reste dans git stash).
 */
async function dropEntry(git: GitIn, hash: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const index = lines((await git.run(['stash', 'list', '--format=%H'])).stdout).indexOf(hash)
    if (index < 0) break
    const ref = `stash@{${index}}`
    const there = await git.run(['rev-parse', '-q', '--verify', ref])
    if (there.code === 0 && there.stdout.toString('utf8').trim() === hash) {
      await git.run(['stash', 'drop', '-q', ref])
      return
    }
  }
  log.warn(`Mise de côté remise, entrée ${shortHash(hash)} laissée dans git stash (pile changée)`)
}

/**
 * Fichiers non suivis de l'entrée qu'un fichier déjà là (écrit par la fusion) empêche de remettre :
 * `git stash apply` refuse alors sans conflit (« already exists, no checkout »).
 */
async function inTheWay(git: GitIn, hash: string, snapshot: StashSnapshot | undefined) {
  if (!snapshot) return []
  const listed = await git.run(['ls-tree', '-r', '-z', '--name-only', `${hash}^3`])
  if (listed.code !== 0) return []
  return listed.stdout
    .toString('utf8')
    .split('\0')
    .filter((path) => path && snapshot.saved.get(path)?.kind !== 'absent')
}

/** Le dossier n'a pas bougé depuis le relevé (sans relevé : aucune modification du tout). */
async function unchanged(git: GitIn, snapshot: StashSnapshot | undefined): Promise<boolean> {
  const status = await git.run(['status', '--porcelain=v1', '-z', '--untracked-files=all'])
  if (status.code !== 0) return false
  return snapshot ? status.stdout.toString('utf8') === snapshot.status : status.stdout.length === 0
}

/** Ce que devient une mise de côté pas revenue : intacte dans git stash, la commande à copier. */
export function stashKeptText(restored: Extract<StashOutcome, { restored: false }>): string {
  const params = {
    files: restored.conflicts.join(', '),
    ref: restored.ref,
    command: `git stash apply ${restored.ref}`
  }
  if (restored.dirty) return t('worktreeCycle.mainDirty.stashDirty', params)
  return restored.conflicts.length > 0
    ? t('worktreeCycle.mainDirty.stashFailed', params)
    : t('worktreeCycle.mainDirty.stashKept', params)
}

/**
 * « Mettre de côté » avant une fusion (fiche 123 ; G2 de la revue A) : seulement ce qui la refuse,
 * les non suivis qu'elle n'écrit pas restant en place (`dirty.untouched`). Ensuite, ce qui est
 * encore sur son chemin (`again`, relu : un dépôt imbriqué que `stash` ignore, un fichier écrit
 * entre-temps) la refuse : la mise de côté est remise, et le refus nomme les fichiers. Une
 * modification que `stash` ne prend pas et que la fusion n'écrit pas (sous-module) ne la retient pas.
 */
export async function stashForMerge(
  git: GitIn,
  dirty: MainDirty,
  branch: string,
  id: string | undefined,
  again: () => Promise<MainDirty | undefined>
): Promise<StashHandle | undefined> {
  const kept = dirty.untouched ?? []
  const message = `bobine: before merging ${branch}`
  const count = dirty.files.length - kept.length
  const handle = await stashPush(git, dirty.root, id, message, count, kept)
  const still = await again()
  const written = still ? await writtenByMerge(git, branch) : undefined
  const left = (still?.files ?? [])
    .map((f) => f.path)
    .filter((path) => !written || blocks(path, written))
  if (left.length === 0) return handle
  const refusal = t('worktreeCycle.mainDirty.stillBlocking', {
    count: left.length,
    files: left.join(', ')
  })
  const restored = handle ? await stashRestore(git, handle) : undefined
  if (restored && !restored.restored) throw new Error(`${refusal}\n${stashKeptText(restored)}`)
  throw new Error(refusal)
}
