/**
 * Démarrer un simulateur iOS depuis le panneau (fiche 324) : ce qu'on peut démarrer (catalogue),
 * démarrage partagé avec `ios_boot` par la file, arrêt, appareil choisi. Rien ne lance `xcrun` tant
 * qu'Xcode n'est pas choisi (C16).
 */
import { existsSync } from 'node:fs'
import type { BootableDevice, BootOrigin, DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import type { SimDevice } from '@shared/simulator'
import {
  BootFailure,
  boundedOutput,
  closedBeforeReady,
  DeviceBootQueue,
  lastUsefulLine,
  type BootResult
} from '../device-boot-queue'
import type { Run } from './run'
import { SimctlError } from './simctl'
import { SeenElsewhere } from '../device-seen-elsewhere'
import { AgentNotes } from '../device-agent-notes'
import type { SimulatorManager } from './simulator-manager'
import { selectXcodeCommand, xcodePresence, xcodeState, type XcodeSearch } from './xcode-presence'

/**
 * Une attente de `bootstatus` (une sonde de 5 s au plus) ; entre deux, l'état est relu : un
 * simulateur éteint ailleurs fait échouer le démarrage au lieu d'être sondé pour toujours (b2).
 */
const BOOTSTATUS_ROUND_MS = 5_000
/** L'état « Xcode choisi » est gardé ce temps (l'onglet relit son état toutes les 3 s). */
const TOOLS_CACHE_MS = 2000

export interface SimulatorBootOptions {
  manager: SimulatorManager
  run: Run
  xcrun: string
  home: string
  env?: NodeJS.ProcessEnv
  exists?: (path: string) => boolean
  timeoutMs?: number
  /** Système (essais) ; le simulateur iOS n'existe que sous macOS. */
  platform?: NodeJS.Platform
  /** Durée d'une attente de `bootstatus` entre deux relectures de l'état (essais : courte). */
  roundMs?: number
  /** Horloge des démarrages vus ailleurs (essais). */
  now?: () => number
}

export class SimulatorBoot {
  readonly queue: DeviceBootQueue
  private readonly options: SimulatorBootOptions
  /** Dernier appareil démarré depuis le panneau, pendant ce lancement (C4). */
  private lastStarted: string | undefined
  private toolsCache: { at: number; ready: Promise<boolean> } | undefined
  /** Démarrages vus ailleurs (C10). */
  private readonly elsewhere: SeenElsewhere
  /** Lignes pour l'agent (C28), lues par les outils `ios_*`. */
  readonly notes = new AgentNotes()

  constructor(options: SimulatorBootOptions) {
    this.options = options
    this.queue = new DeviceBootQueue({
      changed: (ids) => ids.forEach((id) => options.manager.changed(id)),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
    })
    this.elsewhere = new SeenElsewhere({
      ...(options.now ? { now: options.now } : {}),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
    })
    options.manager.attachBoots({
      view: (id) => this.view(id),
      toolsReady: () => this.toolsReady(),
      elsewhere: (id, devices) => this.seenElsewhere(id, devices)
    })
  }

  /** Xcode choisi : `xcrun` peut être appelé (gardé 2 s). */
  toolsReady(): Promise<boolean> {
    // Hors macOS, ni Xcode ni `xcode-select` : rien à lancer (revue 324-1).
    if ((this.options.platform ?? process.platform) !== 'darwin') return Promise.resolve(false)
    const cached = this.toolsCache
    if (cached && Date.now() - cached.at < TOOLS_CACHE_MS) return cached.ready
    const ready = this.presence(false).then((p) => xcodeState(p, this.exists) === 'ok')
    this.toolsCache = { at: Date.now(), ready }
    return ready
  }

  /** Ce que le sélecteur propose, et l'état des outils (C3, C4, C16-C19). */
  async catalog(conversationId: string): Promise<DeviceCatalog> {
    const presence = await this.presence()
    const state = xcodeState(presence, this.exists)
    const app = presence.apps[0]
    if (state !== 'ok') {
      return {
        tools: state,
        devices: [],
        canOpenIde: !!app,
        ...(app ? { selectCommand: selectXcodeCommand(app) } : {})
      }
    }
    let devices: SimDevice[]
    let runtimes: { platform: string; name: string; available: boolean }[]
    try {
      ;[devices, runtimes] = await Promise.all([
        this.options.manager.simctl.devicesInXcodeOrder(),
        this.options.manager.simctl.runtimes()
      ])
    } catch (error) {
      // Toute la sortie de `simctl` : sa dernière ligne utile dit souvent la vraie raison (C19).
      const text =
        error instanceof SimctlError && error.stderr.trim()
          ? error.stderr.trim()
          : error instanceof Error
            ? error.message
            : String(error)
      return {
        tools: 'error',
        devices: [],
        canOpenIde: true,
        said: lastUsefulLine(text),
        detail: text
      }
    }
    const ios = sortDevices(devices.filter((d) => d.runtime.startsWith('iOS ')))
    if (!ios.length) {
      const platform = runtimes.some((r) => r.platform === 'iOS' && r.available)
      return { tools: platform ? 'no-simulator' : 'no-ios-platform', devices: [], canOpenIde: true }
    }
    const list = ios.map(bootable)
    const chosen = this.options.manager.selectedOf(conversationId)
    const preferred = [chosen, this.lastStarted].find((id) => id && list.some((d) => d.id === id))
    const firstPhone = list.find((d) => d.kind === 'phone') ?? list[0]
    return {
      tools: 'ok',
      devices: list,
      canOpenIde: true,
      ...(preferred || firstPhone ? { preferred: preferred ?? firstPhone?.id } : {})
    }
  }

  /**
   * Démarre `udid` pour la conversation (ou rejoint son démarrage) ; il devient l'appareil de la
   * conversation dès la demande (C6, comme `ios_boot`). Rend l'appareil et la fin du démarrage, ou
   * `undefined` s'il est inconnu (ou Xcode pas choisi, pour le panneau).
   */
  async start(
    conversationId: string,
    udid: string,
    origin: BootOrigin
  ): Promise<{ device: SimDevice; done: Promise<BootResult> } | undefined> {
    const { manager } = this.options
    // Le panneau ne lance jamais `xcrun` sans Xcode choisi (C16) ; l'agent garde son comportement.
    if (origin === 'panel' && !(await this.toolsReady())) return undefined
    const device = (await manager.simctl.devices()).find((d) => d.udid === udid)
    if (!device) return undefined
    const previous = manager.selectedOf(conversationId)
    manager.select(conversationId, udid)
    if (origin === 'panel' && previous) this.switched(conversationId, previous, device)
    if (origin === 'panel') {
      this.lastStarted = udid
      this.queue.clearFailedOf(conversationId, udid)
    }
    const done = this.queue.start(
      udid,
      device.name,
      { conversationId, origin },
      (signal) => this.boot(udid, device.name, signal),
      { possible: () => true, stop: () => manager.simctl.shutdown(udid) }
    )
    return { device, done }
  }

  /**
   * « Arrêter » pendant le démarrage (C11, C12) : seulement un démarrage de la file. Un démarrage vu
   * ailleurs n'est jamais éteint par Bobine (décision du 2026-12-04).
   */
  stopBoot(conversationId: string, udid: string): Promise<boolean> {
    return this.queue.stop(udid, conversationId)
  }

  /** « Attendre encore » (C12), d'un démarrage de la file ou vu ailleurs. */
  waitMore(udid: string): void {
    if (this.queue.active(udid)) this.queue.waitMore(udid)
    else this.elsewhere.waitMore(udid)
  }

  /**
   * Démarrage vu ailleurs pour cette conversation (C10) : son appareil choisi démarré par une autre
   * conversation (la file le dit, avec son vrai début), ou `Booting` sans que Bobine l'ait lancé
   * (Xcode, terminal) ; sans appareil choisi ni démarré, le premier qui démarre (C22).
   */
  private seenElsewhere(conversationId: string, devices: SimDevice[]): DeviceBoot | undefined {
    const booting = devices.filter((d) => d.state === 'Booting' && !this.queue.active(d.udid))
    this.elsewhere.keep(booting.map((d) => d.udid))
    const chosen = this.options.manager.selectedOf(conversationId)
    if (chosen && this.queue.active(chosen)) return this.queue.view(chosen, conversationId)
    const device = chosen
      ? booting.find((d) => d.udid === chosen)
      : devices.some((d) => d.state === 'Booted')
        ? undefined
        : booting[0]
    return device ? this.elsewhere.view(device.udid, device.name, { timesOut: true }) : undefined
  }

  /** Choisir un appareil déjà démarré (C23, C25). `false` s'il ne tourne pas. */
  async select(conversationId: string, udid: string): Promise<boolean> {
    const { manager } = this.options
    if (!(await this.toolsReady())) return false
    const device = (await manager.simctl.devices()).find((d) => d.udid === udid)
    if (device?.state !== 'Booted') return false
    const previous = manager.selectedOf(conversationId)
    manager.select(conversationId, udid)
    this.switched(conversationId, previous, device)
    manager.changed(conversationId)
    return true
  }

  /** Arrêter un appareil prêt (C25, C27). `false` s'il ne tourne pas. */
  async shutdown(conversationId: string, udid: string): Promise<boolean> {
    const { manager } = this.options
    if (!(await this.toolsReady())) return false
    const device = (await manager.simctl.devices()).find((d) => d.udid === udid)
    if (device?.state !== 'Booted') return false
    await manager.simctl.shutdown(udid)
    this.notes.stopped(conversationId, `The user stopped "${device.name}".`)
    manager.changed(conversationId)
    return true
  }

  /** Ligne pour l'agent (C28) : l'appareil de la conversation a changé par le panneau. */
  private switched(conversationId: string, previous: string | undefined, device: SimDevice): void {
    this.notes.switched(
      conversationId,
      previous,
      device.udid,
      `The user switched this conversation's simulator to "${device.name}".`
    )
  }

  /** Démarrage à montrer à la conversation : le dernier qu'elle a demandé (C10). */
  view(conversationId: string): DeviceBoot | undefined {
    const key = this.queue.keysOf(conversationId)[0]
    return key ? this.queue.view(key, conversationId) : undefined
  }

  /**
   * Démarre si besoin, puis attend `bootstatus` jusqu'à « prêt » ou l'arrêt. L'état est relu au
   * lancement, pas à la demande : une demande arrivée pendant un arrêt attend sa fin, et
   * l'appareil, « Booted » à la demande, est alors éteint (revue 324-1).
   */
  private async boot(udid: string, name: string, signal: AbortSignal): Promise<void> {
    const { simctl } = this.options.manager
    const state = (await simctl.devices()).find((d) => d.udid === udid)?.state
    if (signal.aborted) throw new Error('aborted')
    // Déjà en démarrage (Xcode, terminal) : on le rejoint, `simctl boot` le refuserait (revue
    // 324-inc3, B2) ; s'il passe à `Booting` entre la lecture et l'appel, même réponse tolérée.
    if (state !== 'Booted' && state !== 'Booting') {
      // Ce qui était mémorisé de l'appareil (fiche 336) ne vaut plus, avant comme après.
      this.options.manager.forget(udid)
      const result = await this.options
        .run(this.options.xcrun, ['simctl', 'boot', udid], {
          timeoutMs: 60_000,
          signal
        })
        .finally(() => this.options.manager.forget(udid))
      if (signal.aborted) throw new Error('aborted')
      if (result.code !== 0 && !/current state: Boot(ed|ing)/i.test(result.stderr)) {
        const first = result.stderr.trim().split('\n')[0] ?? ''
        throw new BootFailure(`simctl boot : ${first}`, {
          said: lastUsefulLine(result.stderr),
          detail: boundedOutput(result.stderr.trim())
        })
      }
    }
    const round = this.options.roundMs ?? BOOTSTATUS_ROUND_MS
    while (!signal.aborted) {
      if (await simctl.waitBooted(udid, round, signal)) return
      if (signal.aborted) break
      // Après `simctl boot` (ou déjà « Booted »), « Shutdown » ne vient que d'une extinction ailleurs.
      // Seule une liste lue avec succès compte : une erreur passagère de CoreSimulatorService veut
      // dire « on ne sait pas », et l'attente continue (revue 324-inc2, M2).
      const list = await simctl.devices().catch(() => undefined)
      if (!list) continue
      const now = list.find((d) => d.udid === udid)
      if (!now || now.state === 'Shutdown') {
        throw closedBeforeReady(name, `"${name}" was closed before it finished booting.`)
      }
    }
    throw new Error('aborted')
  }

  private presence(searchApps = true) {
    const search: XcodeSearch = {
      searchApps,
      run: this.options.run,
      home: this.options.home,
      ...(this.options.env ? { env: this.options.env } : {}),
      exists: this.exists
    }
    return xcodePresence(search)
  }

  private readonly exists = (path: string): boolean => (this.options.exists ?? existsSync)(path)
}

/**
 * Runtime le plus récent d'abord ; dans un runtime, l'ordre de `simctl`, celui d'Xcode (C3, décision
 * du 2026-12-04) : aucun tri par nom, aucun nom de modèle connu d'avance. Le tri est stable.
 */
export function sortDevices(devices: SimDevice[]): SimDevice[] {
  const version = (runtime: string) =>
    (runtime.split(' ')[1] ?? '').split('.').map((n) => Number(n) || 0)
  const newer = (a: string, b: string) => {
    const [x, y] = [version(a), version(b)]
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const diff = (y[i] ?? 0) - (x[i] ?? 0)
      if (diff) return diff
    }
    return 0
  }
  return [...devices].sort((a, b) => newer(a.runtime, b.runtime))
}

const isTablet = (d: SimDevice) => /ipad/i.test(d.deviceType ?? d.name)

const bootable = (d: SimDevice): BootableDevice => ({
  id: d.udid,
  name: d.name,
  group: d.runtime,
  running: d.state === 'Booted',
  kind: isTablet(d) ? 'tablet' : 'phone'
})
