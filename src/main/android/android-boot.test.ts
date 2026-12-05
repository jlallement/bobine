import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import type { Run } from '../simulator/run'
import { AndroidManager } from './android-manager'
import { androidStudioPath, avdDisplayNames, AndroidBoot } from './android-boot'

/**
 * Relevé le 2026-12-02 sur la machine de développement (fiche 324) : `<AVD>.ini` pointe vers le
 * dossier de l'AVD, dont le `config.ini` porte le nom affiché par Android Studio.
 */
const FILES: Record<string, string> = {
  '/avd/Medium_Phone_API_37.0.ini':
    'avd.ini.encoding=UTF-8\npath=/avd/Medium_Phone.avd\npath.rel=avd/Medium_Phone.avd\ntarget=android-37.0\n',
  '/avd/Medium_Phone.avd/config.ini':
    'AvdId=Medium_Phone_API_37.0\navd.ini.displayname=Medium Phone API 37.0\ntag.displaynames=Google Play\n'
}
/** Le faux disque compare en `/` : sous Windows, l'app joint ses chemins avec `\\` (CI, 2026-12-04). */
const slash = (path: string) => path.replace(/\\/g, '/')
const read = (path: string) => {
  const text = FILES[slash(path)]
  if (text === undefined) throw new Error(`ENOENT ${path}`)
  return text
}

/** Faux `adb` / `emulator` : `running` dit ce qu'`adb devices` voit, `bootCompleted` si c'est fini. */
function setup(options: { avds?: string[]; emulatorPresent?: boolean } = {}) {
  const machine = {
    running: [] as { serial: string; state: string; avd?: string }[],
    bootCompleted: false,
    calls: [] as string[],
    /** Horloge des essais : avance de `tick` à chaque `adb devices` (sondes, pas minuteurs). */
    clock: 0,
    tick: 0,
    /** Nombre de prochains `adb devices` qui rendent une liste vide (adb relancé, veille). */
    hidden: 0,
    /** Temps qui passe pendant le prochain `adb devices` (Mac en veille pendant la sonde). */
    stall: 0
  }
  const ok = (out = '') => ({ code: 0, stdout: Buffer.from(out), stderr: '' })
  const run: Run = async (file, args) => {
    machine.calls.push([file.split('/').pop(), ...args].join(' '))
    if (file.endsWith('emulator')) return ok((options.avds ?? ['Medium_Phone_API_37.0']).join('\n'))
    const command = args.slice(2).join(' ')
    if (args[0] === 'devices') {
      machine.clock += machine.tick + machine.stall
      machine.stall = 0
      if (machine.hidden > 0) {
        machine.hidden--
        return ok('List of devices attached\n')
      }
      // Un téléphone non autorisé ne donne pas son modèle (`adb devices -l`).
      const lines = machine.running.map(
        (d) => `${d.serial}\t${d.state}${d.state === 'device' ? ' model:sdk' : ''}`
      )
      return ok(`List of devices attached\n${lines.join('\n')}\n`)
    }
    if (command === 'emu avd name') {
      const device = machine.running.find((d) => d.serial === args[1])
      return ok(`${device?.avd ?? ''}\nOK\n`)
    }
    if (command === 'shell getprop sys.boot_completed')
      return ok(machine.bootCompleted ? '1\n' : '\n')
    return ok()
  }
  const changed = vi.fn()
  const manager = new AndroidManager({
    run,
    adb: '/sdk/platform-tools/adb',
    emulator: '/sdk/emulator/emulator',
    resize: (_png, width, height) => ({ data: '', width, height, sourceWidth: 1, sourceHeight: 1 }),
    emitState: changed
  })
  const children: (ChildProcess & EventEmitter)[] = []
  const logs: Record<string, string> = {}
  const killTree = vi.fn(async () => {})
  const boot = new AndroidBoot({
    manager,
    run,
    env: { ANDROID_AVD_HOME: '/avd' },
    logDir: '/tmp/logs-essai',
    exists: (path) => path !== '/sdk/emulator/emulator' || options.emulatorPresent !== false,
    read: (path) => logs[slash(path)] ?? read(path),
    launch: (avd) => {
      machine.calls.push(`launch ${avd}`)
      const child = new EventEmitter() as ChildProcess & EventEmitter
      Object.defineProperty(child, 'pid', { value: 4242 })
      children.push(child)
      return child
    },
    killTree,
    pollMs: 5,
    vanishMs: 5000,
    unresponsiveMs: 60_000,
    now: () => machine.clock,
    timeoutMs: 60_000
  })
  return { boot, manager, machine, children, logs, killTree, changed }
}

describe('démarrer un émulateur depuis le panneau (fiche 324)', () => {
  it('catalogue : AVD sous le nom d’Android Studio, proposé d’office', async () => {
    const t = setup()
    const catalog = await t.boot.catalog('c1')
    expect(catalog).toMatchObject({
      tools: 'ok',
      preferred: 'Medium_Phone_API_37.0',
      devices: [{ id: 'Medium_Phone_API_37.0', name: 'Medium Phone API 37.0', running: false }]
    })
  })

  it('catalogue : « branché » seulement pour un téléphone, jamais pour un AVD ni un émulateur (revue 324-1b, b1)', async () => {
    const t = setup()
    t.machine.running.push(
      { serial: 'R5CT', state: 'device' },
      { serial: 'emulator-5556', state: 'device', avd: 'Hors_Catalogue' }
    )
    const devices = (await t.boot.catalog('c1')).devices
    const plugged = Object.fromEntries(devices.map((d) => [d.id, d.plugged === true]))
    expect(plugged).toEqual({
      'Medium_Phone_API_37.0': false,
      R5CT: true,
      'emulator-5556': false
    })
  })

  it('catalogue : un appareil en marche porte sa série, pour le choisir ou l’arrêter (C25)', async () => {
    const t = setup()
    t.machine.running.push(
      { serial: 'emulator-5554', state: 'device', avd: 'Medium_Phone_API_37.0' },
      { serial: 'R5CT', state: 'device' }
    )
    const devices = (await t.boot.catalog('c1')).devices
    expect(devices.map((d) => [d.id, d.running, d.serial])).toEqual([
      ['Medium_Phone_API_37.0', true, 'emulator-5554'],
      ['R5CT', true, 'R5CT']
    ])
  })

  it('catalogue : émulateur absent du SDK, aucun AVD, téléphone qui attend l’accord', async () => {
    expect((await setup({ emulatorPresent: false }).boot.catalog('c1')).tools).toBe('no-emulator')
    const t = setup({ avds: [] })
    t.machine.running.push({ serial: 'R5CT', state: 'unauthorized' })
    expect(await t.boot.catalog('c1')).toMatchObject({ tools: 'no-avd', unauthorized: ['R5CT'] })
  })

  it('démarrer : lancé, AVD retenu à la demande, série choisie une fois prêt', async () => {
    const t = setup()
    expect(await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')).toBeTruthy()
    expect(t.manager.wantedOf('c1')).toBe('Medium_Phone_API_37.0')
    await vi.waitFor(() => expect(t.machine.calls).toContain('launch Medium_Phone_API_37.0'))
    expect(t.boot.view('c1')).toMatchObject({ origin: 'panel', status: 'booting', canStop: true })
    t.machine.running.push({
      serial: 'emulator-5554',
      state: 'device',
      avd: 'Medium_Phone_API_37.0'
    })
    t.machine.bootCompleted = true
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('ready')
    expect((await t.manager.device('c1'))?.serial).toBe('emulator-5554')
    expect(t.boot.view('c1')).toBeUndefined()
  })

  it('état relu pendant la fin du démarrage (vu par `adb`, pas encore prêt) : l’écran n’est pas mesuré (recette 2026-12-05)', async () => {
    const t = setup()
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.machine.calls).toContain('launch Medium_Phone_API_37.0'))
    t.machine.running.push({
      serial: 'emulator-5554',
      state: 'device',
      avd: 'Medium_Phone_API_37.0'
    })
    const before = t.machine.calls.length
    const state = await t.manager.state('c1')
    expect(state.boot).toMatchObject({ id: 'Medium_Phone_API_37.0', status: 'booting' })
    expect(state.screen).toBeNull()
    expect(t.machine.calls.slice(before).some((c) => /dumpsys|wm size|wm density/.test(c))).toBe(
      false
    )
  })

  it('démarrage raté, appareil prêt ailleurs : son écran se mesure (revue 324-onglets, m1)', async () => {
    const t = setup()
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.children.length).toBe(1))
    t.children[0]?.emit('exit', 1)
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('failed')
    t.machine.running.push({
      serial: 'emulator-5554',
      state: 'device',
      avd: 'Medium_Phone_API_37.0'
    })
    const before = t.machine.calls.length
    await t.manager.state('c1')
    expect(t.machine.calls.slice(before).some((c) => /dumpsys|wm size/.test(c))).toBe(true)
  })

  it('démarrage d’un autre AVD : l’écran de l’appareil prêt de la conversation se mesure (revue 324-onglets, m1)', async () => {
    const t = setup({ avds: ['Medium_Phone_API_37.0', 'Pixel_9'] })
    t.machine.running.push({ serial: 'emulator-5556', state: 'device', avd: 'Pixel_9' })
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.machine.calls).toContain('launch Medium_Phone_API_37.0'))
    const before = t.machine.calls.length
    const state = await t.manager.state('c1')
    expect(state.device?.name).toBe('Pixel_9')
    expect(t.machine.calls.slice(before).some((c) => /dumpsys|wm size/.test(c))).toBe(true)
  })

  it('AVD inconnu : refusé, rien de lancé', async () => {
    const t = setup()
    expect(await t.boot.start('c1', 'Pixel_99', 'panel')).toBeUndefined()
    expect(t.machine.calls.some((c) => c.startsWith('launch'))).toBe(false)
  })

  it('sorti avant d’être prêt : échec avec la fin de son journal', async () => {
    const t = setup()
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.children.length).toBe(1))
    t.logs['/tmp/logs-essai/Medium_Phone_API_37.0.log'] =
      'INFO | Android emulator version 37.1.11.0\nERROR | Quelque chose de non relevé\n'
    t.children[0]?.emit('exit', 1)
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('failed')
    expect(t.boot.view('c1')).toMatchObject({
      status: 'failed',
      said: 'ERROR | Quelque chose de non relevé',
      detail: expect.stringContaining('Android emulator version')
    })
  })

  it('lancement impossible (`spawn` en erreur, sans `exit`) : échec tout de suite (revue 324-1)', async () => {
    const t = setup()
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.children.length).toBe(1))
    t.children[0]?.emit(
      'error',
      Object.assign(new Error('spawn /sdk/emulator/emulator ENOENT'), { code: 'ENOENT' })
    )
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('failed')
    expect(t.boot.view('c1')?.said).toContain('ENOENT')
  })

  it('arrêter : l’arbre de l’émulateur lancé est arrêté', async () => {
    const t = setup()
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.children.length).toBe(1))
    expect(await t.boot.stopBoot('c1', 'Medium_Phone_API_37.0')).toBe(true)
    expect(t.killTree).toHaveBeenCalledWith(t.children[0])
    expect(t.boot.view('c1')).toBeUndefined()
  })

  it('AVD déjà en démarrage hors de Bobine : pas relancé, et pas d’« Arrêter »', async () => {
    const t = setup()
    t.machine.running.push({ serial: 'emulator-5554', state: 'offline' })
    // Hors ligne : `adb` ne donne pas son nom ; ici il est déjà prêt sous son nom.
    t.machine.running[0] = {
      serial: 'emulator-5554',
      state: 'device',
      avd: 'Medium_Phone_API_37.0'
    }
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.boot.view('c1')?.status).toBe('booting'))
    expect(t.machine.calls.some((c) => c.startsWith('launch'))).toBe(false)
    expect(t.boot.view('c1')?.canStop).toBe(false)
  })

  /** Émulateur `Medium_Phone_API_37.0` ouvert hors de Bobine, pas encore prêt ; l'agent le rejoint. */
  async function joinedOutside() {
    const t = setup()
    const device = { serial: 'emulator-5554', state: 'device', avd: 'Medium_Phone_API_37.0' }
    t.machine.running.push(device)
    const first = await t.boot.start('c1', 'Medium_Phone_API_37.0', 'agent')
    await vi.waitFor(() => expect(t.boot.view('c1')?.status).toBe('booting'))
    expect(t.boot.view('c1')?.canStop).toBe(false)
    const polls = () => t.machine.calls.filter((c) => c === 'adb devices -l').length
    return { ...t, device, first, polls }
  }

  it('AVD ouvert hors de Bobine puis fermé avant d’être prêt : échec, et une nouvelle demande le lance (revue 324-1b, b2)', async () => {
    const t = await joinedOutside()
    t.machine.tick = 1000
    // Fermé dans Android Studio : la série disparaît d'`adb devices`.
    t.machine.running.length = 0
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('failed')
    expect((await t.first?.done)?.outcome).toBe('failed')
    expect(t.boot.view('c1')?.reason?.key).toBe('deviceStart.reason.closed')
    // La file est libérée : la demande suivante lance l'émulateur.
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.machine.calls).toContain('launch Medium_Phone_API_37.0'))
  })

  it('série absente deux sondes (moins que le délai) : le démarrage continue (revue 324-inc2, M3)', async () => {
    const t = await joinedOutside()
    t.machine.tick = 1000
    const before = t.polls()
    t.machine.hidden = 2
    await vi.waitFor(() => expect(t.polls()).toBeGreaterThanOrEqual(before + 3))
    t.machine.bootCompleted = true
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('ready')
  })

  it('une seule sonde sans la série après une longue pause (veille, adb relancé) : le démarrage continue (revue 324-inc2, M1)', async () => {
    const t = await joinedOutside()
    const before = t.polls()
    // Le Mac dort une minute entre deux sondes ; au réveil, adb relancé rend une liste vide une fois.
    t.machine.stall = 60_000
    t.machine.hidden = 1
    await vi.waitFor(() => expect(t.polls()).toBeGreaterThanOrEqual(before + 3))
    t.machine.bootCompleted = true
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('ready')
  })

  it('série reprise par un autre AVD après la fermeture : échec, pas d’attente sans fin (revue 324-inc2)', async () => {
    const t = setup({ avds: ['Medium_Phone_API_37.0', 'Pixel_9'] })
    t.machine.running.push({
      serial: 'emulator-5554',
      state: 'device',
      avd: 'Medium_Phone_API_37.0'
    })
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'agent')
    await vi.waitFor(() => expect(t.boot.view('c1')?.status).toBe('booting'))
    t.machine.tick = 1000
    // Fermé, puis `Pixel_9` démarre et reprend le même numéro.
    t.machine.running[0] = { serial: 'emulator-5554', state: 'device', avd: 'Pixel_9' }
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('failed')
  })

  /** Le temps passe comme dans l'onglet ouvert : l'état est relu toutes les 3 s (C22). */
  async function readUntil(t: ReturnType<typeof setup>, to: number) {
    while (t.machine.clock < to) {
      t.machine.clock = Math.min(to, t.machine.clock + 3000)
      await t.manager.state('c1')
    }
  }

  it('émulateur `offline` lancé ailleurs : « en train de démarrer », puis « ne répond pas » après 60 s (C10)', async () => {
    const t = setup()
    t.machine.running.push({ serial: 'emulator-5556', state: 'offline' })
    t.machine.clock = 1000
    expect((await t.manager.state('c1')).boot).toEqual({
      id: 'emulator-5556',
      name: 'emulator-5556',
      origin: 'outside',
      seenAt: 1000,
      status: 'booting',
      canStop: false
    })
    await readUntil(t, 61_000)
    expect((await t.manager.state('c1')).boot).toMatchObject({ unresponsive: true, seenAt: 1000 })
    // Prêt : plus rien d'« ailleurs », l'appareil est celui de la conversation.
    t.machine.running[0] = {
      serial: 'emulator-5556',
      state: 'device',
      avd: 'Medium_Phone_API_37.0'
    }
    const state = await t.manager.state('c1')
    expect(state.boot).toBeUndefined()
    expect(state.device?.serial).toBe('emulator-5556')
  })

  it('`offline` pendant un démarrage de la file (série encore inconnue) : jamais « ne répond pas » (C10, revue 324-inc3, M4)', async () => {
    const t = setup()
    await t.boot.start('c2', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.children.length).toBe(1))
    t.machine.running.push({ serial: 'emulator-5554', state: 'offline' })
    t.machine.clock = 1000
    expect((await t.manager.state('c1')).boot?.seenAt).toBe(1000)
    // Deux minutes de relectures : le temps a vraiment passé depuis qu'on le voit.
    await readUntil(t, 121_000)
    const boot = (await t.manager.state('c1')).boot
    expect(boot).toMatchObject({ origin: 'outside', status: 'booting', seenAt: 1000 })
    expect(boot?.unresponsive).toBeUndefined()
    await t.boot.stopBoot('c2', 'Medium_Phone_API_37.0')
  })

  it('un émulateur prêt pour la conversation l’emporte sur un autre `offline` (revue 324-inc3, M4)', async () => {
    const t = setup()
    t.machine.running.push(
      { serial: 'emulator-5554', state: 'device', avd: 'Medium_Phone_API_37.0' },
      { serial: 'emulator-5556', state: 'offline' }
    )
    expect((await t.manager.state('c1')).boot).toBeUndefined()
  })

  it('émulateur prêt qui passe `offline` un instant : jamais « en train de démarrer » (revue 324-inc3, M1)', async () => {
    const t = setup()
    const ready = { serial: 'emulator-5554', state: 'device', avd: 'Medium_Phone_API_37.0' }
    t.machine.running.push(ready)
    t.manager.select('c1', 'emulator-5554')
    t.machine.clock = 1000
    expect((await t.manager.state('c1')).boot).toBeUndefined()
    // Veille du Mac, `adb kill-server` : `offline` quelques secondes.
    t.machine.running[0] = { serial: 'emulator-5554', state: 'offline' }
    await readUntil(t, 10_000)
    expect((await t.manager.state('c1')).boot).toBeUndefined()
    // Toujours `offline` au-delà de 60 s : « ne répond pas », sans jamais « démarrer ».
    await readUntil(t, 71_000)
    expect((await t.manager.state('c1')).boot).toMatchObject({ unresponsive: true })
  })

  it('le panneau démarre un autre AVD : l’échec du précédent est oublié pour la conversation (C13, revue 324-inc3, M4)', async () => {
    const t = setup({ avds: ['Medium_Phone_API_37.0', 'Pixel_9'] })
    await t.boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(t.children.length).toBe(1))
    t.children[0]?.emit('exit', 1)
    expect(await t.boot.queue.wait('Medium_Phone_API_37.0', 2000)).toBe('failed')
    await t.boot.start('c1', 'Pixel_9', 'panel')
    expect(t.boot.queue.view('Medium_Phone_API_37.0', 'c1')).toBeUndefined()
    await t.boot.stopBoot('c1', 'Pixel_9')
  })

  it('arrêter un appareil prêt : seulement un émulateur, jamais un téléphone', async () => {
    const t = setup()
    t.machine.running.push(
      { serial: 'emulator-5554', state: 'device', avd: 'Medium_Phone_API_37.0' },
      { serial: 'R5CT', state: 'device' }
    )
    expect(await t.boot.shutdown('c1', 'R5CT')).toBe(false)
    expect(await t.boot.shutdown('c1', 'emulator-5554')).toBe(true)
    expect(t.machine.calls).toContain('adb -s emulator-5554 emu kill')
  })
})

describe('noms et chemins Android (fiche 324)', () => {
  it('nom d’Android Studio lu dans config.ini, sinon rien', () => {
    expect(avdDisplayNames(['Medium_Phone_API_37.0', 'Inconnu'], '/avd', read)).toEqual(
      new Map([['Medium_Phone_API_37.0', 'Medium Phone API 37.0']])
    )
  })

  it('Android Studio : imposé en essai, sinon cherché selon le système', () => {
    expect(androidStudioPath({ BOBINE_ANDROID_STUDIO: '' })).toBeUndefined()
    const linux = '/home/u/android-studio/bin/studio.sh'
    expect(androidStudioPath({}, (p) => p === linux, '/home/u', 'linux')).toBe(linux)
    expect(
      androidStudioPath({}, (p) => p === '/Applications/Android Studio.app', '/Users/u', 'darwin')
    ).toBe('/Applications/Android Studio.app')
    // Les chemins suivent le système demandé, pas celui qui lance l'essai (CI Windows, 2026-12-04).
    const windows = 'C:\\Program Files\\Android\\Android Studio\\bin\\studio64.exe'
    expect(
      androidStudioPath(
        { ProgramFiles: 'C:\\Program Files' },
        (p) => p === windows,
        'C:\\Users\\u',
        'win32'
      )
    ).toBe(windows)
  })
})

describe('arrêt de l’arbre de l’émulateur (revue 324-1b, b4)', () => {
  function stoppable(exited: boolean) {
    const t = setup()
    const signals: string[] = []
    const boot = new AndroidBoot({
      manager: t.manager,
      run: async () => ({ code: 0, stdout: Buffer.from('Medium_Phone_API_37.0\n'), stderr: '' }),
      env: { ANDROID_AVD_HOME: '/avd' },
      logDir: '/tmp/logs-essai',
      exists: () => true,
      read: () => '',
      launch: () => {
        const child = new EventEmitter() as ChildProcess & EventEmitter
        Object.defineProperty(child, 'pid', { value: 4242 })
        Object.defineProperty(child, 'exitCode', { value: exited ? 0 : null })
        Object.defineProperty(child, 'signalCode', { value: null })
        return child
      },
      signal: (pid, name) => signals.push(`${name} ${pid}`),
      killAfterMs: 20,
      pollMs: 5,
      platform: 'darwin'
    })
    return { boot, signals }
  }

  it('SIGTERM au groupe, puis SIGKILL s’il vit encore', async () => {
    const { boot, signals } = stoppable(false)
    await boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(boot.view('c1')?.canStop).toBe(true))
    expect(await boot.stopBoot('c1', 'Medium_Phone_API_37.0')).toBe(true)
    expect(signals).toEqual(['SIGTERM -4242', 'SIGKILL -4242'])
  })

  it('chef du groupe déjà sorti : aucun signal (le numéro de groupe peut être réutilisé)', async () => {
    const { boot, signals } = stoppable(true)
    await boot.start('c1', 'Medium_Phone_API_37.0', 'panel')
    await vi.waitFor(() => expect(boot.view('c1')?.canStop).toBe(true))
    await boot.stopBoot('c1', 'Medium_Phone_API_37.0')
    expect(signals).toEqual([])
  })
})
