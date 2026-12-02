/**
 * Contraste élevé du système (fiche 321, Ac4) : « Augmenter le contraste » de macOS, ou le réglage
 * équivalent de Windows et de Linux, que Chromium rapporte par `prefers-contrast: more`. Chaque
 * palette garde ses couleurs ; seuls les neutres qui portent la lecture et les limites des
 * contrôles sont renforcés, vers le texte, jusqu'à un seuil vérifié sur chaque fond :
 *
 * - texte secondaire (`--text-2`) à 9:1, texte atténué (`--muted`) à 7:1 (WCAG AAA) ;
 * - bordure forte (`--border-strong`, champs et contrôles) à 4,5:1, filets (`--border`) à 2:1 ;
 * - anneau de focus (`--focus-ring`) : la couleur du texte.
 *
 * `scripts/themes-css.mts` en tire un bloc `@media (prefers-contrast: more)` par palette et par
 * accent ; les essais de contraste (`themes.test.ts`) passent aussi sur ces jetons.
 */
import { contrastRatio, mix } from './contrast.ts'
import { selectChevron, type ThemeTokens } from './themes.ts'

/** Seuils visés en contraste élevé, sur les fonds où le rôle se pose. */
export const HIGH_CONTRAST = {
  text2: 9,
  muted: 7,
  borderStrong: 4.5,
  border: 2
} as const

/**
 * Variables posées en contraste élevé : toujours les mêmes, pour chaque palette et chaque accent
 * (la cascade du CSS généré compte sur ce jeu fixe : voir `scripts/themes-css.mts`).
 */
export const HIGH_CONTRAST_VARIABLES = [
  '--text-2',
  '--muted',
  '--border',
  '--border-strong',
  '--focus-ring',
  '--select-chevron'
] as const

/** La couleur la plus proche de `color`, vers `target`, qui atteint `min` sur chaque fond. */
export function toward(color: string, target: string, backgrounds: string[], min: number): string {
  for (let percent = 0; percent <= 100; percent += 2) {
    const candidate = mix(target, percent, color)
    if (backgrounds.every((bg) => contrastRatio(candidate, bg) >= min)) return candidate
  }
  return target
}

/** Jetons d'un thème en contraste élevé. */
export function highContrastTokens(t: ThemeTokens): ThemeTokens {
  const reading = [t.bg, t.sidebar, t.surface, t.surface2]
  return {
    ...t,
    text2: toward(t.text2, t.text, reading, HIGH_CONTRAST.text2),
    muted: toward(t.muted, t.text, reading, HIGH_CONTRAST.muted),
    borderStrong: toward(t.borderStrong, t.text, [t.bg, t.surface], HIGH_CONTRAST.borderStrong),
    border: toward(t.border, t.text, [t.bg, t.surface], HIGH_CONTRAST.border),
    focusRing: t.text
  }
}

/** Variables CSS posées en contraste élevé (`HIGH_CONTRAST_VARIABLES`), pour un thème. */
export function highContrastVariables(t: ThemeTokens): Record<string, string> {
  const hc = highContrastTokens(t)
  return {
    '--text-2': hc.text2,
    '--muted': hc.muted,
    '--border': hc.border,
    '--border-strong': hc.borderStrong,
    '--focus-ring': hc.focusRing,
    '--select-chevron': selectChevron(hc.muted)
  }
}
