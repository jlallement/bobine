/**
 * Découpage « au plus large » d'une commande de shell (fiche 302), pour les règles « refusé
 * partout » des outils de l'app : toutes les commandes que le shell pourrait lancer, une par
 * partie, y compris celles que `commandParts` (découpage tel que Bob le compare, fiche 215) laisse
 * dans une seule partie — `&` seul, retour chariot, groupes `{ …; }`, sous-shells `( … )`,
 * substitutions `$( … )` et accents graves, mots réservés (`if`, `do`, `!`…). Sert seulement à
 * trouver une partie refusée : une partie de trop ne fait que demander l'accord ou refuser ce que
 * l'utilisateur a refusé ; une partie oubliée laisserait contourner son refus.
 *
 * Restent dans leur partie : le texte entre guillemets simples, celui entre guillemets doubles
 * (hors substitutions), les redirections (`2>&1`, `&>`, `>&2`, `<&0`) et le corps d'un heredoc.
 *
 * Commentaires (revue d'intégration, 2026-11-30) : un `#` en début de mot commence un commentaire
 * jusqu'à la fin de la ligne (bash, `sh -c`) ; une apostrophe dedans (`# it's`) n'ouvre aucun
 * guillemet, sinon toute la suite du script restait dans une partie. Mais zsh interactif (sans
 * `interactive_comments`, son défaut) lit `#` à la lettre : les deux lectures sont faites, leurs
 * parties réunies (une partie de trop ne coûte qu'une demande d'accord).
 */

import { zshFlagsCode, zshQualifierCode } from './zsh-code.ts'

/** `ansi` : `$'…'` (bash, zsh), où `\` échappe le caractère suivant, `\'` compris. */
type Context = 'code' | 'single' | 'ansi' | 'double' | 'substitution' | 'subshell' | 'backtick'

/**
 * Mots du shell qui précèdent une commande sans en être une (bash, zsh) ; la seule liste, partagée
 * avec la lecture des enveloppes (fiche 318), qui lit `time` et `repeat` comme des enveloppes et
 * saute le nom qui suit `function`.
 */
export const RESERVED_WORDS: ReadonlySet<string> = new Set(
  '! { } if then elif else fi do done while until time esac coproc function select repeat'.split(
    ' '
  )
)

/** Affectation en tête de commande (`NODE_ENV=test npm test`), sans guillemets. */
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=\S*$/

/** Caractères après lesquels `#` commence un mot (métacaractères du shell, blancs). */
const WORD_START = ' \t\n\r;&|()<>`'

class Scanner {
  readonly parts: string[] = []
  /** Où chaque partie se trouve dans le texte d'origine (début, fin), pour la citer (fiche 318). */
  readonly spans: [number, number][] = []
  private current = ''
  /** Début de la partie en cours dans le texte ; position du caractère lu. */
  private start = 0
  private pos = 0
  private readonly stack: Context[] = ['code']
  /** Heredocs ouverts sur la ligne en cours : délimiteur, et `<<-` (tabulations ignorées). */
  private heredocs: { word: string; strip: boolean }[] = []

  private readonly text: string
  /** `#` en début de mot commence un commentaire (lecture de bash), ou se lit à la lettre (zsh). */
  private readonly comments: boolean
  /**
   * Fiche 318 : une substitution laisse une marque `$(…)` dans la commande qui la contient, au
   * lieu de la couper en deux (`$(echo rm) -rf x` : le nom de la commande n'est pas connu).
   */
  private readonly marks: boolean
  /** Commandes interrompues par une substitution ouverte (`marks`), reprises à sa fin. */
  private readonly outer: { text: string; start: number }[] = []

  constructor(text: string, comments: boolean, marks = false) {
    this.text = text
    this.comments = comments
    this.marks = marks
  }

  run(): string[] {
    for (let i = 0; i < this.text.length;) {
      this.pos = i
      i = this.step(i)
    }
    this.pos = this.text.length
    this.flush()
    // Substitution restée ouverte : les commandes qui la contenaient comptent aussi.
    for (const { text, start } of this.outer.splice(0)) {
      this.parts.push(text)
      this.spans.push([start, this.text.length])
    }
    return this.parts
  }

  private get context(): Context {
    return this.stack.at(-1) ?? 'code'
  }

  private flush(): void {
    this.parts.push(this.current)
    this.spans.push([this.start, this.pos])
    this.current = ''
    this.start = this.pos
  }

  /**
   * Début d'une substitution (`width` : `$(` ou accent grave) : sa commande commence ; celle qui
   * la contient est gardée (`marks`).
   */
  private open(width: number): void {
    if (this.marks) {
      this.outer.push({ text: this.current, start: this.start })
      this.current = ''
    } else this.flush()
    this.start = this.pos + width
  }

  /** Fin d'une substitution : la commande qui la contient reprend, marquée (`marks`). */
  private close(): void {
    this.flush()
    const outer = this.marks ? this.outer.pop() : undefined
    if (outer) {
      this.current = outer.text + '$(…)'
      this.start = outer.start
    } else if (this.marks) this.current = '$(…)'
  }

  /** Lit le caractère `i` ; rend la position suivante. */
  private step(i: number): number {
    const text = this.text
    const c = text[i] ?? ''
    const context = this.context
    if (context === 'single' || context === 'ansi') {
      // Chasse 1.4 (T1) : dans `$'…'`, `\'` n'est pas la fin (`echo $'a\'b'; rm x`).
      if (context === 'ansi' && c === '\\') {
        this.current += c + (text[i + 1] ?? '')
        return i + 2
      }
      if (c === "'") this.stack.pop()
      this.current += c
      return i + 1
    }
    if (c === '\\') {
      // Échappé : jamais un séparateur (`\` + fin de ligne : la ligne continue).
      this.current += c + (text[i + 1] ?? '')
      return i + 2
    }
    if (c === '`') {
      if (context === 'backtick') {
        this.stack.pop()
        this.close()
      } else {
        this.stack.push('backtick')
        this.open(1)
      }
      return i + 1
    }
    // Expression arithmétique `$(( … ))` : des noms de variables, pas des commandes.
    if (text.startsWith('$((', i)) {
      const end = this.arithmeticEnd(i)
      // Une substitution dedans (`$(( $(rm x) ))`) s'exécute : découpée comme ailleurs.
      if (!this.substitutionWithin(i + 3, end)) {
        this.current += text.slice(i, end)
        return end
      }
    }
    // zsh : `${(e)…}` évalue la valeur ; aussi entre guillemets doubles.
    if (text.startsWith('${(', i)) this.zshFlags(i)
    if (c === '$' && text[i + 1] === '(') {
      this.stack.push('substitution')
      this.open(2)
      return i + 2
    }
    if (context === 'double') {
      if (c === '"') this.stack.pop()
      this.current += c
      return i + 1
    }
    return this.code(i, c)
  }

  /** Hors guillemets (y compris dans une substitution ou un sous-shell). */
  private code(i: number, c: string): number {
    const text = this.text
    if (this.comments && c === '#' && (i === 0 || WORD_START.includes(text[i - 1] ?? ''))) {
      return this.commentEnd(i)
    }
    if (c === '$' && text[i + 1] === "'") {
      this.stack.push('ansi')
      this.current += "$'"
      return i + 2
    }
    if (c === '"' || c === "'") {
      this.stack.push(c === '"' ? 'double' : 'single')
      this.current += c
      return i + 1
    }
    if (c === '(') {
      this.zshQualifier(i)
      this.stack.push('subshell')
      this.flush()
      return i + 1
    }
    if (c === ')') {
      const closing = this.context
      if (closing === 'substitution' || closing === 'subshell') this.stack.pop()
      if (closing === 'substitution') this.close()
      else this.flush()
      return i + 1
    }
    // Chasse 1.4 (T2) : `<<<` (here-string) d'un bloc ; sinon `<<"$(…)"` serait relu comme un
    // heredoc dont la substitution est le délimiteur.
    if (text.startsWith('<<<', i)) {
      this.current += '<<<'
      return i + 3
    }
    if (c === '<' && text[i + 1] === '<') return this.heredoc(i)
    if (c === '\n' || c === '\r') {
      this.flush()
      const next = this.skipHeredocBodies(i + 1)
      this.start = next
      return next
    }
    const separator = ['&&', '||', ';', '|'].find((s) => text.startsWith(s, i))
    if (separator) {
      this.flush()
      return i + separator.length
    }
    // `&` seul : arrière-plan, la commande suivante part aussi. Pas `&>`, `>&`, `<&`.
    if (c === '&' && text[i + 1] !== '>' && !'<>'.includes(text[i - 1] ?? '')) {
      this.flush()
      return i + 1
    }
    this.current += c
    return i + 1
  }

  /**
   * Fin d'un commentaire commencé en `i` : la fin de ligne (laissée à lire), ou entre accents
   * graves l'accent fermant (le shell délimite leur contenu avant de le lire).
   */
  private commentEnd(i: number): number {
    const stops = this.context === 'backtick' ? '\n\r`' : '\n\r'
    let j = i
    while (j < this.text.length && !stops.includes(this.text[j] ?? '')) j++
    return j
  }

  /** Parenthèse fermante de chaque ouvrante (tout le texte, un seul passage, à la demande). */
  private closing: Int32Array | undefined
  /** Plus proche début de substitution (`$(`, accent grave) à partir de chaque position. */
  private nextSubstitution: Int32Array | undefined

  /**
   * Fin de `$(( … ))` (après ses parenthèses fermantes) ; non fermée : la fin du texte. Comme le
   * comptage d'avant à partir de la première `(`, mais calculé une fois pour tout le texte : des
   * milliers de `$((` non fermés ne coûtent plus un passage chacun (revue de la fiche 318).
   */
  private arithmeticEnd(i: number): number {
    if (!this.closing) {
      const closing = new Int32Array(this.text.length).fill(-1)
      const open: number[] = []
      for (let j = 0; j < this.text.length; j++) {
        if (this.text[j] === '(') open.push(j)
        else if (this.text[j] === ')') {
          const from = open.pop()
          if (from !== undefined) closing[from] = j
        }
      }
      this.closing = closing
    }
    const end = this.closing[i + 1] ?? -1
    return end === -1 ? this.text.length : end + 1
  }

  /** Une substitution commence entre `from` et `to` (exclu). */
  private substitutionWithin(from: number, to: number): boolean {
    if (!this.nextSubstitution) {
      const length = this.text.length
      const next = new Int32Array(length + 1).fill(length)
      for (let j = length - 1; j >= 0; j--) {
        const starts = this.text[j] === '`' || (this.text[j] === '$' && this.text[j + 1] === '(')
        next[j] = starts ? j : (next[j + 1] ?? length)
      }
      this.nextSubstitution = next
    }
    return from < to && (this.nextSubstitution[from] ?? to) < to
  }

  /**
   * Passages propres à zsh qui lancent du code sans qu'on sache le lire (chasse 1.4, T3) : début
   * de la commande qui les contient, fin du passage. La commande est alors douteuse.
   */
  readonly zsh: [number, number][] = []
  /** Pour chaque jeu de caractères, la prochaine position de l'un d'eux (un passage, à la demande). */
  private readonly nexts = new Map<string, Int32Array>()

  /** Prochaine position, à partir de `from`, d'un des caractères de `chars` ; sinon la longueur. */
  private nextOf(chars: string, from: number): number {
    let next = this.nexts.get(chars)
    if (!next) {
      const length = this.text.length
      next = new Int32Array(length + 1).fill(length)
      for (let j = length - 1; j >= 0; j--) {
        next[j] = chars.includes(this.text[j] ?? '') ? j : (next[j + 1] ?? length)
      }
      this.nexts.set(chars, next)
    }
    return next[Math.min(from, this.text.length)] ?? this.text.length
  }

  /**
   * `(` collé à un mot : en zsh, une liste de qualificatifs de glob (`*(.)`, `*(om[1])`), lue par
   * `zshQualifierCode`. Pas après `=` (`a=(…)`, `=(cmd)`), ni `$`.
   */
  private zshQualifier(i: number): void {
    const before = this.text[i - 1] ?? ' '
    if (WORD_START.includes(before) || before === '=' || before === '$') return
    const end = zshQualifierCode(this.text, i)
    if (end !== undefined) this.zsh.push([this.start, end])
  }

  /** `${(drapeaux)…}` : le drapeau `e` évalue la valeur (substitutions comprises). */
  private zshFlags(i: number): void {
    const end = zshFlagsCode(this.text, i + 2)
    if (end !== undefined) this.zsh.push([this.start, this.nextOf('}', end) + 1])
  }

  /** `<<MOT`, `<<-MOT`, `<<'MOT'`, `<<"MOT"` : le corps commence à la ligne suivante. */
  private heredoc(i: number): number {
    const match = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([^\s;&|<>()]+))/.exec(
      this.text.slice(i)
    )
    if (!match) {
      this.current += '<<'
      return i + 2
    }
    const word = match[2] ?? match[3] ?? match[4] ?? ''
    this.heredocs.push({ word, strip: match[1] === '-' })
    this.current += match[0]
    return i + match[0].length
  }

  /** Après une fin de ligne : saute le corps des heredocs ouverts sur la ligne précédente. */
  private skipHeredocBodies(start: number): number {
    let i = start
    for (const { word, strip } of this.heredocs) {
      for (;;) {
        if (i >= this.text.length) break
        const end = this.text.slice(i).search(/\r\n|\r|\n/)
        const line = end === -1 ? this.text.slice(i) : this.text.slice(i, i + end)
        const eol = end === -1 ? this.text.length : i + end
        i = eol + (this.text.startsWith('\r\n', eol) ? 2 : eol < this.text.length ? 1 : 0)
        if ((strip ? line.replace(/^\t+/, '') : line) === word) break
      }
    }
    this.heredocs = []
    return i
  }
}

/** Retire les mots réservés et les affectations en tête, et un `}` final. */
function bare(part: string): string {
  const words = part.split(' ')
  while (
    words.length > 0 &&
    (RESERVED_WORDS.has(words[0] ?? '') || ASSIGNMENT.test(words[0] ?? ''))
  ) {
    words.shift()
  }
  while (words.length > 0 && words.at(-1) === '}') words.pop()
  return words.join(' ')
}

/**
 * Toutes les commandes que le shell pourrait lancer depuis `command`, espaces normalisés, sans
 * doublon ; chaque partie aussi sans ses mots réservés ni affectations en tête (`if rm x` donne
 * `if rm x` et `rm x`). Guillemet resté ouvert : ce qui a été lu compte quand même.
 */
export function shellParts(command: string): string[] {
  const read = (comments: boolean) => new Scanner(command, comments).run()
  const parts = [...read(false), ...(command.includes('#') ? read(true) : [])]
    .map((p) => p.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
  const all = parts.flatMap((p) => [p, bare(p)]).filter(Boolean)
  return [...new Set(all)]
}

/** Commande simple lue pour l'analyse des enveloppes (fiche 318). */
export interface ShellCommand {
  /** Texte de la commande, une substitution y laissant la marque `$(…)`. */
  text: string
  /** Le même passage du texte d'origine (substitutions comprises), pour le citer. */
  source: string
}

/**
 * Commandes simples de `command` pour l'analyse des enveloppes (fiche 318) : même découpage que
 * `shellParts` (deux lectures des commentaires, heredocs sautés), texte brut (guillemets et
 * espaces gardés, pour être relu mot à mot), une substitution laissant la marque `$(…)` dans la
 * commande qui la contient (et sa propre commande à part).
 */
export function shellCommands(command: string): ShellCommand[] {
  return readShell(command).parts
}

/**
 * `shellCommands`, et le premier passage propre à zsh qui lance du code (`zshCode`), d'une seule
 * lecture (l'analyse des enveloppes demande les deux).
 */
/** Caractères du texte tapé gardés pour citer une partie : bien plus que les 160 cités. */
const SOURCE_LIMIT = 1024

export function readShell(command: string): { parts: ShellCommand[]; zsh?: string } {
  let zsh: string | undefined
  const read = (comments: boolean) => {
    const scanner = new Scanner(command, comments, true)
    const texts = scanner.run()
    // `#` lu à la lettre (zsh interactif) : la lecture sans commentaires donne le passage.
    const span = comments ? undefined : scanner.zsh[0]
    if (span) zsh = zshPassage(command, span)
    return texts.map((text, n) => {
      const [start, end] = scanner.spans[n] ?? [0, command.length]
      // Le passage commence au séparateur qui l'a ouvert (`;`, `&&`, `(`…) : retiré. Borné : il ne
      // sert qu'à citer (160 caractères, `cite`) ; des milliers de substitutions non fermées
      // (`'x[$(` répété) en copiaient chacune la fin du texte, en temps quadratique (CI macOS,
      // chasse 1.4 : croissance 11 pour un seuil de 10).
      const source = command
        .slice(start, Math.min(end, start + SOURCE_LIMIT))
        .replace(/^[\s;&|()]+/, '')
        .trim()
      return { text: text.trim(), source: source || text.trim() }
    })
  }
  const all = [...read(false), ...(command.includes('#') ? read(true) : [])]
  const seen = new Set<string>()
  const parts = all.filter((p) => {
    const key = `${p.text}\n${p.source}`
    if (!p.text || seen.has(key)) return false
    seen.add(key)
    return true
  })
  return zsh === undefined ? { parts } : { parts, zsh }
}

/**
 * Premier passage propre à zsh qui lance du code (qualificatif de glob `e` ou `+`, drapeau `e`
 * d'une expansion), tel que tapé, ou `undefined` (chasse 1.4, T3). Lu hors guillemets simples et
 * hors corps de heredoc ; `#` lu à la lettre (zsh interactif).
 */
export function zshCode(command: string): string | undefined {
  return readShell(command).zsh
}

/** Passage cité : de la commande qui contient la tournure jusqu'à sa fin. */
function zshPassage(command: string, [start, end]: [number, number]): string {
  return command
    .slice(start, Math.min(end, command.length))
    .replace(/^[\s;&|()]+/, '')
    .trim()
}
