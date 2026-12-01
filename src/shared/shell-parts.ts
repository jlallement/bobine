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

type Context = 'code' | 'single' | 'double' | 'substitution' | 'subshell' | 'backtick'

/** Mots du shell qui précèdent une commande sans en être une. */
const RESERVED = new Set([
  '!',
  '{',
  '}',
  'if',
  'then',
  'elif',
  'else',
  'fi',
  'do',
  'done',
  'while',
  'until',
  'time',
  'esac'
])

/** Affectation en tête de commande (`NODE_ENV=test npm test`), sans guillemets. */
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=\S*$/

/** Caractères après lesquels `#` commence un mot (métacaractères du shell, blancs). */
const WORD_START = ' \t\n\r;&|()<>`'

class Scanner {
  readonly parts: string[] = []
  private current = ''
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
  private readonly outer: string[] = []

  constructor(text: string, comments: boolean, marks = false) {
    this.text = text
    this.comments = comments
    this.marks = marks
  }

  run(): string[] {
    for (let i = 0; i < this.text.length; i = this.step(i));
    this.flush()
    // Substitution restée ouverte : les commandes qui la contenaient comptent aussi.
    this.parts.push(...this.outer.splice(0))
    return this.parts
  }

  private get context(): Context {
    return this.stack.at(-1) ?? 'code'
  }

  private flush(): void {
    this.parts.push(this.current)
    this.current = ''
  }

  /** Début d'une substitution : sa commande commence ; celle qui la contient est gardée (`marks`). */
  private open(): void {
    if (this.marks) {
      this.outer.push(this.current)
      this.current = ''
    } else this.flush()
  }

  /** Fin d'une substitution : la commande qui la contient reprend, marquée (`marks`). */
  private close(): void {
    this.flush()
    if (this.marks) this.current = (this.outer.pop() ?? '') + '$(…)'
  }

  /** Lit le caractère `i` ; rend la position suivante. */
  private step(i: number): number {
    const text = this.text
    const c = text[i] ?? ''
    const context = this.context
    if (context === 'single') {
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
        this.open()
      }
      return i + 1
    }
    // Expression arithmétique `$(( … ))` : des noms de variables, pas des commandes.
    if (text.startsWith('$((', i)) {
      const end = this.arithmeticEnd(i)
      // Une substitution dedans (`$(( $(rm x) ))`) s'exécute : découpée comme ailleurs.
      if (!/\$\(|`/.test(text.slice(i + 3, end))) {
        this.current += text.slice(i, end)
        return end
      }
    }
    if (c === '$' && text[i + 1] === '(') {
      this.stack.push('substitution')
      this.open()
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
    if (c === '"' || c === "'") {
      this.stack.push(c === '"' ? 'double' : 'single')
      this.current += c
      return i + 1
    }
    if (c === '(') {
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
    if (c === '<' && text[i + 1] === '<' && text[i + 2] !== '<') return this.heredoc(i)
    if (c === '\n' || c === '\r') {
      this.flush()
      return this.skipHeredocBodies(i + 1)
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

  /** Fin de `$(( … ))` (après ses parenthèses fermantes) ; non fermée : la fin du texte. */
  private arithmeticEnd(i: number): number {
    let depth = 0
    for (let j = i + 1; j < this.text.length; j++) {
      const c = this.text[j]
      if (c === '(') depth++
      else if (c === ')' && --depth === 0) return j + 1
    }
    return this.text.length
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
  while (words.length > 0 && (RESERVED.has(words[0] ?? '') || ASSIGNMENT.test(words[0] ?? ''))) {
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

/**
 * Commandes simples de `command` pour l'analyse des enveloppes (fiche 318) : même découpage que
 * `shellParts` (deux lectures des commentaires, heredocs sautés), texte brut (guillemets et
 * espaces gardés, pour être relu mot à mot), une substitution laissant la marque `$(…)` dans la
 * commande qui la contient (et sa propre commande à part).
 */
export function shellCommands(command: string): string[] {
  const read = (comments: boolean) => new Scanner(command, comments, true).run()
  const parts = [...read(false), ...(command.includes('#') ? read(true) : [])]
  return [...new Set(parts.map((p) => p.trim()).filter(Boolean))]
}
