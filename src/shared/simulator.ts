/**
 * Simulateur iOS (fiche 008) : ce que l'UI affiche de l'appareil d'une conversation.
 */
import type { DeviceBoot } from './device-boot'

export interface SimDevice {
  udid: string
  name: string
  /** `Booted`, `Shutdown`, `Booting`… (valeurs de `simctl`). */
  state: string
  /** Ex. « iOS 26.5 ». */
  runtime: string
  /** Type d'appareil de `simctl` (ex. `com.apple.CoreSimulator.SimDeviceType.iPhone-Air`). */
  deviceType?: string
}

/** Appareil de la conversation et ce qu'on sait faire dessus. */
export interface SimulatorState {
  conversationId: string
  device: SimDevice | null
  /** Démarrage en cours, trop long ou raté qui concerne la conversation (fiche 324). */
  boot?: DeviceBoot
  /**
   * Xcode pas choisi (ou absent) : rien n'a été demandé à `xcrun`. L'onglet relit son catalogue quand
   * cela change (fiche 324, C22 : la relecture toutes les 3 s ne lance que `xcode-select -p`).
   */
  toolsMissing?: true
  /** La dernière mesure de l'écran a échoué (simulateur qui ne dessine pas encore), fiche 324. */
  screenUnreadable?: boolean
  /** Taille de l'écran en points (coordonnées des touchers), si connue. */
  screen: { width: number; height: number } | null
  /** AXe utilisable (présent, version suffisante) : touchers, glisser, saisie, lecture, vidéo. */
  touch: boolean
  /** AXe : version trouvée, ou pourquoi il ne sert pas (absent, trop ancien, muet). */
  /** AXe utilisé : version, problème, et chemin du binaire (livré avec l'app ou installé). */
  axe?: { version?: string; error?: string; path?: string }
}
