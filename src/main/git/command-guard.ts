/**
 * Barrière à l'exécution (fiche 316, ADR-0083 et ADR-0084 ; réduite par git light, ADR-0085) :
 * avant que l'app lance `git`, la commande est comparée à ce que l'app lance vraiment. C'est une
 * **liste blanche** : tout ce qui n'y est pas est refusé.
 * - git : options globales connues (`-C`, `--no-optional-locks`, `--literal-pathspecs`, `-c` pour
 *   quelques clés), sous-commandes que l'app lance ; jamais `push` ni `fetch` ; `config` en
 *   lecture, `submodule status`, `remote` en lecture ; jamais un programme `git-<commande>` direct.
 * - gh, glab : toujours refusés.
 * Une commande refusée lève `CommandRefused` sans rien lancer. Ce que la barrière ne garde pas
 * (ADR-0084) : les commandes de préparation d'un worktree (`sh -c`) et tout ce que lance l'agent.
 */
import type { Run } from '../simulator/run'
import { toolName } from './git-platform'

export class CommandRefused extends Error {}

/** Nom d'un dépôt distant : jamais une option, une URL forcée ou un chemin `.`. */
const REMOTE = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/
const SHA = /^[0-9a-f]{40,64}$/
/**
 * Nom d'un dépôt distant placé après `--` (fiche 312, revue R1) : git le lit alors comme un nom ;
 * jamais une URL (`:`), un chemin (`/`, `.`, `..`, `\\`) ni un blanc (revue finale B, R5).
 */
const REMOTE_AFTER_DASHES = /^(?![./])(?!.*\.\.)[^\s:\\]+$/

/** `remote get-url [--push] [--] <distant>` : lecture d'une adresse, rien d'autre. */
function allowedGetUrl(rest: readonly string[]): boolean {
  const args = rest[0] === '--push' ? rest.slice(1) : [...rest]
  if (args.length === 1) return REMOTE.test(args[0] ?? '')
  return args.length === 2 && args[0] === '--' && REMOTE_AFTER_DASHES.test(args[1] ?? '')
}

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

/** Sous-commandes que l'app lance ; `true` : toutes leurs formes (elles n'écrivent qu'en local). */
const GIT_COMMANDS: Record<string, Rule> = {
  add: true,
  branch: true,
  'cat-file': true,
  'check-ignore': true,
  checkout: true,
  commit: true,
  'commit-tree': true,
  diff: true,
  'diff-tree': true,
  'for-each-ref': true,
  'hash-object': true,
  'ls-files': true,
  // Lecture d'un arbre (fichiers non suivis d'une mise de côté, chasse 1.4 dev F2) : seulement
  // `ls-tree [-r] [-z] [--name-only] <arbre>`.
  'ls-tree': (rest) => {
    const options = rest.slice(0, -1)
    const tree = rest.at(-1) ?? ''
    return (
      options.every((arg) => arg === '-r' || arg === '-z' || arg === '--name-only') &&
      new Set(options).size === options.length &&
      /^[0-9A-Za-z^~._/-]+$/.test(tree) &&
      !tree.startsWith('-')
    )
  },
  log: true,
  merge: true,
  'merge-base': true,
  reset: true,
  'rev-list': true,
  'rev-parse': true,
  rm: true,
  show: true,
  'show-ref': true,
  // Fiche 316 (revue B, P4), zéro perte : seulement les formes que l'app emploie. Jamais `clear`
  // ni `pop` (une remise en conflit garderait ou perdrait l'entrée), ni `drop` d'une autre forme.
  stash: (rest) => stashForm(rest),
  status: true,
  'symbolic-ref': true,
  'update-ref': true,
  // L'arbre de l'index, pour le commit de fusion fait base d'abord (recette 1.4, j3) : sans option.
  'write-tree': (rest) => rest.length === 0,
  // Jamais `prune` (revue finale A 2, G1) : il oublie tous les worktrees absents, pas un seul.
  worktree: (rest) => rest[0] !== 'prune',
  config: (rest) => ['--get', '--get-all', '--get-regexp', '--list', '-l'].includes(rest[0] ?? ''),
  submodule: (rest) => rest[0] === 'status',
  remote: (rest) =>
    rest.length === 0 ||
    (rest.length === 1 && rest[0] === '-v') ||
    (rest[0] === 'get-url' && allowedGetUrl(rest.slice(1)))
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

/** Options de `stash push` que l'app emploie ; `-m` prend une valeur. */
const STASH_PUSH = new Set(['--include-untracked', '-u', '-q', '--quiet'])

/**
 * Les formes de `git stash` permises (fiche 316) : `push [-u] [-q] [-m <message>] [-- <chemins>]`,
 * `apply [--index] <hash>`, `drop [-q] stash@{N}`, `list [--format=…]`, `show …` (lecture).
 */
function stashForm(rest: readonly string[]): boolean {
  const [sub, ...args] = rest
  switch (sub) {
    case 'push': {
      for (let i = 0; i < args.length; i++) {
        const arg = args[i] ?? ''
        if (arg === '--') return true
        if (arg === '-m' && i + 1 < args.length) i++
        else if (!STASH_PUSH.has(arg)) return false
      }
      return true
    }
    case 'apply': {
      const hash = args.at(-1) ?? ''
      const options = args.slice(0, -1)
      return SHA.test(hash) && options.every((arg) => arg === '--index')
    }
    case 'drop': {
      const ref = args.at(-1) ?? ''
      const options = args.slice(0, -1)
      return (
        /^stash@\{\d+\}$/.test(ref) && options.every((arg) => arg === '-q' || arg === '--quiet')
      )
    }
    case 'list':
      return args.every((arg) => arg.startsWith('--format='))
    case 'show':
      return true
    default:
      return false
  }
}
