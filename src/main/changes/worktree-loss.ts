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
import { basename, join, sep } from 'node:path'
import { t } from 'i18next'
import type { LossDetail } from '@shared/worktree-cycle'
import { gitError } from './git-errors'
import { startFolder, storageRepo } from './worktree-folders'
import {
  branchExists,
  historyLoss,
  isDir,
  knownCommits,
  lostCommits,
  nestedRepos,
  offBranchCommits,
  submoduleLoss,
  type GitAt,
  type LossTarget,
  type RepoLoss,
  type SubmoduleLoss
} from './worktree-loss-history'

export {
  branchExists,
  knownCommits,
  lostCommits,
  lostRevisions,
  worktreeHead,
  type GitAt,
  type LossTarget
} from './worktree-loss-history'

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
  /**
   * Sous-modules peuplés du worktree : leurs commits gardés nulle part ailleurs, leurs
   * modifications et leurs fichiers ignorés (revue A v2 D3, v3 P2).
   */
  submodules: SubmoduleLoss[]
  /** Parmi `commits`, ceux qui ne sont sur aucune branche (tête détachée, revue C v3 D4). */
  offBranch: string[]
  /** La branche de Bobine existe encore (sinon, aucune branche n'est supprimée). */
  branchKept: boolean
  /** Dépôts git imbriqués non déclarés, et leurs commits (revue A v3 P3). */
  repos: RepoLoss[]
  /**
   * Taille et date de chaque fichier modifié ou ignoré (revue B v3 D1) : un fichier réécrit après
   * l'affichage change l'empreinte. Jamais montrés.
   */
  stamps: string[]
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
  '.gradle',
  // Revue B v3 (D4) : d'autres dossiers courants refaits par une commande.
  'Pods',
  'vendor',
  '.dart_tool',
  '.svelte-kit',
  '.angular',
  '.parcel-cache',
  'coverage',
  '.tox',
  '.mypy_cache',
  '.expo'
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

const zEntries = (buffer: Buffer) => buffer.toString('utf8').split('\0').filter(Boolean)

/** L'empreinte de ce qui est montré : mêmes entrées, même hash ; l'ordre ne compte pas. */
export function lossPrint(loss: Omit<Loss, 'print'>): string {
  const hash = createHash('sha256')
  const subs = loss.submodules.map(
    (m) =>
      `${m.path}:${[...m.commits].sort().join(',')}:${[...m.changes].sort().join(',')}:${[...m.ignored].sort().join(',')}`
  )
  const repos = loss.repos.map((r) => `${r.path}:${r.commits}`)
  for (const list of [
    loss.commits,
    loss.changes,
    loss.ignored,
    loss.regenerable,
    loss.abandoned,
    loss.prOnly,
    subs,
    repos,
    loss.stamps
  ]) {
    hash.update(`${[...list].sort().join('\0')}\0\0`)
  }
  hash.update(loss.missing ? 'absent' : 'present')
  return hash.digest('hex').slice(0, 32)
}

/**
 * L'empreinte par partie (commits ; fichiers, avec leur taille et leur date ; journal et PR ;
 * sous-modules et dépôts imbriqués) ; une partie vide vaut `''`. L'interface s'en sert pour savoir
 * si une relecture ne fait que **retirer** des parties montrées (rien de neuf à perdre) : elle peut
 * alors confirmer la relecture sans redemander (e2e `worktree-cycle`).
 */
export function lossParts(loss: Omit<Loss, 'print'>): Record<string, string> {
  const part = (lists: readonly (readonly string[])[]) => {
    if (lists.every((list) => list.length === 0)) return ''
    const hash = createHash('sha256')
    for (const list of lists) hash.update(`${[...list].sort().join('\0')}\0\0`)
    return hash.digest('hex').slice(0, 16)
  }
  const subs = loss.submodules.map(
    (m) =>
      `${m.path}:${[...m.commits].sort().join(',')}:${[...m.changes].sort().join(',')}:${[...m.ignored].sort().join(',')}`
  )
  return {
    commits: part([loss.commits]),
    files: part([loss.changes, loss.ignored, loss.regenerable, loss.stamps]),
    history: part([loss.abandoned, loss.prOnly]),
    modules: part([subs, loss.repos.map((r) => `${r.path}:${r.commits}`)])
  }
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
export function ignoredEntries(
  git: GitAt,
  info: LossTarget
): Promise<{ ignored: string[]; regenerable: string[] }> {
  return ignoredUnder(git, info.path, startFolder(info))
}

/** Les fichiers ignorés de `dir`, comparés à ceux de `from` (le même dossier au départ). */
async function ignoredUnder(
  git: GitAt,
  dir: string,
  from: string
): Promise<{ ignored: string[]; regenerable: string[] }> {
  const result = await git(dir, [...IGNORED_ARGS])
  if (result.code !== 0) throw new Error(gitError(result.stderr) || t('git.statusFailed'))
  const ignored: string[] = []
  const regenerable: string[] = []
  for (const entry of zEntries(result.stdout)) {
    const name = entry.replace(/[/\\]+$/, '')
    const here = join(dir, name)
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
      // Noms montrés et comparés avec `/`, comme git, sous Windows aussi (`join` y met des `\`).
      else if (!(await disposable(join(here, path), join(there, path)))) {
        found.push(`${rel}/${path.split(sep).join('/')}`)
      }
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
  const known = await knownCommits(git, storageRepo(info), kept)
  const commits = await lostCommits(git, info, known)
  const missing = !isDir(info.path)
  const changes = missing ? [] : await changedEntries(git, info.path)
  const { ignored, regenerable } = missing
    ? { ignored: [], regenerable: [] }
    : await ignoredEntries(git, info)
  const { abandoned, prOnly } = await historyLoss(git, info, missing ? [] : known, commits)
  const submodules = missing
    ? []
    : await submoduleLoss(git, info, async (dir, from) => {
        const found = await ignoredUnder(git, dir, from)
        return [...found.ignored, ...found.regenerable]
      })
  const repos = missing ? [] : await nestedRepos(git, info.path, changes)
  const off = new Set(missing ? [] : await offBranchCommits(git, info))
  const offBranch = commits.filter((commit) => off.has(commit))
  const branchKept = await branchExists(git, storageRepo(info), info.branch)
  const stamps = missing ? [] : stampsOf(info.path, [...pathsOf(changes), ...ignored])
  const loss = {
    commits,
    changes,
    ignored,
    regenerable,
    abandoned,
    prOnly,
    submodules,
    repos,
    stamps,
    offBranch,
    branchKept,
    missing
  }
  return { ...loss, print: lossPrint(loss) }
}

/** Les chemins d'entrées de `status -z` (`XY chemin`, l'origine d'un renommage à part). */
function pathsOf(changes: readonly string[]): string[] {
  return changes.map((entry) => (/^.. /.test(entry) ? entry.slice(3) : entry))
}

/** `chemin@taille:date` de chaque chemin ; absent : `chemin@absent`. */
function stampsOf(root: string, paths: readonly string[]): string[] {
  return paths.map((path) => {
    try {
      const stats = lstatSync(join(root, path.replace(/[/\\]+$/, '')))
      return `${path}@${stats.size}:${Math.round(stats.mtimeMs)}`
    } catch {
      return `${path}@absent`
    }
  })
}

/** Rien à perdre : ni commit, ni modification, ni fichier ignoré, ni dépôt imbriqué. */
export function nothingToLose(
  loss: Pick<
    Loss,
    'commits' | 'changes' | 'ignored' | 'abandoned' | 'prOnly' | 'submodules' | 'repos'
  >
): boolean {
  return (
    loss.commits.length === 0 &&
    loss.changes.length === 0 &&
    loss.ignored.length === 0 &&
    loss.abandoned.length === 0 &&
    loss.prOnly.length === 0 &&
    loss.repos.length === 0 &&
    loss.submodules.every(
      (m) => m.commits.length === 0 && m.changes.length === 0 && m.ignored.length === 0
    )
  )
}

/* ----- Copies du départ ----- */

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
    submodules: loss.submodules.map((m) => ({
      path: m.path,
      count: m.commits.length,
      files: dirtyOf(m.changes) + m.ignored.length
    })),
    repos: loss.repos,
    regenerable: loss.regenerable
  }
}

/** Les fichiers modifiés dans les 30 dernières secondes, d'après leurs `stamps` (`chemin@taille:date`). */
function recentlyWritten(stamps: readonly string[], now = Date.now()): string[] {
  return stamps.flatMap((stamp) => {
    const at = stamp.lastIndexOf('@')
    const date = Number(stamp.slice(at + 1).split(':')[1])
    return at > 0 && Number.isFinite(date) && now - date < 30_000 ? [stamp.slice(0, at)] : []
  })
}

/** Quelques noms, pour un message. */
function shortList(entries: readonly string[]): string {
  return entries.length > 3 ? `${entries.slice(0, 3).join(', ')}…` : entries.join(', ')
}

/**
 * Pourquoi une suppression est refusée : que cela a changé depuis ce qui a été vu, et ce qui serait
 * perdu, une ligne par perte. Le même texte pour `Worktrees` et les orphelins.
 */
export async function lossMessage(
  git: GitAt,
  info: LossTarget,
  loss: Loss,
  shown = true
): Promise<string> {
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
    if (sub.files > 0)
      parts.push(t('worktrees.lossSubmoduleFiles', { count: sub.files, path: sub.path }))
  }
  for (const repo of more.repos) {
    parts.push(t('worktrees.lossRepo', { count: repo.commits, path: repo.path }))
  }
  // Revue B v4 N5 : un fichier qu'un programme écrit encore (journal d'un serveur) change à chaque
  // mesure : il est nommé, pour que l'utilisateur arrête ce programme. La suppression reste refusée
  // tant qu'il bouge (le plus sûr : on ne sait pas ce qu'il écrira ensuite).
  const moving = recentlyWritten(loss.stamps)
  if (shown && moving.length > 0) {
    parts.unshift(t('worktrees.stillWriting', { count: moving.length, files: shortList(moving) }))
  }
  // Revue B v3 D10 : « a changé depuis ce que vous avez vu » seulement si quelque chose a été vu.
  const lead = shown ? t('worktrees.changedSinceSeen') : t('worktrees.lossUnseen')
  return `${lead}\n${parts.join('\n')}`
}

/** Ce que la vue Git montre d'une mesure (`WorktreeCycle.info`) : comptes, noms, empreinte. */
export function lossView(loss: Loss): {
  lost: number
  ignored: number
  ignoredNames?: string[]
  lossPrint: string
  lossParts: Record<string, string>
  lossDetail: LossDetail
} {
  return {
    lost: loss.commits.length,
    ignored: loss.ignored.length,
    ...(loss.ignored.length ? { ignoredNames: loss.ignored } : {}),
    lossPrint: loss.print,
    lossParts: lossParts(loss),
    lossDetail: lossDetail(loss)
  }
}
