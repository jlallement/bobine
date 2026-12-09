/**
 * Orientation et écrans de l'appareil (fiche 343) : ce que le gestionnaire retient entre deux
 * états (dernière rotation que l'app n'a pas suivie, posture choisie dans Bobine) et la vue qu'il
 * publie à l'onglet. Le moteur dit l'écran montré ; ici, rien n'est lu ni lancé.
 */
import type {
  SimulatorDisplaysView,
  SimulatorOrientationView,
  SimulatorPosture,
  SimulatorRotation,
  SimulatorState,
  SimulatorTurningView
} from '@shared/simulator'
import {
  TurnRefused,
  type DriverScreen,
  type PostureResult,
  type RotationResult,
  type SimulatorDriver
} from './driver'

/** Refus quand le moteur ne tourne pas l'appareil (AXe), pour l'agent et le panneau. */
export const NO_ROTATION =
  'Rotating the simulator needs the native simulator engine (Xcode 27); AXe cannot rotate it. Ask the user to choose the native engine in Settings › General › iOS Simulator engine.'
export const NO_POSTURE =
  'Changing the hinge posture needs the native simulator engine (Xcode 27); AXe cannot do it. Ask the user to choose the native engine in Settings › General › iOS Simulator engine.'
/** « Automatique » a quitté le natif, qui n'a pas démarré (fiche 339) : choisir ne suffit pas. */
export const NATIVE_FAILED =
  'Rotation and hinge posture need the native simulator engine, but it failed to start: Bobine uses AXe until its next launch, and AXe cannot rotate the simulator. Tell the user; restarting Bobine retries the native engine.'
export const BUSY_RECORDING =
  'A video recording is in progress on this simulator: rotation and posture are refused until it stops (ios_record with action "stop", or the Stop button in the Simulator panel).'
export const BUSY_TURNING =
  'A rotation or hinge posture change is already in progress on this simulator: wait for it to finish, then try again.'
export const TOUCHING =
  'A finger is down on the simulator screen (a touch from the Simulator panel, or a gesture in progress): rotation and posture wait until it is lifted; try again in a moment.'
/** Geste refusé pendant une rotation ou une posture : ses points ne vaudraient plus. */
export const SCREEN_TURNING =
  'The simulator screen is turning (rotation or hinge posture change in progress): try the gesture again once it is done, after ios_describe or ios_screenshot.'
/** Lecture de l'écran faite pendant que l'écran changeait : ses références ne sont pas gardées. */
export const SCREEN_CHANGED_WHILE_READING =
  'The simulator screen changed while it was being read (rotation, hinge posture, or an app that rotated by itself): call ios_describe again.'
/** Enregistrement refusé pendant une rotation ou une posture : la vidéo garderait l'ancienne taille. */
export const RECORDING_WHILE_TURNING =
  'A rotation or hinge posture change is in progress on this simulator: start the recording once it is done.'

/** Refus d'un moteur qui ne sait pas tourner ; `fellBack` : le natif voulu n'a pas démarré. */
export function unsupported(capability: 'rotate' | 'posture', fellBack = false): TurnRefused {
  if (fellBack) return new TurnRefused('nativeFailed', NATIVE_FAILED)
  return new TurnRefused('needsNative', capability === 'rotate' ? NO_ROTATION : NO_POSTURE)
}

/** L'interface (rotation) montre-t-elle l'orientation de l'appareil ? */
function sameShape(orientation: string, rotation: number): boolean {
  if (orientation.startsWith('landscape')) return rotation % 180 !== 0
  return orientation === 'portraitUpsideDown' ? rotation === 180 : rotation === 0
}

interface Remembered {
  /** Orientation de l'appareil après la dernière rotation que l'interface n'a pas suivie. */
  notFollowed?: string
  /** Posture choisie dans Bobine (sinon déduite de l'écran allumé). */
  posture?: SimulatorPosture
}

/** Ce que l'orientation lit du gestionnaire (enregistrements, choix du moteur). */
export interface OrientationHost {
  /** Un enregistrement tourne ou démarre sur l'appareil (toute conversation). */
  recording: (udid: string) => boolean
  /** « Automatique » a quitté le natif, qui n'a pas démarré. */
  fellBack: () => boolean
}

export class SimulatorOrientation {
  private readonly devices = new Map<string, Remembered>()
  private readonly host: OrientationHost

  constructor(host: OrientationHost = { recording: () => false, fellBack: () => false }) {
    this.host = host
  }

  /** Refus d'un moteur qui ne sait pas tourner, selon que le natif voulu a démarré ou non. */
  unsupported(capability: 'rotate' | 'posture'): TurnRefused {
    return unsupported(capability, this.host.fellBack())
  }
  /** Rotation ou posture en cours, par appareil : une seule à la fois (relecture 343, M2). */
  private readonly turning = new Map<string, SimulatorTurningView>()
  /**
   * Époque de l'écran, par appareil : avancée à chaque changement (début et fin d'une rotation ou
   * d'une posture, écran changé de lui-même). Une lecture faite à cheval n'est pas gardée (M1).
   */
  private readonly epochs = new Map<string, number>()

  /** Réserve l'appareil pour une rotation ou une posture ; refus si une autre est en cours. */
  begin(udid: string, what: SimulatorTurningView): void {
    if (this.host.recording(udid)) throw new TurnRefused('recording', BUSY_RECORDING)
    if (this.turning.has(udid)) throw new TurnRefused('turning', BUSY_TURNING)
    this.turning.set(udid, what)
    this.bump(udid)
  }

  /** Fin de la rotation ou de la posture (réussie ou non) : l'écran a pu changer. */
  end(udid: string): void {
    this.turning.delete(udid)
    this.bump(udid)
  }

  isTurning(udid: string): boolean {
    return this.turning.has(udid)
  }

  /** Geste ou lecture : refusés pendant une rotation ou une posture (les points ne vaudraient plus). */
  refuseWhileTurning(udid: string): void {
    if (this.isTurning(udid)) throw new Error(SCREEN_TURNING)
  }

  /**
   * Début d'une lecture de l'écran (refusée pendant une rotation) ; la fonction rendue rejette si
   * l'écran a changé depuis (relecture 343, M1).
   */
  startReading(udid: string): () => void {
    this.refuseWhileTurning(udid)
    const epoch = this.epoch(udid)
    return () => {
      if (this.epoch(udid) !== epoch) throw new Error(SCREEN_CHANGED_WHILE_READING)
    }
  }

  /** Époque de l'écran : comparée avant et après une lecture. */
  epoch(udid: string): number {
    return this.epochs.get(udid) ?? 0
  }

  private bump(udid: string): void {
    this.epochs.set(udid, this.epoch(udid) + 1)
  }

  /** Tourne l'appareil par le moteur, et retient si l'app au premier plan a suivi. */
  async rotate(
    driver: SimulatorDriver,
    udid: string,
    direction: SimulatorRotation
  ): Promise<RotationResult> {
    if (!driver.rotate) throw unsupported('rotate')
    const result = await driver.rotate(udid, direction)
    this.rotated(udid, result)
    return result
  }

  /** Pose la charnière par le moteur, et retient la posture choisie. */
  async posture(
    driver: SimulatorDriver,
    udid: string,
    posture: SimulatorPosture
  ): Promise<PostureResult> {
    if (!driver.posture) throw unsupported('posture')
    const result = await driver.posture(udid, posture)
    this.postured(udid, result)
    return result
  }

  /** Ce que l'onglet reçoit (fiche 343) ; orientation et écrans seulement si le moteur les connaît. */
  state(
    udid: string | undefined,
    view: DriverScreen | undefined,
    canRotate: boolean
  ): Pick<
    SimulatorState,
    'canRotate' | 'orientation' | 'displays' | 'turning' | 'deviceRecording' | 'nativeFellBack'
  > {
    const turning = udid ? this.turning.get(udid) : undefined
    const can = {
      ...(canRotate ? { canRotate: true as const } : {}),
      ...(turning ? { turning } : {}),
      ...(udid && this.host.recording(udid) ? { deviceRecording: true as const } : {}),
      ...(!canRotate && this.host.fellBack() ? { nativeFellBack: true as const } : {})
    }
    if (!udid || !view) return can
    const displays = this.displaysView(udid, view)
    return {
      ...can,
      orientation: this.orientationView(udid, view),
      ...(displays ? { displays } : {})
    }
  }

  /**
   * Rotation faite : on retient si l'app au premier plan n'a pas suivi, c'est-à-dire si l'écran ne
   * montre pas l'orientation de l'appareil (revenu droit, l'avertissement s'en va même sans
   * changement de l'interface).
   */
  rotated(udid: string, result: RotationResult): void {
    const known = this.devices.get(udid) ?? {}
    if (result.changed || sameShape(result.orientation, result.screen.rotation))
      delete known.notFollowed
    else known.notFollowed = result.orientation
    this.devices.set(udid, known)
  }

  /** Posture posée : retenue pour l'onglet (l'angle n'est pas relu). */
  postured(udid: string, result: PostureResult): void {
    this.devices.set(udid, { ...this.devices.get(udid), posture: result.posture })
  }

  /**
   * L'écran montré a changé de lui-même (app qui tourne, charnière bougée dans Simulator.app) :
   * l'avertissement d'une rotation non suivie ne vaut plus.
   */
  screenChanged(udid: string): void {
    this.bump(udid)
    const known = this.devices.get(udid)
    if (known) delete known.notFollowed
  }

  /** Appareil arrêté ou redémarré : ce qui en était retenu s'oublie ; l'époque avance encore. */
  forget(udid: string): void {
    this.devices.delete(udid)
    this.bump(udid)
  }

  orientationView(udid: string, screen: DriverScreen): SimulatorOrientationView {
    const notFollowed = this.devices.get(udid)?.notFollowed
    return { rotation: screen.rotation, ...(notFollowed ? { notFollowed } : {}) }
  }

  /** Écrans d'un appareil pliable ; `undefined` pour un appareil à un écran. */
  displaysView(udid: string, screen: DriverScreen): SimulatorDisplaysView | undefined {
    if (screen.displays < 2) return undefined
    // Écran principal inconnu (écrans illisibles) : ni écran allumé ni posture supposés (m3).
    if (screen.primary === undefined) return {}
    const lit = screen.primary ? 'outer' : 'inner'
    const chosen = this.devices.get(udid)?.posture
    // Posture choisie, si l'écran allumé ne la contredit pas (charnière bougée ailleurs) ;
    // entrouvert : iOS choisit l'écran, les deux vont.
    const fits =
      chosen === 'half_open' ||
      (chosen === 'closed' && lit === 'outer') ||
      (chosen === 'open' && lit === 'inner')
    return { lit, posture: chosen && fits ? chosen : lit === 'outer' ? 'closed' : 'open' }
  }
}

/** Phrase de l'outil `ios_rotate` pour l'agent. */
export function rotationText(result: RotationResult): string {
  const size = `${result.screen.width}×${result.screen.height} points`
  if (result.changed)
    return `Rotated: the device is now ${result.orientation}; the screen is ${size} (rotation ${result.screen.rotation}°). Earlier ios_describe references are stale: call ios_describe again before tapping by reference.`
  return `The device is now ${result.orientation}, but the app in the foreground did not rotate (it may support only some orientations); the screen stays ${size}.`
}

/** Phrase de l'outil `ios_posture` pour l'agent. */
export function postureText(result: PostureResult): string {
  const size = `${result.screen.width}×${result.screen.height} points`
  if (result.lit === 'unknown')
    return `Hinge set to ${result.posture}. The lit screen could not be read; the shown screen is ${size}. Check it with ios_screenshot, then call ios_describe again before tapping by reference.`
  const screen = result.lit === 'outer' ? 'outer (cover) screen' : 'inner (large) screen'
  const change = result.changed ? 'The lit screen changed:' : 'The lit screen did not change:'
  return `Hinge set to ${result.posture}. ${change} the ${screen} is shown, ${size}. Taps, screenshots and ios_describe now use this screen; call ios_describe again before tapping by reference.`
}
