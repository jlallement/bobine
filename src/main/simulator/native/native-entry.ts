/**
 * Le moteur du simulateur iOS dans l'app (fiches 337, 344) : le moteur natif, disponible sur un Mac
 * où l'aide est construite (ou livrée) et Xcode 27 installé ; sinon sa vérification dit pourquoi
 * (`missing`, `needsXcode27`), au panneau et à l'agent. Le moteur est créé au premier usage, et
 * recréé s'il devient disponible pendant que l'app tourne (`SimulatorEngine`).
 *
 * `BOBINE_SIM_HELPER` (essais de bout en bout) : chemin d'une aide imposée, lancée sans bac à sable
 * ; la version de CoreSimulator n'est alors pas lue (l'aide décide). Vide : aucune aide, même
 * construite (essais sans moteur). Dans l'app installée, la variable est ignorée (l'aide livrée
 * sert, jamais un programme désigné par l'environnement), sans exception.
 *
 * `BOBINE_CORESIMULATOR_VERSION` (essais de bout en bout, fiche 344) : version de CoreSimulator
 * imposée, pour montrer le panneau d'un Mac sans Xcode 27 ; ignorée elle aussi dans l'app
 * installée.
 */
import type { EngineSource } from '../engine'
import type { Run } from '../run'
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

export function nativeEngineSource(options: NativeEntryOptions): EngineSource {
  const env = options.env ?? process.env
  const platform = options.platform ?? process.platform
  // App installée : jamais d'aide désignée par l'environnement (elle tournerait hors bac à sable).
  const forced = options.packaged ? undefined : env['BOBINE_SIM_HELPER']
  const locate = helperLocator(options.helperDirs, env, options.packaged)
  const forcedVersion = options.packaged ? undefined : env['BOBINE_CORESIMULATOR_VERSION']
  const coreSimulator = () =>
    forcedVersion || (forced || platform !== 'darwin' ? undefined : coreSimulatorVersion())
  return {
    unavailable: () => nativeUnavailable(platform, locate(), coreSimulator()),
    create: () =>
      new NativeDriver({
        helper: locate(),
        coreSimulator: coreSimulator(),
        platform,
        run: options.run,
        tempDir: options.tempDir,
        ...(options.recordingsDir ? { recordingsDir: options.recordingsDir } : {}),
        ...(forced ? {} : { developerDir: () => selectedXcode(options.run) })
      })
  }
}
