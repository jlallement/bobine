/**
 * Inscription du moteur natif au registre des moteurs (fiche 337) : disponible sur un Mac où l'aide
 * est construite (ou livrée) et Xcode 27 installé ; sinon grisé dans les Réglages avec sa raison
 * (`missing`, `needsXcode27`). Le moteur est créé au premier usage.
 *
 * `BOBINE_SIM_HELPER` (essais de bout en bout) : chemin d'une aide imposée, lancée sans bac à sable
 * ; la version de CoreSimulator n'est alors pas lue (l'aide décide). Vide (comme `BOBINE_AXE`) :
 * aucune aide, même construite — les essais restent sur AXe en « Automatique » (fiche 339).
 * Dans l'app installée, la variable est ignorée (l'aide livrée sert, jamais un programme désigné par
 * l'environnement), sans exception.
 */
import type { DriverEntry } from '../drivers'
import type { Run } from '../run'
import type { FallbackReader } from './native-driver'
import { NativeDriver } from './native-driver'
import {
  coreSimulatorVersion,
  findHelper,
  nativeUnavailable,
  type HelperLocation
} from './helper-path'

export interface NativeEntryOptions {
  /** Dossiers où chercher l'aide, dans l'ordre (app packagée, puis `vendor/sim-helper`). */
  helperDirs: string[]
  run: Run
  /** Dossier temporaire de l'aide (où elle peut écrire). */
  tempDir: string
  /** Dossier des vidéos (fiche 342), l'autre où elle peut écrire. */
  recordingsDir?: string
  /** AXe, pour lire l'écran d'un appareil dont l'accessibilité ne démarre pas (repli, fiche 340). */
  accessibilityFallback?: () => FallbackReader | undefined
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  /** App installée (`app.isPackaged`) : `BOBINE_SIM_HELPER` toujours ignorée. */
  packaged?: boolean
}

/** Dossier d'Xcode choisi, seulement s'il désigne une app Xcode (pas les seuls outils en ligne de commande). */
export async function selectedXcode(run: Run): Promise<string | undefined> {
  const result = await run('xcode-select', ['-p'], { timeoutMs: 10_000 })
  const path = result.code === 0 ? result.stdout.toString('utf8').trim() : ''
  return /\.app\/Contents\/Developer$/.test(path) ? path : undefined
}

/**
 * Où est l'aide : celle de `BOBINE_SIM_HELPER` (sans bac à sable ; vide : aucune, pour les essais),
 * sinon la première trouvée. App installée : jamais celle de l'environnement.
 */
export function helperLocator(
  helperDirs: string[],
  env: NodeJS.ProcessEnv = process.env,
  packaged = false
): () => HelperLocation | undefined {
  const forced = packaged ? undefined : env['BOBINE_SIM_HELPER']
  return () =>
    forced === ''
      ? undefined
      : forced
        ? { binary: forced, sandbox: undefined }
        : findHelper(helperDirs)
}

export function nativeDriverEntry(options: NativeEntryOptions): DriverEntry {
  const env = options.env ?? process.env
  const platform = options.platform ?? process.platform
  // App installée : jamais d'aide désignée par l'environnement (elle tournerait hors bac à sable).
  const forced = options.packaged ? undefined : env['BOBINE_SIM_HELPER']
  const locate = helperLocator(options.helperDirs, env, options.packaged)
  const coreSimulator = () => (forced || platform !== 'darwin' ? undefined : coreSimulatorVersion())
  return {
    id: 'native',
    availability: () => {
      const reason = nativeUnavailable(platform, locate(), coreSimulator())
      return reason ? { available: false, reason } : { available: true }
    },
    create: () =>
      new NativeDriver({
        helper: locate(),
        coreSimulator: coreSimulator(),
        platform,
        run: options.run,
        tempDir: options.tempDir,
        ...(options.recordingsDir ? { recordingsDir: options.recordingsDir } : {}),
        ...(forced ? {} : { developerDir: () => selectedXcode(options.run) }),
        ...(options.accessibilityFallback
          ? { accessibilityFallback: options.accessibilityFallback }
          : {})
      })
  }
}
