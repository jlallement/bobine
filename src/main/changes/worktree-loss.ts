/**
 * Ce que la suppression d'un worktree emporterait (fiches 280, 301, 316) — **un seul compte**, pour
 * la vue Git, la boîte de suppression, les orphelins et le garde-fou de toute suppression :
 * - les commits que rien d'autre ne garde : ceux de la branche créée par Bobine (si elle existe
 *   encore) et de la tête du worktree (HEAD détachée, branche changée), qu'aucune autre branche,
 *   étiquette ou branche distante ne garde. Le suivi distant de **la même branche**
 *   (`origin/bobine/…`) n'en garde aucun : il disparaît au prochain `fetch --prune` (audit 1.3.0,
 *   n° 3). Plus de `^<commit de départ>` : un commit de la mère gardé seulement par cette branche
 *   (sa branche partie) serait perdu, il compte (revue de la fiche 316, P1) ;
 * - les modifications non commitées (suivies ou non) ;
 * - les fichiers ignorés (`.env.local`, base locale…), qu'efface `git worktree remove` même sans
 *   `--force` (audit 1.3.0, n° 4), sauf une copie identique du dossier de départ (préparation,
 *   fiche 175) ou un dossier qui existe aussi là (`node_modules/`).
 * Un compte illisible lève : il ne vaut jamais 0.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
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

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/**
 * Révisions de `git rev-list --count` : les commits de `branch` (si elle existe) et de `tips` (la
 * tête du worktree) qu'aucune autre référence ne garde ; `kept` : têtes de PR fusionnées (squash,
 * rebase, fiche 301), dont le contenu est dans la base. Les noms de branche ne contiennent ni `*`,
 * ni `?`, ni `[` (`git check-ref-format`) : `--exclude` les prend tels quels.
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
    // Le suivi distant de la même branche n'est pas un gardien (audit 1.3.0, n° 3).
    ...(branch ? [`--exclude=*/${branch}`] : []),
    '--remotes',
    '--'
  ]
}

/** Tête du worktree ; `undefined` si le dossier n'existe plus ou n'a pas de commit. */
export async function worktreeHead(git: GitAt, path: string): Promise<string | undefined> {
  if (!existsSync(path)) return undefined
  const head = await git(path, ['rev-parse', '--verify', '--quiet', 'HEAD'])
  return head.code === 0 ? text(head.stdout) || undefined : undefined
}

/** La branche existe-t-elle dans le dépôt ? */
async function branchExists(git: GitAt, repo: string, branch: string): Promise<boolean> {
  if (!branch) return false
  const ref = await git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
  return ref.code === 0
}

/** Commits présents dans le dépôt, parmi ceux-là (une tête de PR jamais récupérée est ignorée). */
async function knownCommits(git: GitAt, repo: string, commits: readonly string[]) {
  const known: string[] = []
  for (const commit of commits) {
    if (!/^[0-9a-f]{7,64}$/i.test(commit)) continue
    if ((await git(repo, ['cat-file', '-e', `${commit}^{commit}`])).code === 0) known.push(commit)
  }
  return known
}

/** Commits que la suppression du worktree (et de sa branche) perdrait. Illisible : lève. */
export async function countLost(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[] = []
): Promise<number> {
  const repo = storageRepo(info)
  const exists = await branchExists(git, repo, info.branch)
  const head = await worktreeHead(git, info.path)
  if (!exists && !head) return 0
  const revisions = lostRevisions({
    ...(exists ? { branch: info.branch } : {}),
    tips: head ? [head] : [],
    kept: await knownCommits(git, repo, kept)
  })
  const result = await git(repo, ['rev-list', '--count', ...revisions])
  const count = Number(text(result.stdout))
  if (result.code !== 0 || !text(result.stdout) || !Number.isFinite(count)) {
    throw new Error(gitError(result.stderr) || t('worktrees.gitFailed', { command: 'rev-list' }))
  }
  return count
}

/** La branche créée par Bobine existe-t-elle encore (sinon le message nomme la tête) ? */
export function branchStillThere(git: GitAt, info: LossTarget): Promise<boolean> {
  return branchExists(git, storageRepo(info), info.branch)
}

/** Modifications non commitées du worktree (suivies ou non). Illisible : lève. */
export async function countDirty(git: GitAt, path: string): Promise<number> {
  const result = await git(path, ['--no-optional-locks', 'status', '--porcelain', '-uall'])
  if (result.code !== 0) throw new Error(gitError(result.stderr) || t('git.statusFailed'))
  return text(result.stdout).split('\n').filter(Boolean).length
}

/**
 * Fichiers et dossiers ignorés du worktree que sa suppression effacerait, chemins relatifs ; sauf
 * une copie identique d'un fichier du dossier de départ, ou un dossier qui y existe aussi.
 * Illisible : lève.
 */
export async function ignoredEntries(git: GitAt, info: LossTarget): Promise<string[]> {
  const result = await git(info.path, [
    'ls-files',
    '-z',
    '--others',
    '--ignored',
    '--exclude-standard',
    '--directory'
  ])
  if (result.code !== 0) throw new Error(gitError(result.stderr) || t('git.statusFailed'))
  const from = startFolder(info)
  return result.stdout
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .filter((entry) => !sameInStart(join(info.path, entry), join(from, entry)))
}

/** Le même fichier (même contenu), ou un dossier du même nom, existe dans le dossier de départ. */
function sameInStart(here: string, there: string): boolean {
  try {
    const mine = statSync(here)
    const theirs = statSync(there)
    if (mine.isDirectory()) return theirs.isDirectory()
    return theirs.isFile() && readFileSync(here).equals(readFileSync(there))
  } catch {
    return false
  }
}
