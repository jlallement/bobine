import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ToolContext } from '../mcp/tools'
import type { SimDevice, SimulatorRecordingEnded } from '@shared/simulator'
import { fixedEngine } from './engine'
import { FakeDriver } from './fake-driver'
import { FakeHelper } from './native/fake-helper.testing'
import { NativeDriver } from './native/native-driver'
import { RecordingRefused, SimulatorRecordings } from './recording'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import { recordController } from './simulator-setup'
import { simulatorToolsModule } from './simulator-tools'
import { XcodeBuilds } from './xcode'

/** Enregistrement vidéo par conversation, bouton et outil `ios_record` (fiche 342). */

const booted = JSON.stringify({
  devices: {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
      { udid: 'FAUX-1', name: 'iPhone 17 Pro', state: 'Booted', isAvailable: true }
    ]
  }
})
const run: Run = async (_file, args) => ({
  code: 0,
  stdout: Buffer.from(args.includes('list') ? booted : ''),
  stderr: ''
})

/** Moteur natif sur un Mac sans Xcode 27 : il ne démarre rien et dit pourquoi (fiche 344). */
const withoutXcode27 = () =>
  new NativeDriver({
    helper: { binary: '/faux/aide', sandbox: undefined },
    coreSimulator: '1051.17',
    platform: 'darwin',
    run,
    tempDir: '/tmp/bobine-344'
  })

function setup(options: { free?: number; native?: FakeDriver | NativeDriver } = {}) {
  const native = options.native ?? new FakeDriver()
  const dir = join(mkdtempSync(join(tmpdir(), 'bobine-342-rec-')), 'Bobine')
  const manager = new SimulatorManager({
    run,
    engine: fixedEngine(native),
    resize: () => ({ data: '', width: 1, height: 1, sourceWidth: 1, sourceHeight: 1 }),
    emitState: () => {},
    recordingsDir: () => dir,
    freeBytes: async () => options.free ?? 50 * 1024 ** 3
  })
  const context = { conversationId: 'c1', workspace: '/tmp/demo' } as unknown as ToolContext
  const tools = simulatorToolsModule({
    manager,
    builds: new XcodeBuilds(join(dir, 'cache')),
    run
  }).tools(context)
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const tool = tools.find((t) => t.definition.name === name)
    if (!tool) throw new Error(`outil absent : ${name}`)
    const result = await tool.call(args)
    return {
      result,
      text: result.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n')
    }
  }
  /** Dernière fin de la conversation, gardée par le main pour l'onglet (`lastRecording`). */
  const ended = (id = 'c1'): SimulatorRecordingEnded | undefined =>
    manager.recordings?.lastEnded(id)
  return { manager, native, dir, ended, call }
}

describe('enregistrements par conversation (fiche 342)', () => {
  it('démarrer : fichier daté dans le dossier des vidéos, état « en cours » pour l’onglet', async () => {
    const { manager, native, dir } = setup()
    await manager.startRecording('c1', 'user', 300)
    const recording = (native as FakeDriver).recordings[0]
    expect(recording?.options.maxSeconds).toBe(300)
    expect(recording?.options.path.startsWith(join(dir, 'Bobine iPhone 17 Pro '))).toBe(true)
    expect(recording?.options.path.endsWith('.mp4')).toBe(true)
    const state = await manager.state('c1')
    expect(state.canRecord).toBe(true)
    expect(state.recording).toMatchObject({ by: 'user', maxSeconds: 300 })
  })

  it('nom déjà pris : suffixe « 2 », jamais d’écrasement', async () => {
    const { manager, native, dir } = setup()
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
      await manager.startRecording('c1', 'user', 10)
      ;(native as FakeDriver).recordings[0]?.finish(
        (native as FakeDriver).recorded('x', 'stopped', 1000)
      )
      await vi.waitFor(async () => expect((await manager.state('c1')).recording).toBeUndefined())
      writeFileSync(join(dir, 'Bobine iPhone 17 Pro 2026-12-09 10.00.00.mp4'), 'déjà là')
      await manager.startRecording('c1', 'user', 10)
      expect((native as FakeDriver).recordings[1]?.options.path).toBe(
        join(dir, 'Bobine iPhone 17 Pro 2026-12-09 10.00.00 2.mp4')
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('sans Xcode 27 : bouton impossible, refus qui dit quoi faire, rien ne démarre (fiche 344)', async () => {
    const { manager } = setup({ native: withoutXcode27() })
    expect((await manager.state('c1')).canRecord).toBeUndefined()
    const refusal = await manager.startRecording('c1', 'user', 10).catch((e: unknown) => e)
    expect(refusal).toBeInstanceOf(Error)
    expect(refusal).not.toBeInstanceOf(RecordingRefused)
    expect((refusal as Error).message).toMatch(/install Xcode 27/)
  })

  it('disque presque plein : refus « disk », rien ne démarre', async () => {
    const { manager, native } = setup({ free: 200 * 1024 ** 2 })
    await expect(manager.startRecording('c1', 'user', 10)).rejects.toMatchObject({
      reason: 'disk'
    })
    expect((native as FakeDriver).recordings).toHaveLength(0)
  })

  it('deux départs au même instant (bouton et agent) : un seul passe, son fichier reste', async () => {
    const { manager, native } = setup()
    const [user, agent] = await Promise.allSettled([
      manager.startRecording('c1', 'user', 10),
      manager.startRecording('c1', 'agent', 10)
    ])
    expect(user.status).toBe('fulfilled')
    expect(agent).toMatchObject({ status: 'rejected', reason: { reason: 'busy' } })
    // Le moteur n'a reçu qu'un départ ; l'enregistrement en cours est intact.
    expect((native as FakeDriver).recordings).toHaveLength(1)
    const file = await manager.stopRecording('c1', 'user')
    expect(file.bytes).toBeGreaterThan(0)
  })

  /** Un seul dossier (un dossier neuf par appel de `dir` rendait l'essai vert d'office, 346). */
  const sameSecond = () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'bobine-342-same-')), 'Bobine')
    return new SimulatorRecordings({
      dir: () => dir,
      changed: () => {},
      free: async () => 50 * 1024 ** 3,
      now: () => new Date(2026, 11, 9, 10, 0, 0).getTime()
    })
  }

  it('deux conversations, deux appareils du même nom, au même instant : deux fichiers distincts', async () => {
    const recordings = sameSecond()
    const driver = new FakeDriver()
    await Promise.all([
      recordings.start('c1', { udid: 'U1', name: 'iPhone 17' } as SimDevice, driver, 'user', 10),
      recordings.start('c2', { udid: 'U2', name: 'iPhone 17' } as SimDevice, driver, 'user', 10)
    ])
    const paths = driver.recordings.map((r) => r.options.path)
    expect(paths).toHaveLength(2)
    expect(new Set(paths).size).toBe(2)
  })

  it('même nom, même seconde, l’un après l’autre, fichier pas encore écrit : deux fichiers (346)', async () => {
    const recordings = sameSecond()
    const driver = new FakeDriver()
    // Le faux moteur n'écrit aucun fichier : comme l'aide avant son premier fragment.
    await recordings.start('c1', { udid: 'U1', name: 'iPhone 17' } as SimDevice, driver, 'user', 10)
    await recordings.start('c2', { udid: 'U2', name: 'iPhone 17' } as SimDevice, driver, 'user', 10)
    const [first, second] = driver.recordings.map((r) => r.options.path)
    expect(second).not.toBe(first)
    // Fini : le nom est rendu (un départ suivant peut le prendre si le fichier n'existe pas).
    driver.recordings[0]?.finish(driver.recorded(first ?? '', 'stopped', 1000))
    await vi.waitFor(() => expect(recordings.view('c1')).toBeUndefined())
    await recordings.start('c3', { udid: 'U3', name: 'iPhone 17' } as SimDevice, driver, 'user', 10)
    expect(driver.recordings[2]?.options.path).toBe(first)
  })

  it('dernière fin gardée jusqu’à la fermeture du bandeau ; effacée par un nouveau départ', async () => {
    const { manager } = setup()
    await manager.startRecording('c1', 'user', 10)
    await manager.stopRecording('c1', 'user')
    expect((await manager.state('c1')).lastRecording?.file).toBeDefined()
    // Une autre conversation n'en voit rien.
    expect(manager.recordings?.lastEnded('c2')).toBeUndefined()
    manager.dismissRecording('c1')
    expect((await manager.state('c1')).lastRecording).toBeUndefined()
    await manager.startRecording('c1', 'user', 10)
    await manager.stopRecording('c1', 'user')
    await manager.startRecording('c1', 'user', 10)
    expect((await manager.state('c1')).lastRecording).toBeUndefined()
  })

  it('un seul à la fois : le second est refusé « busy »', async () => {
    const { manager } = setup()
    await manager.startRecording('c1', 'user', 10)
    await expect(manager.startRecording('c1', 'agent', 10)).rejects.toMatchObject({
      reason: 'busy'
    })
  })

  it('arrêt : le fichier rendu, la fin dite à l’onglet, l’état n’est plus « en cours »', async () => {
    const { manager, ended } = setup()
    await manager.startRecording('c1', 'user', 10)
    const file = await manager.stopRecording('c1', 'user')
    expect(file).toMatchObject({ ending: 'stopped', durationMs: 2500, bytes: 4096 })
    expect(file.name).toMatch(/^Bobine iPhone 17 Pro .*\.mp4$/)
    await vi.waitFor(() => expect(ended()).toBeDefined())
    expect(ended()).toMatchObject({ conversationId: 'c1', by: 'user', file })
    const state = await manager.state('c1')
    expect(state.recording).toBeUndefined()
    expect(state.lastRecording).toEqual(ended())
    expect(manager.recordings?.owns(file.path)).toBe(true)
    expect(manager.recordings?.owns('/etc/passwd')).toBe(false)
  })
})

describe('outil ios_record (fiche 342)', () => {
  it('start puis stop : chemin, durée, taille', async () => {
    const { call, native } = setup()
    const started = await call('ios_record', { action: 'start' })
    expect(started.text).toMatch(/Recording started \(stops by itself after 60 s\)/)
    expect((native as FakeDriver).recordings[0]?.options.maxSeconds).toBe(60)
    const stopped = await call('ios_record', { action: 'stop' })
    expect(stopped.result.isError).toBeFalsy()
    const path = (native as FakeDriver).recordings[0]?.options.path ?? 'absent'
    expect(isAbsolute(path)).toBe(true)
    expect(stopped.text).toBe(`Video saved: ${path} (2.5 s, 0.0 MB, H.264 MP4).`)
  })

  it('max_seconds borné à 1–300', async () => {
    const { call, native } = setup()
    await call('ios_record', { action: 'start', max_seconds: 9999 })
    expect((native as FakeDriver).recordings[0]?.options.maxSeconds).toBe(300)
  })

  it('fini seul à la limite : le stop suivant rend ce fichier, en le disant', async () => {
    const { call, native, ended } = setup()
    await call('ios_record', { action: 'start', max_seconds: 5 })
    const fake = native as FakeDriver
    fake.endRecording(fake.recorded(fake.recordings[0]?.options.path ?? '', 'limit', 5000))
    await vi.waitFor(() => expect(ended()).toBeDefined())
    const stopped = await call('ios_record', { action: 'stop' })
    expect(stopped.text).toMatch(/\(5\.0 s,.*It stopped at its time limit\./)
    // Rendu une fois : un autre stop n'a plus rien.
    await expect(call('ios_record', { action: 'stop' })).rejects.toThrow(/No recording in progress/)
  })

  it('perdu (moteur tombé sans rien de lisible) : le stop suivant le dit', async () => {
    const { call, native, ended } = setup()
    await call('ios_record', { action: 'start' })
    ;(native as FakeDriver).endRecording(new Error('The recording was lost: helper exited'))
    await vi.waitFor(() => expect(ended()).toBeDefined())
    expect(ended()).toMatchObject({ by: 'agent', error: 'The recording was lost: helper exited' })
    await expect(call('ios_record', { action: 'stop' })).rejects.toThrow(/recording was lost/)
  })

  it('sans Xcode 27 : refus clair pour l’agent, avec quoi faire (fiche 344)', async () => {
    const { call } = setup({ native: withoutXcode27() })
    await expect(call('ios_record', { action: 'start' })).rejects.toThrow(
      /needs Xcode 27: tell the user to install Xcode 27/
    )
  })

  it('« Stop » du bouton cliqué pile quand la limite arrête : aucune erreur, la fin est dans l’état (346)', async () => {
    const { manager, native, ended } = setup()
    const controller = recordController(manager, { open: vi.fn(async () => ''), reveal: vi.fn() })
    await controller.start('c1')
    const fake = native as FakeDriver
    fake.endRecording(fake.recorded(fake.recordings[0]?.options.path ?? '', 'limit', 300_000))
    await vi.waitFor(() => expect(ended()).toBeDefined())
    await expect(controller.stop('c1')).resolves.toBeUndefined()
    expect(ended()?.file?.ending).toBe('limit')
  })

  it('enregistrement perdu puis « Stop » : l’erreur n’est dite qu’une fois, par le bandeau de fin (346)', async () => {
    const { manager, native, ended } = setup()
    const controller = recordController(manager, { open: vi.fn(async () => ''), reveal: vi.fn() })
    await controller.start('c1')
    ;(native as FakeDriver).endRecording(new Error('The recording was lost: helper exited'))
    await vi.waitFor(() => expect(ended()).toBeDefined())
    await expect(controller.stop('c1')).resolves.toBeUndefined()
    expect((await manager.state('c1')).lastRecording?.error).toMatch(/recording was lost/)
  })

  it('« Stop » sans aucun enregistrement ni fin connue : dit à l’onglet, jamais tu', async () => {
    const { manager } = setup()
    const controller = recordController(manager, { open: vi.fn(async () => ''), reveal: vi.fn() })
    await expect(controller.stop('c1')).rejects.toThrow(/No recording in progress/)
  })

  it('arrêté par l’utilisateur au bouton, puis stop de l’agent : l’agent reçoit le fichier', async () => {
    const { call, manager, ended } = setup()
    await call('ios_record', { action: 'start' })
    const files = { open: vi.fn(async () => ''), reveal: vi.fn() }
    const controller = recordController(manager, files)
    // Ordre réel : l'utilisateur d'abord (l'enregistrement est fini), l'agent ensuite.
    await controller.stop('c1')
    await vi.waitFor(() => expect(ended()).toBeDefined())
    expect((await manager.state('c1')).recording).toBeUndefined()
    const stopped = await call('ios_record', { action: 'stop' })
    expect(stopped.text).toMatch(/^Video saved: .*\.mp4/)
    expect(stopped.text).toContain(ended()?.file?.path ?? 'absent')
    // Rendu une fois.
    await expect(call('ios_record', { action: 'stop' })).rejects.toThrow(/No recording in progress/)
  })

  it('stop de l’agent pendant son enregistrement : la vidéo n’est pas rendue une seconde fois', async () => {
    const { call } = setup()
    await call('ios_record', { action: 'start' })
    await expect(call('ios_record', { action: 'stop' })).resolves.toMatchObject({
      text: expect.stringMatching(/Video saved/)
    })
    await expect(call('ios_record', { action: 'stop' })).rejects.toThrow(/No recording in progress/)
  })

  it('l’utilisateur n’hérite pas d’une fin due à l’agent : son « stop » sans rien en cours échoue', async () => {
    const { call, manager, native } = setup()
    await call('ios_record', { action: 'start', max_seconds: 5 })
    const fake = native as FakeDriver
    fake.endRecording(fake.recorded(fake.recordings[0]?.options.path ?? '', 'limit', 5000))
    await vi.waitFor(async () => expect((await manager.state('c1')).recording).toBeUndefined())
    await expect(manager.stopRecording('c1', 'user')).rejects.toThrow(/No recording in progress/)
    // Toujours due à l'agent.
    await expect(call('ios_record', { action: 'stop' })).resolves.toMatchObject({
      text: expect.stringMatching(/time limit/)
    })
  })

  it('action inconnue : erreur qui dit les deux possibles', async () => {
    const { call } = setup()
    const { result, text } = await call('ios_record', { action: 'pause' })
    expect(result.isError).toBe(true)
    expect(text).toBe('`action`: "start" or "stop".')
  })
})

describe('bouton du panneau (fiche 342)', () => {
  it('refus rendu avec sa raison ; seules les vidéos de Bobine s’ouvrent', async () => {
    const { manager } = setup({ free: 1 })
    const files = { open: vi.fn(async () => ''), reveal: vi.fn() }
    const controller = recordController(manager, files)
    await expect(controller.start('c1')).resolves.toMatchObject({ refused: 'disk' })
    await expect(controller.open('/Users/u/.ssh/id_ed25519', 'open')).rejects.toThrow(
      /Not a recording made by Bobine/
    )
    expect(files.open).not.toHaveBeenCalled()
  })

  it('démarrer, arrêter, ouvrir et montrer dans le Finder', async () => {
    const { manager, ended } = setup()
    const files = { open: vi.fn(async () => ''), reveal: vi.fn() }
    const controller = recordController(manager, files)
    await expect(controller.start('c1')).resolves.toEqual({})
    await controller.stop('c1')
    await vi.waitFor(() => expect(ended()).toBeDefined())
    const path = ended()?.file?.path ?? ''
    await controller.open(path, 'open')
    await controller.open(path, 'reveal')
    expect(files.open).toHaveBeenCalledWith(path)
    expect(files.reveal).toHaveBeenCalledWith(path)
  })
})

describe('ios_filmstrip avec le moteur natif (fiche 342)', () => {
  it('les images viennent du flux de l’aide native', async () => {
    const helper = new FakeHelper()
    const native = new NativeDriver({
      helper: { binary: '/vendor/sim-helper/bobine-sim-helper', sandbox: undefined },
      coreSimulator: '1174.21',
      platform: 'darwin',
      run: async () => ({
        code: 0,
        stdout: Buffer.from('{"helper":"0.4.0","protocol":4}\n'),
        stderr: ''
      }),
      tempDir: '/tmp/bobine-sim-helper-test',
      spawn: helper.spawn,
      terminate: helper.terminate
    })
    const { manager } = setup({ native })
    const filming = manager.film(
      'c1',
      async () => {
        await vi.waitFor(() =>
          expect(helper.requests.some((r) => r.op === 'videoStart')).toBe(true)
        )
        const stream = Number(helper.requests.find((r) => r.op === 'videoStart')?.['stream'])
        helper.frame(stream, Buffer.from('IMAGE-1'))
        helper.frame(stream, Buffer.from('IMAGE-2'))
      },
      200
    )
    const frames = await filming
    expect(frames.map((f) => f.jpeg.toString())).toEqual(['IMAGE-1', 'IMAGE-2'])
    expect(helper.requests.find((r) => r.op === 'videoStart')).toMatchObject({ fps: 30 })
    native.dispose()
  })
})
