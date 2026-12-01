/**
 * Anneau de focus (fiche 321) : toute règle `:focus…` qui trace un contour coloré prend
 * `--focus-ring` (l'accent plein, 3:1 au moins sur chaque fond ; le texte en contraste élevé),
 * jamais l'accent à 60 % d'opacité qui tombait sous le seuil en clair. Balayage des feuilles.
 */
import { describe, expect, it } from 'vitest'

const sheets = import.meta.glob(['./**/*.css', '!./themes.generated.css'], {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

/** Règles dont un sélecteur vise le focus et qui posent un contour ou un anneau. */
function focusRules(css: string): { selector: string; body: string }[] {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...flat.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .map((m) => ({ selector: (m[1] ?? '').trim(), body: m[2] ?? '' }))
    .filter((r) => r.selector.includes(':focus') && /outline\s*:\s*\d/.test(r.body))
}

describe('anneau de focus (fiche 321)', () => {
  it('les feuilles sont lues', () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(10)
  })

  it('jamais l’accent transparent ou brut : --focus-ring', () => {
    const offenders = Object.entries(sheets).flatMap(([file, css]) =>
      focusRules(css)
        .filter((r) => /outline\s*:[^;]*var\(--accent\)/.test(r.body))
        .map((r) => `${file} : ${r.selector}`)
    )
    expect(offenders).toEqual([])
  })

  it('l’anneau global de la page est --focus-ring', () => {
    const global = focusRules(sheets['./styles.css'] ?? '').find(
      (r) => r.selector === ':focus-visible'
    )
    expect(global?.body).toContain('outline: 2px solid var(--focus-ring);')
  })
})
