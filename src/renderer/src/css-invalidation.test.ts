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

  it('ni « + * » ni « ~ * »', () => {
    const found = Object.entries(sheets).flatMap(([file, css]) =>
      selectors(css)
        .filter((s) => /[+~]\s*\*/.test(s))
        .map((s) => `${file} : ${s}`)
    )
    expect(found).toEqual([])
  })
})
