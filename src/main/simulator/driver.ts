/**
 * Contrat d'un moteur du simulateur iOS (fiche 336) : tout ce que `SimulatorManager` demande à
 * l'outil qui touche l'appareil, lit son écran et filme son image. AXe 2.0.4 (`axe-driver.ts`) est
 * le moteur par défaut ; le moteur natif (fiche 337) implémente le même contrat.
 *
 * Règles communes à toutes les méthodes :
 * - `udid` est celui d'un appareil **démarré** : le gestionnaire le vérifie avant d'appeler.
 * - Coordonnées en **points** de l'appareil (celles de `describe` et des captures), origine en haut
 *   à gauche ; un moteur peut arrondir.
 * - Une méthode qui échoue **rejette** avec une `Error` dont le message va tel quel à l'agent
 *   (anglais, ADR-0014) ; elle ne fait jamais l'action à moitié en silence.
 * - Une méthode rend la main quand le geste est **fini** sur l'appareil (un appui long de 1 s rend la
 *   main après 1 s), sauf `touchMove`, qui n'attend rien.
 * - Aucune ne dure plus de 30 s : au-delà, le moteur arrête ce qu'il a lancé et rejette.
 * - Les processus lancés par un moteur sont dans leur propre groupe et notés au registre des
 *   processus (`trackChild`, fiche 138) : jamais de SIGKILL au pid seul.
 */
import type { SimulatorDriverId, SimulatorPosture, SimulatorTurnRefusal } from '@shared/simulator'

export type Point = { x: number; y: number }
export type Size = { width: number; height: number }

export interface Frame {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Type d'un élément qui n'est pas à l'écran mais une note pour l'agent (arbre tronqué, écran lu par
 * AXe en repli…) : montré par `formatScreen` comme une note, jamais comme un élément à toucher.
 */
export const SCREEN_NOTE = 'BobineNote'

/**
 * Élément de l'écran lu par l'accessibilité d'iOS, de la forme de `axe describe-ui` (champs utiles).
 * Le premier élément racine a pour cadre l'écran entier (sa taille en points).
 */
export interface UiElement {
  type?: string | null
  role?: string | null
  AXLabel?: string | null
  AXValue?: string | null
  AXUniqueId?: string | null
  title?: string | null
  enabled?: boolean
  frame?: Frame
  children?: UiElement[]
}

/**
 * Une frappe au clavier matériel (fiche 338) : usage USB HID de la page clavier (0x07) et
 * modificateurs **gauches** tenus pendant l'appui. Traduite par Bobine pour la disposition de
 * l'appareil (`keyboard-layout.ts`) : le moteur l'envoie telle quelle.
 */
export interface KeyStroke {
  usage: number
  shift: boolean
  option: boolean
}

/** Forme du protocole de l'aide native (`usage:modificateurs`, Maj = 1, Option = 2). */
export const strokeToken = (stroke: KeyStroke): string =>
  `${stroke.usage}:${(stroke.shift ? 1 : 0) | (stroke.option ? 2 : 0)}`

/**
 * Écran montré par le moteur (fiche 343) : taille en points dans le sens de l'interface (celle des
 * touchers), rotation de l'interface (0, 90, 180, 270), nombre d'écrans de l'appareil (2 : iPhone
 * Duo) et, s'il en a plusieurs, si c'est l'écran principal (extérieur).
 */
export interface DriverScreen {
  width: number
  height: number
  rotation: number
  displays: number
  primary?: boolean
}

/** Résultat d'une rotation (fiche 343). */
export interface RotationResult {
  /** Orientation de l'appareil (`portrait`, `landscapeLeft`, `landscapeRight`, `portraitUpsideDown`). */
  orientation: string
  /** L'interface a tourné (sinon : l'app au premier plan ne suit pas cette orientation). */
  changed: boolean
  screen: DriverScreen
}

/**
 * Rotation ou posture refusée pour une raison connue (fiche 343) : `message` en anglais pour
 * l'agent, `reason` pour le panneau, qui le dit dans sa langue.
 */
export class TurnRefused extends Error {
  readonly reason: SimulatorTurnRefusal

  constructor(reason: SimulatorTurnRefusal, message: string) {
    super(message)
    this.name = 'TurnRefused'
    this.reason = reason
  }
}

/** Résultat d'un changement de posture de la charnière (fiche 343). */
export interface PostureResult {
  posture: SimulatorPosture
  /** L'écran allumé a changé (sinon : il l'était déjà, ou n'a pas changé dans l'attente bornée). */
  changed: boolean
  /** Écran allumé : l'extérieur (principal), l'intérieur, ou inconnu (écrans illisibles). */
  lit: 'outer' | 'inner' | 'unknown'
  screen: DriverScreen
}

export type HardwareButton = 'home' | 'lock' | 'siri' | 'side-button' | 'apple-pay'

/**
 * Le moteur est-il utilisable ? `missing` : son programme n'est pas là ; `too-old` : version
 * insuffisante ; `unusable` : il ne répond pas ; `unavailable` : pas sur ce Mac (Xcode, système).
 */
export type DriverCheck =
  | { ok: true; version: string }
  | {
      ok: false
      problem: 'missing' | 'unusable' | 'too-old' | 'unavailable'
      version?: string
      detail?: string
    }

/** Image BGRA brute (largeur × hauteur × 4 octets) → JPEG (Electron `nativeImage`, injecté). */
export type EncodeBgra = (bgra: Buffer, width: number, height: number) => Buffer

export interface VideoOptions {
  /** Taille de l'écran en pixels, si connue (sinon le moteur choisit son format). */
  pixels: Size | null
  /** Encodeur JPEG ; sans lui, un moteur qui ne sait rendre que du brut n'a pas de flux. */
  encodeBgra?: EncodeBgra
}

/** Où le flux envoie ses images, et sa fin. */
export interface VideoSink {
  /** Une image JPEG de l'écran entier (largeur et hauteur proportionnelles à l'écran). */
  frame: (jpeg: Buffer) => void
  /**
   * Fin du flux, appelée **une fois** au plus, jamais après `stop()` : appareil arrêté, programme
   * tombé… `reason` est montré à l'utilisateur ; `cause`, l'erreur d'origine s'il y en a une (une
   * `DriverStartError` : le moteur n'a pas pu démarrer, fiche 339).
   */
  end: (reason: string, cause?: unknown) => void
}

/**
 * Le moteur n'a pas pu démarrer pour cet appareil (programme absent, qui refuse, ne se présente pas
 * ou tombe sans arrêt) : **rien n'a été envoyé à l'appareil**. En mode « Automatique » (fiche 339),
 * le gestionnaire bascule alors sur AXe et peut refaire le geste sans risque de le doubler.
 */
export class DriverStartError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'DriverStartError'
  }
}

/**
 * Enregistrement vidéo de l'écran (fiche 342, ADR-0091) : un fichier MP4 (H.264) écrit par le
 * moteur, directement à `path`.
 */
export interface RecordingOptions {
  /** Fichier à créer (absolu, `.mp4`, qui n'existe pas encore ; son dossier existe). */
  path: string
  /** Durée au plus, en secondes (le moteur borne à 300) : le fichier est fini à la limite. */
  maxSeconds: number
}

/** Un enregistrement fini et son fichier. */
export interface RecordingResult {
  path: string
  /**
   * `stopped` : arrêt demandé ; `limit` : durée au plus atteinte ; `interrupted` : le moteur est
   * tombé ou l'appareil s'est arrêté, le fichier est lisible jusqu'au dernier fragment écrit.
   */
  ending: 'stopped' | 'limit' | 'interrupted'
  /** Durée de la vidéo (approchée à la seconde pour `interrupted`). */
  durationMs: number
  bytes: number
  /** Images écrites (0 si inconnu : `interrupted`). */
  frames: number
  /** Taille de l'image en pixels (0 si inconnue). */
  width: number
  height: number
  /** Pourquoi la fin n'est pas celle demandée (anglais), pour `interrupted`. */
  note?: string
}

export interface Recording {
  /**
   * Fin de l'enregistrement, quelle qu'en soit la cause (arrêt, limite, moteur tombé, appareil
   * arrêté) : résolue **une fois** avec le fichier, ou rejetée si aucune vidéo n'a pu être gardée
   * (le fichier vide est alors supprimé).
   */
  done: Promise<RecordingResult>
  /** Demande l'arrêt ; `done` se résout quand le fichier est fini. Sans effet après la fin. */
  stop: () => void
}

export interface VideoHandle {
  /** Arrête le flux (sans appel à `end`). Sans effet s'il est déjà fini. */
  stop: () => void
}

export interface SimulatorDriver {
  readonly id: SimulatorDriverId
  /** Chemin du programme du moteur, montré dans l'onglet ; absent s'il n'y en a pas. */
  readonly path?: string

  /**
   * Vérifie que le moteur répond. Peut lancer un processus : le gestionnaire garde le résultat
   * (bon : toujours ; mauvais : 10 s) et ne rappelle pas `check` à chaque geste.
   */
  check: () => Promise<DriverCheck>
  /** Explication pour l'utilisateur (onglet Simulateur, traduite) ; `undefined` si `check` est bon. */
  problemText: (check: DriverCheck, installHint?: string) => string | undefined
  /** Même chose pour l'agent (anglais, avec la marche à suivre) ; `''` si `check` est bon. */
  problemForAgent: (check: DriverCheck) => string

  /** Écran lu par l'accessibilité (arbre d'éléments). */
  describe: (udid: string) => Promise<UiElement[]>
  /** Toucher ; `holdSeconds` : appui long de cette durée. */
  tap: (udid: string, point: Point, holdSeconds?: number) => Promise<void>
  /** Toucher l'élément dont le libellé d'accessibilité est `label` ; rejette s'il n'y en a pas. */
  tapLabel: (udid: string, label: string) => Promise<void>
  /** Balayage en ligne droite, d'une durée donnée. */
  swipe: (udid: string, from: Point, to: Point, durationSeconds: number) => Promise<void>

  /**
   * Doigt en direct (panneau) : `touchDown` pose un doigt (un seul contact à la fois, tous
   * appareils confondus : un nouvel appui remplace l'ancien), `touchMove` le déplace, `touchUp` le
   * relève. Les trois sont exécutés **dans l'ordre d'appel**.
   * - `touchMove` n'attend rien et ne rejette jamais : s'il en arrive pendant qu'un déplacement est
   *   en cours, seul le dernier point compte (le doigt rattrape le pointeur) ; sans doigt posé,
   *   ou après un appui raté, il est ignoré.
   * - `touchUp` sans doigt posé (ou après un appui raté) se résout sans rien faire.
   * - Un doigt sans nouvelles depuis 10 s est relevé par le moteur (fenêtre fermée en plein geste),
   *   au dernier point reçu ; y compris un doigt **posé et immobile** : un appui maintenu plus de
   *   10 s sans bouger se relève (choix assumé, fiche 337 : jamais de doigt resté posé).
   */
  touchDown: (udid: string, point: Point) => Promise<void>
  touchMove: (udid: string, point: Point) => void
  touchUp: (udid: string, point: Point) => Promise<void>
  /** Le doigt en direct est-il possible avec ce moteur (sinon le panneau rejoue ses gestes) ? */
  readonly liveTouch: boolean
  /**
   * Facultatif : prépare le doigt sur cet appareil (lit d'avance ce qu'il faut au premier appui).
   * Appelé souvent (à chaque état relu de l'onglet) : sans effet s'il n'y a rien à faire ; ne
   * rejette jamais.
   */
  prepareTouch?: (udid: string) => void

  /** Saisie touche par touche, clavier américain (le gestionnaire filtre les autres caractères). */
  typeKeys: (udid: string, text: string) => Promise<void>
  /**
   * Frappes déjà traduites pour la disposition du clavier de l'appareil (fiche 338), dans l'ordre :
   * une touche morte et la lettre qui la suit sont deux frappes. Rend la main quand la dernière est
   * relâchée. Rien à envoyer : se résout sans rien faire.
   */
  typeStrokes: (udid: string, strokes: readonly KeyStroke[]) => Promise<void>
  /** ⌘V au clavier matériel : colle le presse-papiers de l'appareil (rempli par `simctl pbcopy`). */
  paste: (udid: string) => Promise<void>
  button: (udid: string, button: HardwareButton) => Promise<void>

  /**
   * Flux vidéo de l'écran ; `null` si ce moteur n'en a pas (le panneau garde alors les captures
   * successives). Un seul flux à la fois par gestionnaire : il arrête l'ancien avant d'en ouvrir un.
   */
  video: (udid: string, options: VideoOptions, sink: VideoSink) => VideoHandle | null

  /**
   * Capture de l'écran en pleine résolution (JPEG ou PNG), si le moteur en a une plus rapide que
   * `simctl io screenshot` ; absente, le gestionnaire prend l'image du flux ou `simctl`.
   */
  screenshot?: (udid: string) => Promise<Buffer>

  /**
   * Facultatif (fiche 342) : enregistre l'écran dans un fichier vidéo. Rend quand
   * l'enregistrement a démarré (rejette sinon, sans fichier laissé). Un seul à la fois par
   * appareil : un second démarrage rejette. Absent : le moteur n'enregistre pas (AXe), le
   * gestionnaire le refuse en proposant le moteur natif.
   */
  record?: (udid: string, options: RecordingOptions) => Promise<Recording>

  /**
   * Facultatif (fiche 343) : tourne l'appareil d'un quart de tour. Rend quand l'interface a tourné
   * (ou au bout d'une attente bornée, `changed` faux). Absent : le moteur ne tourne pas (AXe).
   */
  rotate?: (udid: string, direction: 'left' | 'right') => Promise<RotationResult>
  /**
   * Facultatif (fiche 343) : pose la charnière d'un appareil pliable (iPhone Duo). Rejette sur un
   * appareil sans charnière. Absent : le moteur ne le sait pas (AXe).
   */
  posture?: (udid: string, posture: SimulatorPosture) => Promise<PostureResult>
  /** Facultatif (fiche 343) : écran montré, déjà connu du moteur (rien n'est lancé ni demandé). */
  screenView?: (udid: string) => DriverScreen | undefined
  /**
   * Facultatif (fiche 343) : l'abonné (unique : le gestionnaire) est prévenu quand l'écran montré
   * change, quelle qu'en soit la cause (rotation, app qui tourne d'elle-même, charnière).
   */
  onScreenChange?: (listener: ((udid: string) => void) | undefined) => void

  /**
   * L'appareil s'arrête ou redémarre : le doigt posé se relève d'abord (au dernier point reçu,
   * après les étapes déjà en file), puis tout ce qui le concerne (écran actif, contact) s'oublie.
   * N'est pas appelé pour un simple geste raté (le doigt du panneau resterait sinon coincé).
   */
  forget: (udid: string) => void
  /**
   * Sortie de l'app, ou moteur remplacé par un autre dans les Réglages : tout ce qu'il a lancé
   * s'arrête (flux, doigt posé, processus persistants). Le moteur peut resservir ensuite (choisi
   * de nouveau) : il relance alors ce qu'il lui faut.
   */
  dispose: () => void
}
