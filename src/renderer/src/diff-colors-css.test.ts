/**
 * Fiche 327, incrément 4 : ajout et suppression ont leurs jetons (`--add`, `--del`, `--add-text`,
 * `--del-text`, `--diff-new`, `--diff-old`), plus `--ok` et `--err` (succès, erreur) ; la forme dit
 * aussi la différence (une suppression n'est jamais pleine) ; rien ne touche au contenu affiché.
 * La cascade est relue dans le texte des feuilles.
 */
import { describe, expect, it } from 'vitest'
import gitView from './git-view.css?raw'
import styles from './styles.css?raw'
import syntax from './syntax.css?raw'

const SHEETS = { 'styles.css': styles, 'git-view.css': gitView, 'syntax.css': syntax }

/** Les règles d'une feuille : sélecteur et corps, sans les commentaires ; les @media déroulés. */
function rules(css: string): { selector: string; body: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const found: { selector: string; body: string }[] = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const selector = (m[1] ?? '')
      .trim()
      .replace(/^@[^{]*\{/, '')
      .trim()
    found.push({ selector, body: m[2] ?? '' })
  }
  return found
}
const all = Object.entries(SHEETS).flatMap(([file, css]) => rules(css).map((r) => ({ ...r, file })))
const body = (sheet: string, selector: string) =>
  rules(sheet)
    .filter((r) => r.selector === selector)
    .map((r) => r.body)
    .join('\n')

/** Les règles d'ajout et de suppression, où qu'elles soient. */
const ADD_DEL =
  /(diff-add|diff-del|diff-added|diff-removed|hljs-addition|hljs-deletion|git-bar|diff-changed|diff-badge|changes-badge\.(add|del)|git-icon\.(new|deleted)|git-file\.gone|git-word\.(new|deleted))/

describe('jetons d’ajout et de suppression (fiche 327, inc. 4)', () => {
  it('aucune règle d’ajout ou de suppression n’emploie plus --ok, --err, --ok-soft, --err-soft', () => {
    const left = all
      .filter((r) => ADD_DEL.test(r.selector))
      .filter((r) => /var\(--(ok|err)(-soft)?\)/.test(r.body))
      .map((r) => `${r.file} : ${r.selector}`)
    expect(left).toEqual([])
  })

  it('les chiffres et les signes : --add-text et --del-text', () => {
    expect(body(styles, '.diff-added')).toContain('color: var(--add-text)')
    expect(body(styles, '.diff-removed')).toContain('color: var(--del-text)')
  })
})

describe('la forme, pour tout le monde (fiche 327, inc. 4)', () => {
  it('barre de taille : case pleine pour un ajout, en contour pour une suppression, petite et grise sinon', () => {
    // Le plein en `box-shadow` : il reste en couleurs forcées, où `background` est remplacé.
    expect(body(gitView, '.git-bar i.a')).toMatch(/box-shadow: inset 0 0 0 \d+px var\(--add\)/)
    const del = body(gitView, '.git-bar i.d')
    expect(del).toMatch(/box-shadow: inset 0 0 0 1\.6px var\(--del\)/)
    expect(del).toContain('background: transparent')
    expect(body(gitView, '.git-bar i')).toContain('background: var(--surface-3)')
    // Des cases, pas des ronds : un petit coin, jamais le rayon des pastilles.
    expect(body(gitView, '.git-bar i')).toContain('border-radius: calc(var(--radius-xs) - 2.5px)')
  })

  it('couleurs forcées : le plein et le contour restent distincts', () => {
    expect(gitView).toMatch(
      /@media \(forced-colors: active\) \{[^@]*\.git-bar i\.a \{[^}]*forced-color-adjust: none;[^}]*CanvasText/
    )
  })

  it('diff compact : le signe en couleur dans la gouttière, à la place des filets', () => {
    expect(body(styles, '.diff-table.compact tr.diff-add .diff-sign')).toContain(
      'color: var(--add-text)'
    )
    expect(body(styles, '.diff-table.compact tr.diff-del .diff-sign')).toContain(
      'color: var(--del-text)'
    )
    expect(styles).not.toMatch(/border-right-color: var\(--(ok|err|add|del)\)/)
    // Après « ↪ », le signe répété reste gris.
    expect(body(styles, '.diff-table.compact .diff-wrap')).toContain('color: var(--muted)')
  })

  it('un supprimé : barré de 2 px en --del-text', () => {
    const gone = body(gitView, '.git-file.gone .git-name')
    expect(gone).toContain('text-decoration-color: var(--del-text)')
    expect(gone).toContain('text-decoration-thickness: 2px')
  })
})

describe('rien ne touche au contenu affiché (fiche 327, inc. 4)', () => {
  it('aucun filtre ni mélange sur la page ou sa racine', () => {
    const page = all.filter((r) =>
      r.selector.split(',').some((s) => /^(html|body|#root|:root)$/.test(s.trim()))
    )
    expect(
      page.filter((r) => /(^|[\s;])(filter|backdrop-filter|mix-blend-mode):/.test(r.body))
    ).toEqual([])
  })

  it('les jetons d’ajout et de suppression ne visent ni webview, ni iframe, ni image, ni vidéo', () => {
    const media = all.filter(
      (r) =>
        /(webview|iframe|\bimg\b|video|canvas)/.test(r.selector) &&
        /var\(--(add|del|add-text|del-text|diff-new|diff-old)\)/.test(r.body)
    )
    expect(media).toEqual([])
  })
})

describe('case partielle (fiche 327, inc. 4)', () => {
  it('un carré plein centré, plus le « − » de la case native (le signe de la suppression)', () => {
    const box = body(gitView, '.git-view .changes-check:indeterminate')
    expect(box).toContain('appearance: none')
    expect(box).toContain('background: var(--accent)')
    const mark = body(gitView, '.git-view .changes-check:indeterminate::before')
    expect(mark).toContain('background: var(--on-accent)')
    expect(mark).toMatch(/width: \d+px;[\s\S]*height: \d+px;/)
  })
})
