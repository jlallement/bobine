/**
 * Barre « Appareil » du navigateur intégré (fiche 295, ADR-0078) : ce qu'elle montre, tiré de
 * l'état du main (`BrowserState`), et le réglage qu'un geste envoie. Pur, sans React : le main
 * revérifie tout ce qui part (`browser:setDevice`).
 */
import type {
  BrowserColorScheme,
  BrowserDeviceRequest,
  BrowserState,
  EmulatedScreen
} from '@shared/browser'
import {
  SCREEN_SIZE_MAX,
  SCREEN_SIZE_MIN,
  deviceScreen,
  findDevice,
  type BrowserDevicePreset
} from '@shared/browser-devices'

/** Ce que montrent les deux champs : une taille, grise quand elle suit le panneau (`auto`). */
export interface ShownSize {
  width: number | undefined
  height: number | undefined
  /** Largeur du panneau (Adaptatif, ou `desktop` de l'agent) : valeurs grises, la page suit. */
  auto: boolean
}

/** Thème montré par les boutons : Auto, Clair, Sombre. */
export type ThemeChoice = 'auto' | BrowserColorScheme

/** L'agent tient la taille (son essai passe devant le réglage), le thème, ou rien. */
export function agentHolds(state: BrowserState): { screen: boolean; colorScheme: boolean } {
  return {
    screen: state.control?.screen === 'agent',
    colorScheme: state.control?.colorScheme === 'agent'
  }
}

/** Taille des champs : celle de l'agent s'il la tient, sinon celle du réglage. */
export function shownSize(state: BrowserState): ShownSize {
  const area = { width: state.areaSize?.width, height: state.areaSize?.height, auto: true }
  const trial = state.agent?.screen
  if (agentHolds(state).screen && trial !== undefined) {
    return trial === 'panel' ? area : { width: trial.width, height: trial.height, auto: false }
  }
  const screen = deviceScreen(state.device)
  return screen ? { width: screen.width, height: screen.height, auto: false } : area
}

/** Thème montré : celui de l'agent s'il le tient, sinon celui du réglage. */
export function shownTheme(state: BrowserState): ThemeChoice {
  const trial = state.agent?.colorScheme
  if (agentHolds(state).colorScheme && trial !== undefined) return trial
  return state.device?.colorScheme ?? 'auto'
}

/** Nom d'un appareil de la liste (les noms de produits ne se traduisent pas). */
export function presetName(preset: BrowserDevicePreset, t: (key: string) => string): string {
  return preset.name ?? t(preset.labelKey ?? '')
}

/** Libellé du menu d'appareils pour le réglage : Adaptatif, l'appareil (paysage), Taille libre. */
export function deviceLabel(
  device: BrowserDeviceRequest | undefined,
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  if (!device || device.kind === 'responsive') return t('browser.device.responsive')
  if (device.kind === 'custom') return t('browser.device.custom')
  const preset = findDevice(device.id)
  if (!preset) return t('browser.device.custom')
  const name = presetName(preset, t)
  return device.landscape ? t('browser.device.landscape', { name }) : name
}

/** Choix coché dans le menu : `responsive`, l'identifiant de l'appareil, ou `custom`. */
export function menuValue(device: BrowserDeviceRequest | undefined): string {
  if (!device || device.kind === 'responsive') return 'responsive'
  return device.kind === 'preset' ? device.id : 'custom'
}

/** Appareil choisi dans le menu (toujours en portrait), thème gardé. */
export function chosen(
  value: string,
  colorScheme: BrowserColorScheme | null
): BrowserDeviceRequest | undefined {
  if (value === 'responsive') return { kind: 'responsive', colorScheme }
  return findDevice(value)
    ? { kind: 'preset', id: value, landscape: false, colorScheme }
    : undefined
}

/** Type d'écran gardé par une taille saisie : celui de l'appareil d'où elle part (fiche 295). */
function mobileOf(device: BrowserDeviceRequest | undefined): boolean {
  if (!device || device.kind === 'responsive') return false
  if (device.kind === 'custom') return device.mobile
  return findDevice(device.id)?.mobile ?? false
}

/**
 * Taille libre à partir du réglage : la valeur tapée dans un champ, l'autre champ garde ce qu'il
 * montrait (la taille de la zone en Adaptatif), dans les bornes. `undefined` si l'autre n'est pas
 * connu.
 */
export function customFrom(
  device: BrowserDeviceRequest,
  shown: ShownSize,
  size: Partial<EmulatedScreen>
): BrowserDeviceRequest | undefined {
  // L'autre champ garde ce qu'il montrait, ramené dans les bornes : la zone peut en sortir (page
  // zoomée à 500 %, très grand écran à 25 %), le main refuserait (revue du troisième passage).
  const kept = (value: number | undefined) =>
    value === undefined ? undefined : Math.min(SCREEN_SIZE_MAX, Math.max(SCREEN_SIZE_MIN, value))
  const width = size.width ?? kept(shown.width)
  const height = size.height ?? kept(shown.height)
  if (width === undefined || height === undefined) return undefined
  return {
    kind: 'custom',
    width,
    height,
    mobile: mobileOf(device),
    colorScheme: device.colorScheme
  }
}

/** Écran tourné : largeur et hauteur échangées ; rien en Adaptatif. */
export function rotated(device: BrowserDeviceRequest): BrowserDeviceRequest | undefined {
  if (device.kind === 'responsive') return undefined
  if (device.kind === 'preset') return { ...device, landscape: !device.landscape }
  return { ...device, width: device.height, height: device.width }
}

/** Même réglage, autre thème. */
export function withTheme(device: BrowserDeviceRequest, theme: ThemeChoice): BrowserDeviceRequest {
  return { ...device, colorScheme: theme === 'auto' ? null : theme }
}

/** Valeur bornée par les flèches (± 1, ± 10 avec Maj). */
export function stepped(value: number, delta: number): number {
  return Math.min(SCREEN_SIZE_MAX, Math.max(SCREEN_SIZE_MIN, value + delta))
}

/** Échelle affichée (« 50 % ») : seulement quand la page est réduite. */
export function scalePercent(state: BrowserState): number | undefined {
  const scale = state.emulation?.scale
  if (scale === undefined) return undefined
  const percent = Math.round(scale * 100)
  return percent < 100 ? percent : undefined
}

/** Ce que l'agent essaie, pour la ligne « L'agent essaie … jusqu'à la fin de son tour ». */
export function agentWhat(
  state: BrowserState,
  t: (key: string, options?: Record<string, unknown>) => string
): string | undefined {
  const holds = agentHolds(state)
  if (!holds.screen && !holds.colorScheme) return undefined
  const trial = state.agent ?? {}
  const screen = holds.screen ? trial.screen : undefined
  const theme = holds.colorScheme ? trial.colorScheme : undefined
  // Thème seul : « le thème sombre » ; avec la taille : « 375 × 812 en sombre ».
  if (screen === undefined) {
    if (theme === 'dark') return t('browser.device.agentThemeDark')
    if (theme === 'light') return t('browser.device.agentThemeLight')
    return t('browser.device.agentThemeAuto')
  }
  let what =
    screen === 'panel'
      ? t('browser.device.agentPanel')
      : t('browser.device.size', { width: screen.width, height: screen.height })
  if (theme === 'dark') what = t('browser.device.agentDark', { what })
  else if (theme === 'light') what = t('browser.device.agentLight', { what })
  else if (theme === 'auto') what = t('browser.device.agentAuto', { what })
  return what
}

/**
 * Puce de l'adresse (fiche 129, 295) : seulement pour un essai de l'agent ; sa taille et, s'il
 * force le thème, « sombre » ou « clair ». `undefined` : pas de puce.
 */
export function agentChip(
  state: BrowserState,
  t: (key: string, options?: Record<string, unknown>) => string
): string | undefined {
  const holds = agentHolds(state)
  const screen = holds.screen ? state.agent?.screen : undefined
  const size =
    screen && screen !== 'panel'
      ? t('browser.emulation.chip', { width: screen.width, height: screen.height })
      : undefined
  const scheme = holds.colorScheme ? state.agent?.colorScheme : undefined
  const theme =
    scheme === 'dark'
      ? t('browser.emulation.dark')
      : scheme === 'light'
        ? t('browser.emulation.light')
        : undefined
  if (size && theme) return t('browser.emulation.chipTheme', { size, theme })
  return size ?? theme
}
