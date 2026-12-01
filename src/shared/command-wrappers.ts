/**
 * Commandes cachées dans une enveloppe (fiche 318, F8 de la fiche 302), pour les seules règles
 * « refusé partout » de Bobine (`deniedPart`, `commandRuleVerdict`) : `sudo rm x`, `env A=1 rm x`,
 * `xargs rm`, `sh -c "rm x"`, `nice`, `time`, `nohup`, `command`, `exec`, `find -exec`… et leurs
 * imbrications, ainsi qu'un nom de commande écrit autrement (`/bin/rm`, `\rm`, `'r'm`,
 * `$'\x72m'`). On lit le texte, on n'exécute rien.
 *
 * Ce qui ne se lit pas avec certitude est « douteux » : nom de commande calculé (`$CMD x`,
 * `$(echo rm) x`, `r?`, `{rm,x}`), option d'enveloppe inconnue, script de `sh -c` calculé ou lu
 * sur l'entrée (`… | sh`), imbrication trop profonde, programme qui lance des commandes sans qu'on
 * sache les lire (`ssh`, `watch`, `npx`…) avec un mot refusé dans ses arguments. Un doute ne
 * refuse rien : la carte d'accord est montrée à chaque fois (`approveCommand`).
 *
 * `commandParts` (ce que Bob compare) n'est pas touché : on ne suppose rien de Bob.
 */
import { shellCommands } from './shell-parts.ts'

/** Mot d'une commande simple, une fois les guillemets et échappements lus. */
export interface Word {
  /** Valeur du mot ; une expansion (`$X`, `$(…)`) y reste écrite telle quelle. */
  value: string
  /** Contient une expansion hors guillemets simples : sa valeur réelle n'est pas connue. */
  dynamic: boolean
  /** Positions (dans `value`) des `*`, `?`, `[` hors guillemets : motifs de noms de fichiers. */
  globs: number[]
  /** Accolades avec virgule hors guillemets (`{rm,x}`) : le mot devient plusieurs mots. */
  brace: boolean
  /** Le mot commençait par une affectation `NOM=` hors guillemets. */
  assignment: boolean
}

/** Ce qu'une commande lue (mots, expansions) donne face aux règles. */
export type Match = 'denied' | 'unsure' | undefined

/** Comparaison aux règles : mots de la commande, et ceux dont la valeur n'est pas connue. */
export type Matcher = (words: readonly string[], dynamic: readonly boolean[]) => Match

export interface WrapperAnalysis {
  /** Première commande refusée trouvée (mots lus, séparés par une espace). */
  denied?: string
  /** Première partie qui ne se lit pas avec certitude. */
  unsure?: string
}

/** Au-delà, l'imbrication (`sh -c "sh -c …"`) n'est plus lue : douteux. */
export const MAX_DEPTH = 8

/** Mots du shell qui précèdent une commande sans en être une (comme `shellParts`). */
const RESERVED = new Set('! { } if then elif else fi do done while until esac coproc'.split(' '))
// `time` n'en est pas ici : lu comme une enveloppe (`time -p rm x`, `/usr/bin/time rm x`).

/** Ce qui précède `=` dans une affectation (`NOM`, `NOM[1]`, `NOM+`). */
const ASSIGNED_NAME = /^[A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?\+?$/
const SPECIAL_PARAMETER = /[A-Za-z0-9_{(@*#?$!-]/

/** Échappements de `$'…'` (bash, zsh) : `\x72`, `\162`, `r`, `\n`… */
function ansiC(body: string): string {
  const simple: Record<string, string> = {
    n: '\n',
    t: '\t',
    r: '\r',
    a: '\x07',
    b: '\b',
    e: '\x1b',
    E: '\x1b',
    f: '\f',
    v: '\v',
    '\\': '\\',
    "'": "'",
    '"': '"',
    '?': '?'
  }
  return body.replace(
    /\\(x[0-9A-Fa-f]{1,2}|u[0-9A-Fa-f]{1,4}|U[0-9A-Fa-f]{1,8}|[0-7]{1,3}|c.|.)/g,
    (all, e: string) => {
      const head = e[0] ?? ''
      if (head === 'x' || head === 'u' || head === 'U') {
        return String.fromCodePoint(Number.parseInt(e.slice(1), 16) % 0x110000)
      }
      if (/[0-7]/.test(head)) return String.fromCharCode(Number.parseInt(e, 8) & 0xff)
      if (head === 'c') return String.fromCharCode((e.charCodeAt(1) || 0) & 0x1f)
      return simple[head] ?? all
    }
  )
}

/** Lecteur des mots d'une commande simple (une partie de `shellCommands`). */
class WordReader {
  readonly words: Word[] = []
  private word: Word | undefined
  /** Le prochain mot est la cible d'une redirection : il n'est pas un argument. */
  private target = false

  private readonly text: string

  constructor(text: string) {
    this.text = text
  }

  run(): Word[] {
    for (let i = 0; i < this.text.length;) i = this.step(i)
    this.end()
    return this.words
  }

  private get current(): Word {
    this.word ??= { value: '', dynamic: false, globs: [], brace: false, assignment: false }
    return this.word
  }

  private end(): void {
    if (!this.word) return
    const word = this.word
    this.word = undefined
    if (this.target) this.target = false
    else this.words.push(word)
  }

  private step(i: number): number {
    const text = this.text
    const c = text[i] ?? ''
    if (' \t\n\r'.includes(c)) {
      this.end()
      return i + 1
    }
    if (c === '\\') {
      if (text[i + 1] !== '\n') this.current.value += text[i + 1] ?? ''
      return i + 2
    }
    if (c === "'") return this.single(i + 1)
    if (c === '$' && text[i + 1] === "'") return this.ansi(i + 2)
    // `$"…"` (traduction selon la langue) : lu comme `"…"`.
    if (c === '$' && text[i + 1] === '"') return this.double(i + 2)
    if (c === '"') return this.double(i + 1)
    if (c === '$' || c === '`') return this.expansion(i, c)
    if (c === '<' || c === '>' || (c === '&' && text[i + 1] === '>')) return this.redirect(i)
    const word = this.current
    if (c === '=' && !word.assignment && !word.dynamic && ASSIGNED_NAME.test(word.value)) {
      word.assignment = true
    }
    if ('*?['.includes(c)) word.globs.push(word.value.length)
    if (c === '{' && /^[^}]*,[^}]*\}/.test(text.slice(i + 1).split(/[ \t\n]/)[0] ?? '')) {
      word.brace = true
    }
    word.value += c
    return i + 1
  }

  /**
   * `<`, `>`, `&>` hors guillemets : une redirection, même collée au mot (`rm>/dev/null -rf x`
   * lance `rm -rf x`). Un numéro de descripteur juste devant (`2>`, `{fd}>`) en fait partie ;
   * sinon le mot d'avant se termine là.
   */
  private redirect(i: number): number {
    const before = this.word
    if (before && !before.dynamic && /^(\d+|\{[A-Za-z_]\w*\})$/.test(before.value)) {
      this.word = undefined
    } else this.end()
    const op = /^(&>>?|\d*(<<<|<<-?|<>|<&-?|>&-?|>>|>\||<|>))/.exec(this.text.slice(i))
    const length = op?.[0].length ?? 1
    // La cible suit (collée ou après des blancs) : elle n'est pas un argument de la commande.
    this.target = true
    const next = i + length
    const rest = this.text.slice(next)
    const blank = /^[ \t]*/.exec(rest)?.[0].length ?? 0
    if (next + blank >= this.text.length) this.target = false
    return next + blank
  }

  private single(start: number): number {
    const end = this.text.indexOf("'", start)
    const stop = end === -1 ? this.text.length : end
    this.current.value += this.text.slice(start, stop)
    return stop + 1
  }

  private ansi(start: number): number {
    let j = start
    while (j < this.text.length && this.text[j] !== "'") j += this.text[j] === '\\' ? 2 : 1
    this.current.value += ansiC(this.text.slice(start, j))
    return j + 1
  }

  private double(start: number): number {
    let j = start
    const word = this.current
    while (j < this.text.length && this.text[j] !== '"') {
      const c = this.text[j] ?? ''
      if (c === '\\' && '$`"\\\n'.includes(this.text[j + 1] ?? '')) {
        if (this.text[j + 1] !== '\n') word.value += this.text[j + 1] ?? ''
        j += 2
        continue
      }
      if ((c === '$' && SPECIAL_PARAMETER.test(this.text[j + 1] ?? '')) || c === '`') {
        word.dynamic = true
      }
      word.value += c
      j++
    }
    return j + 1
  }

  private expansion(i: number, c: string): number {
    const word = this.current
    if (c === '`' || SPECIAL_PARAMETER.test(this.text[i + 1] ?? '')) word.dynamic = true
    word.value += c
    return i + 1
  }
}

/** Mots d'une commande simple : guillemets lus, redirections et leurs cibles retirées. */
export function readWords(text: string): Word[] {
  return new WordReader(text).run()
}

/**
 * Nom de la commande que lance `word`, sans son chemin (`/bin/rm` : `rm`), ou `undefined` s'il
 * n'est pas connu d'avance : calculé (`$CMD`), motif (`r?`, `r[m]`) ou accolades (`{rm,x}`).
 * Un chemin calculé dont le nom final est écrit (`"$(git rev-parse --show-toplevel)/scripts/x"`,
 * `$HOME/bin/x`) a un nom connu.
 */
export function commandName(word: Word): string | undefined {
  if (word.brace) return undefined
  const { value } = word
  let slash = -1
  let depth = 0
  for (let i = 0; i < value.length; i++) {
    if (value.startsWith('${', i)) depth++
    else if (value[i] === '}' && depth > 0) depth--
    else if (value[i] === '/' && depth === 0) slash = i
  }
  const name = value.slice(slash + 1)
  if (!name) return undefined
  // `[` sans `]` après lui n'est pas un motif (`[ -f x ]`, `[[ … ]]`).
  const glob = (at: number) => value[at] !== '[' || value.indexOf(']', at + 1) !== -1
  if (word.globs.some((at) => at > slash && glob(at))) return undefined
  if (word.dynamic) {
    if (depth !== 0 || !/^[\w.+-]+$/.test(name)) return undefined
    // Rien de calculé ne peut se coller au nom : il vient après la dernière barre.
    if (slash < 0) return undefined
  }
  return name
}

/** Options d'une enveloppe, à lire pour trouver où commence la commande qu'elle lance. */
interface Spec {
  /** Options courtes suivies d'un argument (collé ou mot suivant). */
  arg?: string
  /** Options courtes sans argument. */
  flags?: string
  /** Options courtes dont l'argument facultatif est collé (`xargs -i{}`). */
  attached?: string
  /** Options longues : `arg` (argument, `=` ou mot suivant), `flag`, `optional` (`=` seul). */
  long?: Record<string, 'arg' | 'flag' | 'optional'>
  /** `nice -10` : nombre en option. */
  numeric?: boolean
  /** `-` seul est une option (`env -`). */
  dash?: boolean
  /** Options après lesquelles aucune commande n'est lancée (`command -v`). */
  noRun?: string
  /** Mots obligatoires avant la commande (`timeout 5`). */
  positional?: number
  /** Option dont l'argument est découpé en mots devant la commande (`env -S`). */
  split?: { short: string; long: string }
}

type Options = { rest: Word[] } | 'none' | 'unsure'

/** Lit les options d'une enveloppe : la commande lancée (avec ses arguments), ou rien, ou un doute. */
function readOptions(words: readonly Word[], spec: Spec): Options {
  let i = 0
  const prefix: Word[] = []
  const take = (value: string) => prefix.push(...readWords(value))
  for (; i < words.length; i++) {
    const word = words[i]
    if (!word) break
    const v = word.value
    if (v === '--') {
      i++
      break
    }
    if (!v.startsWith('-') || (v === '-' && !spec.dash)) break
    if (word.dynamic) return 'unsure'
    if (v === '-') continue
    if (v.startsWith('--')) {
      const [name = '', ...value] = v.slice(2).split('=')
      const kind = spec.long?.[name]
      if (!kind) return 'unsure'
      if (spec.split?.long === name) {
        if (value.length > 0) take(value.join('='))
        else take(words[++i]?.value ?? '')
      } else if (kind === 'arg' && value.length === 0) i++
      continue
    }
    if (spec.numeric && /^-\d+$/.test(v)) continue
    const result = readCluster(v, spec)
    if (result === 'none' || result === 'unsure') return result
    if (result.argument !== undefined) {
      const value = result.argument === '' ? (words[++i]?.value ?? '') : result.argument
      if (spec.split?.short === result.option) take(value)
    }
  }
  i += spec.positional ?? 0
  return { rest: [...prefix, ...words.slice(i)] }
}

/** Lettres d'une option courte groupée (`-nu root`) ; `argument` : `''` s'il est le mot suivant. */
function readCluster(
  v: string,
  spec: Spec
): { option?: string; argument?: string } | 'none' | 'unsure' {
  for (let j = 1; j < v.length; j++) {
    const ch = v[j] ?? ''
    if (spec.noRun?.includes(ch)) return 'none'
    if (spec.arg?.includes(ch)) return { option: ch, argument: v.slice(j + 1) }
    if (spec.attached?.includes(ch)) return {}
    if (!spec.flags?.includes(ch)) return 'unsure'
  }
  return {}
}

const flags = (names: string) =>
  Object.fromEntries(names.split(' ').map((n) => [n, 'flag' as const]))
const args = (names: string) => Object.fromEntries(names.split(' ').map((n) => [n, 'arg' as const]))
const optional = (names: string) =>
  Object.fromEntries(names.split(' ').map((n) => [n, 'optional' as const]))

/** Enveloppes lues : leurs options, puis la commande qu'elles lancent (macOS et GNU). */
const WRAPPERS: Record<string, Spec> = {
  sudo: {
    arg: 'CDghpRrTtUuc',
    flags: 'AbBEHiKklNnPSsVv',
    noRun: 'e',
    long: {
      ...args(
        'user group chdir close-from host prompt role type other-user command-timeout chroot'
      ),
      ...flags(
        'askpass background bell preserve-groups login non-interactive stdin shell set-home ' +
          'reset-timestamp remove-timestamp list validate version help'
      ),
      ...optional('preserve-env')
    }
  },
  doas: { arg: 'uC', flags: 'nsL' },
  env: {
    arg: 'uCPaS',
    flags: 'i0v',
    dash: true,
    split: { short: 'S', long: 'split-string' },
    long: {
      ...args('unset chdir split-string argv0'),
      ...flags('ignore-environment null debug list-signal-handling'),
      ...optional('block-signal default-signal ignore-signal')
    }
  },
  xargs: {
    arg: 'adEILnPsJRS',
    flags: '0oprtx',
    attached: 'eil',
    long: {
      ...args('arg-file delimiter max-args max-procs max-chars process-slot-var'),
      ...flags('null interactive no-run-if-empty verbose exit show-limits open-tty'),
      ...optional('eof replace max-lines')
    }
  },
  nice: { arg: 'n', numeric: true, long: args('adjustment') },
  nohup: {},
  time: {
    arg: 'of',
    flags: 'plhavVq',
    long: { ...args('format output'), ...flags('append verbose portability quiet') }
  },
  command: { flags: 'p', noRun: 'vV' },
  exec: { arg: 'a', flags: 'cl' },
  timeout: {
    arg: 'ks',
    flags: 'v',
    positional: 1,
    long: { ...args('kill-after signal'), ...flags('preserve-status foreground verbose') }
  },
  stdbuf: { arg: 'ioe', long: args('input output error') },
  caffeinate: { arg: 'tw', flags: 'dimsu' },
  nocorrect: {},
  noglob: {},
  // zsh : `builtin exec rm x`, `- rm x` (précommandes).
  builtin: {},
  '-': {}
}

/** Shells : `-c` lance le texte qui suit, `-s` ou rien lit les commandes sur l'entrée. */
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'mksh', 'yash', 'fish', 'ash'])

/**
 * Programmes qui lancent une commande sans qu'on lise leurs options (distant, conteneur de
 * paquets, répétition…) : douteux seulement si leurs arguments contiennent une commande refusée.
 */
const OTHER_EXECUTORS = new Set([
  'ssh',
  'watch',
  'parallel',
  'setsid',
  'ionice',
  'chrt',
  'taskset',
  'flock',
  'chroot',
  'unshare',
  'nsenter',
  'runuser',
  'script',
  'strace',
  'ltrace',
  'unbuffer',
  'chronic',
  'firejail',
  'systemd-run',
  'arch',
  'npx',
  'pnpx',
  'bunx'
])

/**
 * Sous-commandes qui lancent un programme quelconque, où qu'elles soient après les options du
 * gestionnaire de paquets (`pnpm --filter x exec rm`).
 */
const PACKAGE_RUNNERS: Record<string, readonly string[]> = {
  pnpm: ['exec', 'dlx'],
  npm: ['exec'],
  yarn: ['exec', 'dlx'],
  bun: ['x']
}

/** `find … -exec cmd {} ;` (aussi `-execdir`, `-ok`, `-okdir`, fin `;` ou `+`). */
const FIND_EXEC = new Set(['-exec', '-execdir', '-ok', '-okdir'])

class Analysis {
  readonly result: WrapperAnalysis = {}

  private readonly match: Matcher

  constructor(match: Matcher) {
    this.match = match
  }

  text(text: string, depth: number): void {
    if (depth > MAX_DEPTH) {
      this.doubt(text)
      return
    }
    for (const part of shellCommands(text)) this.words(readWords(part), depth, part)
  }

  private doubt(source: string): void {
    this.result.unsure ??= source.trim().replace(/\s+/g, ' ')
  }

  private check(words: readonly Word[], source: string): void {
    const values = words.map((w) => w.value)
    const verdict = this.match(
      values,
      words.map((w) => w.dynamic)
    )
    if (verdict === 'denied') this.result.denied ??= values.join(' ').replace(/\s+/g, ' ').trim()
    else if (verdict === 'unsure') this.doubt(source)
  }

  /** Une commande simple : son nom, la règle, puis ce qu'elle enveloppe. */
  words(all: readonly Word[], depth: number, source: string): void {
    if (this.result.denied !== undefined) return
    let start = 0
    while (start < all.length) {
      const w = all[start]
      const reserved = w && !w.dynamic && RESERVED.has(w.value)
      if (!w || (!reserved && !w.assignment)) break
      start++
    }
    const head = all[start]
    if (!head) return
    const rest = all.slice(start + 1)
    const name = commandName(head)
    if (name === undefined) {
      this.doubt(source)
      return
    }
    const named = { ...head, value: name, dynamic: false }
    this.check([named, ...rest], source)
    this.wrapped(name, rest, depth, source)
  }

  private wrapped(name: string, rest: readonly Word[], depth: number, source: string): void {
    const runner = PACKAGE_RUNNERS[name]?.find((sub) => rest.some((w) => w.value === sub))
    if (OTHER_EXECUTORS.has(name) || runner) {
      this.other(rest, source)
      return
    }
    if (SHELLS.has(name)) return this.shell(rest, depth, source)
    if (name === 'eval') return this.script(rest, depth, source)
    if (name === 'su') return this.su(rest, depth, source)
    if (name === 'find') return this.find(rest, depth, source)
    const spec = WRAPPERS[name]
    if (!spec) return
    if (depth >= MAX_DEPTH) return this.doubt(source)
    const options = readOptions(rest, spec)
    if (options === 'unsure') this.doubt(source)
    else if (options !== 'none') this.words(options.rest, depth + 1, source)
  }

  /**
   * Texte lancé par un shell (`-c`, `eval`) : lu à son tour ; s'il est calculé (`"$CMD"`), ce
   * qu'on en lit compte quand même, et il reste douteux.
   */
  private script(words: readonly Word[], depth: number, source: string): void {
    if (words.length === 0) return
    this.text(words.map((w) => w.value).join(' '), depth + 1)
    if (words.some((w) => w.dynamic)) this.doubt(source)
  }

  private shell(words: readonly Word[], depth: number, source: string): void {
    let command = false
    let stdin = false
    let i = 0
    for (; i < words.length; i++) {
      const v = words[i]?.value ?? ''
      if (v === '--' || v === '-') {
        i++
        break
      }
      if (!/^[-+]./.test(v)) break
      if (v.startsWith('--')) {
        if (v === '--command') command = true
        if (v === '--rcfile' || v === '--init-file') i++
        continue
      }
      for (const ch of v.slice(1)) {
        if (ch === 'c') command = true
        if (ch === 's') stdin = true
      }
      if (/[oO]$/.test(v)) i++
    }
    if (command) return this.script(words.slice(i, i + 1), depth, source)
    // Pas de script : les commandes arrivent sur l'entrée (`… | sh`), illisibles d'ici.
    if (stdin || i >= words.length) this.doubt(source)
  }

  private su(words: readonly Word[], depth: number, source: string): void {
    for (let i = 0; i < words.length; i++) {
      const v = words[i]?.value ?? ''
      if (v === '-c' || v === '--command')
        return this.script([words[i + 1] ?? emptyWord], depth, source)
      if (v.startsWith('--command=')) {
        return this.script([{ ...(words[i] ?? emptyWord), value: v.slice(10) }], depth, source)
      }
      if (/^-[sgGwC]$/.test(v) || /^--(shell|group|supp-group|whitelist-environment)$/.test(v)) i++
      else if (v.startsWith('-') && !/^(-[lmpfP]+|-|--\w[\w-]*(=.*)?)$/.test(v)) {
        return this.doubt(source)
      }
    }
  }

  private find(words: readonly Word[], depth: number, source: string): void {
    for (let i = 0; i < words.length; i++) {
      if (!FIND_EXEC.has(words[i]?.value ?? '')) continue
      let end = i + 1
      while (end < words.length && !/^[;+]$/.test(words[end]?.value ?? '')) end++
      this.words(words.slice(i + 1, end), depth + 1, source)
      i = end
    }
  }

  /** Programme qui lance des commandes sans qu'on les lise : douteux s'il en nomme une refusée. */
  private other(words: readonly Word[], source: string): void {
    const text = words.map((w) => w.value).join(' ')
    for (const part of shellCommands(text)) {
      const values = readWords(part).map((w) => w.value)
      for (let i = 0; i < values.length; i++) {
        const tail = values.slice(i)
        if (
          this.match(
            tail,
            tail.map(() => false)
          ) !== undefined
        )
          return this.doubt(source)
      }
    }
  }
}

const emptyWord: Word = { value: '', dynamic: false, globs: [], brace: false, assignment: false }

/** Commandes enveloppées de `command`, comparées par `match` : refus sûr, ou doute. */
export function analyseWrappers(command: string, match: Matcher): WrapperAnalysis {
  const analysis = new Analysis(match)
  analysis.text(command, 0)
  return analysis.result
}
