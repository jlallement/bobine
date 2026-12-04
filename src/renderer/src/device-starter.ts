/**
 * Démarrer un appareil depuis le panneau (fiche 324) : ce que l'onglet vide montre, calculé sans
 * React (essayé seul). Le main dit l'état ; ici, on choisit la vue et ses textes.
 */
import type { BootableDevice, DeviceBoot, DeviceCatalog } from '@shared/device-boot'

export type DeviceKind = 'ios' | 'android'

/** Ce que l'onglet vide montre. */
export type StarterView =
  | { kind: 'loading' }
  | { kind: 'choice' }
  | { kind: 'booting'; boot: DeviceBoot }
  | { kind: 'timeout'; boot: DeviceBoot }
  | { kind: 'failed'; boot: DeviceBoot }
  | { kind: 'tools'; catalog: DeviceCatalog }

export function starterView(
  catalog: DeviceCatalog | null,
  boot: DeviceBoot | undefined
): StarterView {
  if (boot?.status === 'booting') return { kind: 'booting', boot }
  if (boot?.status === 'timeout') return { kind: 'timeout', boot }
  if (!catalog) return { kind: 'loading' }
  if (catalog.tools !== 'ok') return { kind: 'tools', catalog }
  if (boot?.status === 'failed') return { kind: 'failed', boot }
  return { kind: 'choice' }
}

/** Groupes du sélecteur, dans l'ordre du catalogue (runtime iOS ; un seul groupe sans titre Android). */
export function deviceGroups(
  devices: BootableDevice[]
): { title: string; devices: BootableDevice[] }[] {
  const groups: { title: string; devices: BootableDevice[] }[] = []
  for (const device of devices) {
    const last = groups.at(-1)
    if (last && last.title === device.group) last.devices.push(device)
    else groups.push({ title: device.group, devices: [device] })
  }
  return groups
}

/** Appareils du sélecteur : jamais un téléphone branché, que Bobine ne démarre pas (C20, C27). */
export function pickableDevices(devices: BootableDevice[]): BootableDevice[] {
  return devices.filter((d) => !d.plugged)
}

/** Appareil proposé : le choix de l'utilisateur s'il existe encore, sinon celui du main (C4). */
export function chosenDevice(
  catalog: DeviceCatalog | null,
  picked: string | undefined
): BootableDevice | undefined {
  const devices = pickableDevices(catalog?.devices ?? [])
  return (
    devices.find((d) => d.id === picked) ??
    devices.find((d) => d.id === catalog?.preferred) ??
    devices[0]
  )
}

/** Nom de l'outil de démarrage que l'agent reçoit (C1 : la phrase sur l'agent n'est vraie qu'avec lui). */
export const AGENT_BOOT_TOOL: Record<DeviceKind, string> = {
  ios: 'ios_boot',
  android: 'android_boot'
}
