/**
 * Pose de la vue native d'un onglet (fiches 129, 295).
 *
 * Relevé sur Electron 45.4.1 (2026-11-28, revue du troisième passage, sonde jetable et e2e
 * `browser-device-bar`) : quand une taille émulée change sans que les bornes de la vue changent
 * (même rapport, autre réduction : 390 × 844 puis 375 × 812 dans une zone limitée par la hauteur),
 * `setBounds` avec les mêmes bornes ne fait rien et la page reste dessinée à l'ancienne échelle
 * (≈ échelle², 0,851 de la largeur de sa vue), alors que tout ce qui se lit dans la page est juste.
 * Ni `webContents.invalidate()`, ni `Emulation.resetPageScaleFactor`, ni effacer la taille avant de
 * la poser, ni passer par une réduction de 1, ni `setVisibleSize`, ni les paramètres `screenWidth`
 * ou `viewport` de `setDeviceMetricsOverride` ne réparent ; masquer puis montrer la vue répare mais
 * dit « page cachée » à la page. Seules réparent : des bornes différentes, ou un aller-retour d'un
 * pixel dans la même tâche (`setBounds(+1)` puis `setBounds`), invisible à l'écran.
 *
 * Cet aller-retour n'a lieu que si Chromium a pris une taille neuve (largeur, hauteur ou réduction)
 * depuis la dernière pose et que les bornes sont les mêmes : jamais au repos, jamais pour un thème
 * seul ; il ne prévient personne et ne relance rien.
 */
import type { BrowserBounds, BrowserEmulation } from '@shared/browser'

export interface PosableView {
  getBounds(): BrowserBounds
  setBounds(bounds: BrowserBounds): void
}

/** Clé de la taille posée sur la page ; `none` : largeur du panneau. */
export function emulationKey(emulation: BrowserEmulation | undefined): string {
  return emulation ? `${emulation.width}x${emulation.height}@${emulation.scale}` : 'none'
}

const same = (a: BrowserBounds, b: BrowserBounds) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/**
 * Pose la vue sur `bounds` pour la taille `emulation` ; `posed` : clé de la dernière pose de cette
 * vue (absente : jamais posée). Rend la clé à garder.
 */
export function poseView(
  view: PosableView,
  bounds: BrowserBounds,
  emulation: BrowserEmulation | undefined,
  posed: string | undefined
): string {
  const key = emulationKey(emulation)
  if (posed !== undefined && posed !== key && same(view.getBounds(), bounds)) {
    view.setBounds({ ...bounds, width: bounds.width + 1 })
  }
  view.setBounds(bounds)
  return key
}
