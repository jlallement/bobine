/**
 * Démarrer un émulateur Android depuis le panneau (fiche 324) : catalogue (AVD sous leur nom
 * d'Android Studio, téléphones branchés), démarrage partagé avec `android_boot` par la file, journal
 * de l'émulateur, arrêt. L'émulateur reste détaché et hors du registre des processus : il survit à
 * Bobine (C7, C15).
 */
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import type { AndroidDevice } from '@shared/android'
import type { BootableDevice, BootOrigin, DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import {
  asFailure,
  BootFailure,
  boundedOutput,
  closedBeforeReady,
  DeviceBootQueue,
  lastUsefulLine,
  type BootResult
} from '../device-boot-queue'
import type { Run } from '../simulator/run'
import { delay } from '../delay'
import type { AndroidManager } from './android-manager'
import { emulatorFailure } from './emulator-failure'
import { SeenElsewhere } from '../device-seen-elsewhere'
import { AgentNotes } from '../device-agent-notes'

/** Sonde de `adb devices` pendant un démarrage (comme `android_boot`). */
const POLL_MS = 2000
/**
 * Émulateur lancé hors de Bobine, absent d'`adb devices` depuis ce délai **et** pendant ce nombre
 * de sondes de suite : fermé ailleurs, le démarrage échoue (revue 324-1b, b2). Le délai part de la
 * première sonde où il manque, jamais de la dernière où on l'a vu : après une veille du Mac ou un
 * `adb` relancé, une seule liste vide ne suffit pas (revue 324-inc2, M1).
 */
const VANISH_MS = 10_000
const VANISH_POLLS = 3
/** Émulateur arrêté qui ignore SIGTERM : SIGKILL au bout de ce délai. */
const KILL_AFTER_MS = 5000

export interface AndroidBootOptions {
  manager: AndroidManager
  run: Run
  env?: NodeJS.ProcessEnv
  home?: string
  /** Dossier des journaux de l'émulateur, propre au compte (`<données de l'app>/emulator`). */
  logDir: string
  exists?: (path: string) => boolean
  read?: (path: string) => string
  /** Lance l'émulateur (injecté en essai : jamais de vrai processus). */
  launch?: (avd: string, log: string) => ChildProcess
  /** Arrête l'arbre de processus de l'émulateur lancé (groupe sous Unix, `taskkill /T` sous Windows). */
  killTree?: (child: ChildProcess) => Promise<void>
  /** Android Studio trouvé sur la machine (`androidStudioPath`). */
  studio?: string
  timeoutMs?: number
  pollMs?: number
  /** Délai avant de tenir pour fermé un émulateur lancé ailleurs (essais : court). */
  vanishMs?: number
  /** Horloge (essais : pilotée par les sondes). */
  now?: () => number
  /** `offline` hors de la file depuis ce temps : « ne répond pas » (C10 ; essais : court). */
  unresponsiveMs?: number
  /** Envoi d'un signal au groupe (essais : noté, jamais envoyé), délai avant SIGKILL, système. */
  signal?: (pid: number, name: NodeJS.Signals) => void
  killAfterMs?: number
  platform?: NodeJS.Platform
}

export class AndroidBoot {
  readonly queue: DeviceBootQueue
  private readonly options: AndroidBootOptions
  private lastStarted: string | undefined
  /** Émulateurs vus démarrer ailleurs (C10). */
  private readonly elsewhere: SeenElsewhere
  /** Lignes pour l'agent (C28), lues par les outils `android_*`. */
  readonly notes = new AgentNotes()
  /** Séries vues prêtes pendant ce lancement : `offline` ensuite, elles ne « démarrent » pas (M1). */
  private readonly seenReady = new Set<string>()

  constructor(options: AndroidBootOptions) {
    this.options = options
    this.queue = new DeviceBootQueue({
      changed: (ids) => ids.forEach((id) => options.manager.changed(id)),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
    })
    this.elsewhere = new SeenElsewhere({
      ...(options.now ? { now: options.now } : {}),
      ...(options.unresponsiveMs ? { unresponsiveMs: options.unresponsiveMs } : {})
    })
    options.manager.attachBoots(
      (id, devices) => this.view(id) ?? (devices ? this.seenElsewhere(id, devices) : undefined),
      (name) => this.displayName(name)
    )
  }

  /**
   * Émulateur `offline` que la conversation n'a pas demandé (C10) : lancé ailleurs (Android Studio,
   * autre conversation). Son nom n'est lu que prêt : la série. Hors de la file depuis 60 s :
   * « ne répond pas » ; jamais pendant un démarrage de la file, dont la série n'est pas encore
   * connue. Pas d'« Arrêter » : son AVD n'est pas confirmé (C11, C12).
   */
  private seenElsewhere(conversationId: string, devices: AndroidDevice[]): DeviceBoot | undefined {
    for (const d of devices) if (d.state === 'device') this.seenReady.add(d.serial)
    const offline = devices.filter((d) => d.serial.startsWith('emulator-') && d.state === 'offline')
    this.elsewhere.keep(offline.map((d) => d.serial))
    const mine = this.options.manager.deviceIn(conversationId, devices)
    if (mine?.state === 'device') return undefined
    const device = offline.find((d) => d.serial === mine?.serial) ?? offline[0]
    if (!device) return undefined
    const view = this.elsewhere.view(device.serial, device.name, {
      timesOut: false,
      unresponsive: !this.queue.anyActive()
    })
    // Déjà vu prêt : il ne démarre pas, il ne répond plus. Rien d'annoncé avant 60 s (un `offline`
    // passager : veille, `adb` relancé), puis « ne répond pas » (revue 324-inc3, M1).
    if (this.seenReady.has(device.serial) && !view?.unresponsive) return undefined
    return view
  }

  /** Ce que le sélecteur propose, et l'état des outils (C3, C4, C20). */
  async catalog(conversationId: string): Promise<DeviceCatalog> {
    const { manager } = this.options
    const canOpenIde = !!this.options.studio
    if (!this.exists(manager.adb.emulator)) return { tools: 'no-emulator', devices: [], canOpenIde }
    const [avds, running] = await Promise.all([
      manager.adb.avds().catch(() => [] as string[]),
      manager.adb.devices().catch(() => [] as AndroidDevice[])
    ])
    const unauthorized = running.filter((d) => d.state === 'unauthorized').map((d) => d.name)
    const extra = unauthorized.length ? { unauthorized } : {}
    if (!avds.length && !running.some((d) => d.state === 'device')) {
      return { tools: 'no-avd', devices: [], canOpenIde, ...extra }
    }
    const names = avdDisplayNames(avds, this.avdHome(), this.read)
    const list: BootableDevice[] = [
      ...avds
        .map((avd) => {
          const live = running.find((d) => d.name === avd && d.state === 'device')
          return {
            id: avd,
            name: names.get(avd) ?? avd,
            group: '',
            running: !!live,
            kind: 'phone' as const,
            // En marche : sa série, pour le choisir ou l'arrêter depuis le menu du nom (C25).
            ...(live ? { serial: live.serial } : {})
          }
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
      // Téléphones branchés (et émulateurs d'un AVD inconnu) : seulement dans « Démarrés ».
      ...running
        .filter((d) => d.state === 'device' && !avds.includes(d.name))
        .map((d) => ({
          id: d.serial,
          name: d.name,
          group: '',
          running: true,
          kind: 'phone' as const,
          serial: d.serial,
          // Une série hors `emulator-*` est un téléphone branché : ni démarré ni arrêté par Bobine.
          ...(d.serial.startsWith('emulator-') ? {} : { plugged: true })
        }))
    ]
    const preferred = [manager.wantedOf(conversationId), this.lastStarted, avds[0]].find(
      (id) => id && list.some((d) => d.id === id)
    )
    return { tools: 'ok', devices: list, canOpenIde, ...(preferred ? { preferred } : {}), ...extra }
  }

  /**
   * Démarre l'AVD pour la conversation (ou rejoint son démarrage). L'AVD est retenu à la demande ; la
   * série devient celle de la conversation quand l'émulateur est prêt (C6, comme `android_boot`).
   */
  async start(
    conversationId: string,
    avd: string,
    origin: BootOrigin,
    /** AVD déjà lus par l'appelant (`android_boot`) : pas de seconde lecture qui pourrait échouer. */
    known?: string[]
  ): Promise<{ done: Promise<BootResult> } | undefined> {
    const { manager } = this.options
    const avds = known ?? (await manager.adb.avds().catch(() => [] as string[]))
    if (!avds.includes(avd)) return undefined
    const names = avdDisplayNames([avd], this.avdHome(), this.read)
    // Ligne pour l'agent posée au succès seulement : la série ne change qu'à ce moment (B2).
    const before = origin === 'panel' ? manager.selectedOf(conversationId) : undefined
    if (origin === 'panel') {
      manager.want(conversationId, avd)
      this.lastStarted = avd
      this.queue.clearFailedOf(conversationId, avd)
    }
    let child: ChildProcess | undefined
    // Dans un objet : une promesse rendue par une fonction `async` serait attendue jusqu'au bout.
    const done = this.queue.start(
      avd,
      names.get(avd) ?? avd,
      { conversationId, origin },
      async (signal) => {
        const ready = await this.boot(avd, names.get(avd) ?? avd, avds, signal, (l) => (child = l))
        for (const id of this.requestersOf(avd, conversationId)) manager.select(id, ready)
        if (before) this.switched(conversationId, before, ready, avd)
      },
      {
        // Arrêt réalisable seulement pour un émulateur lancé par ce Bobine (C11) : le nom de l'AVD
        // d'un émulateur pas encore prêt n'est pas confirmé, `emu kill` pourrait viser le mauvais.
        possible: () => !!child,
        stop: async () => {
          if (child) await this.killTree(child)
        }
      }
    )
    return { done }
  }

  stopBoot(conversationId: string, avd: string): Promise<boolean> {
    return this.queue.stop(avd, conversationId)
  }

  waitMore(avd: string): void {
    this.queue.waitMore(avd)
  }

  /** Choisir un appareil prêt (C23, C25). */
  async select(conversationId: string, serial: string): Promise<boolean> {
    const { manager } = this.options
    const device = (await manager.adb.devices()).find((d) => d.serial === serial)
    if (device?.state !== 'device') return false
    const previous = manager.selectedOf(conversationId)
    manager.select(conversationId, serial)
    if (device.serial.startsWith('emulator-')) manager.want(conversationId, device.name)
    this.switched(conversationId, previous, serial, device.name)
    manager.changed(conversationId)
    return true
  }

  /**
   * Arrêter un émulateur prêt (C25, C27) : seulement une série `emulator-*` dont l'AVD est confirmé
   * (`emu avd name` ne répond que pour un émulateur prêt) ; jamais un téléphone.
   */
  async shutdown(conversationId: string, serial: string): Promise<boolean> {
    const { manager } = this.options
    const device = (await manager.adb.devices()).find((d) => d.serial === serial)
    if (!device || device.state !== 'device' || !serial.startsWith('emulator-')) return false
    const result = await this.options.run(manager.adb.adb, ['-s', serial, 'emu', 'kill'], {
      timeoutMs: 15_000
    })
    if (result.code === 0)
      this.notes.stopped(conversationId, `The user stopped ${this.label(device.name)}.`)
    manager.changed(conversationId)
    return result.code === 0
  }

  /** Ligne pour l'agent (C28) : l'appareil de la conversation a changé par le panneau. */
  private switched(
    conversationId: string,
    previous: string | undefined,
    serial: string,
    name: string
  ): void {
    this.notes.switched(
      conversationId,
      previous,
      serial,
      `The user switched this conversation's Android device to ${this.label(name)}.`
    )
  }

  /**
   * Nom d'un appareil pour l'agent (I12) : celui d'Android Studio, que l'utilisateur voit, suivi de
   * l'AVD que l'agent passe à `android_boot` quand ils diffèrent.
   */
  private label(name: string): string {
    const shown = this.displayName(name)
    return shown === name ? `"${name}"` : `"${shown}" (AVD ${name})`
  }

  /** Nom d'Android Studio d'un AVD, sinon le nom tel quel (téléphone branché : son modèle). */
  displayName(name: string): string {
    return avdDisplayNames([name], this.avdHome(), this.read).get(name) ?? name
  }

  /** Démarrage à montrer à la conversation : le dernier qu'elle a demandé (C10). */
  view(conversationId: string): DeviceBoot | undefined {
    const key = this.queue.keysOf(conversationId)[0]
    return key ? this.queue.view(key, conversationId) : undefined
  }

  /** Lance l'émulateur s'il ne tourne pas, puis attend qu'il soit prêt ; rend sa série. */
  private async boot(
    avd: string,
    name: string,
    /** AVD connus : une série reprise par l'un d'eux n'est plus la nôtre. */
    avds: string[],
    signal: AbortSignal,
    launched: (child: ChildProcess) => void
  ): Promise<string> {
    const { manager } = this.options
    const already = (await manager.adb.devices()).find((d) => d.name === avd)
    let exited: Promise<never> | undefined
    if (!already) {
      const log = this.logFile(avd)
      const child = (this.options.launch ?? ((a, l) => manager.adb.startEmulator(a, { log: l })))(
        avd,
        log
      )
      launched(child)
      // Sorti avant d'être prêt : échec, avec la fin de son journal (après « prêt » : rien, C15).
      exited = new Promise<never>((_, reject) => {
        child.once('exit', () => reject(this.failureFrom(log)))
        // `spawn` impossible (ENOENT, EACCES) : `error`, jamais `exit` (revue 324-1).
        child.once('error', (error: Error) => reject(asFailure(error)))
      })
      exited.catch(() => {})
    }
    // Lancé ailleurs : sa série est suivie ; disparue d'`adb devices` trop longtemps, ou reprise par
    // un autre AVD, il a été fermé (son nom n'est lu que pour un émulateur prêt). Lancé ici : sa
    // sortie le dit (`exited`).
    const vanish = new Vanish(this.options.now ?? Date.now, this.options.vanishMs ?? VANISH_MS)
    while (!signal.aborted) {
      const devices = await manager.adb.devices()
      const device = devices.find((d) => d.name === avd)
      if (device?.state === 'device' && (await manager.adb.booted(device.serial))) {
        return device.serial
      }
      if (already && !exited) {
        const ours = (d: AndroidDevice) =>
          d.serial === already.serial &&
          !(d.state === 'device' && d.name !== avd && avds.includes(d.name))
        if (vanish.gone(!!device || devices.some(ours))) {
          throw closedBeforeReady(name, 'it was closed before it finished booting.')
        }
      }
      await Promise.race([
        delay(this.options.pollMs ?? POLL_MS, { unref: true }),
        ...(exited ? [exited] : [])
      ])
    }
    throw new Error('aborted')
  }

  private failureFrom(log: string): BootFailure {
    const text = boundedOutput(this.readSafe(log).trim())
    const reason = emulatorFailure(text)
    const said = lastUsefulLine(text)
    return new BootFailure(said || 'emulator exited', {
      ...(reason ? { reason } : {}),
      ...(said ? { said } : {}),
      ...(text ? { detail: text } : {})
    })
  }

  private requestersOf(avd: string, fallback: string): string[] {
    const view = this.queue.requestersOf(avd)
    return view.length ? view : [fallback]
  }

  private logFile(avd: string): string {
    const dir = this.options.logDir
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    return join(dir, `${avd.replace(/[^\w.-]/g, '_')}.log`)
  }

  private avdHome(): string {
    const env = this.options.env ?? process.env
    const home = this.options.home ?? homedir()
    if (env['ANDROID_AVD_HOME']) return env['ANDROID_AVD_HOME']
    if (env['ANDROID_USER_HOME']) return join(env['ANDROID_USER_HOME'], 'avd')
    return join(home, '.android', 'avd')
  }

  private async killTree(child: ChildProcess): Promise<void> {
    if (this.options.killTree) return this.options.killTree(child)
    const pid = child.pid
    if (!pid) return
    if ((this.options.platform ?? process.platform) === 'win32') {
      await this.options.run('taskkill', ['/PID', String(pid), '/T', '/F'], { timeoutMs: 15_000 })
      return
    }
    // `detached` : l'émulateur a son propre groupe ; tout le groupe s'arrête (qemu compris). S'il
    // ignore SIGTERM, SIGKILL après 5 s ; jamais un groupe dont le chef est déjà sorti (PGID réutilisé).
    const alive = () => child.exitCode === null && child.signalCode === null
    const send = this.options.signal ?? ((group, name) => process.kill(group, name))
    const signal = (name: NodeJS.Signals) => {
      try {
        if (alive()) send(-pid, name)
      } catch {
        // Déjà sorti.
      }
    }
    signal('SIGTERM')
    const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
    await Promise.race([exited, delay(this.options.killAfterMs ?? KILL_AFTER_MS, { unref: true })])
    signal('SIGKILL')
  }

  private readonly exists = (path: string) => (this.options.exists ?? existsSync)(path)
  private readonly read = (path: string) => (this.options.read ?? readText)(path)
  private readSafe(path: string): string {
    try {
      return this.read(path)
    } catch {
      return ''
    }
  }
}

/** Absence comptée depuis la première sonde qui ne voit plus l'appareil (revue 324-inc2, M1). */
class Vanish {
  private since: number | undefined
  private missed = 0
  private readonly now: () => number
  private readonly delayMs: number
  constructor(now: () => number, delayMs: number) {
    this.now = now
    this.delayMs = delayMs
  }

  /** `true` quand l'appareil manque depuis le délai et pendant `VANISH_POLLS` sondes de suite. */
  gone(seen: boolean): boolean {
    if (seen) {
      this.since = undefined
      this.missed = 0
      return false
    }
    this.since ??= this.now()
    this.missed++
    return this.missed >= VANISH_POLLS && this.now() - this.since >= this.delayMs
  }
}

/**
 * Nom d'Android Studio de chaque AVD : `<AVD>.ini` donne `path=`, son `config.ini` donne
 * `avd.ini.displayname=` (C3). Sans eux, le nom de l'AVD.
 */
export function avdDisplayNames(
  avds: string[],
  avdHome: string,
  read: (path: string) => string
): Map<string, string> {
  const names = new Map<string, string>()
  for (const avd of avds) {
    try {
      const ini = read(join(avdHome, `${avd}.ini`))
      const path = /^path=(.+)$/m.exec(ini)?.[1]?.trim() ?? join(avdHome, `${avd}.avd`)
      const config = read(join(path, 'config.ini'))
      const name = /^avd\.ini\.displayname\s*=\s*(.+)$/m.exec(config)?.[1]?.trim()
      if (name) names.set(avd, name)
    } catch {
      // AVD sans fichier lisible : son nom suffit.
    }
  }
  return names
}

/** Android Studio de la machine, pour « Ouvrir Android Studio » ; `BOBINE_ANDROID_STUDIO` en essai. */
export function androidStudioPath(
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
  home = homedir(),
  platform: NodeJS.Platform = process.platform
): string | undefined {
  const forced = env['BOBINE_ANDROID_STUDIO']
  if (forced !== undefined) return forced || undefined
  // Les séparateurs du système demandé, pas de celui qui exécute (comme `findAndroidSdk`).
  const { join } = platform === 'win32' ? win32 : posix
  const candidates =
    platform === 'darwin'
      ? ['/Applications/Android Studio.app', join(home, 'Applications', 'Android Studio.app')]
      : platform === 'win32'
        ? [
            join(
              env['ProgramFiles'] ?? 'C:\\Program Files',
              'Android',
              'Android Studio',
              'bin',
              'studio64.exe'
            ),
            join(
              env['LOCALAPPDATA'] ?? join(home, 'AppData', 'Local'),
              'Programs',
              'Android Studio',
              'bin',
              'studio64.exe'
            )
          ]
        : [
            '/opt/android-studio/bin/studio.sh',
            join(home, 'android-studio', 'bin', 'studio.sh'),
            '/snap/android-studio/current/bin/studio.sh'
          ]
  return candidates.find((path) => exists(path))
}

const readText = (path: string) => readFileSync(path, 'utf8')
