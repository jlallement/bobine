/**
 * Démarrer un simulateur iOS ou un émulateur Android depuis le panneau (fiche 324) : ce que le main
 * dit au panneau des appareils qu'on peut démarrer, et d'un démarrage en cours ou raté.
 */

/** Qui a demandé un démarrage. */
export type BootOrigin = 'panel' | 'agent'

/** Démarrage vu par une conversation (`SimulatorState.boot`, `AndroidState.boot`). */
export interface DeviceBoot {
  /** Clé de l'appareil : UDID (iOS) ou nom de l'AVD (Android). */
  id: string
  /** Nom affiché. */
  name: string
  /**
   * Origine vue de cette conversation : son panneau, son agent, ou ailleurs (autre conversation,
   * Xcode, Android Studio).
   */
  origin: BootOrigin | 'outside'
  /** Début du démarrage (horloge du main), absent quand on ne le connaît pas. */
  startedAt?: number
  /** Début vu par Bobine, quand le vrai début n'est pas connu (« depuis au moins… »). */
  seenAt?: number
  status: 'booting' | 'timeout' | 'failed'
  /** « Arrêter » réalisable et permis pour cette conversation (fiche 324, C11, C12). */
  canStop: boolean
  /** Raison reconnue (clé i18n et valeurs), sinon absente. */
  reason?: { key: string; values?: Record<string, string> }
  /** Dernière ligne utile de la sortie de l'outil, quand la raison n'est pas reconnue. */
  said?: string
  /** Sortie complète de l'outil (« Détails »). */
  detail?: string
  /** Android, vu ailleurs : `offline` depuis 60 s ou plus hors de la file (« ne répond pas », C10). */
  unresponsive?: true
}

/** État des outils d'un système d'appareils, du plus manquant au plus complet. */
export type DeviceTools =
  | 'ok'
  | 'no-xcode'
  | 'xcode-not-selected'
  | 'no-ios-platform'
  | 'no-simulator'
  | 'no-sdk'
  | 'no-emulator'
  | 'no-avd'
  | 'error'

/** Appareil proposé dans le sélecteur. */
export interface BootableDevice {
  /** UDID (iOS) ou nom de l'AVD (Android). */
  id: string
  name: string
  /** Groupe du sélecteur : runtime (« iOS 26.5 »), vide pour Android. */
  group: string
  /** Déjà démarré (« Démarrés » du menu de la barre). */
  running: boolean
  /** Forme de l'appareil, pour l'icône. */
  kind: 'phone' | 'tablet'
  /** Téléphone branché : seulement dans « Démarrés », jamais démarré ni arrêté par Bobine. */
  plugged?: boolean
  /** Android, en marche : sa série (le choisir ou l'arrêter depuis le menu du nom, C25). */
  serial?: string
}

/** Ce que le sélecteur propose (`simulator:catalog`, `android:catalog`). */
export interface DeviceCatalog {
  tools: DeviceTools
  /** Appareils, dans l'ordre du sélecteur (groupes compris). */
  devices: BootableDevice[]
  /** Appareil proposé d'office (C4). */
  preferred?: string
  /** iOS, `xcode-not-selected` : commande qui choisit l'Xcode trouvé (chemin réel, entre guillemets). */
  selectCommand?: string
  /** Xcode (iOS) ou Android Studio trouvé : « Ouvrir … » possible. */
  canOpenIde: boolean
  /** `error` : dernière ligne utile et sortie complète de l'outil. */
  said?: string
  detail?: string
  /** Téléphones Android branchés qui attendent l'accord du débogage USB. */
  unauthorized?: string[]
}

/** Ce que le panneau peut ouvrir hors de Bobine : quatre cibles nommées, jamais une adresse. */
export type DeviceOpenTarget = 'xcode' | 'appStoreXcode' | 'androidStudio' | 'androidStudioPage'

export const DEVICE_OPEN_TARGETS: readonly DeviceOpenTarget[] = [
  'xcode',
  'appStoreXcode',
  'androidStudio',
  'androidStudioPage'
]

/** Délai avant « n'est toujours pas prêt » (fiche 324, Q1 : 5 min pour iOS comme pour Android). */
export const BOOT_TIMEOUT_MS = 5 * 60_000
