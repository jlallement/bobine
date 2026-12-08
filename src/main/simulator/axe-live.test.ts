import { describe, expect, it, vi } from 'vitest'
import { AxeDriver } from './axe-driver'
import {
  AxeLiveTouch,
  axeJsonCommand,
  HidBrokers,
  type AxeCommand,
  type BrokerDeps
} from './axe-live'
import { driverContractSuite } from './driver-contract.testing'
import type { Run } from './run'

/** Doigt en direct avec AXe 2.0.4 et ses `hid-broker` (fiche 336), sans simulateur. */

const SCREEN = { activeScreen: { id: 1, uuid: 'SCREEN-UUID' } }

/** Faux `axe --output json` : écran actif, jetons de contact, gestes reçus. */
function fakeAxe(delayMs = 0) {
  const touches: string[] = []
  const commands: string[][] = []
  let failNextDown = false
  let tokens = 0
  const command: AxeCommand = async (_udid, args) => {
    commands.push(args)
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs))
    if (args[0] === 'displays') return { data: { result: SCREEN } }
    const at = `${args[2]},${args[4]}`
    const token = args.includes('--contact-token')
    expect(args).toEqual(expect.arrayContaining(['--input-mode', 'selected', '--screen-id', '1']))
    if (args.includes('--up')) {
      touches.push(`up ${at}`)
      return { data: { result: {} } }
    }
    if (token) {
      touches.push(`move ${at}`)
      return { data: { result: {} } }
    }
    if (failNextDown) {
      failNextDown = false
      throw new Error('AXe touch : refused')
    }
    touches.push(`down ${at}`)
    return { data: { result: { token: `T${++tokens}` } } }
  }
  return { command, touches, commands, failDown: () => void (failNextDown = true) }
}

const noBrokers: BrokerDeps = {
  ps: async () => '',
  terminate: () => false,
  note: () => {},
  tracked: () => false,
  forget: () => {}
}

const run: Run = async () => ({ code: 0, stdout: Buffer.from('v2.0.4'), stderr: '' })

/** Faux `axe` des commandes ponctuelles : frappes reçues par `key-sequence` et `key-combo`. */
function keyRecorder() {
  const keys: string[] = []
  const commands: string[][] = []
  const recording: Run = async (_file, args) => {
    commands.push(args)
    const value = (flag: string) => args[args.indexOf(flag) + 1] ?? ''
    if (args[0] === 'key-sequence') {
      for (const code of value('--keycodes').split(',')) keys.push(`${code}:0`)
    } else if (args[0] === 'key-combo') {
      const mods = value('--modifiers').split(',')
      keys.push(
        `${value('--key')}:${(mods.includes('225') ? 1 : 0) | (mods.includes('226') ? 2 : 0)}`
      )
    }
    return { code: 0, stdout: Buffer.from('v2.0.4'), stderr: '' }
  }
  return { keys, commands, run: recording }
}

for (const delay of [0, 5]) {
  driverContractSuite(`AXe 2.0.4 (commandes de ${delay} ms)`, () => {
    const axe = fakeAxe(delay)
    const recorder = keyRecorder()
    return {
      driver: new AxeDriver(recorder.run, '/vendor/axe/axe', {
        command: axe.command,
        brokers: noBrokers
      }),
      udid: 'U1',
      touches: () => axe.touches,
      failNextDown: axe.failDown,
      keys: () => recorder.keys
    }
  })
}

describe('AxeLiveTouch', () => {
  it('écran actif lu une fois, puis relu après un appui raté', async () => {
    const axe = fakeAxe()
    const live = new AxeLiveTouch(axe.command)
    await live.down('U1', { x: 1, y: 1 })
    await live.up('U1', { x: 1, y: 1 })
    await live.down('U1', { x: 2, y: 2 })
    await live.up('U1', { x: 2, y: 2 })
    expect(axe.commands.filter((c) => c[0] === 'displays')).toHaveLength(1)
    axe.failDown()
    await expect(live.down('U1', { x: 3, y: 3 })).rejects.toThrow('refused')
    await live.down('U1', { x: 4, y: 4 })
    expect(axe.commands.filter((c) => c[0] === 'displays')).toHaveLength(2)
  })

  it('prepare lit l’écran d’avance : l’appui suivant ne l’attend plus', async () => {
    const axe = fakeAxe()
    const live = new AxeLiveTouch(axe.command)
    live.prepare('U1')
    live.prepare('U1')
    await live.down('U1', { x: 1, y: 1 })
    expect(axe.commands.map((c) => c[0])).toEqual(['displays', 'touch'])
  })

  it('doigt oublié sans nouvelles : relevé seul après le délai', async () => {
    vi.useFakeTimers()
    try {
      const axe = fakeAxe()
      const live = new AxeLiveTouch(axe.command, { idleMs: 1000 })
      await live.down('U1', { x: 5, y: 5 })
      live.move('U1', { x: 5, y: 40 })
      await vi.advanceTimersByTimeAsync(1500)
      expect(axe.touches).toEqual(['down 5,5', 'move 5,40', 'up 5,40'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('les durées des étapes sont rendues (journal, banc)', async () => {
    const axe = fakeAxe()
    const timings: string[] = []
    const live = new AxeLiveTouch(axe.command, { onTiming: (phase) => timings.push(phase) })
    await live.down('U1', { x: 1, y: 1 })
    live.move('U1', { x: 1, y: 9 })
    await live.up('U1', { x: 1, y: 9 })
    expect(timings).toEqual(['down', 'move', 'up'])
  })
})

describe('axeJsonCommand', () => {
  it('rend la réponse JSON ; une erreur d’AXe devient son message', async () => {
    const ok: Run = async () => ({
      code: 0,
      stdout: Buffer.from(JSON.stringify({ didError: false, data: { result: SCREEN } })),
      stderr: ''
    })
    await expect(axeJsonCommand(ok, '/axe')('U1', ['displays'])).resolves.toMatchObject({
      data: { result: SCREEN }
    })
    const ko: Run = async () => ({
      code: 1,
      stdout: Buffer.from(JSON.stringify({ didError: true, error: { message: 'screen changed' } })),
      stderr: 'Error: screen changed'
    })
    await expect(axeJsonCommand(ko, '/axe')('U1', ['touch'])).rejects.toThrow(
      'AXe touch : screen changed'
    )
  })
})

describe('HidBrokers', () => {
  const BIN = '/Applications/Bobine.app/Contents/Resources/axe/axe'
  const psLine = (pid: number, pgid: number, start: string, command: string) =>
    `${pid} 1 ${pgid} Tue ${start} ${command}`
  const broker = (pid: number, start = 'Dec  8 07:10:00 2026') =>
    psLine(pid, pid, start, `${BIN} hid-broker --selected --udid U1`)

  const deps = (ps: string[]) => {
    const noted: number[] = []
    const terminated: number[] = []
    const forgotten: number[] = []
    let i = 0
    const d: BrokerDeps = {
      ps: async () => ps[Math.min(i++, ps.length - 1)] ?? '',
      terminate: (pgid) => (terminated.push(pgid), true),
      note: (e) => noted.push(e.pid),
      tracked: (pid) => noted.includes(pid) && !forgotten.includes(pid),
      forget: (pid) => forgotten.push(pid)
    }
    return { d, noted, terminated, forgotten }
  }

  it('retrouvé par ps après un appui et noté au registre, une seule fois', async () => {
    const t = deps([[psLine(10, 10, 'Dec  8 07:00:00 2026', 'electron'), broker(42)].join('\n')])
    const brokers = new HidBrokers(BIN, t.d)
    await brokers.seen('U1')
    await brokers.seen('U1')
    expect(t.noted).toEqual([42])
  })

  it('broker relancé par AXe après la sortie du premier : le nouveau est noté et arrêté (revue 336, M3)', async () => {
    const later = 'Dec  8 07:40:00 2026'
    const t = deps([broker(42), broker(57, later), broker(57, later)])
    const brokers = new HidBrokers(BIN, t.d)
    await brokers.seen('U1')
    // Le premier s'arrête seul (inactivité) ; AXe en relance un au prochain appui.
    await brokers.seen('U1')
    expect(t.noted).toEqual([42, 57])
    expect(t.forgotten).toContain(42)
    expect(await brokers.stop()).toBe(1)
    expect(t.terminated).toEqual([57])
  })

  it('commande ponctuelle (appui, frappe…) : son broker est noté et arrêté avec le moteur (fiche 337)', async () => {
    const t = deps([broker(42), broker(42)])
    const driver = new AxeDriver(run, BIN, { command: fakeAxe().command, brokers: t.d })
    await driver.tap('U1', { x: 1, y: 1 })
    await vi.waitFor(() => expect(t.noted).toEqual([42]))
    driver.dispose()
    await vi.waitFor(() => expect(t.terminated).toEqual([42]))
  })

  it('moteur arrêté pendant un appui : le broker de cet appui est arrêté aussitôt noté (fiche 337)', async () => {
    const t = deps([broker(42), broker(42)])
    let finish: (() => void) | undefined
    const slowRun: Run = (file, args, options) =>
      args.includes('tap')
        ? new Promise((r) => (finish = () => r({ code: 0, stdout: Buffer.from(''), stderr: '' })))
        : run(file, args, options)
    const driver = new AxeDriver(slowRun, BIN, { command: fakeAxe().command, brokers: t.d })
    const tap = driver.tap('U1', { x: 1, y: 1 })
    await vi.waitFor(() => expect(finish).toBeDefined())
    driver.dispose()
    finish?.()
    await tap
    await vi.waitFor(() => expect(t.terminated).toEqual([42]))
  })

  it('commande ponctuelle en échec : son broker est cherché et arrêté aussitôt (revue 337)', async () => {
    const t = deps([broker(42), broker(42)])
    const failing: Run = async (file, args, options) =>
      args.includes('tap')
        ? { code: 1, stdout: Buffer.from(''), stderr: 'Error: HID refused' }
        : run(file, args, options)
    const driver = new AxeDriver(failing, BIN, { command: fakeAxe().command, brokers: t.d })
    await expect(driver.tap('U1', { x: 1, y: 1 })).rejects.toThrow()
    await vi.waitFor(() => expect(t.terminated).toEqual([42]))
  })

  it('arrêt pendant une recherche : la recherche finit, puis son broker est arrêté (fiche 337)', async () => {
    let release: (out: string) => void = () => {}
    const slow = deps([broker(42)])
    let first = true
    slow.d.ps = () =>
      first
        ? ((first = false), new Promise<string>((r) => (release = r)))
        : Promise.resolve(broker(42))
    const brokers = new HidBrokers(BIN, slow.d)
    void brokers.seen('U1')
    const stopped = brokers.stop()
    release(broker(42))
    expect(await stopped).toBe(1)
    expect(slow.terminated).toEqual([42])
  })

  it('un autre appareil, une autre commande : pas noté', async () => {
    const t = deps([
      psLine(43, 43, 'Dec  8 07:10:00 2026', `${BIN} hid-broker --selected --udid U2`)
    ])
    await new HidBrokers(BIN, t.d).seen('U1')
    expect(t.noted).toEqual([])
  })

  it('arrêté par groupe après vérification ; pid repris par un autre : laissé', async () => {
    const same = deps([broker(42), broker(42)])
    const brokers = new HidBrokers(BIN, same.d)
    await brokers.seen('U1')
    expect(await brokers.stop()).toBe(1)
    expect(same.terminated).toEqual([42])
    expect(same.forgotten).toEqual([42])

    const reused = deps([broker(42), psLine(42, 42, 'Dec  8 09:00:00 2026', '/usr/bin/other')])
    const again = new HidBrokers(BIN, reused.d)
    await again.seen('U1')
    expect(await again.stop()).toBe(0)
    expect(reused.terminated).toEqual([])
  })
})
