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

class Scanner {
  readonly parts: string[] = []
  private current = ''
  private readonly stack: Context[] = ['code']
  /** Heredocs ouverts sur la ligne en cours : délimiteur, et `<<-` (tabulations ignorées). */
  private heredocs: { word: string; strip: boolean }[] = []

  private readonly text: string

  constructor(text: string) {
    this.text = text
  }

  run(): string[] {
    for (let i = 0; i < this.text.length; i = this.step(i));
    this.flush()
    return this.parts
  }

  private get context(): Context {
    return this.stack.at(-1) ?? 'code'
  }

  private flush(): void {
    this.parts.push(this.current)
    this.current = ''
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
      if (context === 'backtick') this.stack.pop()
      else this.stack.push('backtick')
      this.flush()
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
      this.flush()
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
      if (this.context === 'substitution' || this.context === 'subshell') this.stack.pop()
      this.flush()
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
  const parts = new Scanner(command)
    .run()
    .map((p) => p.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
  const all = parts.flatMap((p) => [p, bare(p)]).filter(Boolean)
  return [...new Set(all)]
}
