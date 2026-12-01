/**
 * Ce que la suppression d'un worktree emporterait (fiches 280, 301, 316) — **un seul compte**, pour
 * la vue Git, la boîte de suppression, les orphelins, le garde-fou de toute suppression et la
 * fermeture de l'app :
 * - les commits que rien d'autre ne garde : ceux de la branche créée par Bobine (si elle existe
 *   encore) et de la tête du worktree (HEAD détachée, branche changée), qu'aucune autre branche,
 *   étiquette ou branche distante ne garde. Le suivi distant de **la même branche**
 *   (`origin/bobine/…`) n'en garde aucun : il disparaît au prochain `fetch --prune` (audit 1.3.0,
 *   n° 3). Pas de `^<commit de départ>` : un commit de la mère gardé seulement par cette branche
 *   (sa branche partie) serait perdu, il compte (revue de la fiche 316, P1) ;
 * - les modifications non commitées (suivies ou non) ;
 * - les fichiers et dossiers ignorés, qu'efface `git worktree remove` même sans `--force` (audit
 *   1.3.0, n° 4). Ne comptent pas : une copie identique d'un fichier du départ (préparation, fiche
 *   175), un lien vers le départ, un dossier régénérable de la liste écrite `REGENERABLE`. Tout autre
 *   dossier ignoré compte, même si le départ en a un du même nom (revue B, P2-2).
 * **L'empreinte** (revue B, P1-1) : un hash de ce qui est montré (entrées de `status -z`, entrées
 * ignorées, commits perdus). La suppression l'exige identique au moment d'agir : un fichier ou un
 * commit jamais vu n'est jamais emporté, même à nombre égal. Un compte illisible lève : il ne vaut
 * jamais 0.
 */
import { createHash } from 'node:crypto'
import { createReadStream, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { lstat, readdir, realpath, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { t } from 'i18next'
import type { LossDetail } from '@shared/worktree-cycle'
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

/** Ce que la suppression emporterait, et l'empreinte de ce qui est montré. */
export interface Loss {
  /** Commits gardés nulle part ailleurs (identifiants). */
  commits: string[]
  /** Entrées de `status --porcelain -z -uall`. */
  changes: string[]
  /**
   * Fichiers ignorés effacés avec lui, comparés fichier par fichier au départ (chemins relatifs ;
   * un dossier trop grand pour être parcouru compte en entier, `/` final).
   */
  ignored: string[]
  /** Dossiers régénérables de la liste écrite (`node_modules/`…), effacés aussi : nommés, jamais comptés en silence. */
  regenerable: string[]
  /**
   * Commits abandonnés que seul le journal (reflog) de la tête du worktree retient (revue A D9) :
   * partis avec lui, annoncés à part.
   */
  abandoned: string[]
  /**
   * Commits d'une PR fusionnée par squash ou rebase (`kept`), que plus aucune branche ne garde ici :
   * ils ne resteront que dans la PR (revue A D8) ; annoncés, jamais effacés en silence.
   */
  prOnly: string[]
  /** Sous-modules peuplés du worktree, et leurs commits gardés nulle part ailleurs (revue A D3). */
  submodules: { path: string; commits: string[] }[]
  /** Le dossier n'existe plus : rien sur le disque. */
  missing: boolean
  /** Hash de tout ce qui précède : ce que l'utilisateur a vu. */
  print: string
}

/**
 * Dossiers ignorés régénérables, écrits ici une fois pour toutes : dépendances et sorties de build,
 * qu'une commande refait. Tout autre dossier ignoré compte (`data/`, `storage/`, `db/`…).
 */
export const REGENERABLE: ReadonlySet<string> = new Set([
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  'dist',
  'build',
  'target',
  '.next',
  '.nuxt',
  '.turbo',
  '.gradle'
])

/** `ls-files` des ignorés : un dossier entier sur une entrée (jamais des milliers de lignes). */
export const IGNORED_ARGS: readonly string[] = [
  'ls-files',
  '-z',
  '--others',
  '--ignored',
  '--exclude-standard',
  '--directory'
]

const text = (buffer: Buffer) => buffer.toString('utf8').trim()
const zEntries = (buffer: Buffer) => buffer.toString('utf8').split('\0').filter(Boolean)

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

/** L'empreinte de ce qui est montré : mêmes entrées, même hash ; l'ordre ne compte pas. */
export function lossPrint(loss: Omit<Loss, 'print'>): string {
  const hash = createHash('sha256')
  const subs = loss.submodules.map((m) => `${m.path}:${[...m.commits].sort().join(',')}`)
  for (const list of [
    loss.commits,
    loss.changes,
    loss.ignored,
    loss.regenerable,
    loss.abandoned,
    loss.prOnly,
    subs
  ]) {
    hash.update(`${[...list].sort().join('\0')}\0\0`)
  }
  hash.update(loss.missing ? 'absent' : 'present')
  return hash.digest('hex').slice(0, 32)
}

/** Tête du worktree ; `undefined` si le dossier n'existe plus ou n'a pas de commit. */
export async function worktreeHead(git: GitAt, path: string): Promise<string | undefined> {
  if (!isDir(path)) return undefined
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
  const result = await git(repo, ['rev-list', ...revisions])
  if (result.code !== 0) {
    throw new Error(gitError(result.stderr) || t('worktrees.gitFailed', { command: 'rev-list' }))
  }
  return text(result.stdout).split('\n').filter(Boolean)
}

/** `rev-list` des révisions données ; illisible : lève. */
async function revList(git: GitAt, cwd: string, revisions: readonly string[]): Promise<string[]> {
  const result = await git(cwd, ['rev-list', ...revisions])
  if (result.code !== 0) {
    throw new Error(gitError(result.stderr) || t('worktrees.gitFailed', { command: 'rev-list' }))
  }
  return text(result.stdout).split('\n').filter(Boolean)
}

/**
 * Commits que la seule tête d'une PR fusionnée (`kept`) fait passer pour sûrs : sans elle, ils
 * seraient perdus (revue A D8). Annoncés à part.
 */
async function prOnlyCommits(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[],
  lost: readonly string[]
): Promise<string[]> {
  if (kept.length === 0) return []
  const all = await lostCommits(git, info, [])
  const known = new Set(lost)
  return all.filter((commit) => !known.has(commit))
}

/**
 * Commits que seul le reflog de la tête du worktree retient (revue A D9) : `git log -g` dans le
 * worktree, que ne garde aucune branche ni étiquette, ni la tête d'une PR fusionnée.
 */
async function abandonedCommits(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[],
  lost: readonly string[]
): Promise<string[]> {
  const log = await git(info.path, ['log', '-g', '--format=%H', 'HEAD', '--'])
  if (log.code !== 0) return []
  const tips = [...new Set(text(log.stdout).split('\n').filter(Boolean))]
  if (tips.length === 0) return []
  const repo = storageRepo(info)
  const known = await knownCommits(git, repo, tips)
  if (known.length === 0) return []
  const unkept = await revList(git, repo, [
    ...known,
    ...kept.map((commit) => `^${commit}`),
    '--not',
    '--branches',
    '--tags',
    '--'
  ])
  const seen = new Set(lost)
  const left = unkept.filter((commit) => !seen.has(commit))
  return left.length === 0 ? [] : withoutCopies(git, repo, left)
}

/**
 * Retire les commits abandonnés qui n'emportent rien : leurs parents sont gardés, et leur contenu
 * (arbre) est exactement celui d'une tête de branche — par exemple la fusion que « Tout fusionner »
 * refait avec la base en premier parent (fiche 289). Dans le doute (git illisible), gardés.
 */
async function withoutCopies(git: GitAt, repo: string, commits: string[]): Promise<string[]> {
  const tips = await git(repo, ['log', '--no-walk', '--branches', '--format=%T'])
  if (tips.code !== 0) return commits
  const trees = new Set(text(tips.stdout).split('\n').filter(Boolean))
  const abandoned = new Set(commits)
  const kept: string[] = []
  for (const commit of commits) {
    const shown = await git(repo, ['log', '-1', '--format=%T %P', commit, '--'])
    const [tree, ...parents] = text(shown.stdout).trim().split(' ').filter(Boolean)
    const copy =
      shown.code === 0 && !!tree && trees.has(tree) && parents.every((p) => !abandoned.has(p))
    if (!copy) kept.push(commit)
  }
  return kept
}

/**
 * Sous-modules peuplés du worktree, et leurs commits que rien ne garde hors du worktree (revue A
 * D3) : faits depuis le commit enregistré, et absents du sous-module du dossier de départ. Ses objets
 * vivent dans le dossier du worktree, qui part avec lui. Illisible : lève (dans le doute, refusé).
 */
async function submoduleLoss(
  git: GitAt,
  info: LossTarget
): Promise<{ path: string; commits: string[] }[]> {
  const status = await git(info.path, ['submodule', 'status', '--recursive'])
  if (status.code !== 0) {
    throw new Error(gitError(status.stderr) || t('worktrees.gitFailed', { command: 'submodule' }))
  }
  const found: { path: string; commits: string[] }[] = []
  for (const line of text(status.stdout).split('\n').filter(Boolean)) {
    // « -sha chemin » : pas peuplé, rien sur le disque ; sinon « [ +U]sha chemin (…) ».
    if (line.startsWith('-')) continue
    const path = line.slice(1).split(' ')[1] ?? ''
    if (!path) continue
    const here = join(info.path, path)
    const recorded = await git(info.path, ['rev-parse', `HEAD:${path}`])
    const since = await revList(git, here, [
      'HEAD',
      '--branches',
      ...(recorded.code === 0 ? [`^${text(recorded.stdout)}`] : []),
      '--'
    ])
    const start = join(startFolder(info), path)
    const commits: string[] = []
    for (const commit of since) {
      const there = await git(start, ['cat-file', '-e', `${commit}^{commit}`])
      if (there.code !== 0) commits.push(commit)
    }
    found.push({ path, commits })
  }
  return found
}

/** Nombre de commits perdus (voir `lostCommits`). Illisible : lève. */
export async function countLost(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[] = []
): Promise<number> {
  return (await lostCommits(git, info, kept)).length
}

/** La branche créée par Bobine existe-t-elle encore (sinon le message nomme la tête) ? */
export function branchStillThere(git: GitAt, info: LossTarget): Promise<boolean> {
  return branchExists(git, storageRepo(info), info.branch)
}

/** Entrées de `status --porcelain -z -uall` du worktree (suivies ou non). Illisible : lève. */
export async function changedEntries(git: GitAt, path: string): Promise<string[]> {
  const result = await git(path, ['--no-optional-locks', 'status', '--porcelain', '-z', '-uall'])
  if (result.code !== 0) throw new Error(gitError(result.stderr) || t('git.statusFailed'))
  return zEntries(result.stdout)
}

/** Modifications non commitées du worktree (les origines de renommage ne comptent pas). */
export function dirtyOf(changes: readonly string[]): number {
  let count = 0
  for (let i = 0; i < changes.length; i++) {
    count++
    // Renommage ou copie (`R`, `C`) : l'entrée suivante est l'ancien chemin, pas une modification.
    if (/^[RC]|^.[RC]/.test(changes[i] ?? '')) i++
  }
  return count
}

/** Modifications non commitées du worktree. Illisible : lève. */
export async function countDirty(git: GitAt, path: string): Promise<number> {
  return dirtyOf(await changedEntries(git, path))
}

/** Fichiers parcourus au plus dans un dossier ignoré ; au-delà, il compte en entier. */
const WALK_MAX = 5000

/**
 * Fichiers ignorés du worktree que sa suppression effacerait, **fichier par fichier** (revue A
 * D1, revue B P2-2) : un fichier identique à celui du départ (même chemin) ne compte pas ; un
 * dossier régénérable de la liste écrite est mis à part (`regenerable`), nommé dans l'annonce ; tout
 * autre dossier est parcouru. Comparaison asynchrone, taille d'abord : le main n'est jamais figé.
 * Illisible : lève.
 */
export async function ignoredEntries(
  git: GitAt,
  info: LossTarget
): Promise<{ ignored: string[]; regenerable: string[] }> {
  const result = await git(info.path, [...IGNORED_ARGS])
  if (result.code !== 0) throw new Error(gitError(result.stderr) || t('git.statusFailed'))
  const from = startFolder(info)
  const ignored: string[] = []
  const regenerable: string[] = []
  for (const entry of zEntries(result.stdout)) {
    const name = entry.replace(/[/\\]+$/, '')
    const here = join(info.path, name)
    const mine = await lstat(here).catch(() => undefined)
    if (!mine) continue
    if (mine.isDirectory() && REGENERABLE.has(basename(name))) {
      regenerable.push(`${name}/`)
      continue
    }
    ignored.push(...(await differing(here, join(from, name), name)))
  }
  return { ignored, regenerable }
}

/** Ce qui, sous `here`, n'est pas déjà au même chemin, identique, sous `there` (`rel` : son nom). */
async function differing(here: string, there: string, rel: string): Promise<string[]> {
  const mine = await lstat(here).catch(() => undefined)
  if (!mine) return []
  if (mine.isSymbolicLink() || !mine.isDirectory()) {
    return (await disposable(here, there)) ? [] : [rel]
  }
  const found: string[] = []
  const queue: string[] = ['']
  let seen = 0
  while (queue.length > 0) {
    const sub = queue.shift() ?? ''
    const names = await readdir(join(here, sub)).catch(() => undefined)
    if (!names) return [`${rel}/`]
    for (const n of names) {
      const path = sub ? join(sub, n) : n
      const stats = await lstat(join(here, path)).catch(() => undefined)
      if (!stats) continue
      if (++seen > WALK_MAX) return [`${rel}/`]
      if (stats.isDirectory() && !stats.isSymbolicLink()) queue.push(path)
      else if (!(await disposable(join(here, path), join(there, path)))) found.push(join(rel, path))
    }
  }
  return found
}

/** Ce que la suppression emporterait, avec son empreinte. Illisible : lève. */
export async function measureLoss(
  git: GitAt,
  info: LossTarget,
  kept: readonly string[] = []
): Promise<Loss> {
  const repo = storageRepo(info)
  const known = await knownCommits(git, repo, kept)
  const commits = await lostCommits(git, info, known)
  const prOnly = await prOnlyCommits(git, info, known, commits)
  const missing = !isDir(info.path)
  const changes = missing ? [] : await changedEntries(git, info.path)
  const { ignored, regenerable } = missing
    ? { ignored: [], regenerable: [] }
    : await ignoredEntries(git, info)
  const abandoned = missing ? [] : await abandonedCommits(git, info, known, [...commits, ...prOnly])
  const submodules = missing ? [] : await submoduleLoss(git, info)
  const loss = { commits, changes, ignored, regenerable, abandoned, prOnly, submodules, missing }
  return { ...loss, print: lossPrint(loss) }
}

/** Rien à perdre : ni commit, ni modification, ni fichier ignoré. */
export function nothingToLose(
  loss: Pick<Loss, 'commits' | 'changes' | 'ignored' | 'abandoned' | 'prOnly' | 'submodules'>
): boolean {
  return (
    loss.commits.length === 0 &&
    loss.changes.length === 0 &&
    loss.ignored.length === 0 &&
    loss.abandoned.length === 0 &&
    loss.prOnly.length === 0 &&
    loss.submodules.every((m) => m.commits.length === 0)
  )
}

/* ----- Copies du départ ----- */

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Résultats déjà comparés, par fichier, taille et date des deux côtés (revue B, P2-4). */
const sameCache = new Map<string, boolean>()
const CACHE_MAX = 2000

/**
 * Peut-on l'effacer sans rien perdre ? Un dossier régénérable de la liste, un lien vers le départ,
 * ou un fichier identique à celui du départ (taille, puis contenu lu par flux, sans bloquer).
 */
async function disposable(here: string, there: string): Promise<boolean> {
  const entry = here.replace(/[/\\]+$/, '')
  const mine = await lstat(entry).catch(() => undefined)
  if (!mine) return true
  if (mine.isSymbolicLink()) {
    const [a, b] = await Promise.all([
      realpath(entry).catch(() => ''),
      realpath(there).catch(() => '-')
    ])
    return a === b
  }
  if (mine.isDirectory()) return false
  const theirs = await stat(there).catch(() => undefined)
  if (!theirs?.isFile() || theirs.size !== mine.size) return false
  const key = `${entry}|${mine.ino}|${mine.size}|${mine.mtimeMs}|${theirs.ino}|${theirs.mtimeMs}`
  const known = sameCache.get(key)
  if (known !== undefined) return known
  const [a, b] = await Promise.all([digest(entry), digest(there)])
  const same = a === b
  if (sameCache.size >= CACHE_MAX) sameCache.clear()
  sameCache.set(key, same)
  return same
}

/** Hash d'un fichier, lu par flux ; illisible : une valeur qui ne vaut aucune autre. */
function digest(path: string): Promise<string> {
  return new Promise((resolve) => {
    const hash = createHash('sha256')
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', () => resolve(`illisible:${path}:${Math.random()}`))
  })
}

/**
 * La même règle, synchrone, pour la fermeture de l'app (`removeIfUntouchedSync`), bornée : un
 * fichier n'est comparé que s'il fait au plus 64 Ko ; au-delà, il compte, et le worktree reste.
 */
export function disposableSync(here: string, there: string): boolean {
  const entry = here.replace(/[/\\]+$/, '')
  try {
    const mine = lstatSync(entry)
    if (mine.isSymbolicLink()) return realpathSync(entry) === realpathSync(there)
    if (mine.isDirectory()) return REGENERABLE.has(basename(entry))
    const theirs = statSync(there)
    return (
      theirs.isFile() &&
      theirs.size === mine.size &&
      mine.size <= 64 * 1024 &&
      readFileSync(entry).equals(readFileSync(there))
    )
  } catch {
    return false
  }
}

/** Le détail d'une perte, pour l'interface (comptes et noms). */
export function lossDetail(loss: Loss): LossDetail {
  return {
    abandoned: loss.abandoned.length,
    prOnly: loss.prOnly.length,
    submodules: loss.submodules.map((m) => ({ path: m.path, count: m.commits.length })),
    regenerable: loss.regenerable
  }
}

/** Quelques noms, pour un message. */
function shortList(entries: readonly string[]): string {
  return entries.length > 3 ? `${entries.slice(0, 3).join(', ')}…` : entries.join(', ')
}

/**
 * Pourquoi une suppression est refusée : que cela a changé depuis ce qui a été vu, et ce qui serait
 * perdu, une ligne par perte. Le même texte pour `Worktrees` et les orphelins.
 */
export async function lossMessage(git: GitAt, info: LossTarget, loss: Loss): Promise<string> {
  const named = await branchStillThere(git, info)
  const parts: (string | false)[] = [
    loss.commits.length > 0 &&
      (named && info.branch
        ? t('worktrees.lostCommits', { count: loss.commits.length, branch: info.branch })
        : t('worktrees.lostCommitsHere', { count: loss.commits.length })),
    dirtyOf(loss.changes) > 0 && t('worktrees.dirtyUnseen', { count: dirtyOf(loss.changes) }),
    loss.ignored.length > 0 &&
      t('worktrees.ignoredUnseen', { count: loss.ignored.length, files: shortList(loss.ignored) })
  ].filter(Boolean)
  const more = lossDetail(loss)
  if (more.abandoned > 0) parts.push(t('worktrees.lossAbandoned', { count: more.abandoned }))
  if (more.prOnly > 0) parts.push(t('worktrees.lossPrOnly', { count: more.prOnly }))
  for (const sub of more.submodules) {
    if (sub.count > 0)
      parts.push(t('worktrees.lossSubmodule', { count: sub.count, path: sub.path }))
  }
  return `${t('worktrees.changedSinceSeen')}\n${parts.join('\n')}`
}

/** Ce que la vue Git montre d'une mesure (`WorktreeCycle.info`) : comptes, noms, empreinte. */
export function lossView(loss: Loss): {
  lost: number
  ignored: number
  ignoredNames?: string[]
  lossPrint: string
  lossDetail: LossDetail
} {
  return {
    lost: loss.commits.length,
    ignored: loss.ignored.length,
    ...(loss.ignored.length ? { ignoredNames: loss.ignored } : {}),
    lossPrint: loss.print,
    lossDetail: lossDetail(loss)
  }
}
