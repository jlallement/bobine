/**
 * Barrière à l'exécution (fiche 316, ADR-0083 et ADR-0084 ; réduite par git light, ADR-0085) :
 * avant que l'app lance `git`, la commande est comparée à ce que l'app lance vraiment. C'est une
 * **liste blanche** : tout ce qui n'y est pas est refusé.
 * - git : options globales connues (`-C`, `--no-optional-locks`, `--literal-pathspecs`, `-c` pour
 *   quelques clés), sous-commandes que l'app lance encore (voir, committer, créer et retirer un
 *   worktree par les refus de git) ; jamais `push`, `fetch`, `merge` ni `stash` ; `config` en
 *   lecture, `submodule status` ; jamais un programme `git-<commande>` direct.
 * - gh, glab : toujours refusés.
 * Une commande refusée lève `CommandRefused` sans rien lancer. Ce que la barrière ne garde pas
 * (ADR-0084) : les commandes de préparation d'un worktree (`sh -c`) et tout ce que lance l'agent.
 */
import type { Run } from '../simulator/run'
import { toolName } from './git-platform'

export class CommandRefused extends Error {}

/**
 * Clés `-c` permises et leurs valeurs : lecture des chemins (`core.quotePath`), identité d'un
 * commit, et les deux réglages que le lanceur impose (`HARDENED`). Toute autre clé est refusée
 * (`alias.*`, `include.*`, `includeIf.*`, `core.hooksPath`, `core.sshCommand`…).
 */
const CONFIG_KEYS: Record<string, RegExp> = {
  'core.quotepath': /^(false|true)$/i,
  'user.name': /^[^\n]*$/,
  'user.email': /^[^\n]*$/,
  'core.fsmonitor': /^false$/i,
  'help.autocorrect': /^(0|false|never)$/i
}

type Rule = true | ((rest: readonly string[]) => boolean)

/** Options de lecture de `branch` ; celles qui filtrent prennent des motifs ou des commits. */
const BRANCH_READ =
  /^(--list|--show-current|--contains|--merged|--no-merged|--format=.*|-a|-r|-v|-vv)$/
const BRANCH_FILTER = new Set(['--list', '--contains', '--merged', '--no-merged'])

/**
 * `branch` : lire, ou `branch -d <nom>` (git refuse une branche non fusionnée) ; jamais `-D`, `-f`,
 * `-m`, ni la création d'une branche (`branch <nom>` sans filtre).
 */
function branchForm(rest: readonly string[]): boolean {
  if (rest[0] === '-d') return rest.length === 2 && !(rest[1] ?? '-').startsWith('-')
  const flags = rest.filter((arg) => arg.startsWith('-'))
  if (!flags.every((flag) => BRANCH_READ.test(flag))) return false
  return flags.length === rest.length || flags.some((flag) => BRANCH_FILTER.has(flag))
}

/**
 * `worktree` (fiche 329) : `add -b <branche> <dossier> <départ>`, `list`, `remove <dossier>` ;
 * jamais `--force`, `prune`, `move`, `lock`, `repair`.
 */
function worktreeForm(rest: readonly string[]): boolean {
  const [sub, ...args] = rest
  const plain = args.every((arg) => !arg.startsWith('-'))
  switch (sub) {
    case 'list':
      return args.every((arg) => arg === '--porcelain' || arg === '-z')
    case 'remove':
      return args.length === 1 && plain
    case 'add':
      return (
        args[0] === '-b' && args.length === 4 && args.slice(1).every((arg) => !arg.startsWith('-'))
      )
    default:
      return false
  }
}

/**
 * Sous-commandes que l'app lance encore (git light, ADR-0085) ; `true` : toutes leurs formes (lecture,
 * ou écriture locale du commit). Ni `push`, `fetch`, `merge`, `stash`, `reset`, `checkout`,
 * `update-ref`, ni `remote` : absents, donc refusés.
 */
const GIT_COMMANDS: Record<string, Rule> = {
  add: true,
  branch: branchForm,
  'cat-file': true,
  'check-ignore': true,
  commit: (rest) => !rest.includes('--amend'),
  diff: true,
  'diff-tree': true,
  'ls-files': true,
  log: true,
  'merge-base': true,
  'rev-list': true,
  'rev-parse': true,
  show: true,
  'show-ref': true,
  status: true,
  // Lecture seule (`symbolic-ref [-q] [--short] HEAD`) : jamais l'écriture `symbolic-ref HEAD <ref>`.
  'symbolic-ref': (rest) =>
    rest.filter((arg) => !arg.startsWith('-')).length === 1 &&
    rest.every((arg) => !arg.startsWith('-') || ['-q', '--quiet', '--short'].includes(arg)),
  worktree: worktreeForm,
  config: (rest) => ['--get', '--get-all', '--get-regexp', '--list', '-l'].includes(rest[0] ?? ''),
  submodule: (rest) => rest[0] === 'status'
}

function assertGit(args: readonly string[]): void {
  let i = 0
  for (; i < args.length; i++) {
    const arg = args[i] ?? ''
    if (!arg.startsWith('-')) break
    if (arg === '--no-optional-locks' || arg === '--literal-pathspecs') continue
    if (arg === '--version' && args.length === 1) return
    if (arg === '-C') {
      i++
      continue
    }
    if (arg === '-c') {
      assertConfigPair(args[++i] ?? '')
      continue
    }
    // `--attr-source`, `--config-env`, `--exec-path`, `-cclé=…` collé… : inconnu, refusé.
    refuse(`git ${arg}`)
  }
  const command = args[i] ?? ''
  const rest = args.slice(i + 1)
  // Git light (ADR-0085) : ni `push` ni `fetch`, absents de la liste blanche.
  const rule = Object.hasOwn(GIT_COMMANDS, command) ? GIT_COMMANDS[command] : undefined
  if (!rule || (rule !== true && !rule(rest))) refuse(`git ${[command, ...rest].join(' ')}`)
}

function assertConfigPair(pair: string): void {
  const at = pair.indexOf('=')
  const key = (at < 0 ? pair : pair.slice(0, at)).trim().toLowerCase()
  const allowed = Object.hasOwn(CONFIG_KEYS, key) ? CONFIG_KEYS[key] : undefined
  if (at < 0 || !allowed || !allowed.test(pair.slice(at + 1))) refuse(`git -c ${pair}`)
}

function refuse(raw: string): never {
  // Jamais un mot de passe ou un jeton d'adresse à l'écran ni au journal (revue B du plan F1).
  const what = raw.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi, '$1***@')
  throw new CommandRefused(
    `Commande refusée par Bobine (rien n'est jamais supprimé ni forcé sur un dépôt distant) : ${what}`
  )
}

/** Vérifie une commande avant de la lancer : git gardé, gh et glab refusés ; les autres passent. */
export function assertAllowed(file: string, args: readonly string[]): void {
  const name = toolName(file)
  // `git-push`, `git-receive-pack`… lancés directement : jamais.
  if (name.startsWith('git-')) refuse(name)
  if (name === 'git') assertGit(args)
  // Git light (ADR-0085) : Bobine ne lance plus ni gh ni glab.
  else if (name === 'gh' || name === 'glab') refuse(`${name} ${args.join(' ')}`)
}

/** Le lanceur gardé : une commande refusée ne part jamais. */
export function guarded(run: Run): Run {
  return (file, args, options) => {
    assertAllowed(file, args)
    return run(file, args, options)
  }
}

/**
 * Réglages imposés à chaque git de l'app, devant la commande (revue A v3, B1) : pas de commande
 * corrigée d'office (`help.autocorrect`), pas de programme de surveillance lancé par un simple
 * `status` (`core.fsmonitor`, réglable par l'agent dans le dépôt).
 */
export const HARDENED: readonly string[] = [
  '-c',
  'core.fsmonitor=false',
  '-c',
  'help.autocorrect=0'
]

/** Le lanceur de git de l'app : réglages imposés devant chaque commande git (après la barrière). */
export function hardenedGit(run: Run, isGit: (file: string) => boolean): Run {
  return (file, args, options) =>
    isGit(file) && !(args.length === 1 && args[0] === '--version')
      ? run(file, [...HARDENED, ...args], options)
      : run(file, args, options)
}
