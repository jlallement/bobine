import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ToolContext } from '../mcp/tools'
import type { SimulatorDriverId, SimulatorRecordingEnded } from '@shared/simulator'
import { DriverRegistry } from './drivers'
import { FakeDriver } from './fake-driver'
import { FakeHelper } from './native/fake-helper.testing'
import { NativeDriver } from './native/native-driver'
import { RecordingRefused, RECORDING_NEEDS_NATIVE } from './recording'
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

function setup(
  options: { engine?: SimulatorDriverId; free?: number; native?: FakeDriver | NativeDriver } = {}
) {
  const axe = new FakeDriver('axe', '/vendor/axe')
  const native = options.native ?? new FakeDriver('native')
  const registry = new DriverRegistry()
  registry.register({ id: 'axe', availability: () => ({ available: true }), create: () => axe })
  registry.register({
    id: 'native',
    availability: () => ({ available: true }),
    create: () => native
  })
  const dir = join(mkdtempSync(join(tmpdir(), 'bobine-342-rec-')), 'Bobine')
  const ended: SimulatorRecordingEnded[] = []
  const manager = new SimulatorManager({
    run,
    axeBinary: undefined,
    drivers: registry,
    driverChoice: () => options.engine ?? 'native',
    resize: () => ({ data: '', width: 1, height: 1, sourceWidth: 1, sourceHeight: 1 }),
    emitState: () => {},
    recordingsDir: () => dir,
    emitRecording: (end) => ended.push(end),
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
  return { manager, axe, native, dir, ended, call }
}

describe('enregistrements par conversation (fiche 342)', () => {
  it('démarrer : fichier daté dans le dossier des vidéos, état « en cours » pour l’onglet', async () => {
    const { manager, native, dir } = setup()
    await manager.startRecording('c1', 'user', 300)
    const recording = (native as FakeDriver).recordings[0]
    expect(recording?.options.maxSeconds).toBe(300)
    expect(recording?.options.path.startsWith(`${dir}/Bobine iPhone 17 Pro `)).toBe(true)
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

  it('moteur AXe : refus « engine » qui propose le natif ; bouton impossible', async () => {
    const { manager } = setup({ engine: 'axe' })
    expect((await manager.state('c1')).canRecord).toBeUndefined()
    const refusal = await manager.startRecording('c1', 'user', 10).catch((e: unknown) => e)
    expect(refusal).toBeInstanceOf(RecordingRefused)
    expect((refusal as RecordingRefused).reason).toBe('engine')
    expect((refusal as Error).message).toBe(RECORDING_NEEDS_NATIVE)
  })

  it('disque presque plein : refus « disk », rien ne démarre', async () => {
    const { manager, native } = setup({ free: 200 * 1024 ** 2 })
    await expect(manager.startRecording('c1', 'user', 10)).rejects.toMatchObject({
      reason: 'disk'
    })
    expect((native as FakeDriver).recordings).toHaveLength(0)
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
    const file = await manager.stopRecording('c1')
    expect(file).toMatchObject({ ending: 'stopped', durationMs: 2500, bytes: 4096 })
    expect(file.name).toMatch(/^Bobine iPhone 17 Pro .*\.mp4$/)
    await vi.waitFor(() => expect(ended).toHaveLength(1))
    expect(ended[0]).toMatchObject({ conversationId: 'c1', by: 'user', file })
    expect((await manager.state('c1')).recording).toBeUndefined()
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
    expect(stopped.text).toMatch(/^Video saved: \/.*\.mp4 \(2\.5 s, 0\.0 MB, H\.264 MP4\)\.$/)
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
    await vi.waitFor(() => expect(ended).toHaveLength(1))
    const stopped = await call('ios_record', { action: 'stop' })
    expect(stopped.text).toMatch(/\(5\.0 s,.*It stopped at its time limit\./)
    // Rendu une fois : un autre stop n'a plus rien.
    await expect(call('ios_record', { action: 'stop' })).rejects.toThrow(/No recording in progress/)
  })

  it('perdu (moteur tombé sans rien de lisible) : le stop suivant le dit', async () => {
    const { call, native, ended } = setup()
    await call('ios_record', { action: 'start' })
    ;(native as FakeDriver).endRecording(new Error('The recording was lost: helper exited'))
    await vi.waitFor(() => expect(ended).toHaveLength(1))
    expect(ended[0]).toMatchObject({ by: 'agent', error: 'The recording was lost: helper exited' })
    await expect(call('ios_record', { action: 'stop' })).rejects.toThrow(/recording was lost/)
  })

  it('moteur AXe : refus clair qui propose le natif', async () => {
    const { call } = setup({ engine: 'axe' })
    await expect(call('ios_record', { action: 'start' })).rejects.toThrow(
      /needs the native simulator engine.*Settings/
    )
  })

  it('arrêté par l’utilisateur au bouton : le stop de l’agent reçoit quand même le fichier', async () => {
    const { call, manager } = setup()
    await call('ios_record', { action: 'start' })
    const files = { open: vi.fn(async () => ''), reveal: vi.fn() }
    const controller = recordController(manager, files)
    const pending = call('ios_record', { action: 'stop' })
    await controller.stop('c1')
    await expect(pending).resolves.toMatchObject({ text: expect.stringMatching(/Video saved/) })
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
    await vi.waitFor(() => expect(ended).toHaveLength(1))
    const path = ended[0]?.file?.path ?? ''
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
        stdout: Buffer.from('{"helper":"0.3.0","protocol":3}\n'),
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
