/**
 * Conflits d'une fusion arrêtée (fiche 301) : les noms de fichiers lus de git sans guillemets ni
 * échappements (`-z`), et les conflits **sans marqueurs** — fichier binaire, ou modifié d'un côté et
 * supprimé de l'autre — que git laisse sur le disque dans l'état d'un des deux côtés. Les compter
 * « résolus » parce qu'ils n'ont pas de marqueurs tranchait en silence pour la version de la
 * fille : ils restent en conflit (`undecided`) tant que l'utilisateur n'a pas choisi un côté
 * (`pickSide`), indexé lui-même le fichier (`git add`, `git rm`), ou écrit une autre version.
 */
import { t } from 'i18next'
import type { ConflictSide, MergeOutcome } from '@shared/worktree-cycle'
import type { RunResult } from '../simulator/run'
import { markersLeft } from './commit-then-merge'

/** Git dans un dossier : la commande, et la même qui lève sur un échec. */
export interface GitIn {
  cwd: string
  run: (args: string[], timeoutMs?: number) => Promise<RunResult>
  exec: (args: string[], timeoutMs?: number) => Promise<string>
}

/** Chemins d'une sortie `-z` de git : tels quels, accents et espaces compris. */
export const zList = (result: RunResult): string[] =>
  result.code === 0 ? result.stdout.toString('utf8').split('\0').filter(Boolean) : []

/** Fichiers encore en conflit (non fusionnés dans l'index). */
export async function unmergedFiles(git: Pick<GitIn, 'run'>): Promise<string[]> {
  return zList(await git.run(['diff', '--name-only', '-z', '--diff-filter=U']))
}

/** Étapes de l'index d'un fichier en conflit : 1 l'ancêtre, 2 la branche (« ours »), 3 la base. */
type Stages = Partial<Record<1 | 2 | 3, string>>

/** `git ls-files -u -z` : `<mode> <objet> <étape>\t<chemin>` par entrée. */
async function stagesOf(git: Pick<GitIn, 'run'>): Promise<Map<string, Stages>> {
  const stages = new Map<string, Stages>()
  for (const entry of zList(await git.run(['ls-files', '-u', '-z']))) {
    const tab = entry.indexOf('\t')
    const [, object, stage] = entry.slice(0, tab).split(' ')
    const path = entry.slice(tab + 1)
    const n = Number(stage)
    if (tab < 0 || !object || (n !== 1 && n !== 2 && n !== 3)) continue
    stages.set(path, { ...stages.get(path), [n]: object })
  }
  return stages
}

/** Contenu binaire, au sens de git : un octet nul dans les 8000 premiers. */
async function isBinary(git: Pick<GitIn, 'run'>, object: string | undefined): Promise<boolean> {
  if (!object) return false
  const shown = await git.run(['cat-file', 'blob', object])
  return shown.code === 0 && shown.stdout.subarray(0, 8000).includes(0)
}

/**
 * Objet git du fichier tel qu'il est sur le disque (`git hash-object`, filtres du dépôt compris :
 * fins de ligne, algorithme de hachage) ; `undefined` : absent ou illisible.
 */
async function diskObject(git: Pick<GitIn, 'run'>, file: string): Promise<string | undefined> {
  const hashed = await git.run(['hash-object', '--', file])
  return hashed.code === 0 ? hashed.stdout.toString('utf8').trim() || undefined : undefined
}

/**
 * Conflits sans marqueurs encore indécis : binaires, ou modifiés d'un côté et supprimés de
 * l'autre, dont le fichier sur le disque est absent ou identique à l'un des deux côtés.
 */
export async function undecidedFiles(git: GitIn, files: readonly string[]): Promise<string[]> {
  if (files.length === 0) return []
  const stages = await stagesOf(git)
  const undecided: string[] = []
  for (const file of files) {
    const stage = stages.get(file)
    if (!stage) continue
    const markerless =
      !stage[2] || !stage[3] || (await isBinary(git, stage[2])) || (await isBinary(git, stage[3]))
    if (!markerless) continue
    const disk = await diskObject(git, file)
    if (disk === undefined || disk === stage[2] || disk === stage[3]) undecided.push(file)
  }
  return undecided
}

/**
 * Ce qui reste à résoudre dans une fusion arrêtée : fichiers avec des marqueurs (ou illisibles),
 * puis conflits sans marqueurs indécis ; `undefined` : rien, la fusion peut être commitée.
 */
export async function openConflicts(
  git: GitIn,
  files: readonly string[]
): Promise<Extract<MergeOutcome, { status: 'conflicts' }> | undefined> {
  const undecided = await undecidedFiles(git, files)
  const decided = files.filter((f) => !undecided.includes(f))
  const left = await markersLeft(git.cwd, decided)
  if (left.length === 0 && undecided.length === 0) return undefined
  return {
    status: 'conflicts',
    files: [...left, ...undecided],
    ...(undecided.length > 0 ? { undecided } : {})
  }
}

export type { ConflictSide }

/**
 * Garde un côté d'un fichier en conflit, au choix de l'utilisateur : sa version (ou sa
 * suppression, si ce côté l'a supprimé), indexée. Refusé pour un fichier qui n'est pas en conflit.
 */
export async function pickSide(git: GitIn, file: string, side: ConflictSide): Promise<void> {
  const stage = (await stagesOf(git)).get(file)
  if (!stage) throw new Error(t('worktreeCycle.error.notInConflict', { file }))
  const kept = side === 'branch' ? stage[2] : stage[3]
  const literal = ['--literal-pathspecs']
  // Revue finale A (F3) : le disque vaut encore l'un des deux côtés montrés (ou le fichier est
  // absent) ; refait à la main depuis, rien n'est écrasé.
  const disk = await git.run([...literal, 'hash-object', '--', file])
  const absent = disk.code !== 0 && /does not exist|No such file|could not open/i.test(disk.stderr)
  const now = disk.code === 0 ? disk.stdout.toString('utf8').trim() : undefined
  if (!absent && (!now || (now !== stage[2] && now !== stage[3]))) {
    throw new Error(t('worktreeCycle.error.sideChanged', { file }))
  }
  if (!kept) {
    await git.exec([...literal, 'rm', '-q', '--force', '--', file])
    return
  }
  await git.exec([...literal, 'checkout', side === 'branch' ? '--ours' : '--theirs', '--', file])
  await git.exec([...literal, 'add', '--', file])
}
