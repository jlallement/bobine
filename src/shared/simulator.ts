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
  refused?: 'busy' | 'disk' | 'failed'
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
export const SIMULATOR_TURN_REFUSALS = ['recording', 'turning', 'touching', 'noHinge'] as const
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
  /**
   * Moteur utilisable (Xcode 27, aide présente et qui répond) : touchers, saisie, lecture, vidéo.
   */
  touch: boolean
  /**
   * Moteur du simulateur (fiche 344 : le moteur natif, seul) : version de son aide, problème dit à
   * l'utilisateur (traduit), et chemin de son programme.
   */
  engine?: { version?: string; error?: string; path?: string }
  /** Le doigt peut suivre le pointeur (`simulator:touch` : appui, déplacements, relâchement). */
  liveTouch?: true
  /** Enregistrement vidéo possible (fiche 342) : moteur utilisable, dossier des vidéos connu. */
  canRecord?: true
  /** Enregistrement vidéo en cours sur l'appareil de la conversation. */
  recording?: SimulatorRecordingView
  /**
   * Fin du dernier enregistrement de la conversation, gardée par le main jusqu'à ce que l'onglet la
   * ferme : vue même si l'onglet était fermé ou sur une autre conversation à ce moment-là.
   */
  lastRecording?: SimulatorRecordingEnded
  /** Rotation et posture possibles (fiche 343) : moteur utilisable. */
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
}
