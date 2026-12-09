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

/**
 * Geste fait par l'agent (outils `ios_tap`, `ios_swipe`, et ceux d'`ios_filmstrip`), que l'onglet
 * montre un instant (fiche 341). Positions en points de l'appareil ; émis après un geste réussi.
 */
export type SimulatorAgentGesture =
  | {
      conversationId: string
      kind: 'tap'
      at: { x: number; y: number }
      /** Appui long : durée tenue. */
      holdMs?: number
    }
  | {
      conversationId: string
      kind: 'swipe'
      from: { x: number; y: number }
      to: { x: number; y: number }
    }

/** Enregistrement vidéo en cours (fiche 342) : ce que l'onglet montre (compteur, auteur). */
export interface SimulatorRecordingView {
  /** Heure de départ (`Date.now()` du main, même machine que l'onglet). */
  startedAt: number
  /** Qui l'a lancé : le bouton du panneau ou l'outil `ios_record` de l'agent. */
  by: 'user' | 'agent'
  /** Durée au plus, en secondes : l'enregistrement s'arrête seul à la limite. */
  maxSeconds: number
}

/** Un enregistrement fini et son fichier (fiche 342). */
export interface SimulatorRecordingFile {
  path: string
  /** Nom du fichier (sans dossier), pour l'affichage. */
  name: string
  /** `stopped` : arrêté ; `limit` : durée au plus atteinte ; `interrupted` : gardé jusqu'à la coupure. */
  ending: 'stopped' | 'limit' | 'interrupted'
  durationMs: number
  bytes: number
}

/** Fin d'un enregistrement, avec son fichier ou l'échec (`SimulatorState.lastRecording`). */
export interface SimulatorRecordingEnded {
  conversationId: string
  by: 'user' | 'agent'
  file?: SimulatorRecordingFile
  /** Aucune vidéo n'a pu être gardée (anglais, message du main). */
  error?: string
}

/** Réponse de `simulator:record` : `refused` quand l'enregistrement n'a pas démarré. */
export interface SimulatorRecordStart {
  refused?: 'busy' | 'engine' | 'disk' | 'failed'
  /** Détail du refus (anglais, message du main), montré en bulle. */
  detail?: string
}

/** Postures de la charnière d'un appareil pliable (fiche 343) : fermé, entrouvert, ouvert. */
export const SIMULATOR_POSTURES = ['closed', 'half_open', 'open'] as const
export type SimulatorPosture = (typeof SIMULATOR_POSTURES)[number]

export function isSimulatorPosture(value: unknown): value is SimulatorPosture {
  return SIMULATOR_POSTURES.includes(value as SimulatorPosture)
}

/** Sens d'un quart de tour (fiche 343) : vers la gauche (anti-horaire) ou la droite. */
export type SimulatorRotation = 'left' | 'right'

/** Orientation de l'écran de l'appareil (fiche 343). */
export interface SimulatorOrientationView {
  /** Rotation de l'interface montrée : 0, 90, 180, 270. */
  rotation: number
  /**
   * Dernière rotation demandée depuis Bobine sans que l'interface tourne (l'app au premier plan ne
   * suit pas) : l'orientation de l'appareil, en anglais (`landscapeLeft`…).
   */
  notFollowed?: string
}

/**
 * Écrans d'un appareil pliable (fiche 343, iPhone Duo). `lit` et `posture` absents : l'écran
 * allumé n'a pas pu être lu (service des écrans muet) ; rien n'est supposé.
 */
export interface SimulatorDisplaysView {
  /** Écran allumé, montré dans le panneau. */
  lit?: 'outer' | 'inner'
  /**
   * Posture choisie dans Bobine ; sinon déduite de l'écran allumé (extérieur : fermé, intérieur :
   * ouvert). L'angle n'est pas relu.
   */
  posture?: SimulatorPosture
}

/** Rotation ou changement de posture en cours sur l'appareil (fiche 343, relecture M2). */
export type SimulatorTurningView =
  { action: 'rotate' } | { action: 'posture'; posture: SimulatorPosture }

/**
 * Refus d'une rotation ou d'une posture (fiche 343), dits au panneau dans sa langue : le main les
 * rend sous la forme `SIMULATOR_TURN_REFUSED:<raison>` (le texte anglais reste pour l'agent).
 */
export const SIMULATOR_TURN_REFUSALS = [
  'needsNative',
  'nativeFailed',
  'recording',
  'turning',
  'touching',
  'noHinge'
] as const
export type SimulatorTurnRefusal = (typeof SIMULATOR_TURN_REFUSALS)[number]
export const SIMULATOR_TURN_REFUSED = 'SIMULATOR_TURN_REFUSED'

export function isSimulatorTurnRefusal(value: unknown): value is SimulatorTurnRefusal {
  return SIMULATOR_TURN_REFUSALS.includes(value as SimulatorTurnRefusal)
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
  /**
   * Moteur en service (fiche 336) : version, problème, et chemin de son programme. Le nom du champ
   * date d'avant les moteurs (AXe seul) ; `driver` dit lequel il décrit.
   */
  axe?: { version?: string; error?: string; path?: string }
  /** Moteur qui pilote l'appareil (fiche 336) ; absent : AXe (états d'avant la fiche). */
  driver?: SimulatorDriverId
  /** Le doigt peut suivre le pointeur (`simulator:touch` : appui, déplacements, relâchement). */
  liveTouch?: true
  /** Le moteur sait enregistrer une vidéo (fiche 342 : le moteur natif). */
  canRecord?: true
  /** Enregistrement vidéo en cours sur l'appareil de la conversation. */
  recording?: SimulatorRecordingView
  /**
   * Fin du dernier enregistrement de la conversation, gardée par le main jusqu'à ce que l'onglet la
   * ferme : vue même si l'onglet était fermé ou sur une autre conversation à ce moment-là.
   */
  lastRecording?: SimulatorRecordingEnded
  /** Le moteur sait tourner l'appareil (fiche 343 : le moteur natif). */
  canRotate?: true
  /** Orientation de l'écran, quand le moteur la connaît (fiche 343). */
  orientation?: SimulatorOrientationView
  /** Appareil pliable (iPhone Duo) : écran allumé et posture, fiche 343. */
  displays?: SimulatorDisplaysView
  /** Rotation ou posture en cours (fiche 343) : les deux sont grisées jusqu'à la fin. */
  turning?: SimulatorTurningView
  /**
   * Un enregistrement tourne sur cet appareil, quelle que soit la conversation (fiche 343) :
   * rotation et posture refusées.
   */
  deviceRecording?: true
  /** « Automatique » a quitté le natif, qui n'a pas démarré : AXe sert (fiche 343, m6). */
  nativeFellBack?: true
}

/**
 * Moteurs du simulateur iOS (fiche 336) : `axe` (AXe 2.0.4, livré) et `native` (aide persistante
 * écrite pour Bobine, fiche 337). L'ordre est celui du réglage.
 */
export const SIMULATOR_DRIVERS = ['axe', 'native'] as const
export type SimulatorDriverId = (typeof SIMULATOR_DRIVERS)[number]

/** Moteur de repli, toujours inscrit : sert quand le moteur voulu ne peut pas servir. */
export const FALLBACK_SIMULATOR_DRIVER: SimulatorDriverId = 'axe'

export function isSimulatorDriverId(value: unknown): value is SimulatorDriverId {
  return SIMULATOR_DRIVERS.includes(value as SimulatorDriverId)
}

/**
 * Choix du réglage « Moteur du simulateur iOS » (fiche 339, ADR-0089) : `auto` (par défaut : le
 * natif s'il est disponible, sinon AXe), ou un moteur choisi à la main.
 */
export const SIMULATOR_DRIVER_CHOICES = ['auto', ...SIMULATOR_DRIVERS] as const
export type SimulatorDriverChoice = (typeof SIMULATOR_DRIVER_CHOICES)[number]
export const DEFAULT_SIMULATOR_DRIVER_CHOICE: SimulatorDriverChoice = 'auto'
/** Moteur voulu par « Automatique », quand il est disponible. */
export const AUTO_SIMULATOR_DRIVER: SimulatorDriverId = 'native'

export function isSimulatorDriverChoice(value: unknown): value is SimulatorDriverChoice {
  return SIMULATOR_DRIVER_CHOICES.includes(value as SimulatorDriverChoice)
}

/** Pourquoi un moteur ne peut pas être choisi ; une clé de texte par raison (i18n). */
export const SIMULATOR_DRIVER_REASONS = ['notYet', 'missing', 'needsXcode27'] as const
export type SimulatorDriverReason = (typeof SIMULATOR_DRIVER_REASONS)[number]

/** Un moteur tel que le montre le réglage. */
export interface SimulatorDriverInfo {
  id: SimulatorDriverId
  available: boolean
  /** Raison, quand il n'est pas disponible. */
  reason?: SimulatorDriverReason
}

/** Canal `simulator:drivers` (fiche 339) : les moteurs, et celui que « Automatique » emploie. */
export interface SimulatorDriversView {
  drivers: SimulatorDriverInfo[]
  auto: SimulatorDriverId
  /** « Automatique » a quitté le natif, qui n'a pas démarré (jusqu'au prochain lancement). */
  autoFellBack?: true
}
