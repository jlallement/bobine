/**
 * Barrière à l'exécution (fiche 316, ADR-0083 et ADR-0084, revues A v2 D7 et v3 B1, B2) : avant
 * que l'app lance `git`, `gh` ou `glab`, la commande est comparée à ce que l'app lance vraiment.
 * C'est une **liste blanche** : tout ce qui n'y est pas est refusé.
 * - git : options globales connues (`-C`, `--no-optional-locks`, `--literal-pathspecs`, `-c` pour
 *   quelques clés), sous-commandes que l'app lance ; `push` seulement sous les formes de
 *   `allowedPush` (« Ouvrir une PR », « Pousser », « Publier la branche ») : toute poussée permise
 *   nomme sa destination, `refs/heads/<b>:refs/heads/<b>` sans `+` (revue A v4 : sans refspec, git
 *   prendrait destination et forçage dans `remote.<distant>.push`), `fetch` seulement d'un commit,
 *   `config` en lecture, `submodule status`, `remote` en lecture ; jamais un programme
 *   `git-<commande>` direct.
 * - gh, glab : les formes exactes que l'app lance (comme `pushBranch`) ; une option courte
 *   groupée ou inconnue est refusée.
 * Une commande refusée lève `CommandRefused` sans rien lancer. Ce que la barrière ne garde pas
 * (ADR-0084) : les commandes de préparation d'un worktree (`sh -c`) et tout ce que lance l'agent.
 */
import type { Run } from '../simulator/run'
import { toolName } from './git-platform'

export class CommandRefused extends Error {}

/** Branches que Bobine pousse : celles qu'elle crée (`bobine/…`, `bob/…` d'avant la fiche 096). */
const OWN_BRANCH = /^(bobine|bob)\/[A-Za-z0-9._/-]+$/
/** Nom d'un dépôt distant : jamais une option, une URL forcée ou un chemin `.`. */
const REMOTE = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/
const SHA = /^[0-9a-f]{40,64}$/
/**
 * Nom d'un dépôt distant placé après `--` (fiche 312, revue R1) : git le lit alors comme un nom,
 * même `--force` ; jamais une URL (`:`), un chemin (`/`, `.`, `..`, `\\`) ni un blanc (revue finale
 * B, R5). Que ce soit un distant **configuré**, le lanceur gardé le vérifie (`guarded`).
 */
const REMOTE_AFTER_DASHES = /^(?![./])(?!.*\.\.)[^\s:\\]+$/
/**
 * Une branche de l'utilisateur, telle que « Pousser » et « Publier » (fiche 312) la nomment : rien
 * qui change le sens d'une refspec (`+`, `:`, `*`), ni ce que `git check-ref-format` refuse.
 */
const USER_BRANCH =
  /^(?![-/.])(?!.*(\.\.|@\{|\/\/|\/\.|\.lock$|[/.]$))[^\s~^:?*[\\+\x00-\x1f\x7f]+$/
/**
 * Ce que « Pousser » et « Publier » ajoutent (fiche 312, contre-revue v3, 3) : la branche, rien
 * d'autre — ni les étiquettes de `push.followTags`, ni les sous-modules de `push.recurseSubmodules`
 * (`check` refuse s'il leur manque des commits sur leur distant, sans rien pousser d'autre).
 */
const ONLY_THE_BRANCH = [
  '--porcelain',
  '--no-follow-tags',
  '--recurse-submodules=check',
  // `remote.<r>.receivepack` du dépôt ne lance jamais rien (revue finale B 2, F1) : l'option en
  // ligne de commande passe devant (un `-c` ne le ferait pas : git garde la première valeur).
  '--receive-pack=git-receive-pack'
]

/** `refs/heads/<b>:refs/heads/<b>`, sans `+` : la branche dont c'est la refspec, sinon rien. */
function sameBranchRefspec(refspec: string): string | undefined {
  const [source = '', target, ...extra] = refspec.split(':')
  const branch = source.replace(/^refs\/heads\//, '')
  return extra.length === 0 && source === `refs/heads/${branch}` && target === source
    ? branch
    : undefined
}

/**
 * La seule forme de poussée que l'app lance (ADR-0083, ADR-0084 ; revue finale B, R1, R2) :
 * `-c push.pushOption= push --porcelain --no-follow-tags --recurse-submodules=check [-u] --
 * <distant> refs/heads/<b>:refs/heads/<b>`. Les options de poussée du dépôt sont vidées (sinon
 * GitLab fusionnerait d'office ou supprimerait la branche), la branche part seule (ni étiquettes,
 * ni sous-modules), le distant est un nom après `--`, la refspec est explicite, sans `+`.
 * `cleared` : `-c push.pushOption=` vide est passé avant la commande ; sans lui, refusé.
 */
function allowedPush(rest: readonly string[], cleared: boolean): boolean {
  if (!cleared || !ONLY_THE_BRANCH.every((flag, i) => rest[i] === flag)) return false
  const tail = rest.slice(ONLY_THE_BRANCH.length)
  const [dashes, remote = '', refspec = '', ...more] = tail[0] === '-u' ? tail.slice(1) : tail
  const branch = sameBranchRefspec(refspec)
  return (
    dashes === '--' &&
    more.length === 0 &&
    REMOTE_AFTER_DASHES.test(remote) &&
    !!branch &&
    USER_BRANCH.test(branch)
  )
}

/**
 * Le gel du distant d'une poussée (revue finale B 2, F1), dans cet ordre exact :
 * `remote.<r>.url=` puis `remote.<r>.url=<U>`, `remote.<r>.pushurl=` puis `remote.<r>.pushurl=<U>`
 * — la même adresse `<U>` lue juste avant, les listes
 * remises à zéro (git 2.46 et plus) ; `<r>` est le distant nommé après `--`, à la casse près. Sans
 * gel (git plus ancien), aucune de ces clés. `<U>` : ni transport `::` (`ext::`), ni option, ni blanc.
 */
function frozenFits(pairs: readonly string[], rest: readonly string[]): boolean {
  if (pairs.length === 0) return true
  const dashes = rest.indexOf('--')
  const remote = rest[dashes + 1] ?? ''
  const url = (pairs[1] ?? '').slice(`remote.${remote}.url=`.length)
  const expected = [
    `remote.${remote}.url=`,
    `remote.${remote}.url=${url}`,
    `remote.${remote}.pushurl=`,
    `remote.${remote}.pushurl=${url}`
  ]
  return (
    dashes >= 0 &&
    FROZEN_URL.test(url) &&
    !url.includes('::') &&
    pairs.length === expected.length &&
    pairs.every((pair, i) => pair === expected[i])
  )
}

/** Une adresse de distant figée : non vide, ni option ni blanc. */
const FROZEN_URL = /^(?!-)[^\s]+$/

/** Les `-c` qui figent le distant d'une poussée sur l'adresse `url` lue juste avant (`frozenFits`). */
function freezeRemote(remote: string, url: string): string[] {
  return [
    `remote.${remote}.url=`,
    `remote.${remote}.url=${url}`,
    `remote.${remote}.pushurl=`,
    `remote.${remote}.pushurl=${url}`
  ].flatMap((pair) => ['-c', pair])
}

/** `remote get-url [--push] [--] <distant>` : lecture d'une adresse, rien d'autre. */
function allowedGetUrl(rest: readonly string[]): boolean {
  const args = rest[0] === '--push' ? rest.slice(1) : [...rest]
  if (args.length === 1) return REMOTE.test(args[0] ?? '')
  return args.length === 2 && args[0] === '--' && REMOTE_AFTER_DASHES.test(args[1] ?? '')
}

/**
 * « Ouvrir une PR » : la branche de Bobine (`bobine/…`) vers sa jumelle du distant, avec suivi, sous
 * la seule forme permise (`pushCurrentBranch`) ; une autre branche est refusée.
 */
export function pushBranch(remote: string, branch: string, frozenUrl?: string): string[] {
  if (!OWN_BRANCH.test(branch) || /\.\.|[:+*]/.test(branch)) refuse(`git push ${branch}`)
  return pushCurrentBranch(remote, branch, true, frozenUrl)
}

/**
 * Toute poussée de l'app, construite ici et nulle part ailleurs : « Pousser » (fiche 312) vers la
 * branche suivie du même nom ; `publish` (« Publier la branche », « Ouvrir une PR ») avec suivi
 * (`-u`). La forme est celle qu'exige `allowedPush`.
 */
export function pushCurrentBranch(
  remote: string,
  branch: string,
  publish = false,
  frozenUrl?: string
): string[] {
  const ref = `refs/heads/${branch}`
  const args = [
    // Revue finale B 2 (F1) : l'adresse vérifiée, figée pour la poussée elle-même (git 2.46 et plus).
    ...(frozenUrl ? freezeRemote(remote, frozenUrl) : []),
    '-c',
    'push.pushOption=',
    'push',
    ...ONLY_THE_BRANCH,
    ...(publish ? ['-u'] : []),
    '--',
    remote,
    `${ref}:${ref}`
  ]
  assertGit(args)
  return args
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
  'help.autocorrect': /^(0|false|never)$/i,
  // Toute poussée (revue finale B, R1) : la liste des options de poussée vidée, jamais remplie.
  'push.pushoption': /^$/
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
  // Formes exactes : rien d'écrit au distant, aucune configuration écrite, rien d'exécuté.
  fetch: (rest) => {
    const options = rest.filter((arg) => arg.startsWith('-'))
    const values = rest.filter((arg) => !arg.startsWith('-'))
    return (
      options.every((arg) => arg === '--quiet' || arg === '--no-tags') &&
      values.length === 2 &&
      REMOTE.test(values[0] ?? '') &&
      SHA.test(values[1] ?? '')
    )
  },
  config: (rest) => ['--get', '--get-all', '--get-regexp', '--list', '-l'].includes(rest[0] ?? ''),
  submodule: (rest) => rest[0] === 'status',
  remote: (rest) =>
    rest.length === 0 ||
    (rest.length === 1 && rest[0] === '-v') ||
    (rest[0] === 'get-url' && allowedGetUrl(rest.slice(1)))
}

function assertGit(args: readonly string[]): void {
  let i = 0
  let cleared = false
  const frozen: string[] = []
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
      const pair = args[++i] ?? ''
      // Le gel du distant d'une poussée (revue finale B 2, F1) : vérifié avec la poussée.
      if (/^remote\./i.test(pair)) frozen.push(pair)
      else assertConfigPair(pair)
      if (/^push\.pushoption=$/i.test(pair)) cleared = true
      continue
    }
    // `--attr-source`, `--config-env`, `--exec-path`, `-cclé=…` collé… : inconnu, refusé.
    refuse(`git ${arg}`)
  }
  const command = args[i] ?? ''
  const rest = args.slice(i + 1)
  if (command === 'push') {
    if (!allowedPush(rest, cleared) || !frozenFits(frozen, rest)) {
      refuse(`git ${[command, ...rest].join(' ')}`)
    }
    return
  }
  if (frozen.length > 0) refuse(`git -c ${frozen[0] ?? ''}`)
  const rule = Object.hasOwn(GIT_COMMANDS, command) ? GIT_COMMANDS[command] : undefined
  if (!rule || (rule !== true && !rule(rest))) refuse(`git ${[command, ...rest].join(' ')}`)
}

function assertConfigPair(pair: string): void {
  const at = pair.indexOf('=')
  const key = (at < 0 ? pair : pair.slice(0, at)).trim().toLowerCase()
  const allowed = Object.hasOwn(CONFIG_KEYS, key) ? CONFIG_KEYS[key] : undefined
  if (at < 0 || !allowed || !allowed.test(pair.slice(at + 1))) refuse(`git -c ${pair}`)
}

/** Une pièce d'une forme : un mot exact, une valeur qui suit un motif, ou une suite facultative. */
type Piece = string | RegExp | { optional: readonly Piece[] }

/** Une valeur libre (titre, description) : elle suit toujours son option, jamais interprétée. */
const VALUE = /^[\s\S]*$/
const BRANCH = /^[^\s-][^\s]*$/
const HOST = /^[A-Za-z0-9.-]+(:\d+)?$/
const FIELDS = /^[A-Za-z,]+$/

/** Les formes de `gh` que l'app lance (fiches 110, 176, 316), et rien d'autre. */
const GH_FORMS: readonly (readonly Piece[])[] = [
  ['auth', 'status', { optional: ['--hostname', HOST] }],
  ['pr', 'create', '--base', BRANCH, '--head', BRANCH, '--title', VALUE, '--body', VALUE],
  ['pr', 'view', BRANCH, '--json', FIELDS, { optional: ['--jq', '.url'] }],
  ['pr', 'merge', /^\d+$/, /^--(merge|squash|rebase)$/, '--match-head-commit', SHA],
  ['run', 'view', '--job', /^\d+$/, '--log-failed'],
  ['repo', 'view', '--json', FIELDS],
  // Lecture seule (GET par défaut, sans champ) : protection et règles de la branche de base.
  ['api', /^repos\/\{owner\}\/\{repo\}\/(rules\/)?branches\/[^\s?#]+$/]
]

/** Les formes de `glab` que l'app lance (fiche 189). */
const GLAB_FORMS: readonly (readonly Piece[])[] = [
  ['auth', 'status', '--hostname', HOST],
  [
    'mr',
    'create',
    { optional: [/^--repo=\S+$/] },
    /^--source-branch=\S+$/,
    /^--target-branch=\S+$/,
    /^--title=[\s\S]*$/,
    '--description-file',
    '-',
    '--yes'
  ],
  ['mr', 'list', { optional: [/^--repo=\S+$/] }, /^--source-branch=\S+$/, '--output', 'json']
]

/** `args` suit-elle exactement la forme ? */
function fits(args: readonly string[], form: readonly Piece[]): boolean {
  const go = (a: number, f: number): boolean => {
    if (f === form.length) return a === args.length
    const piece = form[f]
    if (piece === undefined) return false
    if (typeof piece === 'object' && 'optional' in piece) {
      const length = piece.optional.length
      const taken = fits(args.slice(a, a + length), piece.optional) && go(a + length, f + 1)
      return taken || go(a, f + 1)
    }
    const arg = args[a]
    if (arg === undefined) return false
    const ok = typeof piece === 'string' ? arg === piece : piece.test(arg)
    return ok && go(a + 1, f + 1)
  }
  return go(0, 0)
}

function assertForge(tool: 'gh' | 'glab', args: readonly string[]): void {
  const forms = tool === 'gh' ? GH_FORMS : GLAB_FORMS
  if (!forms.some((form) => fits(args, form))) refuse(`${tool} ${args.join(' ')}`)
}

function refuse(raw: string): never {
  // Jamais un mot de passe ou un jeton d'adresse à l'écran ni au journal (revue B du plan F1).
  const what = raw.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi, '$1***@')
  throw new CommandRefused(
    `Commande refusée par Bobine (rien n'est jamais supprimé ni forcé sur un dépôt distant) : ${what}`
  )
}

/** Vérifie une commande avant de la lancer : git, gh et glab ; les autres passent. */
export function assertAllowed(file: string, args: readonly string[]): void {
  const name = toolName(file)
  // `git-push`, `git-receive-pack`… lancés directement : jamais.
  if (name.startsWith('git-')) refuse(name)
  if (name === 'git') assertGit(args)
  else if (name === 'gh') assertForge('gh', args)
  else if (name === 'glab') assertForge('glab', args)
}

/** Le lanceur gardé : une commande refusée ne part jamais. */
export function guarded(run: Run): Run {
  return (file, args, options) => {
    assertAllowed(file, args)
    const push = pushedRemote(file, args)
    if (!push) return run(file, args, options)
    // Revue finale B, R5 : le distant d'une poussée est un distant configuré du dépôt, lu juste
    // avant ; un nom inconnu (que git prendrait pour un chemin ou une adresse) est refusé.
    const known = [...push.globals, 'config', '--get', `remote.${push.remote}.url`]
    return run(file, known, options).then((found) => {
      if (found.code !== 0 || !found.stdout.toString('utf8').trim()) {
        refuse(`git push -- ${push.remote} (distant non configuré)`)
      }
      return run(file, args, options)
    })
  }
}

/** Le distant d'une poussée (déjà passée par `assertAllowed`), et les options globales d'avant. */
function pushedRemote(
  file: string,
  args: readonly string[]
): { remote: string; globals: string[] } | undefined {
  if (toolName(file) !== 'git') return undefined
  let at = 0
  // Les options globales que `assertGit` permet : `-C <dossier>` et `-c <clé=valeur>` prennent
  // une valeur, les autres non.
  while (at < args.length && (args[at] ?? '').startsWith('-')) {
    at += args[at] === '-C' || args[at] === '-c' ? 2 : 1
  }
  if (args[at] !== 'push') return undefined
  const dashes = args.indexOf('--', at)
  const remote = dashes < 0 ? undefined : args[dashes + 1]
  // La lecture de la configuration se fait sans le gel (`-c remote.…`) : sinon elle lirait l'adresse
  // figée elle-même, pas celle du dépôt.
  const globals: string[] = []
  for (let i = 0; i < at; i++) {
    const arg = args[i] ?? ''
    const value = args[i + 1] ?? ''
    if (arg === '-c' && /^remote\./i.test(value)) i++
    else globals.push(arg)
  }
  return remote ? { remote, globals } : undefined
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
