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
  SimulatorState
} from '@shared/simulator'
import type { DriverScreen, PostureResult, RotationResult, SimulatorDriver } from './driver'

/** Refus quand le moteur ne tourne pas l'appareil (AXe), pour l'agent et le panneau. */
export const NO_ROTATION =
  'Rotating the simulator needs the native simulator engine (Xcode 27); AXe cannot rotate it. Ask the user to choose the native engine in Settings › General › iOS Simulator engine.'
export const NO_POSTURE =
  'Changing the hinge posture needs the native simulator engine (Xcode 27); AXe cannot do it. Ask the user to choose the native engine in Settings › General › iOS Simulator engine.'
export const BUSY_RECORDING =
  'A video recording is in progress on this simulator: rotation and posture are refused until it stops (ios_record with action "stop", or the Stop button in the Simulator panel).'

export const unsupported = (capability: 'rotate' | 'posture'): string =>
  capability === 'rotate' ? NO_ROTATION : NO_POSTURE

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

export class SimulatorOrientation {
  private readonly devices = new Map<string, Remembered>()

  /** Tourne l'appareil par le moteur, et retient si l'app au premier plan a suivi. */
  async rotate(
    driver: SimulatorDriver,
    udid: string,
    direction: SimulatorRotation
  ): Promise<RotationResult> {
    if (!driver.rotate) throw new Error(NO_ROTATION)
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
    if (!driver.posture) throw new Error(NO_POSTURE)
    const result = await driver.posture(udid, posture)
    this.postured(udid, result)
    return result
  }

  /** Ce que l'onglet reçoit (fiche 343) ; orientation et écrans seulement si le moteur les connaît. */
  state(
    udid: string | undefined,
    view: DriverScreen | undefined,
    canRotate: boolean
  ): Pick<SimulatorState, 'canRotate' | 'orientation' | 'displays'> {
    const can = canRotate ? { canRotate: true as const } : {}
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
    const known = this.devices.get(udid)
    if (known) delete known.notFollowed
  }

  forget(udid: string): void {
    this.devices.delete(udid)
  }

  orientationView(udid: string, screen: DriverScreen): SimulatorOrientationView {
    const notFollowed = this.devices.get(udid)?.notFollowed
    return { rotation: screen.rotation, ...(notFollowed ? { notFollowed } : {}) }
  }

  /** Écrans d'un appareil pliable ; `undefined` pour un appareil à un écran. */
  displaysView(udid: string, screen: DriverScreen): SimulatorDisplaysView | undefined {
    if (screen.displays < 2) return undefined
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
  const screen = result.lit === 'outer' ? 'outer (cover) screen' : 'inner (large) screen'
  const size = `${result.screen.width}×${result.screen.height} points`
  const change = result.changed ? 'The lit screen changed:' : 'The lit screen did not change:'
  return `Hinge set to ${result.posture}. ${change} the ${screen} is shown, ${size}. Taps, screenshots and ios_describe now use this screen; call ios_describe again before tapping by reference.`
}
