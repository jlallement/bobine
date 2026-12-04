/**
 * Canaux IPC du démarrage d'un appareil depuis le panneau (fiche 324), sortis de `ipc.ts` (taille
 * bornée, fiche 089) : le contrat `IpcInvokeContract` les reprend (`extends`), `IPC_CHANNELS` aussi.
 * L'appareil est désigné par son identifiant (UDID, nom d'AVD, série), vérifié par le main.
 */
import type { DeviceCatalog, DeviceOpenTarget } from './device-boot'

export interface DeviceBootIpcContract {
  /** Ce que le sélecteur iOS propose, et l'état des outils (Xcode). */
  'simulator:catalog': { args: [id: string]; result: DeviceCatalog }
  /** Démarre un simulateur pour la conversation ; `false` s'il est inconnu ou Xcode pas choisi. */
  'simulator:boot': { args: [id: string, udid: string]; result: boolean }
  /** « Arrêter » un démarrage (refusé s'il n'est pas permis pour cette conversation). */
  'simulator:stopBoot': { args: [id: string, udid: string]; result: boolean }
  /** « Attendre encore » après le délai. */
  'simulator:waitMore': { args: [udid: string]; result: undefined }
  /** Choisir un simulateur déjà démarré pour la conversation. */
  'simulator:select': { args: [id: string, udid: string]; result: boolean }
  /** Arrêter un simulateur démarré. */
  'simulator:shutdown': { args: [id: string, udid: string]; result: boolean }
  'android:catalog': { args: [id: string]; result: DeviceCatalog }
  'android:boot': { args: [id: string, avd: string]; result: boolean }
  'android:stopBoot': { args: [id: string, avd: string]; result: boolean }
  'android:waitMore': { args: [avd: string]; result: undefined }
  'android:select': { args: [id: string, serial: string]; result: boolean }
  'android:shutdown': { args: [id: string, serial: string]; result: boolean }
  /** Ouvre Xcode, sa page de l'App Store, Android Studio ou sa page web (cibles nommées). */
  'device:open': { args: [target: DeviceOpenTarget]; result: undefined }
}

export const DEVICE_BOOT_CHANNELS = [
  'simulator:catalog',
  'simulator:boot',
  'simulator:stopBoot',
  'simulator:waitMore',
  'simulator:select',
  'simulator:shutdown',
  'android:catalog',
  'android:boot',
  'android:stopBoot',
  'android:waitMore',
  'android:select',
  'android:shutdown',
  'device:open'
] as const satisfies readonly (keyof DeviceBootIpcContract)[]
