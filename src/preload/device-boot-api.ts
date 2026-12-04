/**
 * Démarrer un appareil depuis le panneau (fiche 324) : méthodes ajoutées à `window.api.simulator` et
 * `window.api.android`, sorties d'`api.ts` (taille bornée, fiche 089).
 */
import type { DeviceOpenTarget } from '@shared/device-boot'
import type { Invoke } from './api'

/** Mêmes méthodes pour les deux systèmes : `device` est l'UDID, l'AVD ou la série. */
export function deviceBootApi(invoke: Invoke, prefix: 'simulator' | 'android') {
  return {
    catalog: (id: string) => invoke(`${prefix}:catalog`, id),
    boot: (id: string, device: string) => invoke(`${prefix}:boot`, id, device),
    stopBoot: (id: string, device: string) => invoke(`${prefix}:stopBoot`, id, device),
    waitMore: (device: string) => invoke(`${prefix}:waitMore`, device),
    select: (id: string, device: string) => invoke(`${prefix}:select`, id, device),
    shutdown: (id: string, device: string) => invoke(`${prefix}:shutdown`, id, device)
  }
}

/** Ouvre Xcode, sa page de l'App Store, Android Studio ou sa page web. */
export const openDeviceTool = (invoke: Invoke) => (target: DeviceOpenTarget) =>
  invoke('device:open', target)
