/**
 * Canaux IPC des appareils du panneau : simulateur iOS (fiches 008, 009, 044) et émulateur Android
 * (fiche 081). Le renderer désigne une conversation et des coordonnées, vérifiées ici. Sortis
 * d'`ipc.ts` pour tenir son plafond de lignes (fiche 089).
 */
import type { AndroidState } from '@shared/android'
import { DEVICE_OPEN_TARGETS, type DeviceCatalog, type DeviceOpenTarget } from '@shared/device-boot'
import type { IpcHandlers } from '@shared/ipc'
import { TurnRefused } from './simulator/driver'
import {
  FALLBACK_SIMULATOR_DRIVER,
  SIMULATOR_TURN_REFUSED,
  isSimulatorPosture,
  type SimulatorDriversView,
  type SimulatorPosture,
  type SimulatorRecordStart,
  type SimulatorRotation,
  type SimulatorState
} from '@shared/simulator'

/** Touches que l'onglet Android peut envoyer : barre du haut et boutons de la tranche (fiche 081). */
const ANDROID_PANEL_KEYS = ['back', 'home', 'recents', 'power', 'volume_up', 'volume_down'] as const
type AndroidPanelKey = (typeof ANDROID_PANEL_KEYS)[number]

/**
 * Démarrer un appareil depuis le panneau (fiche 324) : `id` est la conversation, `device` l'UDID,
 * l'AVD ou la série, vérifié par le gestionnaire (appareil connu, démarré quand il le faut).
 */
export interface DeviceBootController {
  catalog: (id: string) => Promise<DeviceCatalog>
  boot: (id: string, device: string) => Promise<boolean>
  stopBoot: (id: string, device: string) => Promise<boolean>
  waitMore: (device: string) => void
  select: (id: string, device: string) => Promise<boolean>
  shutdown: (id: string, device: string) => Promise<boolean>
}

/** Ce que l'IPC demande à l'émulateur Android. */
export interface AndroidController {
  /** Démarrage depuis le panneau (fiche 324) ; absent : canaux refusés. */
  boot?: DeviceBootController
  state: (conversationId: string) => Promise<AndroidState>
  screenshot: (
    conversationId: string
  ) => Promise<{ data: string; width: number; height: number } | null>
  tap: (conversationId: string, point: { x: number; y: number }, holdMs?: number) => Promise<void>
  swipe: (
    conversationId: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    ms: number
  ) => Promise<void>
  key: (conversationId: string, key: AndroidPanelKey) => Promise<void>
  startStream: (conversationId: string) => Promise<boolean>
  stopStream: () => void
}

/** Ce que l'IPC demande au simulateur iOS. */
export interface SimulatorController {
  /** Démarrage depuis le panneau (fiche 324) ; absent (hors macOS) : canaux refusés. */
  boot?: DeviceBootController
  state: (conversationId: string) => Promise<SimulatorState>
  /** Moteur changé dans les Réglages : bascule immédiate, onglet rafraîchi (fiche 337). */
  driverChanged?: () => void
  screenshot: (
    conversationId: string
  ) => Promise<{ data: string; width: number; height: number } | null>
  tap: (conversationId: string, point: { x: number; y: number }) => Promise<void>
  swipe: (
    conversationId: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    durationSeconds: number
  ) => Promise<void>
  button: (conversationId: string, button: 'home' | 'lock') => Promise<void>
  /** Doigt en direct (fiche 336) ; absent : canal refusé. */
  touch?: (
    conversationId: string,
    phase: TouchPhase,
    point: { x: number; y: number }
  ) => Promise<void>
  /** Moteurs pour le réglage (fiche 336) ; absent (hors macOS) : liste vide. */
  drivers?: () => SimulatorDriversView
  startStream: (conversationId: string) => Promise<boolean>
  stopStream: () => void
  /** Rotation (fiche 343) ; absent : canal refusé. */
  rotate?: (conversationId: string, direction: SimulatorRotation) => Promise<void>
  /** Posture de la charnière (fiche 343, iPhone Duo) ; absent : canal refusé. */
  posture?: (
    conversationId: string,
    posture: SimulatorPosture
  ) => Promise<{ lit: 'outer' | 'inner' | 'unknown'; changed: boolean }>
  /** Enregistrement vidéo (fiche 342) ; absent (hors macOS) : canaux refusés. */
  record?: {
    start: (conversationId: string) => Promise<SimulatorRecordStart>
    stop: (conversationId: string) => Promise<void>
    /** Ferme le bandeau de fin (la dernière fin est gardée par le main jusque-là). */
    dismiss: (conversationId: string) => void
    /** Ouvre ou montre dans le Finder une vidéo écrite par Bobine ; refuse tout autre chemin. */
    open: (path: string, how: 'open' | 'reveal') => Promise<void>
  }
}

export type TouchPhase = 'down' | 'move' | 'up'

type DeviceChannel = Extract<
  keyof IpcHandlers,
  `simulator:${string}` | `android:${string}` | `device:${string}`
>

const str = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !value) throw new Error(`Paramètre invalide : ${name}`)
  return value
}

/** Canaux du démarrage depuis le panneau (fiche 324), pour un système d'appareils. */
function bootHandlers<P extends 'simulator' | 'android'>(
  prefix: P,
  controller: DeviceBootController | undefined
) {
  const boot = (): DeviceBootController => {
    if (!controller) throw new Error(`Indisponible : ${prefix}`)
    return controller
  }
  return {
    [`${prefix}:catalog`]: async (id: unknown) => boot().catalog(str(id, 'id')),
    [`${prefix}:boot`]: async (id: unknown, device: unknown) =>
      boot().boot(str(id, 'id'), str(device, 'device')),
    [`${prefix}:stopBoot`]: async (id: unknown, device: unknown) =>
      boot().stopBoot(str(id, 'id'), str(device, 'device')),
    [`${prefix}:waitMore`]: async (device: unknown) => {
      boot().waitMore(str(device, 'device'))
      return undefined
    },
    [`${prefix}:select`]: async (id: unknown, device: unknown) =>
      boot().select(str(id, 'id'), str(device, 'device')),
    [`${prefix}:shutdown`]: async (id: unknown, device: unknown) =>
      boot().shutdown(str(id, 'id'), str(device, 'device'))
  } as Pick<IpcHandlers, Extract<DeviceChannel, `${P}:${BootVerb}`>>
}

type BootVerb = 'catalog' | 'boot' | 'stopBoot' | 'waitMore' | 'select' | 'shutdown'

export function deviceHandlers(
  simulator: SimulatorController,
  android: AndroidController,
  open: (target: DeviceOpenTarget) => Promise<void> = async () => {}
): Pick<IpcHandlers, DeviceChannel> {
  return {
    // Absents dans certains essais d'`ipc.ts` : canaux refusés, comme sans démarrage.
    ...bootHandlers('simulator', simulator?.boot),
    ...bootHandlers('android', android?.boot),
    'device:open': async (target) => {
      const known = DEVICE_OPEN_TARGETS.find((t) => t === target)
      if (!known) throw new Error('Paramètre invalide : target')
      await open(known)
      return undefined
    },
    'simulator:getState': (id) => simulator.state(str(id, 'id')),
    'simulator:screenshot': (id) => simulator.screenshot(str(id, 'id')),
    'simulator:tap': async (id, x, y) => {
      if (![x, y].every((n) => typeof n === 'number' && Number.isFinite(n))) {
        throw new Error('Paramètre invalide : point')
      }
      await simulator.tap(str(id, 'id'), { x: Math.round(x), y: Math.round(y) })
      return undefined
    },
    'simulator:swipe': async (id, fromX, fromY, toX, toY, duration) => {
      if (![fromX, fromY, toX, toY, duration].every((n) => typeof n === 'number' && isFinite(n))) {
        throw new Error('Paramètre invalide : balayage')
      }
      await simulator.swipe(
        str(id, 'id'),
        { x: Math.round(fromX), y: Math.round(fromY) },
        { x: Math.round(toX), y: Math.round(toY) },
        Math.min(3, Math.max(0.05, duration))
      )
      return undefined
    },
    'android:getState': (id) => android.state(str(id, 'id')),
    'android:screenshot': (id) => android.screenshot(str(id, 'id')),
    'android:tap': async (id, x, y, holdMs) => {
      if (![x, y].every((n) => typeof n === 'number' && Number.isFinite(n))) {
        throw new Error('Paramètre invalide : point')
      }
      if (holdMs !== undefined && (typeof holdMs !== 'number' || !Number.isFinite(holdMs))) {
        throw new Error('Paramètre invalide : holdMs')
      }
      await android.tap(
        str(id, 'id'),
        { x: Math.round(x), y: Math.round(y) },
        holdMs === undefined ? undefined : Math.round(Math.min(5000, Math.max(100, holdMs)))
      )
      return undefined
    },
    'android:swipe': async (id, fromX, fromY, toX, toY, ms) => {
      if (![fromX, fromY, toX, toY, ms].every((n) => typeof n === 'number' && isFinite(n))) {
        throw new Error('Paramètre invalide : balayage')
      }
      await android.swipe(
        str(id, 'id'),
        { x: Math.round(fromX), y: Math.round(fromY) },
        { x: Math.round(toX), y: Math.round(toY) },
        Math.round(Math.min(3000, Math.max(50, ms)))
      )
      return undefined
    },
    'android:key': async (id, key) => {
      const known = ANDROID_PANEL_KEYS.find((k) => k === key)
      if (!known) throw new Error('Paramètre invalide : key')
      await android.key(str(id, 'id'), known)
      return undefined
    },
    'android:startStream': (id) => android.startStream(str(id, 'id')),
    'android:stopStream': async () => {
      android.stopStream()
      return undefined
    },
    'simulator:startStream': (id) => simulator.startStream(str(id, 'id')),
    'simulator:stopStream': async () => {
      simulator.stopStream()
      return undefined
    },
    'simulator:touch': async (id, phase, x, y) => {
      if (phase !== 'down' && phase !== 'move' && phase !== 'up') {
        throw new Error('Paramètre invalide : phase')
      }
      if (![x, y].every((n) => typeof n === 'number' && Number.isFinite(n))) {
        throw new Error('Paramètre invalide : point')
      }
      if (!simulator.touch) throw new Error('Indisponible : simulator:touch')
      await simulator.touch(str(id, 'id'), phase, { x, y })
      return undefined
    },
    'simulator:record': async (id, action) => {
      if (!simulator.record) throw new Error('Indisponible : simulator:record')
      if (action === 'start') return simulator.record.start(str(id, 'id'))
      if (action === 'dismiss') {
        simulator.record.dismiss(str(id, 'id'))
        return {}
      }
      if (action !== 'stop') throw new Error('Paramètre invalide : action')
      await simulator.record.stop(str(id, 'id'))
      return {}
    },
    'simulator:openRecording': async (path, how) => {
      if (!simulator.record) throw new Error('Indisponible : simulator:openRecording')
      if (how !== 'open' && how !== 'reveal') throw new Error('Paramètre invalide : how')
      await simulator.record.open(str(path, 'path'), how)
      return undefined
    },
    'simulator:drivers': async () =>
      simulator.drivers?.() ?? { drivers: [], auto: FALLBACK_SIMULATOR_DRIVER },
    'simulator:rotate': async (id, direction) => {
      if (!simulator.rotate) throw new Error('Indisponible : simulator:rotate')
      if (direction !== 'left' && direction !== 'right')
        throw new Error('Paramètre invalide : direction')
      await simulator.rotate(str(id, 'id'), direction).catch(panelRefusal)
      return undefined
    },
    'simulator:posture': async (id, posture) => {
      if (!simulator.posture) throw new Error('Indisponible : simulator:posture')
      if (!isSimulatorPosture(posture)) throw new Error('Paramètre invalide : posture')
      return simulator.posture(str(id, 'id'), posture).catch(panelRefusal)
    },
    'simulator:button': async (id, button) => {
      if (button !== 'home' && button !== 'lock') throw new Error('Paramètre invalide : button')
      await simulator.button(str(id, 'id'), button)
      return undefined
    }
  }
}

/**
 * Refus connu d'une rotation ou d'une posture (fiche 343, m5) : rendu au panneau par sa raison,
 * qu'il dit dans sa langue (le texte anglais reste pour l'agent et le journal).
 */
function panelRefusal(error: unknown): never {
  if (error instanceof TurnRefused) throw new Error(`${SIMULATOR_TURN_REFUSED}:${error.reason}`)
  throw error
}
