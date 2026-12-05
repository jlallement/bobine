/**
 * Anneau de focus (fiche 321) : toute règle `:focus…` qui trace un contour coloré prend
 * `--focus-ring` (l'accent plein, 3:1 au moins sur chaque fond ; le texte en contraste élevé),
 * jamais l'accent à 60 % d'opacité qui tombait sous le seuil en clair. Balayage des feuilles.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Toutes les feuilles du renderer, lues sur le disque : dans les essais de composants, seules
 * quelques feuilles sont lisibles par `?raw` (`vitest.config.ts`), les autres y sont vides.
 */
const dir = join(import.meta.dirname, '..', 'src', 'renderer', 'src')
const sheets: Record<string, string> = Object.fromEntries(
  (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.css') && !f.endsWith('themes.generated.css'))
    .map((f) => [`./${relative(dir, join(dir, f))}`, readFileSync(join(dir, f), 'utf8')])
)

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

/** Toutes les règles d'une feuille, commentaires retirés (celles d'un `@media` comprises). */
function rules(css: string): { selector: string; body: string }[] {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...flat.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({
    selector: (m[1] ?? '').replace(/^\s*@media[^{]*$/m, '').trim(),
    body: m[2] ?? ''
  }))
}

const a11y = sheets['./a11y.css'] ?? ''
const flatA11y = a11y.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
/** Classes citées dans les règles de focus d'`a11y.css` (anneau `--focus-ring`). */
const ringed = rules(a11y)
  .filter((r) => r.selector.includes('focus-visible') && r.body.includes('var(--focus-ring)'))
  .flatMap((r) => r.selector.match(/\.[a-z][\w-]*/g) ?? [])
/** Bloc `prefers-contrast: more` d'`a11y.css`. */
const contrastBlock = flatA11y.slice(flatA11y.indexOf('@media (prefers-contrast: more)'))
const contrastControls = rules(contrastBlock)
  .filter((r) => r.body.includes('border-color: var(--border-strong)'))
  .flatMap((r) => r.selector.match(/\.[a-z][\w-]*(?: [a-z]+)?/g) ?? [])
/** Première classe d'un sélecteur (le composant visé). */
const firstClass = (selector: string) => selector.match(/\.[a-z][\w-]*/)?.[0] ?? selector

/**
 * Indicateurs de focus laissés tels quels, avec leur raison : la saisie a son propre liseré (fiche
 * 311), les éléments de menu et les résultats suivent le motif de sélection (fond) de leurs listes.
 */
const FOCUS_EXEMPT: Record<string, string> = {
  '.composer': 'liseré de la saisie au focus (fiche 311)',
  '.menu-item': 'élément de menu Radix : surbrillance de la sélection',
  '.files-hit': 'option de la recherche de fichiers : surbrillance de la sélection',
  '.model-list': 'liste à option active (aria-activedescendant)',
  '.roundtable-menu-list': 'liste à option active (aria-activedescendant)',
  '.dialog': 'conteneur du dialogue, jamais atteint au clavier',
  '.page-frozen': 'capture figée de la page annotée, pas un contrôle',
  '.theme-choice': 'vignette du thème : anneau sur la vignette (.theme-thumb)',
  '.chip': 'focus à la souris seulement (:not(:focus-visible))',
  '[data-work-anchor]': 'focus à la souris seulement (:not(:focus-visible))',
  '.file-code': 'zone de code défilante, pas un contrôle',
  '.onboarding-title': 'titre d’étape focalisé (tabIndex -1), pas un contrôle'
}

/**
 * Règles exemptées une à une, par leur sélecteur exact : une autre règle du même composant qui
 * retirerait l'anneau ne passe pas (troisième revue de la fiche 327, mineur 3).
 */
const FOCUS_EXEMPT_RULES: Record<string, string> = {
  '.git-row .changes-check:focus-visible':
    'case de la vue Git : l’anneau --focus-ring est sur toute la ligne (fiche 327)',
  '.git-section-head .changes-check:focus-visible':
    'case d’un titre de groupe : l’anneau --focus-ring est sur le titre et sa case (fiche 327, inc. 2)'
}

describe('focus par bordure et contraste élevé des contrôles (revue de la fiche 321)', () => {
  it('a11y.css est chargée et ses anneaux prennent --focus-ring', () => {
    expect(a11y).not.toBe('')
    expect(ringed.length).toBeGreaterThan(8)
  })

  it('aucun focus dit seulement par un bord, une ombre ou rien : anneau --focus-ring', () => {
    const missing = Object.entries(sheets).flatMap(([file, css]) =>
      file === './a11y.css'
        ? []
        : rules(css)
            .filter((r) => r.selector.includes(':focus') && !r.selector.includes(':not(:focus'))
            .filter((r) => !(r.selector.replace(/\s+/g, ' ') in FOCUS_EXEMPT_RULES))
            .filter(
              (r) =>
                /outline\s*:\s*(none|0)\b/.test(r.body) ||
                (/(border(-[a-z]+)?-color|box-shadow)\s*:/.test(r.body) &&
                  !/outline\s*:/.test(r.body))
            )
            .map((r) => firstClass(r.selector))
            .filter((c) => !ringed.includes(c) && !(c in FOCUS_EXEMPT))
            .map((c) => `${file} : ${c}`)
    )
    expect(missing).toEqual([])
  })

  it('contraste élevé : tout contrôle bordé de --border passe à --border-strong', () => {
    const EXEMPT = new Set([
      '.work-group', // bouton d'action : fond plein, le bord n'est pas sa limite
      '.worktree-actions', // bouton grisé : non actif (WCAG 1.4.11 ne s'applique pas)
      '.composer-capture-problem' // avis, pas un contrôle
    ])
    const missing = Object.entries(sheets).flatMap(([file, css]) =>
      file === './a11y.css'
        ? []
        : rules(css)
            .filter(
              (r) =>
                /border(-[a-z]+)?\s*:[^;]*var\(--border\)/.test(r.body) &&
                /input|textarea|select|search|field|composer|address|editor|button|comment/.test(
                  r.selector
                ) &&
                !/:focus|:hover|@media/.test(r.selector)
            )
            .flatMap((r) => r.selector.split(',').map((s) => s.trim()))
            .filter((s) => !EXEMPT.has(firstClass(s)))
            .filter(
              (s) =>
                !contrastControls.some(
                  (c) => s === c || s.startsWith(`${c} `) || s.startsWith(`${c}.`)
                )
            )
            .map((s) => `${file} : ${s}`)
    )
    expect(missing).toEqual([])
  })

  it('contraste élevé : ni fondu en haut ni en bas ; le filet sur la barre, rien dessous', () => {
    const rule = (selector: string) =>
      rules(contrastBlock).find((r) => r.selector === selector)?.body
    // Rien ne déborde sous la barre (l'accueil a son indicateur d'étapes juste dessous).
    expect(rule(':root .main-header::after')).toContain('display: none;')
    expect(rule(':root .main-header::after')).not.toMatch(/background|opacity: 1/)
    expect(rule(':root .main-header')).toContain('border-bottom: 1px solid var(--border-strong);')
    expect(rule(':root .main-header')).toContain('background: var(--touch-fade, var(--bg));')
    // Même filet que celui du panneau latéral, à la même hauteur (52 px).
    expect(rule(':root .side-panel-head')).toContain('border-bottom-color: var(--border-strong);')
    expect(rule(':root .thread-dock::before')).toContain('opacity: 0;')
    const styles = sheets['./styles.css'] ?? ''
    const height = (selector: string) =>
      rules(styles)
        .find((r) => r.selector === selector)
        ?.body.match(/height:\s*(\d+px)/)?.[1]
    expect(height('.main-header')).toBe(height('.side-panel-head'))
  })

  /**
   * Anneaux coupés (revue UI v3) : un contrôle dans un parent qui coupe ce qui dépasse (`overflow:
   * hidden`) garde son anneau dedans (`outline-offset` négatif). Les onglets du panneau, et tout
   * bouton, champ ou lien qu'une règle « parent enfant » place dans un tel parent.
   */
  it('contrôles dans un parent qui coupe : anneau tracé dedans', () => {
    const all = Object.values(sheets).flatMap((css) => rules(css))
    const clipping = new Set(
      all
        .filter((r) => /overflow(-[xy])?\s*:\s*(hidden|clip)/.test(r.body))
        .flatMap((r) => r.selector.split(',').map((s) => s.trim()))
        .filter((s) => /^\.[\w-]+$/.test(s))
    )
    const nested = all
      .flatMap((r) => r.selector.split(',').map((s) => s.trim().replace(/\s+/g, ' ')))
      .filter((s) => {
        const m = /^(\.[\w-]+) (.*)$/.exec(s)
        return (
          !!m &&
          clipping.has(m[1] ?? '') &&
          !(m[2] ?? '').includes(':') &&
          /(^|[\s>])(button|input|select|textarea|a)\b|\.btn\b/.test(m[2] ?? '')
        )
      })
    const inset = rules(a11y)
      .filter((r) => r.selector.includes(':focus-visible') && /outline-offset:\s*-/.test(r.body))
      .map((r) => r.selector.replace(/\s+/g, ' '))
      .join(' | ')
    expect(nested).toContain('.stepper button')
    for (const selector of [...new Set(nested), '.side-panel-tab-main']) {
      expect(inset, selector).toContain(selector)
    }
  })
})

describe('vue Git : la ligne courante (fiche 327, revues de l’incrément 1)', () => {
  it('fond et anneau --focus-ring sur toute la ligne, au Tab comme à l’ouverture ; la case sans anneau en plus', () => {
    const git = rules(sheets['./git-view.css'] ?? '')
    const line = git.find((r) =>
      r.selector
        .split(',')
        .map((x) => x.trim())
        .includes('.git-row:has(.changes-check:focus-visible)')
    )
    // Au Tab (`:focus-visible`) et à l'ouverture ou aux flèches (`data-keyboard`) : la même règle.
    expect(line?.selector.replace(/\s+/g, ' ')).toBe(
      '.git-row:has(.changes-check:focus-visible), .git-list[data-keyboard] .git-row:has(.changes-check:focus)'
    )
    expect(line?.body).toContain('outline: 2px solid var(--focus-ring);')
    expect(line?.body).toContain('background: var(--surface-3);')
    const box = git.find((r) => r.selector === '.git-row .changes-check:focus-visible')
    expect(box?.body).toContain('outline: none;')
  })

  it('titre de groupe (fiche 327, inc. 2) : l’anneau sur le titre et sa case, au Tab comme aux flèches', () => {
    const git = rules(sheets['./git-view.css'] ?? '')
    const title = git.find((r) =>
      r.selector
        .split(',')
        .map((x) => x.trim())
        .includes('.git-section-title:has(.changes-check:focus-visible)')
    )
    expect(title?.selector.replace(/\s+/g, ' ')).toBe(
      '.git-section-title:has(.changes-check:focus-visible), .git-list[data-keyboard] .git-section-title:has(.changes-check:focus)'
    )
    expect(title?.body).toContain('outline: 2px solid var(--focus-ring);')
  })

  it('l’exemption est au sélecteur exact : aucune autre règle .git-list, .git-row ou .git-section ne retire l’anneau', () => {
    const git = rules(sheets['./git-view.css'] ?? '')
    const removing = git
      .filter((r) => /\.git-(list|row|section)/.test(r.selector) && r.selector.includes(':focus'))
      .filter((r) => /outline\s*:\s*(none|0)\b/.test(r.body))
      .map((r) => r.selector)
    expect(removing.sort()).toEqual(Object.keys(FOCUS_EXEMPT_RULES).sort())
  })
})
