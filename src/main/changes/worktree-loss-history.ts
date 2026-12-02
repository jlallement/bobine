/**
 * Les commits que la suppression d'un worktree emporterait (fiche 316), sortis de
 * `worktree-loss.ts` : ceux de la branche et de la tête, ceux que seul le journal (reflog) de la
 * tête retient, ceux qui ne restent que dans une PR fusionnée, ceux des sous-modules et des dépôts
 * imbriqués non déclarés. Revue B v3 (D4) : un nombre borné de commandes git, quelle que soit la
 * longueur du journal (lots `--no-walk --ignore-missing`).
 */
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { t } from 'i18next'
import type { RunResult } from '../simulator/run'
import { gitError } from './git-errors'
import { startFolder, storageRepo } from './worktree-folders'

/** Git lancé dans un dossier. */
export type GitAt = (cwd: string, args: string[]) => Promise<RunResult>

/** Ce qu'il faut d'un worktree pour compter. */
export interface LossTarget {
  root: string
  home?: string
  path: string
  /** Branche créée par Bobine ; vide : aucune (orphelin en HEAD détachée). */
  branch: string
}

/** Un sous-module peuplé du worktree et ce qui n'existe qu'en lui (revue A v2 D3, v3 P2). */
export interface SubmoduleLoss {
  path: string
  /** Commits absents du même sous-module du dossier de départ. */
  commits: string[]
  /** Entrées de `status --porcelain -z -uall` du sous-module. */
  changes: string[]
  /** Fichiers ignorés du sous-module, hors copies identiques du départ. */
  ignored: string[]
}

/** Un dépôt git imbriqué non déclaré (`git init` dans le worktree) et ses commits (revue A v3 P3). */
export interface RepoLoss {
  path: string
  commits: number
}

const LOT = 400
const SHA = /^[0-9a-f]{7,64}$/i
const text = (buffer: Buffer) => buffer.toString('utf8').trim()
const lines = (buffer: Buffer) => text(buffer).split('\n').filter(Boolean)

function failed(result: RunResult, command: string): Error {
  return new Error(gitError(result.stderr) || t('worktrees.gitFailed', { command }))
}

/** `rev-list` des révisions données ; illisible : lève. */
export async function revList(
  git: GitAt,
  cwd: string,
  revisions: readonly string[]
): Promise<string[]> {
  const result = await git(cwd, ['rev-list', ...revisions])
  if (result.code !== 0) throw failed(result, 'rev-list')
  return lines(result.stdout)
}

/**
 * Commits présents dans le dépôt, parmi ceux-là (une tête de PR jamais récupérée est ignorée), par
 * lots : `rev-list --no-walk --ignore-missing` ne garde que ce qui existe. Illisible : lève.
 */
export async function knownCommits(
  git: GitAt,
  repo: string,
  commits: readonly string[]
): Promise<string[]> {
  const wanted = [...new Set(commits.filter((commit) => SHA.test(commit)))]
  const known: string[] = []
  for (let i = 0; i < wanted.length; i += LOT) {
    const lot = wanted.slice(i, i + LOT)
    known.push(...(await revList(git, repo, ['--no-walk', '--ignore-missing', ...lot])))
  }
  return known
}

/** Tête du worktree ; `undefined` si le dossier n'existe plus ou n'a pas de commit. */
export async function worktreeHead(git: GitAt, path: string): Promise<string | undefined> {
  if (!isDir(path)) return undefined
  const head = await git(path, ['rev-parse', '--verify', '--quiet', 'HEAD'])
  return head.code === 0 ? text(head.stdout) || undefined : undefined
}

/** La branche existe-t-elle dans le dépôt ? */
export async function branchExists(git: GitAt, repo: string, branch: string): Promise<boolean> {
  if (!branch) return false
  const ref = await git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
  return ref.code === 0
}

/**
 * Révisions de `git rev-list` : les commits de `branch` (si elle existe) et de `tips` (la tête du
 * worktree) qu'aucune autre référence ne garde ; `kept` : têtes de PR fusionnées (squash, rebase,
 * fiche 301), dont le contenu est dans la base. Les noms de branche ne contiennent ni `*`, ni `?`,
 * ni `[` (`git check-ref-format`) : `--exclude` les prend tels quels.
 */
export function lostRevisions(facts: {
  branch?: string
  tips?: readonly string[]
  kept?: readonly string[]
}): string[] {
  const { branch } = facts
  return [
    ...(branch ? [branch] : []),
    ...(facts.tips ?? []),
    ...(facts.kept ?? []).map((commit) => `^${commit}`),
    '--not',
    ...(branch ? [`--exclude=${branch}`] : []),
    '--branches',
    '--tags',
    // Aucune branche de suivi (`origin/*`) n'est un gardien : elle peut être périmée, et partir au
    // prochain `fetch --prune` (audit 1.3.0 n° 3, revue A D10).
    '--'
  ]
}

/** Commits que la suppression du worktree (et de sa branche) perdrait. Illisible : lève. */
export async function lostCommits(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[] = []
): Promise<string[]> {
  const repo = storageRepo(info)
  const exists = await branchExists(git, repo, info.branch)
  const head = await worktreeHead(git, info.path)
  if (!exists && !head) return []
  const revisions = lostRevisions({
    ...(exists ? { branch: info.branch } : {}),
    tips: head ? [head] : [],
    kept: await knownCommits(git, repo, kept)
  })
  return revList(git, repo, revisions)
}

/**
 * Parmi les commits perdus, ceux qui ne sont sur aucune branche (tête détachée, revue C v3 D4) :
 * dits à part, jamais « dans la branche ».
 */
export async function offBranchCommits(git: GitAt, info: LossTarget): Promise<string[]> {
  const head = await worktreeHead(git, info.path)
  if (!head) return []
  return revList(git, storageRepo(info), [head, '--not', '--branches', '--tags', '--'])
}

/**
 * Ce que seul le journal de la tête du worktree retient (revue A v2 D9), et ce qui ne resterait que
 * dans une PR fusionnée (D8, v3 P5 : y compris les commits du seul journal, après un `reset --hard`
 * qui suit un squash). `lost` : déjà comptés ailleurs.
 */
export async function historyLoss(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[],
  lost: readonly string[]
): Promise<{ abandoned: string[]; prOnly: string[] }> {
  const repo = storageRepo(info)
  const fromBranch = kept.length > 0 ? await lostCommits(git, info, []) : []
  // Dossier disparu : plus de journal de sa tête (ses commits sont comptés par la branche).
  const log = isDir(info.path)
    ? await git(info.path, ['log', '-g', '--format=%H', 'HEAD', '--'])
    : undefined
  // Illisible : refusé (revue B v3 D10), jamais « rien d'abandonné ».
  if (log && log.code !== 0) throw failed(log, 'log')
  const reflog = log ? await knownCommits(git, repo, lines(log.stdout)) : []
  const unkept =
    reflog.length > 0
      ? await revList(git, repo, [...reflog, '--not', '--branches', '--tags', '--'])
      : []
  // Gardé par la PR et par rien d'autre ici : la branche de Bobine, qui part, ne compte pas.
  const own = (await branchExists(git, repo, info.branch)) ? [`--exclude=${info.branch}`] : []
  const inPr = new Set(
    kept.length > 0
      ? await revList(git, repo, [...kept, '--not', ...own, '--branches', '--tags', '--'])
      : []
  )
  const counted = new Set(lost)
  const prOnly = [...new Set([...fromBranch, ...unkept])].filter(
    (commit) => inPr.has(commit) && !counted.has(commit)
  )
  const only = new Set(prOnly)
  const left = unkept.filter((commit) => !counted.has(commit) && !only.has(commit))
  return { abandoned: await withoutRewrittenMerges(git, repo, left), prOnly }
}

/**
 * Retire du journal les commits de fusion que Bobine a elle-même récrits (« Tout fusionner »,
 * fiche 289, `mergeIntoBase`) : même arbre, les deux mêmes parents **inversés**, et le commit récrit
 * gardé par une branche. Tout autre commit abandonné reste annoncé, même au contenu identique à une
 * branche (revue A v3 P4 : son identité, son message et son auteur comptent). Deux commandes git au
 * plus, plus une par fusion abandonnée.
 */
async function withoutRewrittenMerges(
  git: GitAt,
  repo: string,
  commits: string[]
): Promise<string[]> {
  if (commits.length === 0) return []
  const merges: { commit: string; tree: string; parents: string[] }[] = []
  for (let i = 0; i < commits.length; i += LOT) {
    const shown = await git(repo, [
      'log',
      '--no-walk',
      '--ignore-missing',
      '--format=%H %T %P',
      ...commits.slice(i, i + LOT),
      '--'
    ])
    if (shown.code !== 0) return commits
    for (const line of lines(shown.stdout)) {
      const [commit = '', tree = '', ...parents] = line.split(' ')
      if (parents.length === 2) merges.push({ commit, tree, parents })
    }
  }
  const rewritten = new Set<string>()
  for (const merge of merges) {
    const [first = '', second = ''] = merge.parents
    const twins = await git(repo, [
      'log',
      '--format=%T %P',
      '--branches',
      '--tags',
      `^${first}`,
      `^${second}`,
      '--'
    ])
    if (twins.code !== 0) continue
    if (lines(twins.stdout).includes(`${merge.tree} ${second} ${first}`)) {
      rewritten.add(merge.commit)
    }
  }
  return commits.filter((commit) => !rewritten.has(commit))
}

/** Un chemin de sous-module dans une ligne de `submodule status` (espaces compris). */
const SUBMODULE_LINE = /^[ +U-]?[0-9a-f]+ (.+?)(?: \([^()]*\))?$/

/**
 * Sous-modules peuplés du worktree (récursif) et ce qui n'existe qu'en eux : commits absents du
 * même sous-module du dossier de départ, modifications et fichiers ignorés (revue A v3 P2 : leur
 * dossier part avec le worktree). `ignoredIn` : la mesure des ignorés de `worktree-loss.ts`.
 * Illisible : lève (dans le doute, refusé).
 */
export async function submoduleLoss(
  git: GitAt,
  info: LossTarget,
  ignoredIn: (dir: string, from: string) => Promise<string[]>
): Promise<SubmoduleLoss[]> {
  const status = await git(info.path, ['submodule', 'status', '--recursive'])
  if (status.code !== 0) throw failed(status, 'submodule')
  const found: SubmoduleLoss[] = []
  for (const line of lines(status.stdout)) {
    // « -sha chemin » : pas peuplé, rien sur le disque.
    if (line.startsWith('-')) continue
    const path = SUBMODULE_LINE.exec(line)?.[1]
    if (!path) throw failed(status, 'submodule')
    const here = join(info.path, path)
    const start = join(startFolder(info), path)
    const recorded = await git(info.path, ['rev-parse', `HEAD:${path}`])
    const since = await revList(git, here, [
      'HEAD',
      '--branches',
      ...(recorded.code === 0 ? [`^${text(recorded.stdout)}`] : []),
      '--'
    ])
    const there = isDir(start)
      ? new Set(await knownCommits(git, start, since).catch(() => []))
      : new Set()
    const changes = await git(here, ['--no-optional-locks', 'status', '--porcelain', '-z', '-uall'])
    if (changes.code !== 0) throw failed(changes, 'status')
    found.push({
      path,
      commits: since.filter((commit) => !there.has(commit)),
      changes: changes.stdout.toString('utf8').split('\0').filter(Boolean),
      ignored: await ignoredIn(here, start)
    })
  }
  return found
}

/**
 * Dépôts git imbriqués non déclarés (revue A v3 P3) : une entrée `?? dossier/` qui contient un
 * `.git`. Ses commits partent avec le worktree ; annoncés, pas comptés comme « 1 modification ».
 */
export async function nestedRepos(
  git: GitAt,
  path: string,
  changes: readonly string[]
): Promise<RepoLoss[]> {
  const found: RepoLoss[] = []
  for (const entry of changes) {
    if (!entry.startsWith('?? ') || !entry.endsWith('/')) continue
    const dir = entry.slice(3).replace(/\/+$/, '')
    const here = join(path, dir)
    if (!exists(join(here, '.git'))) continue
    const count = await git(here, ['rev-list', '--count', '--all'])
    // Un dépôt sans commit (`init` seul) : rien de plus que ses fichiers, déjà comptés.
    const commits = count.code === 0 ? Number(text(count.stdout)) || 0 : 0
    if (commits > 0) found.push({ path: dir, commits })
  }
  return found
}

export function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function exists(path: string): boolean {
  try {
    statSync(path)
    return true
  } catch {
    return false
  }
}
