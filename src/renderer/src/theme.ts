/**
 * Thème affiché (fiche 134) : palette et accent lus sur la page, et l'abonnement à leurs
 * changements. Le clair ou le sombre suit `nativeTheme` (réglé par le main, vu par
 * `prefers-color-scheme`) ; les variantes (Nuit noire, Fjord, Aurore) et l'accent sont posés par
 * `applyAppearance` (`data-palette`, `data-accent`). Pour ce qui ne lit pas le CSS : xterm, Mermaid.
 * Contraste élevé du système (`prefers-contrast: more`, fiche 321) : les mêmes jetons renforcés que
 * le CSS généré.
 */
import { accentOf, paletteOf, themeTokens, type Palette, type ThemeTokens } from '@shared/themes'
import { highContrastTokens } from '@shared/theme-contrast'

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)')
const contrastQuery = () => window.matchMedia?.('(prefers-contrast: more)')

/** Palette affichée. */
export function currentPalette(): Palette {
  return paletteOf(document.documentElement.dataset['palette'], darkQuery()?.matches ?? false)
}

/** Jetons du thème affiché. */
export function currentTokens(): ThemeTokens {
  const tokens = themeTokens(currentPalette(), accentOf(document.documentElement.dataset['accent']))
  return contrastQuery()?.matches ? highContrastTokens(tokens) : tokens
}

/** Clé du thème affiché : change avec le mode, la palette, l'accent ou le contraste élevé. */
export function themeKey(): string {
  const root = document.documentElement
  return `${darkQuery()?.matches ?? false}:${root.dataset['palette'] ?? ''}:${root.dataset['accent'] ?? ''}:${contrastQuery()?.matches ?? false}`
}

/**
 * Prévient `changed` à chaque changement de mode, de palette, d'accent ou de contraste élevé ; rend
 * le désabonnement.
 */
export function subscribeTheme(changed: () => void): () => void {
  const media = darkQuery()
  const contrast = contrastQuery()
  media?.addEventListener('change', changed)
  contrast?.addEventListener('change', changed)
  const observer = new MutationObserver(changed)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-palette', 'data-accent']
  })
  return () => {
    media?.removeEventListener('change', changed)
    contrast?.removeEventListener('change', changed)
    observer.disconnect()
  }
}
