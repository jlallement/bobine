/**
 * Le simulateur iOS dans l'app (fiche 089, sorti de `index.ts`) : son gestionnaire, ses outils pour
 * l'agent, et ce que l'interface lui demande par IPC.
 */
import type { CommandMemory } from '../approvals'
import type { ImageCodec } from '../filmstrip/sheet'
import type { SendEvent, SimulatorController } from '../ipc'
import type { AppToolModule } from '../mcp/tools'
import { runCommand } from './run'
import { SimulatorManager, type EncodeBgra, type ResizeJpeg } from './simulator-manager'
import { simulatorToolsModule } from './simulator-tools'
import { XcodeBuilds } from './xcode'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { DeviceBootController } from '../device-ipc'
import { SimulatorBoot } from './simulator-boot'
import { bootTimeoutFromEnv } from '../device-boot-queue'
import type { SimulatorDriverChoice } from '@shared/simulator'
import { AxeDriver } from './axe-driver'
import { DriverRegistry, type DriverEntry } from './drivers'
import { helperLocator, nativeDriverEntry } from './native/native-entry'
import { helperKeymap, KeyboardLayouts } from './keyboard-layout'
import { MAX_RECORDING_SECONDS, RecordingRefused } from './recording'
import { recordingsDir } from './recording-file'
import { messageOf } from '@shared/errors'

export interface SimulatorSetupOptions {
  /** Chemin d'AXe, `undefined` s'il n'est pas installé (pas de touchers). */
  axeBinary: string | undefined
  /** Marche à suivre quand AXe manque (en développement). */
  axeInstallHint?: string | undefined
  xcrun: string
  /** Dossier des compilations Xcode gardées d'un lancement à l'autre. */
  cacheDir: string
  resize: ResizeJpeg
  encodeBgra: EncodeBgra
  /** Commandes « toujours autorisées » (fiche 072). */
  always: CommandMemory
  imageCodec: ImageCodec
  send: SendEvent
  /** Moteur choisi dans les Réglages (fiche 336), relu à chaque usage. */
  driverChoice?: () => SimulatorDriverChoice
  /**
   * Autres moteurs que AXe (fiche 337 : le moteur natif s'inscrit ici). Sans eux, « Natif » est
   * montré indisponible (« pas encore »).
   */
  extraDrivers?: DriverEntry[]
  /**
   * Moteur natif (fiche 337) : dossiers où chercher son aide (app packagée, puis
   * `vendor/sim-helper`) et son dossier temporaire. Absent : « Natif » reste « pas encore ».
   */
  native?: { helperDirs: string[]; tempDir: string; packaged?: boolean; recordingsDir?: string }
  /**
   * Ouvrir une vidéo enregistrée, ou la montrer dans le Finder (fiche 342, Electron `shell`) ; sans
   * lui, l'onglet n'a pas ces boutons (canal refusé).
   */
  files?: { open: (path: string) => Promise<string>; reveal: (path: string) => void }
}

export interface SimulatorSetup {
  manager: SimulatorManager
  boot: SimulatorBoot
  tools: AppToolModule
  controller: SimulatorController
}

export function setupSimulator(options: SimulatorSetupOptions): SimulatorSetup {
  const drivers = simulatorDrivers(options)
  const manager = new SimulatorManager({
    run: runCommand,
    axeBinary: options.axeBinary,
    drivers,
    ...(options.driverChoice ? { driverChoice: options.driverChoice } : {}),
    ...(options.axeInstallHint ? { axeInstallHint: options.axeInstallHint } : {}),
    xcrun: options.xcrun,
    keyboard: keyboardLayouts(options),
    resize: options.resize,
    encodeBgra: options.encodeBgra,
    emitState: (state) => options.send('simulator:state', state),
    emitDrivers: (view) => options.send('simulator:driversChanged', view),
    // Enregistrement vidéo (fiche 342) : seulement avec le moteur natif, qui écrit dans ce dossier.
    ...(options.native?.recordingsDir
      ? {
          recordingsDir: () => options.native?.recordingsDir ?? ''
        }
      : {})
  })
  const bootTimeout = bootTimeoutFromEnv()
  const boot = new SimulatorBoot({
    manager,
    run: runCommand,
    xcrun: options.xcrun,
    home: homedir(),
    ...(bootTimeout ? { timeoutMs: bootTimeout } : {})
  })
  return {
    manager,
    boot,
    tools: simulatorToolsModule({
      boot,
      manager,
      builds: new XcodeBuilds(options.cacheDir),
      run: runCommand,
      always: options.always,
      imageCodec: options.imageCodec,
      onAgentGesture: (gesture) => options.send('simulator:gesture', gesture)
    }),
    controller: {
      ...simulatorController(manager, options.send),
      ...(process.platform === 'darwin' && options.files
        ? { record: recordController(manager, options.files) }
        : {}),
      // Simulateur iOS : macOS seulement ; ailleurs, aucun moteur à choisir.
      ...(process.platform === 'darwin' ? { drivers: () => manager.driversView() } : {}),
      // Simulateur iOS : macOS seulement (fiche 145) ; ailleurs, les canaux sont refusés.
      ...(process.platform === 'darwin' ? { boot: simulatorBootController(boot) } : {})
    }
  }
}

/**
 * Disposition du clavier du simulateur (fiche 338) : tables par l'aide native quand elle est là,
 * pour les deux moteurs ; sans elle, seule la disposition américaine se tape touche par touche.
 */
export function keyboardLayouts(
  options: Pick<SimulatorSetupOptions, 'xcrun' | 'native'>
): KeyboardLayouts {
  const native = options.native
  return new KeyboardLayouts({
    run: runCommand,
    xcrun: options.xcrun,
    ...(native && process.platform === 'darwin'
      ? {
          keymap: helperKeymap(
            runCommand,
            helperLocator(native.helperDirs, process.env, native.packaged),
            native.tempDir
          )
        }
      : {})
  })
}

/**
 * Moteur natif dans l'app (fiches 337, 339) : aide livrée (`Contents/Resources/sim-helper`), sinon
 * construite par `pnpm dev` / `pnpm build` (`vendor/sim-helper`) ; elle n'écrit que dans son
 * dossier temporaire. App installée : `BOBINE_SIM_HELPER` n'y désigne pas l'aide.
 */
export function nativeHelperOptions(
  app: {
    getAppPath: () => string
    getPath: (name: 'temp' | 'videos') => string
    isPackaged: boolean
  },
  resourcesPath: string,
  env: NodeJS.ProcessEnv = process.env
): NonNullable<SimulatorSetupOptions['native']> {
  return {
    helperDirs: [join(resourcesPath, 'sim-helper'), join(app.getAppPath(), 'vendor', 'sim-helper')],
    tempDir: join(app.getPath('temp'), 'bobine-sim-helper'),
    packaged: app.isPackaged,
    // Vidéos (fiche 342) : `~/Movies/Bobine`, ou `BOBINE_RECORDINGS_DIR` (essais).
    recordingsDir: recordingsDir(app.getPath('videos'), env, app.isPackaged)
  }
}

/**
 * Bouton d'enregistrement de l'onglet (fiche 342) : un refus est rendu avec sa raison (traduite
 * par l'onglet) ; seules les vidéos écrites par Bobine s'ouvrent.
 */
export function recordController(
  manager: Pick<
    SimulatorManager,
    'startRecording' | 'stopRecording' | 'dismissRecording' | 'recordings'
  >,
  files: NonNullable<SimulatorSetupOptions['files']>
): NonNullable<SimulatorController['record']> {
  return {
    start: async (id) => {
      try {
        await manager.startRecording(id, 'user', MAX_RECORDING_SECONDS)
        return {}
      } catch (error) {
        return error instanceof RecordingRefused
          ? { refused: error.reason, detail: error.message }
          : { refused: 'failed', detail: messageOf(error) }
      }
    },
    // La fin (fichier ou échec) arrive dans l'état (`lastRecording`), gardée par le main ; un arrêt
    // impossible (plus rien en cours) est dit à l'onglet, jamais tu.
    stop: async (id) => {
      await manager.stopRecording(id, 'user')
    },
    dismiss: (id) => manager.dismissRecording(id),
    open: async (path, how) => {
      if (!manager.recordings?.owns(path)) throw new Error('Not a recording made by Bobine')
      if (how === 'reveal') return files.reveal(path)
      const failure = await files.open(path)
      if (failure) throw new Error(failure)
    }
  }
}

/** Registre des moteurs (fiche 336) : AXe toujours, puis ceux donnés (moteur natif, fiche 337). */
export function simulatorDrivers(
  options: Pick<SimulatorSetupOptions, 'axeBinary' | 'extraDrivers' | 'native'>
): DriverRegistry {
  const registry = new DriverRegistry()
  registry.register({
    id: 'axe',
    availability: () => ({ available: true }),
    create: () => new AxeDriver(runCommand, options.axeBinary)
  })
  if (options.native) {
    const { helperDirs, tempDir, packaged, recordingsDir: videos } = options.native
    registry.register(
      nativeDriverEntry({
        helperDirs,
        tempDir,
        ...(videos ? { recordingsDir: videos } : {}),
        ...(packaged === undefined ? {} : { packaged }),
        run: runCommand,
        // Repli par capacité (fiche 340) : AXe lit l'écran d'un appareil dont l'accessibilité ne
        // démarre pas, s'il est là.
        accessibilityFallback: () =>
          options.axeBinary ? new AxeDriver(runCommand, options.axeBinary) : undefined
      })
    )
  }
  for (const entry of options.extraDrivers ?? []) registry.register(entry)
  return registry
}

/** Démarrage depuis le panneau (fiche 324). */
export function simulatorBootController(boot: SimulatorBoot): DeviceBootController {
  return {
    catalog: (id) => boot.catalog(id),
    boot: async (id, udid) => !!(await boot.start(id, udid, 'panel')),
    stopBoot: (id, udid) => boot.stopBoot(id, udid),
    waitMore: (udid) => boot.waitMore(udid),
    select: (id, udid) => boot.select(id, udid),
    shutdown: (id, udid) => boot.shutdown(id, udid)
  }
}

/** Demandes de l'onglet Simulateur : capture seulement d'un appareil démarré, flux relayé. */
export function simulatorController(
  manager: Pick<
    SimulatorManager,
    | 'state'
    | 'device'
    | 'screenshot'
    | 'tap'
    | 'swipe'
    | 'button'
    | 'touch'
    | 'rotate'
    | 'setPosture'
    | 'startStream'
    | 'stopStream'
    | 'driverChanged'
  >,
  send: SendEvent
): SimulatorController {
  return {
    state: (id) => manager.state(id),
    driverChanged: () => void manager.driverChanged(),
    screenshot: async (id) => {
      const device = await manager.device(id).catch(() => null)
      if (device?.state !== 'Booted') return null
      return manager.screenshot(id)
    },
    tap: (id, point) => manager.tap(id, point),
    swipe: (id, from, to, duration) => manager.swipe(id, from, to, duration),
    button: (id, button) => manager.button(id, button),
    touch: (id, phase, point) => manager.touch(id, phase, point),
    rotate: async (id, direction) => void (await manager.rotate(id, direction)),
    posture: async (id, posture) => {
      const { lit, changed } = await manager.setPosture(id, posture)
      return { lit, changed }
    },
    startStream: (id) =>
      manager.startStream(
        id,
        (jpeg) => send('simulator:frame', { conversationId: id, data: jpeg }),
        (reason) => send('simulator:streamEnded', { conversationId: id, reason })
      ),
    stopStream: () => manager.stopStream()
  }
}
