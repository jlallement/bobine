/**
 * Apparence de l'interface (fiches 027, 136) : polices et tailles, largeur du fil, accent et thème
 * du mode, posés sur la page. Partagée par la fenêtre principale, la fenêtre rapide (fiche 062) et
 * la fenêtre À propos. Le clair ou sombre suit `nativeTheme`, réglé par le main ; le thème de
 * chaque mode (Nuit noire, Fjord, Aurore…) est repris à chaque changement de mode.
 */
import type { Preferences } from '@shared/preferences'
import { PRESENTATION_FONT_BOOST } from '@shared/presentation'
import { accentOf, paletteFor } from '@shared/themes'
import { APPEARANCE_APPLIED } from './appearance-event'
import './terminal-symbols.css'

/** Ce qu'il faut pour l'apparence : les préférences (la vue des réglages convient). */
export interface AppearanceSource {
  preferences: Preferences
}

/**
 * Police des réponses en CSS : celle de l'interface (Inter, livrée), la sans serif du système
 * (`system-sans` : SF Pro sur macOS), le serif ou une police installée.
 */
export function conversationFontCss(font: string): string {
  if (font === 'sans') return 'var(--font-ui)'
  if (font === 'serif') return 'var(--font-serif)'
  if (font === SYSTEM_SANS) return 'var(--font-system-ui)'
  return `'${font}', var(--font-ui)`
}

/** Sans serif du système (fiche 145) : à la place d'Inter, livrée. */
export const SYSTEM_SANS = 'system-sans'
/** Police à chasse fixe du système (fiche 145) : à la place de JetBrains Mono, livrée. */
export const SYSTEM_MONO = 'system-mono'

/**
 * Police du code en CSS ; `system` : celle de l'app (JetBrains Mono, livrée) ; `system-mono` : la
 * police à chasse fixe du système (SF Mono sur macOS).
 */
export function codeFontCss(font: string): string {
  if (font === 'system') return 'var(--font-mono)'
  if (font === SYSTEM_MONO) return 'var(--font-system-mono)'
  return `'${font}', var(--font-mono)`
}

/** Nerd Font livrée avec l'app pour les icônes (`terminal-symbols.css`, fiche 201). */
export const TERMINAL_SYMBOLS_FAMILY = 'Bobine Nerd Font'

/**
 * Polices du terminal par défaut (« Automatique ») : d'abord les « Nerd Fonts » courantes (icônes
 * des invites powerlevel10k, starship… si l'utilisateur en a installé une), puis la police mono.
 * Avant le générique `monospace`, la Nerd Font livrée (fiche 201) : elle ne sert qu'aux
 * caractères absents des polices précédentes (icônes de la zone privée d'Unicode), les lettres
 * restent dans la police choisie, SF Mono ou Menlo.
 */
const TERMINAL_FONTS = [
  '"MesloLGS NF"',
  '"MesloLGLDZ Nerd Font Mono"',
  '"MesloLGS Nerd Font Mono"',
  '"MesloLGM Nerd Font Mono"',
  '"JetBrainsMono Nerd Font Mono"',
  '"FiraCode Nerd Font Mono"',
  '"Hack Nerd Font Mono"',
  'ui-monospace',
  '"SF Mono"',
  'Menlo',
  JSON.stringify(TERMINAL_SYMBOLS_FAMILY),
  'monospace'
].join(', ')

/** Police du terminal : celle choisie, puis la liste par défaut ; rien : la liste seule. */
export function terminalFontCss(family: string | undefined): string {
  return family ? `${JSON.stringify(family)}, ${TERMINAL_FONTS}` : TERMINAL_FONTS
}

let symbolsLoad: Promise<void> | undefined
let symbolsSettled = false
/**
 * Charge la police des icônes, une fois (fiche 201). xterm.js mesure la largeur des caractères à
 * leur premier affichage et la garde : mesurée avant le chargement, une icône serait un carré
 * vide mal calé. Le terminal attend donc cette promesse avant de s'ouvrir ; elle ne rejette
 * jamais et rend la main au plus tard après `timeoutMs` (police illisible : carrés, pas de blocage).
 */
export function loadTerminalSymbols(timeoutMs = 1500): Promise<void> {
  symbolsLoad ??= new Promise<void>((resolve) => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts
    const done = () => {
      symbolsSettled = true
      resolve()
    }
    if (!fonts?.load) return done()
    const timer = setTimeout(done, timeoutMs)
    fonts
      .load(`12px ${JSON.stringify(TERMINAL_SYMBOLS_FAMILY)}`, '\ue0a0')
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer)
        done()
      })
  })
  return symbolsLoad
}

/** Déjà chargée (ou abandonnée) : le terminal peut s'ouvrir sans attendre. */
export function terminalSymbolsSettled(): boolean {
  return symbolsSettled
}

let current: Preferences | null = null
/** Mode présentation (fiche 159) : le texte du fil est plus grand. */
let presenting = false
let watching = false
const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)')

/** Variante du mode affiché (`data-palette`) : Nuit noire, Fjord, Fjord nuit, Aurore, Aurore nuit, ou rien. */
/** Classe qui retient les transitions CSS pendant un changement d'allure (seconde revue UI). */
export const SWITCHING_CLASS = 'appearance-switching'
let holds = 0

/**
 * Retient toutes les transitions CSS pendant un changement d'allure, jusqu'à `until` puis deux
 * images : sans cela, une fois la fenêtre passée au clair, les listes et le texte des segments
 * rejouaient leur propre transition de couleur depuis l'ancienne (éclair sombre, texte presque
 * blanc sur la pastille claire). Plusieurs changements qui se chevauchent : la classe reste
 * jusqu'à la fin du dernier.
 */
export function holdTransitions(until: Promise<void> = Promise.resolve()): void {
  holds += 1
  document.documentElement.classList.add(SWITCHING_CLASS)
  const release = () => {
    holds = Math.max(0, holds - 1)
    if (holds === 0) document.documentElement.classList.remove(SWITCHING_CLASS)
  }
  void until.then(() => requestAnimationFrame(() => requestAnimationFrame(release)))
}

/** macOS change seul de mode (clair ↔ sombre) : thème de l'autre mode, transitions retenues. */
function onModeChange(): void {
  holdTransitions()
  applyPalette()
}

function applyPalette(): void {
  if (!current) return
  const palette = paletteFor(current, darkQuery()?.matches ?? false)
  document.documentElement.dataset['palette'] =
    palette === 'light' || palette === 'dark' ? '' : palette
}

/** Ce qui change l'allure de toute la fenêtre : mode, thèmes, accent, densité (fiche 311, 13). */
export function lookOf(
  prefs: Pick<Preferences, 'theme' | 'lightTheme' | 'darkTheme' | 'accent' | 'density'>
): string {
  return [prefs.theme, prefs.lightTheme, prefs.darkTheme, prefs.accent, prefs.density].join('|')
}

/** Attente au plus du changement de mode par macOS (clair ↔ sombre), pendant le fondu. */
export const MODE_SWITCH_WAIT_MS = 200

/**
 * Fondu enchaîné au changement d'allure (fiche 311, 13), par l'API View Transitions de Chromium :
 * seulement quand une allure est déjà posée et que le geste de l'utilisateur la change (pas au
 * premier affichage, ni pour la taille du texte ou la police), et jamais quand on réduit les
 * animations. Le changement de mode clair ↔ sombre passe par macOS (`nativeTheme`) : le fondu
 * attend qu'il arrive (au plus `MODE_SWITCH_WAIT_MS`), sinon il montrerait deux fois la même image.
 */
export function crossFades(before: Preferences | null, next: Preferences): boolean {
  if (!before || lookOf(before) === lookOf(next)) return false
  if (typeof document.startViewTransition !== 'function') return false
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Le mode affiché (sombre ?) attendu après ce choix ; `undefined` : celui de macOS, inconnu ici. */
function expectedDark(theme: Preferences['theme']): boolean | undefined {
  return theme === 'system' ? undefined : theme === 'dark'
}

/** Résolue quand le mode affiché a changé (ou est déjà le bon), au plus tard après l'attente. */
function modeSettled(theme: Preferences['theme']): Promise<void> {
  const query = darkQuery()
  const wanted = expectedDark(theme)
  if (!query || (wanted !== undefined && query.matches === wanted)) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      query.removeEventListener('change', done)
      resolve()
    }
    const timer = setTimeout(done, MODE_SWITCH_WAIT_MS)
    query.addEventListener('change', done)
  })
}

/**
 * Fondu en cours de préparation : l'allure visée et la dernière demande, appliquée par le rappel
 * de la transition. Un changement arrive deux fois (réglage posé ici, puis son écho par l'IPC) :
 * la seconde demande, de même allure, ne relance pas de transition — elle aurait interrompu la
 * première et fondu du nouveau vers le nouveau (revue UI de la fiche 311).
 */
let fading: { look: string; source: AppearanceSource } | null = null

/**
 * Tout ce que `applyNow` pose sur la page. Les réglages changent aussi pour autre chose (modèle
 * retenu, historique des envois, à chaque tour) : sans changement de cette clé, rien n'est reposé
 * (fiche 347). La classe qui retient les transitions, posée sur `html`, faisait recalculer le
 * style de tout le document, deux fois par tour : 140 ms sur un fil de 5 000 éléments.
 */
function appliedKey(prefs: Preferences): string {
  return JSON.stringify([
    lookOf(prefs),
    prefs.conversationFont,
    prefs.conversationFontSize,
    prefs.threadWidth,
    prefs.codeFont,
    prefs.codeFontSize,
    prefs.codeLigatures,
    presenting
  ])
}
/** Clé de la dernière apparence posée ; `null` avant la première. */
let appliedAs: string | null = null

export function applyAppearance(source: AppearanceSource): void {
  if (fading && fading.look === lookOf(source.preferences)) {
    fading.source = source
    return
  }
  if (!fading && appliedAs === appliedKey(source.preferences)) {
    current = source.preferences
    return
  }
  if (crossFades(current, source.preferences)) {
    const modeChanges = current?.theme !== source.preferences.theme
    const pending = { look: lookOf(source.preferences), source }
    fading = pending
    document.startViewTransition(() => {
      if (fading === pending) fading = null
      if (!modeChanges) return applyNow(pending.source)
      // Le mode change par macOS, un peu après : transitions retenues jusque-là.
      const settled = modeSettled(source.preferences.theme)
      holdTransitions(settled)
      applyNow(pending.source)
      return settled
    })
    return
  }
  applyNow(source)
}

function applyNow(source: AppearanceSource): void {
  holdTransitions()
  const prefs = source.preferences
  const root = document.documentElement.style
  root.setProperty('--conv-font', conversationFontCss(prefs.conversationFont))
  root.setProperty(
    '--conv-size',
    `${prefs.conversationFontSize + (presenting ? PRESENTATION_FONT_BOOST : 0)}px`
  )
  root.setProperty(
    '--column-width',
    { narrow: '640px', normal: '740px', wide: '960px' }[prefs.threadWidth]
  )
  document.documentElement.dataset['accent'] = accentOf(prefs.accent)
  document.documentElement.dataset['density'] = prefs.density
  if (prefs.codeFont === 'system') root.removeProperty('--font-code')
  else root.setProperty('--font-code', codeFontCss(prefs.codeFont))
  root.setProperty('--code-size', `${prefs.codeFontSize}px`)
  // Ligatures du code (fiche 145) : coupées par défaut, `!=` reste `!=`.
  root.setProperty('--code-ligatures', prefs.codeLigatures ? 'normal' : 'none')
  current = prefs
  appliedAs = appliedKey(prefs)
  applyPalette()
  // Le mode change (« Système » suit macOS) : le thème choisi pour l'autre mode.
  if (!watching) {
    watching = true
    darkQuery()?.addEventListener('change', onModeChange)
  }
  // Taille du texte peut-être changée : la zone de saisie recalcule sa hauteur (fiche 294).
  window.dispatchEvent(new Event(APPEARANCE_APPLIED))
}

/** Mode présentation activé ou coupé : reprend la taille du texte du fil. */
export function setPresenting(on: boolean): void {
  presenting = on
  if (current) applyAppearance({ preferences: current })
}
