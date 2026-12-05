/**
 * File git par dépôt (fiche 138) : plusieurs conversations, la relecture de l'état git et une fusion
 * lancent git dans le même dépôt ; sans ordre, l'une échoue sur `index.lock`. Les commandes qui
 * écrivent passent une à une ; les lectures passent ensemble, jamais pendant une écriture. Premier
 * arrivé, premier servi : une lecture arrivée derrière une écriture en attente attend son tour (la
 * relecture périodique ne peut pas affamer une fusion). Un verrou laissé par un autre processus
 * (l'agent qui committe, l'utilisateur dans son terminal) vaut une relance, une seule.
 * N'importe pas `electron`.
 */
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { t } from 'i18next'
import { delay } from '../delay'
import { isDirectory } from '../is-directory'
import { launchSystem, type ProcessSystem } from '../process-launch'
import { runCommand, type Run, type RunResult } from '../simulator/run'
import { isGitProgram, windowsGitConfig } from './git-platform'
import { guarded, hardenedGit } from './command-guard'

export type GitKind = 'read' | 'write'

/** Verrou lecteurs / rédacteur, dans l'ordre d'arrivée. */
export class GitQueue {
  private readers = 0
  private writing = false
  private readonly waiting: Array<{ kind: GitKind; start: () => void }> = []

  run<T>(kind: GitKind, task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.waiting.push({
        kind,
        start: () => {
          void Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(() => this.done(kind))
        }
      })
      this.pump()
    })
  }

  private done(kind: GitKind): void {
    if (kind === 'write') this.writing = false
    else this.readers--
    this.pump()
  }

  private pump(): void {
    while (!this.writing) {
      const next = this.waiting[0]
      if (!next || (next.kind === 'write' && this.readers > 0)) return
      this.waiting.shift()
      if (next.kind === 'write') this.writing = true
      else this.readers++
      next.start()
    }
  }
}

/** Sous-commandes qui ne font que lire (le reste compte comme une écriture, par prudence). */
const READ_COMMANDS = new Set([
  'status',
  'diff',
  'show',
  'log',
  'rev-parse',
  'rev-list',
  'ls-files',
  'ls-tree',
  'merge-base',
  'cat-file',
  'for-each-ref',
  'show-ref',
  'describe',
  'name-rev',
  'check-ignore',
  'blame',
  'grep',
  'var',
  'version'
])

/** Options globales de git suivies d'une valeur (`git -C dossier status`). */
const VALUED_OPTIONS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace'])

/** Écriture ou lecture, et dossier où git travaille (`cwd`, déplacé par `-C`). */
export function gitCall(args: string[], cwd: string): { kind: GitKind; dir: string } {
  let dir = cwd
  let i = 0
  for (; i < args.length; i++) {
    const arg = args[i] ?? ''
    if (VALUED_OPTIONS.has(arg)) {
      if (arg === '-C' && args[i + 1] !== undefined) dir = resolve(dir, args[i + 1] ?? '')
      i++
    } else if (!arg.startsWith('-')) break
  }
  const command = args[i] ?? ''
  const rest = args.slice(i + 1)
  return { kind: readOnly(command, rest) ? 'read' : 'write', dir }
}

function readOnly(command: string, rest: string[]): boolean {
  if (READ_COMMANDS.has(command)) return true
  const [sub] = rest
  switch (command) {
    case 'worktree':
      return sub === 'list'
    case 'stash':
      return sub === 'list' || sub === 'show'
    case 'config':
      return rest.some((a) => ['--get', '--get-all', '--get-regexp', '--list', '-l'].includes(a))
    case 'remote':
      return sub === undefined || sub === '-v' || sub === 'get-url' || sub === 'show'
    case 'branch':
      return rest.length === 0 || rest.includes('--show-current') || rest.includes('--list')
    case 'symbolic-ref':
      // `symbolic-ref HEAD` lit ; `symbolic-ref HEAD refs/heads/x` ou `--delete` écrit.
      return (
        !rest.some((a) => a === '-d' || a === '--delete') &&
        rest.filter((a) => !a.startsWith('-')).length <= 1
      )
    default:
      return false
  }
}

/**
 * Clé de la file d'un dossier : le dossier git commun du dépôt. Un worktree (`.git` est un fichier
 * `gitdir: …`, qui mène à `commondir`) partage ainsi la file de son dépôt principal : les fusions
 * (ADR-0022) touchent les deux. Hors dépôt : le dossier lui-même.
 */
export function repoKeyOf(dir: string): string {
  const start = resolve(dir)
  for (let current = start; ; current = dirname(current)) {
    const dotGit = join(current, '.git')
    try {
      const info = statSync(dotGit)
      if (info.isDirectory()) return realpathSync(dotGit)
      const pointer = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'))?.[1]?.trim()
      if (pointer) {
        const gitDir = isAbsolute(pointer) ? pointer : resolve(current, pointer)
        let common = gitDir
        try {
          common = resolve(gitDir, readFileSync(join(gitDir, 'commondir'), 'utf8').trim())
        } catch {
          // Pas un worktree (sous-module) : son propre dossier git.
        }
        return realpathSync(common)
      }
    } catch {
      // Pas de `.git` ici : on remonte.
    }
    if (dirname(current) === current) return start
  }
}

/**
 * Messages de git en anglais (fiche 145) : l'app lit sa sortie (« not a git repository », verrou,
 * « Aborting »), traduite sous Linux selon la langue de l'utilisateur. `LANGUAGE` passe avant
 * `LC_ALL` et `LANG` pour les seuls messages (gettext), sans changer le jeu de caractères des
 * hooks du dépôt ; `C` : pas de traduction. Sans effet sur le git d'Apple, jamais traduit.
 */
export function gitEnv(
  env: NodeJS.ProcessEnv,
  system: ProcessSystem = launchSystem()
): NodeJS.ProcessEnv {
  // `GIT_TERMINAL_PROMPT=0` (fiche 195) : sans terminal, git échoue vite au lieu d'attendre un nom
  // d'utilisateur ou un mot de passe que personne ne tapera.
  const base = { ...withoutInjectedConfig(env), LANGUAGE: 'C', GIT_TERMINAL_PROMPT: '0' }
  return system === 'posix' ? base : windowsGitEnv(base)
}

/**
 * Les variables `GIT_*` de l'environnement que l'app garde (fiche 316 ; revue A v3, B1 ; revue
 * finale B 2, F2) : une **liste blanche**. Toute autre `GIT_*` est retirée — elle pourrait changer
 * le dépôt ou les références visés (`GIT_DIR`, `GIT_WORK_TREE`, `GIT_COMMON_DIR`,
 * `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`, `GIT_ALTERNATE_OBJECT_DIRECTORIES`,
 * `GIT_NAMESPACE`…), ou passer une configuration (`GIT_CONFIG_COUNT`, `GIT_CONFIG_PARAMETERS`,
 * `GIT_CONFIG_SYSTEM`…). Restent la configuration de l'utilisateur (`GIT_CONFIG_GLOBAL`,
 * `GIT_CONFIG_NOSYSTEM`), son identité, et ses choix de connexion (SSH, mot de passe, proxy,
 * certificats), qui ne visent ni un autre dépôt ni d'autres références.
 */
const KEPT_GIT_ENV = new Set([
  'GIT_CONFIG_GLOBAL',
  'GIT_CONFIG_NOSYSTEM',
  'GIT_AUTHOR_NAME',
  'GIT_AUTHOR_EMAIL',
  'GIT_AUTHOR_DATE',
  'GIT_COMMITTER_NAME',
  'GIT_COMMITTER_EMAIL',
  'GIT_COMMITTER_DATE',
  'GIT_SSH',
  'GIT_SSH_COMMAND',
  'GIT_SSH_VARIANT',
  'GIT_ASKPASS',
  'GIT_PROXY_COMMAND',
  'GIT_PROXY_SSL_CAINFO',
  'GIT_SSL_CAINFO',
  'GIT_SSL_CAPATH',
  'GIT_SSL_CERT',
  'GIT_SSL_KEY',
  'GIT_SSL_NO_VERIFY',
  'GIT_TERMINAL_PROMPT',
  'GIT_PAGER',
  'GIT_EDITOR',
  'GIT_TRACE',
  'GIT_TRACE_REDACT',
  'GIT_TRACE2',
  'GIT_TRACE2_EVENT',
  'GIT_TRACE2_PERF',
  'GIT_CURL_VERBOSE'
])

function withoutInjectedConfig(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => {
      const name = key.toUpperCase()
      // `GIT_HTTP_*` : réglages de connexion HTTP de l'utilisateur (revue B du plan F2).
      return !name.startsWith('GIT_') || KEPT_GIT_ENV.has(name) || name.startsWith('GIT_HTTP_')
    })
  )
}

/**
 * Git for Windows (fiche 229) : WINDOWS_LANGUAGE_NOTE. Chemins longs (`windowsGitConfig`).
 */
function windowsGitEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return windowsGitConfig(env)
}

/**
 * git absent (fiche 195) : `spawn git ENOENT`, ou le git d'Apple sans ses outils de ligne de
 * commande (« invalid active developer path »). Message clair à la place, pour l'utilisateur.
 * Le programme est `git` seul ou un chemin qui finit par `/git` ou `\git.exe`, espaces comprises
 * (`C:\Program Files\Git\…\git.exe`, fiche 272) ; `gitk` ou `/usr/bin/digit` ne comptent pas.
 */
const GIT_MISSING =
  /\bspawn (?:[^\n]*[\\/])?git(?:\.exe)? ENOENT\b|xcrun: error: invalid active developer path/i

export function explainMissingGit(
  result: RunResult,
  system: ProcessSystem = launchSystem(),
  cwd?: string
): RunResult {
  if (result.code === 0 || !GIT_MISSING.test(result.stderr)) return result
  // `spawn git ENOENT` vient aussi d'un dossier de travail disparu : git est là, c'est le dossier
  // qui manque (fiche 272, recette : « git est introuvable » pour un projet déplacé).
  if (cwd && !isDirectory(cwd)) return { ...result, stderr: missingFolderMessage(cwd) }
  return { ...result, stderr: missingGitMessage(system) }
}

/** Dossier où git devait tourner, disparu (déplacé, supprimé). */
export function missingFolderMessage(folder: string): string {
  return t('git.folderMissing', { folder })
}

/** git introuvable : outils d'Apple sur Unix (comme avant), Git for Windows sous Windows. */
export function missingGitMessage(system: ProcessSystem = launchSystem()): string {
  return t(system === 'windows' ? 'git.missingWindows' : 'git.missing')
}

/** `Run` dont les commandes git parlent anglais (`gitEnv`) ; les autres passent tout droit. */
export function withGitLanguage(
  run: Run,
  env: () => NodeJS.ProcessEnv = () => process.env,
  isGit: (file: string) => boolean = (file) => isGitProgram(file)
): Run {
  return (file, args, options = {}) =>
    isGit(file)
      ? run(file, args, { ...options, env: gitEnv(options.env ?? env()) }).then((result) =>
          explainMissingGit(result, launchSystem(), options.cwd)
        )
      : run(file, args, options)
}

/** Verrou de git pris par un autre processus (`index.lock`, verrou d'une référence…). */
export const LOCKED = /Unable to create '[^']+\.lock': File exists/

export interface QueuedGitOptions {
  /** Commandes concernées (par défaut : le programme `git`). */
  isGit?: (file: string) => boolean
  /** Attente avant de relancer une commande refusée par un verrou. */
  retryDelayMs?: number
  keyOf?: (dir: string) => string
}

/**
 * `Run` qui fait passer les commandes git par la file de leur dépôt ; les autres (`gh`…) passent
 * tout droit. Une commande refusée par un verrou est relancée une fois ; si elle échoue encore, son
 * erreur est rendue telle quelle (montrée en entier par `gitError`, fiche 123).
 */
export function queuedGit(run: Run, options: QueuedGitOptions = {}): Run {
  const isGit = options.isGit ?? ((file: string) => isGitProgram(file))
  const retryDelayMs = options.retryDelayMs ?? 400
  const keyOf = options.keyOf ?? repoKeyOf
  // Une file par dépôt rencontré, gardée : il y en a peu.
  const queues = new Map<string, GitQueue>()
  return (file, args, runOptions = {}) => {
    if (!isGit(file)) return run(file, args, runOptions)
    const { kind, dir } = gitCall(args, runOptions.cwd ?? process.cwd())
    const key = keyOf(dir)
    let queue = queues.get(key)
    if (!queue) queues.set(key, (queue = new GitQueue()))
    // Une lecture ne prend jamais `index.lock` au passage (rafraîchissement de l'index) : elle ne
    // fait pas échouer le commit de l'agent ou de l'utilisateur lancé au même moment.
    const command =
      kind === 'read' && !args.includes('--no-optional-locks')
        ? ['--no-optional-locks', ...args]
        : args
    return queue.run(kind, async (): Promise<RunResult> => {
      const first = await run(file, command, runOptions)
      if (first.code === 0 || !LOCKED.test(first.stderr)) return first
      await delay(retryDelayMs, { unref: true })
      return run(file, command, runOptions)
    })
  }
}

/** git sans file d'attente, messages en anglais : ce que les essais sur un vrai dépôt lancent. */
/** Fiche 316 (ADR-0084) : toute commande de l'app passe par la barrière (gh, glab refusés, ADR-0085). */
export const gitCommand: Run = guarded(hardenedGit(withGitLanguage(runCommand), isGitProgram))

/** Les commandes git du main, toutes par la même file (`index.ts`), messages en anglais. */
export const gitRun: Run = queuedGit(gitCommand)
