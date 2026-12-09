/**
 * Où est l'aide native du simulateur, et ce Mac peut-il s'en servir (fiche 337) ? L'aide est
 * construite par `scripts/build-sim-helper` dans `vendor/sim-helper/` (développement) et livrée
 * dans `Contents/Resources/sim-helper/` (app packagée), avec son profil de bac à sable.
 *
 * Elle ne parle qu'au service tactile `dtuhidd` d'Xcode 27 (CoreSimulator 1155.4 ou plus) : avant,
 * le moteur natif n'est pas disponible (AXe reste le moteur, intact).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SimulatorDriverReason } from '@shared/simulator'

export const HELPER_BINARY = 'bobine-sim-helper'
export const HELPER_SANDBOX = 'sandbox.sb'
/** Premier CoreSimulator qui a le service tactile `dtuhidd` (Xcode 27). */
export const FIRST_DTUHID_CORESIMULATOR = '1155.4'
export const CORESIMULATOR_INFO_PLIST =
  '/Library/Developer/PrivateFrameworks/CoreSimulator.framework/Versions/A/Resources/Info.plist'

export interface HelperLocation {
  binary: string
  /** Profil `sandbox-exec` ; absent : l'aide tourne sans bac à sable (développement seulement). */
  sandbox: string | undefined
}

/** Le premier dossier qui contient l'aide. */
export function findHelper(
  dirs: string[],
  exists: (path: string) => boolean = existsSync
): HelperLocation | undefined {
  for (const dir of dirs) {
    const binary = join(dir, HELPER_BINARY)
    if (!exists(binary)) continue
    const sandbox = join(dir, HELPER_SANDBOX)
    return { binary, sandbox: exists(sandbox) ? sandbox : undefined }
  }
  return undefined
}

/** Compare deux versions numériques pointées (`1174.21` > `1155.4`). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return Math.sign(d)
  }
  return 0
}

/**
 * Version de CoreSimulator lue dans son `Info.plist` (XML, tel qu'installé par Xcode) ; `undefined`
 * s'il est absent ou illisible (plist binaire, par exemple).
 */
export function coreSimulatorVersion(
  read: (path: string) => string = (path) => readFileSync(path, 'utf8'),
  path = CORESIMULATOR_INFO_PLIST
): string | undefined {
  let text: string
  try {
    text = read(path)
  } catch {
    return undefined
  }
  const match = /<key>CFBundleShortVersionString<\/key>\s*<string>([0-9.]+)<\/string>/.exec(text)
  return match?.[1]
}

/**
 * Pourquoi le moteur natif ne peut pas servir ici, ou `undefined` s'il le peut : `missing`
 * (hors Mac, ou aide pas construite ni livrée), `needsXcode27` (CoreSimulator trop ancien). Un CoreSimulator
 * illisible n'est pas un refus : l'aide le vérifie elle-même au lancement (`needs-xcode-27`).
 */
export type NativeUnavailable = Extract<SimulatorDriverReason, 'missing' | 'needsXcode27'>

export function nativeUnavailable(
  platform: NodeJS.Platform,
  helper: HelperLocation | undefined,
  coreSimulator: string | undefined
): NativeUnavailable | undefined {
  // Hors Mac, aucune aide n'est construite (et les Réglages ne montrent pas les moteurs).
  if (platform !== 'darwin' || !helper) return 'missing'
  if (coreSimulator && compareVersions(coreSimulator, FIRST_DTUHID_CORESIMULATOR) < 0)
    return 'needsXcode27'
  return undefined
}

/**
 * Arguments de `sandbox-exec` (fiches 337, 342) : profil, dossier temporaire (`TMP`) et dossier
 * des vidéos (`REC`, le seul autre où l'aide écrit ; le dossier temporaire s'il n'y en a pas).
 */
export function sandboxArgs(profile: string, tempDir: string, recordingsDir?: string): string[] {
  return [
    '/usr/bin/sandbox-exec',
    '-f',
    profile,
    '-D',
    `TMP=${tempDir}`,
    '-D',
    `REC=${recordingsDir ?? tempDir}`
  ]
}
