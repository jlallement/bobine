/**
 * Images animées (fiche 321, Ac4) : « Lire automatiquement les images animées » de macOS 14 et
 * suivants, lu par `systemPreferences.getAnimationSettings()` (Electron 45.5, fiche 315). Toujours
 * faux sous Windows et Linux, qui n'ont pas ce réglage, et sur les macOS plus anciens. Suivi en
 * direct sur macOS par la notification locale que documente Electron.
 */
import type { SystemPreferences } from 'electron'

/** Notification de macOS quand le réglage change (`AXAnimatedImagesEnabledDidChangeNotification`). */
export const ANIMATED_IMAGES_NOTIFICATION =
  'com.apple.accessibility.reduce.motion.autoplay.animated.images.status'

type Preferences = Pick<SystemPreferences, 'getAnimationSettings'> &
  Partial<Pick<SystemPreferences, 'subscribeLocalNotification'>>

/** L'utilisateur veut que les images animées démarrent en pause ; faux si l'API manque ou échoue. */
export function animatedImagesPaused(preferences: Preferences): boolean {
  try {
    return preferences.getAnimationSettings().prefersAnimatedImagesStartPaused === true
  } catch {
    return false
  }
}

/** Suit le réglage (macOS seulement) : `onChange` reçoit la nouvelle valeur quand elle change. */
export function watchAnimatedImages(
  preferences: Preferences,
  platform: NodeJS.Platform,
  onChange: (paused: boolean) => void
): void {
  if (platform !== 'darwin' || !preferences.subscribeLocalNotification) return
  let last = animatedImagesPaused(preferences)
  preferences.subscribeLocalNotification(ANIMATED_IMAGES_NOTIFICATION, () => {
    const now = animatedImagesPaused(preferences)
    if (now === last) return
    last = now
    onChange(now)
  })
}
