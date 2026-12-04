/**
 * Pose de la vue native d'un onglet (fiches 129, 295).
 *
 * Relevé sur Electron 45.4.1 (2026-11-28, revues du troisième et du quatrième passage, sonde
 * jetable et e2e sur le Mac de GitHub) : chaque fois que Chromium prend la surcharge de
 * dimensions sur un rendu alors que les bornes de la vue ne changent pas, la page reste dessinée à
 * l'ancienne échelle (une barre `width: 100%` couvre ≈ la réduction de la largeur de sa vue), alors
 * que tout ce qui se lit dans la page est juste. Cas relevés : taille neuve de même rapport (390 ×
 * 844 puis 375 × 812), navigation vers un autre site (autre processus de rendu), page plantée puis
 * rechargée. Ni `webContents.invalidate()`, ni `Emulation.resetPageScaleFactor`, ni effacer la
 * taille avant de la poser, ni passer par une réduction de 1, ni `setVisibleSize`, ni les
 * paramètres `screenWidth` ou `viewport` de `setDeviceMetricsOverride` ne réparent ; masquer puis
 * montrer la vue répare mais dit « page cachée » à la page. Réparent : des bornes différentes, ou
 * un aller-retour d'un pixel dans la même tâche (`setBounds(+1)` puis `setBounds`), invisible.
 *
 * L'aller-retour est lié à l'évènement, pas à une comparaison de tailles : Chromium a pris des
 * dimensions neuves (`CdpTab.metricsTaken` a bougé depuis la dernière pose), ou un nouveau document
 * vient d'arriver sous une taille émulée (navigation, rechargement après plantage : `reshape`).
 * Toujours contre les **dernières bornes posées par nous**, jamais `getBounds()` (arrondi autrement
 * sous une mise à l'échelle fractionnaire, Windows 125 %, Linux). Jamais au repos, jamais pour un
 * thème seul, jamais pendant qu'on tire le panneau (les bornes changent déjà) ; il ne prévient
 * personne et ne relance rien.
 *
 * Toujours sur une vue **montrée** (relevé sous Linux, Electron 45.5.0, chasse 1.4) : sur une vue
 * cachée, l'aller-retour ne redimensionne pas le rendu, et la page garde l'ancienne échelle une fois
 * montrée. `BrowserManager.layout` montre donc la vue avant de la poser.
 */
import type { BrowserBounds } from '@shared/browser'

export interface PosableView {
  setBounds(bounds: BrowserBounds): void
  getVisible?(): boolean
}

/**
 * Évènements d'un nouveau document où la vue est vraiment redimensionnée sous une taille émulée.
 * Lequel suffit n'est pas encore établi (revue du cinquième passage : variantes à un seul évènement
 * mesurées sur le Mac de GitHub) ; tous trois restent tant que ce n'est pas tranché.
 */
export const RESHAPE_EVENTS = ['did-navigate', 'dom-ready', 'did-finish-load'] as const

/** Ce qu'une vue garde de sa dernière pose par nous : où elle est vraiment. */
export interface PoseMemory {
  bounds?: BrowserBounds
  /** `CdpTab.metricsTaken` à cette pose. */
  taken?: number
}

const same = (a: BrowserBounds, b: BrowserBounds) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** Aller-retour d'un pixel dans la même tâche, puis les bornes. */
function shake(view: PosableView, bounds: BrowserBounds): void {
  view.setBounds({ ...bounds, width: bounds.width + 1 })
  view.setBounds(bounds)
}

/**
 * Pose la vue sur `bounds`. `taken` : dimensions prises par Chromium jusqu'ici
 * (`CdpTab.metricsTaken`). Des dimensions neuves aux mêmes bornes que la dernière pose : la vue
 * est vraiment redimensionnée.
 */
export function poseView(
  view: PosableView,
  bounds: BrowserBounds,
  taken: number,
  memory: PoseMemory,
  visible = true
): void {
  // Vue cachée (onglet de fond) : ses bornes, mais pas les dimensions prises, laissées à la
  // prochaine pose montrée, qui fera l'aller-retour (revue M3, fiche 326).
  if (!visible) {
    view.setBounds(bounds)
    memory.bounds = { ...bounds }
    return
  }
  if (memory.bounds && memory.taken !== taken && same(memory.bounds, bounds)) shake(view, bounds)
  else view.setBounds(bounds)
  memory.bounds = { ...bounds }
  memory.taken = taken
}

/**
 * Déplace la vue sans toucher à ce que Chromium a pris (`paintHidden` : hors de la fenêtre, puis
 * retour) : la mémoire suit, pour qu'un aller-retour la secoue là où elle est vraiment.
 */
export function placeView(view: PosableView, bounds: BrowserBounds, memory: PoseMemory): void {
  view.setBounds(bounds)
  memory.bounds = { ...bounds }
}

/**
 * Un nouveau document est arrivé (navigation, rechargement après plantage) : sous une taille
 * émulée, Chromium a repris la surcharge sur ce rendu ; la vue est vraiment redimensionnée, là où
 * elle est (ses bornes courantes connues, hors de la fenêtre si elle s'y peint). Rien si la vue n'a jamais été posée ou si aucune taille n'est émulée.
 */
export function reshape(view: PosableView, memory: PoseMemory, emulated: boolean): void {
  if (!emulated || !memory.bounds) return
  // Cachée : l'aller-retour serait perdu ; la prochaine pose montrée le fera (revue M3, fiche 326).
  if (view.getVisible?.() === false) delete memory.taken
  else shake(view, memory.bounds)
}
