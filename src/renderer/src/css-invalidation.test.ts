/**
 * Sélecteurs qui font recalculer le style de tout le fil (fiche 347). Un combinateur de frères
 * (`+`, `~`) dont le sujet est universel (`* + *`, `~ *`) : Chromium ne peut pas filtrer l'élément
 * inséré, et toute insertion, n'importe où, invalide le style de tout ce qui le suit. Sur un fil de
 * 5 000 éléments, ≈ 130 ms au début de chaque tour (`.work-changes > * + *::before`). Écrire
 * `> :not(:first-child)` à la place (même sens).
 */
import { describe, expect, it } from 'vitest'

const sheets = import.meta.glob(['./**/*.css'], {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

/** Sélecteurs de chaque feuille (texte avant chaque `{`, commentaires ôtés). */
function selectors(css: string): string[] {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('{')
    .slice(0, -1)
    .map((chunk) => chunk.slice(chunk.lastIndexOf('}') + 1).trim())
    .filter((s) => s && !s.startsWith('@'))
}

describe('aucun sélecteur de frères au sujet universel (fiche 347)', () => {
  it('le CSS du renderer est lu', () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(10)
  })

  it('ni « + * » ni « ~ * », ni sujet sans type, classe, identifiant ni attribut (« + :not(…) », « ~ :hover »)', () => {
    const found = Object.entries(sheets).flatMap(([file, css]) =>
      selectors(css)
        .flatMap((s) => s.split(/,(?![^(]*\))/))
        .filter(universalSibling)
        .map((s) => `${file} : ${s.trim()}`)
    )
    expect(found).toEqual([])
  })

  it('l’essai reconnaît les sujets universels, explicites ou non', () => {
    for (const bad of [
      '.a > * + *::before',
      '.a ~ *',
      '.a + :not(.b)',
      '.a ~ :hover',
      '.a + ::before',
      '.a + :first-child .b'
    ]) {
      expect(universalSibling(bad), bad).toBe(true)
    }
    for (const ok of [
      '.a + .b',
      '.a ~ div',
      '.a + [hidden]',
      '.a + #b',
      '.a + :is(h1, h2)',
      '.a + :is(.b, .c):hover',
      '.a:not(.b + .c)',
      '.a + .b:not(:first-child)',
      '.a:nth-child(2n+1)',
      'li:nth-of-type(n + 3) > .b'
    ]) {
      expect(universalSibling(ok), ok).toBe(false)
    }
  })
})

/**
 * Sélecteur dont un combinateur de frères (`+`, `~`) mène à un composé sans type, classe,
 * identifiant ni attribut : `*`, ou seulement des pseudo-classes et pseudo-éléments (`:not(…)`,
 * `:hover`, `::before`). `:is(…)` et `:where(…)` comptent par ce qu'ils contiennent.
 */
function universalSibling(selector: string): boolean {
  const flat = selector
    // Attributs : leur `~=` n'est pas un combinateur.
    .replace(/\[[^\]]*\]/g, '[a]')
    // Les arguments de `:not(…)` et `:has(…)` ne sont pas le sujet.
    .replace(/:(?:not|has)\((?:[^()]|\([^()]*\))*\)/g, ':x')
  return compoundsAfterSiblings(flat).some((compound) => {
    const subject = compound
      // `:is(h1, h2)` : son contenu porte les traits.
      .replace(/:(?:is|where)\(([^()]*)\)/g, (_, inside: string) =>
        /(^|[\s,])[a-z.#[]/i.test(inside) ? 'T' : ''
      )
      .replace(/::?[a-z-]+(\([^()]*\))?/gi, '')
      .replace(/^\*/, '')
    return !/^[a-z]|[.#[]|T/i.test(subject)
  })
}

/** Composés qui suivent un `+` ou un `~` (parenthèses comprises). */
function compoundsAfterSiblings(selector: string): string[] {
  const found: string[] = []
  // Hors parenthèses seulement : le `+` de `:nth-child(2n+1)` n'est pas un combinateur.
  let outer = 0
  for (let i = 0; i < selector.length; i++) {
    if (selector[i] === '(') outer++
    if (selector[i] === ')') outer--
    if (outer > 0 || (selector[i] !== '+' && selector[i] !== '~')) continue
    let j = i + 1
    while (selector[j] === ' ') j++
    let depth = 0
    let compound = ''
    for (; j < selector.length; j++) {
      const c = selector[j] ?? ''
      if (depth === 0 && /[\s>+~]/.test(c)) break
      if (c === '(') depth++
      if (c === ')') depth--
      compound += c
    }
    found.push(compound)
  }
  return found
}
