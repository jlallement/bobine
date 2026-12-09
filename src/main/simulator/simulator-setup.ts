/**
 * Le simulateur iOS dans l'app (fiche 089, sorti de `index.ts`) : son gestionnaire, ses outils pour
 * l'agent, et ce que l'interface lui demande par IPC.
 */
import type { CommandMemory } from '../approvals'
import type { ImageCodec } from '../filmstrip/sheet'
import type { SendEvent, SimulatorController } from '../ipc'
import type { AppToolModule } from '../mcp/tools'
import { runCommand } from './run'
import { SimulatorManager, type ResizeJpeg } from './simulator-manager'
import { simulatorToolsModule } from './simulator-tools'
import { XcodeBuilds } from './xcode'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { DeviceBootController } from '../device-ipc'
import { SimulatorBoot } from './simulator-boot'
import { bootTimeoutFromEnv } from '../device-boot-queue'
import { SimulatorEngine, type EngineSource } from './engine'
import { helperLocator, nativeEngineSource } from './native/native-entry'
import { helperKeymap, KeyboardLayouts } from './keyboard-layout'
import { MAX_RECORDING_SECONDS, RecordingRefused } from './recording'
import { recordingsDir } from './recording-file'
import { messageOf } from '@shared/errors'

export interface SimulatorSetupOptions {
  xcrun: string
  /** Dossier des compilations Xcode gardées d'un lancement à l'autre. */
  cacheDir: string
  resize: ResizeJpeg
  /** Commandes « toujours autorisées » (fiche 072). */
  always: CommandMemory
  imageCodec: ImageCodec
  send: SendEvent
  /**
   * Le moteur (fiches 337, 344) : dossiers où chercher son aide (app packagée, puis
   * `vendor/sim-helper`) et son dossier temporaire. Absent (hors macOS) : pas de moteur, le
   * simulateur le dit.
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
  const manager = new SimulatorManager({
    run: runCommand,
    engine: new SimulatorEngine(simulatorEngineSource(options)),
    xcrun: options.xcrun,
    keyboard: keyboardLayouts(options),
    resize: options.resize,
    emitState: (state) => options.send('simulator:state', state),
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
      // Simulateur iOS : macOS seulement (fiche 145) ; ailleurs, les canaux sont refusés.
      ...(process.platform === 'darwin' ? { boot: simulatorBootController(boot) } : {})
    }
  }
}

/**
 * Disposition du clavier du simulateur (fiche 338) : tables par l'aide native quand elle est là ;
 * sans elle, seule la disposition américaine se tape touche par touche.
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
    // La fin (fichier ou échec) arrive dans l'état (`lastRecording`), gardée par le main, et le
    // bandeau de fin la dit. Un « Stop » cliqué pile quand la limite arrête l'enregistrement, ou un
    // enregistrement perdu pendant l'arrêt, ne redit donc rien : cette fin est déjà dans l'état
    // (fiche 346 ; sinon l'erreur s'affichait deux fois). Un arrêt sans aucune fin connue est dit à
    // l'onglet, jamais tu.
    stop: async (id) => {
      try {
        await manager.stopRecording(id, 'user')
      } catch (error) {
        if (!manager.recordings?.lastEnded(id)) throw error
      }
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

/**
 * Le moteur du simulateur (fiche 344, ADR-0093) : le moteur natif, seul. Sans ses dossiers (hors
 * macOS), un moteur qui se dit introuvable.
 */
export function simulatorEngineSource(
  options: Pick<SimulatorSetupOptions, 'native'>
): EngineSource {
  const { helperDirs = [], tempDir = '', packaged, recordingsDir: videos } = options.native ?? {}
  return nativeEngineSource({
    helperDirs,
    tempDir,
    ...(videos ? { recordingsDir: videos } : {}),
    ...(packaged === undefined ? {} : { packaged }),
    run: runCommand
  })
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
    | 'forPanel'
    | 'rotate'
    | 'setPosture'
    | 'startStream'
    | 'stopStream'
  >,
  send: SendEvent
): SimulatorController {
  return {
    state: (id) => manager.state(id),
    screenshot: async (id) => {
      const device = await manager.device(id).catch(() => null)
      if (device?.state !== 'Booted') return null
      return manager.screenshot(id)
    },
    // Gestes du panneau : un moteur qui n'a pas démarré est dit traduit (fiche 344).
    tap: (id, point) => manager.forPanel(id, () => manager.tap(id, point)),
    swipe: (id, from, to, duration) =>
      manager.forPanel(id, () => manager.swipe(id, from, to, duration)),
    button: (id, button) => manager.forPanel(id, () => manager.button(id, button)),
    touch: (id, phase, point) => manager.forPanel(id, () => manager.touch(id, phase, point)),
    rotate: async (id, direction) =>
      void (await manager.forPanel(id, () => manager.rotate(id, direction))),
    posture: async (id, posture) => {
      const { lit, changed } = await manager.forPanel(id, () => manager.setPosture(id, posture))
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
