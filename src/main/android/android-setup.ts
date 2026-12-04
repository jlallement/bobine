/**
 * L'émulateur Android dans l'app (fiche 089, sorti de `index.ts`) : son gestionnaire et ses outils
 * pour l'agent quand le SDK est sur la machine, et ce que l'interface lui demande par IPC (avec ou
 * sans SDK).
 */
import { join } from 'node:path'
import { app } from 'electron'
import { t } from 'i18next'
import type { CommandMemory } from '../approvals'
import type { ImageCodec } from '../filmstrip/sheet'
import type { AndroidController, SendEvent } from '../ipc'
import type { AppToolModule } from '../mcp/tools'
import type { EncodeBgra, ResizeJpeg } from '../simulator/simulator-manager'
import { runCommand } from '../simulator/run'
import { AndroidManager } from './android-manager'
import { androidToolsModule } from './android-tools'
import { GradleBuilds } from './gradle'
import type { AndroidSdk } from './sdk'
import type { DeviceBootController } from '../device-ipc'
import { AndroidBoot, androidStudioPath } from './android-boot'
import { bootTimeoutFromEnv } from '../device-boot-queue'

export interface AndroidSetupOptions {
  /** SDK de la machine ; absent : pas d'émulateur, l'onglet le dit. */
  sdk: AndroidSdk | undefined
  resize: ResizeJpeg
  encodeBgra: EncodeBgra
  /** Commandes « toujours autorisées » (fiche 072). */
  always: CommandMemory
  imageCodec: ImageCodec
  send: SendEvent
}

export interface AndroidSetup {
  manager?: AndroidManager
  boot?: AndroidBoot
  tools?: AppToolModule
  controller: AndroidController
}

export function setupAndroid(options: AndroidSetupOptions): AndroidSetup {
  const { sdk } = options
  if (!sdk) {
    return {
      controller: { ...androidController(undefined, options.send), boot: androidBootController() }
    }
  }
  const manager = new AndroidManager({
    run: runCommand,
    adb: sdk.adb,
    emulator: sdk.emulator,
    resize: options.resize,
    encodeBgra: options.encodeBgra,
    emitState: (state) => options.send('android:state', state)
  })
  const studio = androidStudioPath()
  // Journal de l'émulateur sous les données de l'app (propres au compte ; jamais `/tmp`, partagé
  // sous Linux, revue 324-1).
  const logDir = join(app.getPath('userData'), 'emulator')
  const timeoutMs = bootTimeoutFromEnv()
  const unresponsiveMs = bootTimeoutFromEnv(process.env, 'BOBINE_UNRESPONSIVE_MS')
  const boot = new AndroidBoot({
    manager,
    run: runCommand,
    logDir,
    ...(studio ? { studio } : {}),
    ...(timeoutMs ? { timeoutMs } : {}),
    ...(unresponsiveMs ? { unresponsiveMs } : {})
  })
  return {
    manager,
    boot,
    tools: androidToolsModule({
      boot,
      manager,
      builds: new GradleBuilds(sdk),
      sdk,
      run: runCommand,
      always: options.always,
      imageCodec: options.imageCodec
    }),
    controller: { ...androidController(manager, options.send), boot: androidBootController(boot) }
  }
}

/**
 * Démarrage depuis le panneau (fiche 324). Sans SDK : le catalogue le dit (`no-sdk`, avec Android
 * Studio s'il est là), le reste est refusé.
 */
export function androidBootController(boot?: AndroidBoot): DeviceBootController {
  if (!boot) {
    const canOpenIde = !!androidStudioPath()
    return {
      catalog: async () => ({ tools: 'no-sdk', devices: [], canOpenIde }),
      boot: async () => false,
      stopBoot: async () => false,
      waitMore: () => {},
      select: async () => false,
      shutdown: async () => false
    }
  }
  return {
    catalog: (id) => boot.catalog(id),
    boot: async (id, avd) => !!(await boot.start(id, avd, 'panel')),
    stopBoot: (id, avd) => boot.stopBoot(id, avd),
    waitMore: (avd) => boot.waitMore(avd),
    select: (id, serial) => boot.select(id, serial),
    shutdown: (id, serial) => boot.shutdown(id, serial)
  }
}

/** Demandes de l'onglet Android ; sans SDK, un état vide et des actions refusées. */
export function androidController(
  manager:
    | Pick<
        AndroidManager,
        'state' | 'device' | 'screenshot' | 'tap' | 'swipe' | 'key' | 'startStream' | 'stopStream'
      >
    | undefined,
  send: SendEvent
): AndroidController {
  const required = () => {
    if (!manager) throw new Error(t('android.sdkMissing'))
    return manager
  }
  return {
    state: async (id) =>
      manager ? manager.state(id) : { conversationId: id, device: null, screen: null, sdk: false },
    screenshot: async (id) => {
      const device = await manager?.device(id).catch(() => null)
      return manager && device?.state === 'device' ? manager.screenshot(id) : null
    },
    tap: async (id, point, holdMs) => {
      await required().tap(id, point, holdMs)
    },
    swipe: async (id, from, to, ms) => {
      await required().swipe(id, from, to, ms)
    },
    key: async (id, key) => {
      await required().key(id, key)
    },
    startStream: async (id) =>
      manager
        ? manager.startStream(
            id,
            (frame) =>
              send('android:frame', {
                conversationId: id,
                data: frame.data,
                key: frame.key,
                ...(frame.codec ? { codec: frame.codec } : {})
              }),
            (reason) => send('android:streamEnded', { conversationId: id, reason })
          )
        : false,
    stopStream: () => manager?.stopStream()
  }
}
