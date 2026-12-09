import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ToolContext } from '../mcp/tools'
import type { SimulatorState } from '@shared/simulator'
import { fixedEngine } from './engine'
import { FakeHelper } from './native/fake-helper.testing'
import { NativeDriver } from './native/native-driver'
import { NO_HINGE } from './native/native-display'
import { parseHelperLine } from './native/protocol'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import {
  BUSY_RECORDING,
  BUSY_TURNING,
  RECORDING_WHILE_TURNING,
  SCREEN_CHANGED_WHILE_READING,
  SCREEN_TURNING,
  TOUCHING,
  SimulatorOrientation
} from './simulator-orientation'
import { TurnRefused } from './driver'
import { simulatorToolsModule } from './simulator-tools'
import { XcodeBuilds } from './xcode'

/** Rotation et posture de la charnière, par l'outil, le gestionnaire et l'aide (fiche 343). */

/** État de l'appareil que rend `simctl list` (un essai peut l'arrêter pour voir qui relit). */
let deviceState = 'Booted'
const listed = () =>
  JSON.stringify({
    devices: {
      'com.apple.CoreSimulator.SimRuntime.iOS-27-0': [
        { udid: 'FAUX-1', name: 'iPhone 17 Pro', state: deviceState, isAvailable: true }
      ]
    }
  })
// Presse-papiers de l'appareil : ce que `pbcopy` reçoit, `pbpaste` le rend (fiche 346).
let clipboard: Buffer = Buffer.alloc(0)
const run: Run = async (_file, args, opts) => {
  if (args.includes('pbcopy') && Buffer.isBuffer(opts?.input)) clipboard = opts.input
  const out = args.includes('list') ? listed() : args.includes('pbpaste') ? clipboard : ''
  return { code: 0, stdout: Buffer.from(out), stderr: '' }
}

const drivers: NativeDriver[] = []
afterEach(() => {
  deviceState = 'Booted'
  for (const driver of drivers.splice(0)) driver.dispose()
})

function setup(options: { xcode27?: boolean; device?: 'iphone' | 'duo' } = {}) {
  const helper = new FakeHelper()
  helper.device = options.device ?? 'iphone'
  const native = new NativeDriver({
    helper: { binary: '/vendor/sim-helper/bobine-sim-helper', sandbox: undefined },
    // Sans Xcode 27 (CoreSimulator d'Xcode 26) : le moteur ne démarre rien (fiche 344).
    coreSimulator: options.xcode27 === false ? '1051.17' : '1174.21',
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
  drivers.push(native)
  const dir = join(mkdtempSync(join(tmpdir(), 'bobine-343-')), 'Bobine')
  const states: SimulatorState[] = []
  const manager = new SimulatorManager({
    run,
    engine: fixedEngine(native),
    resize: () => ({ data: '', width: 1, height: 1, sourceWidth: 1, sourceHeight: 1 }),
    emitState: (state) => states.push(state),
    recordingsDir: () => dir,
    freeBytes: async () => 50 * 1024 ** 3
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
      error: result.isError === true,
      text: result.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n')
    }
  }
  return { manager, helper, states, call }
}

describe('ios_rotate (fiche 343)', () => {
  it('tourne à gauche : l’aide reçoit la demande, l’état suit l’écran couché', async () => {
    const { manager, helper, call } = setup()
    const { text } = await call('ios_rotate', { direction: 'left' })
    expect(helper.requests.find((r) => r.op === 'rotate')).toMatchObject({ direction: 'left' })
    expect(text).toContain('landscapeLeft')
    expect(text).toContain('874×402')
    expect(text).toContain('call ios_describe again')
    const state = await manager.state('c1')
    expect(state.screen).toEqual({ width: 874, height: 402 })
    expect(state.canRotate).toBe(true)
    // Contrat relevé à l'essai réel : à gauche, l'interface est à 270°.
    expect(state.orientation).toEqual({ rotation: 270 })
  })

  it('l’app ne suit pas : dit sans erreur, l’état le garde, l’écran reste droit', async () => {
    const { manager, helper, call } = setup()
    helper.appRotates = false
    const { text, error } = await call('ios_rotate', { direction: 'right' })
    expect(error).toBe(false)
    expect(text).toContain('did not rotate')
    const state = await manager.state('c1')
    expect(state.screen).toEqual({ width: 402, height: 874 })
    expect(state.orientation).toEqual({ rotation: 0, notFollowed: 'landscapeRight' })
    // Une rotation que l'app suit efface l'avertissement.
    helper.appRotates = true
    await call('ios_rotate', { direction: 'left' })
    expect((await manager.state('c1')).orientation?.notFollowed).toBeUndefined()
  })

  it('l’app tourne d’elle-même : l’onglet est prévenu, les références ne valent plus', async () => {
    const { manager, helper, states } = setup()
    helper.uiScreen = [
      {
        type: 'Application',
        role: 'AXApplication',
        frame: { x: 0, y: 0, width: 402, height: 874 },
        children: [
          {
            type: 'Button',
            role: 'AXButton',
            AXLabel: 'OK',
            frame: { x: 10, y: 10, width: 80, height: 40 }
          }
        ]
      }
    ]
    await manager.describe('c1', 10_000)
    expect(manager.pointOf('c1', 'ref_1')).toBeDefined()
    states.length = 0
    helper.changeScreen({ rotation: 270 })
    await vi.waitFor(() => expect(states.at(-1)?.screen).toEqual({ width: 874, height: 402 }))
    expect(states.at(-1)?.orientation).toEqual({ rotation: 270 })
    expect(() => manager.pointOf('c1', 'ref_1')).toThrow(/ios_describe again/)
  })

  it('direction inconnue : erreur qui dit les deux possibles, rien n’est envoyé', async () => {
    const { helper, call } = setup()
    const { text, error } = await call('ios_rotate', { direction: 'up' })
    expect(error).toBe(true)
    expect(text).toContain('"left" or "right"')
    expect(helper.requests.some((r) => r.op === 'rotate')).toBe(false)
  })

  it('pendant un enregistrement : refus clair, l’aide ne reçoit rien', async () => {
    const { manager, helper, call } = setup()
    await manager.startRecording('c1', 'user', 60)
    await expect(manager.rotate('c1', 'left')).rejects.toThrow(BUSY_RECORDING)
    await expect(call('ios_posture', { state: 'open' })).rejects.toThrow(BUSY_RECORDING)
    expect(helper.requests.some((r) => r.op === 'rotate' || r.op === 'posture')).toBe(false)
  })

  it('sans Xcode 27 : refus qui dit quoi faire, pas de bouton, rien n’est lancé (fiche 344)', async () => {
    const { manager, helper, call } = setup({ xcode27: false })
    await expect(call('ios_rotate', { direction: 'left' })).rejects.toThrow(/install Xcode 27/)
    await expect(call('ios_posture', { state: 'closed' })).rejects.toThrow(/install Xcode 27/)
    expect(helper.children).toHaveLength(0)
    const state = await manager.state('c1')
    expect(state.canRotate).toBeUndefined()
    expect(state.orientation).toBeUndefined()
    expect(state.displays).toBeUndefined()
  })
})

describe('ios_posture (fiche 343)', () => {
  it('iPhone Duo : écran extérieur au départ, posture déduite « fermé »', async () => {
    const { manager, call } = setup({ device: 'duo' })
    // Une lecture lance l'aide, qui dit ses deux écrans.
    await call('ios_describe')
    const state = await manager.state('c1')
    expect(state.displays).toEqual({ lit: 'outer', posture: 'closed' })
    expect(state.screen).toEqual({ width: 466, height: 678 })
  })

  it('ouvrir : l’écran intérieur est montré, l’agent reçoit sa taille', async () => {
    const { manager, helper, call } = setup({ device: 'duo' })
    const { text } = await call('ios_posture', { state: 'open' })
    expect(helper.requests.find((r) => r.op === 'posture')).toMatchObject({ posture: 'open' })
    expect(text).toContain('inner (large) screen')
    expect(text).toContain('669×951')
    expect(text).toContain('The lit screen changed')
    const state = await manager.state('c1')
    expect(state.displays).toEqual({ lit: 'inner', posture: 'open' })
    expect(state.screen).toEqual({ width: 669, height: 951 })
  })

  it('entrouvert : iOS choisit, la posture choisie est gardée', async () => {
    const { manager, call } = setup({ device: 'duo' })
    const { text } = await call('ios_posture', { state: 'half_open' })
    expect(text).toContain('The lit screen did not change')
    expect((await manager.state('c1')).displays).toEqual({ lit: 'outer', posture: 'half_open' })
  })

  it('iPhone sans charnière : refus clair', async () => {
    const { call } = setup()
    await expect(call('ios_posture', { state: 'open' })).rejects.toThrow(NO_HINGE)
  })

  it('posture inconnue : erreur qui dit les trois possibles', async () => {
    const { call } = setup({ device: 'duo' })
    const { text, error } = await call('ios_posture', { state: 'flat' })
    expect(error).toBe(true)
    expect(text).toContain('closed, half_open, open')
  })
})

describe('SimulatorOrientation (fiche 343)', () => {
  const duo = (primary: boolean) => ({ width: 1, height: 1, rotation: 0, displays: 2, primary })

  it('charnière bougée ailleurs : l’écran allumé l’emporte sur la posture choisie', () => {
    const orientation = new SimulatorOrientation()
    orientation.postured('U', { posture: 'closed', changed: true, lit: 'outer', screen: duo(true) })
    expect(orientation.displaysView('U', duo(false))).toEqual({ lit: 'inner', posture: 'open' })
    expect(orientation.displaysView('U', duo(true))).toEqual({ lit: 'outer', posture: 'closed' })
  })

  it('rotation non suivie puis appareil revenu droit : plus d’avertissement', () => {
    const orientation = new SimulatorOrientation()
    const upright = { width: 402, height: 874, rotation: 0, displays: 1 }
    orientation.rotated('U', { orientation: 'landscapeLeft', changed: false, screen: upright })
    expect(orientation.orientationView('U', upright).notFollowed).toBe('landscapeLeft')
    orientation.rotated('U', { orientation: 'portrait', changed: false, screen: upright })
    expect(orientation.orientationView('U', upright).notFollowed).toBeUndefined()
  })

  it('appareil à un écran : pas de vue des écrans', () => {
    const orientation = new SimulatorOrientation()
    expect(
      orientation.displaysView('U', { width: 1, height: 1, rotation: 0, displays: 1 })
    ).toBeUndefined()
  })
})

describe('protocole 4 : message screen (fiche 343)', () => {
  it('lu s’il a la forme attendue, refusé sinon', () => {
    expect(
      parseHelperLine('{"type":"screen","width":874,"height":402,"rotation":90,"display":"LCD"}')
    ).toMatchObject({ type: 'screen', width: 874, rotation: 90 })
    expect(parseHelperLine('{"type":"screen","width":874,"height":402,"rotation":45}')).toBe(
      undefined
    )
    expect(parseHelperLine('{"type":"screen","width":0,"height":402}')).toBe(undefined)
    expect(parseHelperLine('{"type":"screen","width":874,"height":402,"primary":"yes"}')).toBe(
      undefined
    )
  })
})

/** Un bouton « OK » sur l'écran droit (référence `ref_1`). */
const OK_SCREEN = [
  {
    type: 'Application',
    role: 'AXApplication',
    frame: { x: 0, y: 0, width: 402, height: 874 },
    children: [
      {
        type: 'Button',
        role: 'AXButton',
        AXLabel: 'OK',
        frame: { x: 10, y: 10, width: 80, height: 40 }
      }
    ]
  }
]

describe('courses entre rotation, lecture, gestes et enregistrement (relecture 343, M1 à M3)', () => {
  it('lecture commencée avant une rotation, finie après : ni références ni taille du portrait', async () => {
    const { manager, helper } = setup()
    helper.uiScreen = OK_SCREEN
    helper.holdDescribes()
    // Issue relevée dès la création : un rejet arrivé pendant la rotation n'est jamais « non géré ».
    const settled = manager.describe('c1', 10_000).then(
      () => undefined,
      (error: unknown) => error
    )
    await vi.waitFor(() => expect(helper.requests.some((r) => r.op === 'describe')).toBe(true))
    await manager.rotate('c1', 'left')
    helper.releaseDescribes()
    const error = await settled
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe(SCREEN_CHANGED_WHILE_READING)
    expect(() => manager.pointOf('c1', 'ref_1')).toThrow(/ios_describe again/)
    // La taille retenue reste celle de l'écran couché, pas celle de la lecture périmée.
    expect((await manager.state('c1')).screen).toEqual({ width: 874, height: 402 })
  })

  it('lecture pendant une rotation : refusée tout de suite', async () => {
    const { manager, helper } = setup()
    helper.holdTurns()
    const turning = manager.rotate('c1', 'right')
    await vi.waitFor(() => expect(helper.requests.some((r) => r.op === 'rotate')).toBe(true))
    await expect(manager.describe('c1', 10_000)).rejects.toThrow(SCREEN_TURNING)
    helper.releaseTurns()
    await turning
  })

  it('deux rotations croisées : la seconde est refusée, jamais mise en file', async () => {
    const { manager, helper, states } = setup()
    helper.holdTurns()
    const first = manager.rotate('c1', 'left')
    await vi.waitFor(() => expect(states.some((s) => s.turning?.action === 'rotate')).toBe(true))
    const second = manager.rotate('c1', 'right')
    await expect(second).rejects.toThrow(BUSY_TURNING)
    await expect(second).rejects.toBeInstanceOf(TurnRefused)
    await expect(manager.setPosture('c1', 'open')).rejects.toThrow(BUSY_TURNING)
    helper.releaseTurns()
    await first
    expect(helper.requests.filter((r) => r.op === 'rotate')).toHaveLength(1)
    expect((await manager.state('c1')).turning).toBeUndefined()
  })

  it('posture en cours : l’état le dit, puis plus rien en cours', async () => {
    const { manager, helper, states } = setup({ device: 'duo' })
    helper.holdTurns()
    const opening = manager.setPosture('c1', 'open')
    await vi.waitFor(() => expect(states.some((s) => s.turning?.action === 'posture')).toBe(true))
    expect(states.find((s) => s.turning)?.turning).toEqual({ action: 'posture', posture: 'open' })
    helper.releaseTurns()
    await opening
    expect((await manager.state('c1')).turning).toBeUndefined()
  })

  it('enregistrement demandé pendant une posture : refusé (la vidéo garderait l’ancien écran)', async () => {
    const { manager, helper } = setup({ device: 'duo' })
    helper.holdTurns()
    const opening = manager.setPosture('c1', 'open')
    await vi.waitFor(() => expect(helper.requests.some((r) => r.op === 'posture')).toBe(true))
    await expect(manager.startRecording('c1', 'user', 60)).rejects.toThrow(RECORDING_WHILE_TURNING)
    helper.releaseTurns()
    await opening
    expect(helper.requests.some((r) => r.op === 'recordStart')).toBe(false)
  })

  it('toucher pendant une rotation : refusé, les points ne vaudraient plus', async () => {
    const { manager, helper } = setup()
    helper.holdTurns()
    const turning = manager.rotate('c1', 'left')
    await vi.waitFor(() => expect(helper.requests.some((r) => r.op === 'rotate')).toBe(true))
    await expect(manager.tap('c1', { x: 10, y: 10 })).rejects.toThrow(SCREEN_TURNING)
    helper.releaseTurns()
    await turning
    expect(helper.requests.some((r) => r.op === 'tap')).toBe(false)
  })

  it('doigt posé dans le panneau : la rotation est refusée par l’aide, sans rien tourner', async () => {
    const { manager, helper } = setup()
    await manager.touch('c1', 'down', { x: 100, y: 100 })
    await vi.waitFor(() => expect(helper.touches).toContain('down 100,100'))
    const refused = manager.rotate('c1', 'left')
    await expect(refused).rejects.toThrow(TOUCHING)
    await expect(refused).rejects.toMatchObject({ reason: 'touching' })
    expect((await manager.state('c1')).orientation).toEqual({ rotation: 0 })
    await manager.touch('c1', 'up', { x: 100, y: 100 })
    await vi.waitFor(() => expect(helper.touches).toContain('up 100,100'))
    await manager.rotate('c1', 'left')
    expect((await manager.state('c1')).orientation).toEqual({ rotation: 270 })
  })
})

describe('refus et notifications pendant une rotation (fiche 346)', () => {
  it('un refus reçu par une conversation ne fait pas oublier l’appareil aux autres', async () => {
    const { manager, helper, states } = setup()
    await manager.tap('c1', { x: 1, y: 1 })
    await manager.tap('c2', { x: 1, y: 1 })
    helper.holdTurns()
    const turning = manager.rotate('c1', 'left')
    // États « rotation en cours » émis (ils relisent la liste) avant de changer ce qu'elle dit.
    await vi.waitFor(() =>
      expect(
        ['c1', 'c2'].every((id) =>
          states.some((s) => s.conversationId === id && s.turning?.action === 'rotate')
        )
      ).toBe(true)
    )
    await expect(manager.rotate('c2', 'right')).rejects.toThrow(BUSY_TURNING)
    await expect(manager.tap('c2', { x: 2, y: 2 })).rejects.toThrow(SCREEN_TURNING)
    // `simctl list` dirait maintenant « arrêté » : un appareil oublié serait relu et refusé. c1
    // l'a gardé en mémoire malgré les refus de c2 : son bouton (accepté pendant une rotation) passe.
    deviceState = 'Shutdown'
    await manager.button('c1', 'home')
    expect(helper.requests.some((r) => r.op === 'button')).toBe(true)
    deviceState = 'Booted'
    helper.releaseTurns()
    await turning
  })

  it('saisie et boutons pendant une rotation : acceptés, comme par l’aide (seuls les points refusent)', async () => {
    const { manager, helper } = setup()
    helper.holdTurns()
    const turning = manager.rotate('c1', 'left')
    await vi.waitFor(() => expect(helper.requests.some((r) => r.op === 'rotate')).toBe(true))
    await manager.button('c1', 'home')
    await manager.type('c1', 'Zoé')
    await expect(manager.swipe('c1', { x: 1, y: 1 }, { x: 2, y: 2 }, 0.2)).rejects.toThrow(
      SCREEN_TURNING
    )
    helper.releaseTurns()
    await turning
    const ops = helper.requests.map((r) => r.op)
    expect(ops).toContain('button')
    expect(ops).toContain('paste')
    expect(ops).not.toContain('swipe')
  })

  it('écran changé de lui-même : prévient aussi une conversation qui ne l’a que montré', async () => {
    const { manager, helper, states } = setup()
    // c2 a ouvert l'onglet (son état est lu, sans geste) ; puis un appui raté de c1 fait oublier
    // l'appareil à tous : c2 ne l'a plus en mémoire, mais son onglet le montre toujours.
    expect((await manager.state('c2')).device?.udid).toBe('FAUX-1')
    // Mesure de l'écran lancée par cet état : finie (elle prévient c2 à sa fin) avant la suite.
    await vi.waitFor(() =>
      expect(states.some((s) => s.conversationId === 'c2' && s.screen !== null)).toBe(true)
    )
    helper.failNextDown()
    await expect(manager.touch('c1', 'down', { x: 5, y: 5 })).rejects.toThrow()
    states.length = 0
    helper.changeScreen({ rotation: 90 })
    await vi.waitFor(() =>
      expect(states.some((s) => s.conversationId === 'c2' && s.orientation?.rotation === 90)).toBe(
        true
      )
    )
  })
  it('rotation : prévient aussi une conversation qui ne l’a que montré ; oubliée à sa fermeture', async () => {
    const { manager, helper, states } = setup()
    expect((await manager.state('c2')).device?.udid).toBe('FAUX-1')
    await vi.waitFor(() =>
      expect(states.some((s) => s.conversationId === 'c2' && s.screen !== null)).toBe(true)
    )
    helper.failNextDown()
    await expect(manager.touch('c1', 'down', { x: 5, y: 5 })).rejects.toThrow()
    states.length = 0
    // Rotation retenue chez l'aide : c2 apprend qu'elle a commencé par `turn()` lui-même, avant
    // tout écran changé venu de l'aide (relecture 346, m3).
    helper.holdTurns()
    const turning = manager.rotate('c1', 'left')
    await vi.waitFor(() =>
      expect(states.some((s) => s.conversationId === 'c2' && s.turning)).toBe(true)
    )
    helper.releaseTurns()
    await turning
    // Fin de la rotation dite à c2 aussi (écran tourné), avant de fermer la conversation.
    await vi.waitFor(() =>
      expect(
        states.some(
          (s) => s.conversationId === 'c2' && !s.turning && s.orientation?.rotation === 270
        )
      ).toBe(true)
    )
    // Conversation supprimée ou archivée (relecture 346, m2) : plus prévenue, rien gardé d'elle.
    manager.forgetConversation('c2')
    states.length = 0
    helper.changeScreen({ rotation: 0 })
    await vi.waitFor(() => expect(states.some((s) => s.conversationId === 'c1')).toBe(true))
    expect(states.some((s) => s.conversationId === 'c2')).toBe(false)
  })
  it('oubliée pendant la lecture de son état : rien n’est remémorisé pour elle (346)', async () => {
    const { manager, helper, states } = setup()
    await manager.state('c1')
    const reading = manager.state('c2')
    manager.forgetConversation('c2')
    await reading
    states.length = 0
    helper.changeScreen({ rotation: 90 })
    await vi.waitFor(() => expect(states.some((s) => s.conversationId === 'c1')).toBe(true))
    expect(states.some((s) => s.conversationId === 'c2')).toBe(false)
  })
})

describe('écran principal illisible (relecture 343, m3)', () => {
  it('Duo dont l’écran allumé n’a pas pu être lu : ni écran ni posture supposés', () => {
    const orientation = new SimulatorOrientation()
    expect(
      orientation.displaysView('D', { width: 466, height: 678, rotation: 0, displays: 2 })
    ).toEqual({})
  })
})
