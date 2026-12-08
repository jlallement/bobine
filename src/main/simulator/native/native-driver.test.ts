import { describe, expect, it, vi } from 'vitest'
import { driverContractSuite } from '../driver-contract.testing'
import { DriverStartError } from '../driver'
import type { Run } from '../run'
import { FakeHelper } from './fake-helper.testing'
import { helperCommand, NativeDriver, type NativeDriverOptions } from './native-driver'

const UDID = 'FAUX-337'
const helper = {
  binary: '/vendor/sim-helper/bobine-sim-helper',
  sandbox: '/vendor/sim-helper/sandbox.sb'
}

const versionRun: Run = () =>
  Promise.resolve({ code: 0, stdout: Buffer.from('{"helper":"0.2.0","protocol":2}\n'), stderr: '' })

function make(fake = new FakeHelper(), options: Partial<NativeDriverOptions> = {}) {
  const driver = new NativeDriver({
    helper,
    coreSimulator: '1174.21',
    platform: 'darwin',
    run: versionRun,
    tempDir: '/tmp/bobine-sim-helper-test',
    spawn: fake.spawn,
    terminate: fake.terminate,
    ...options
  })
  return { driver, fake }
}

driverContractSuite('moteur natif (fausse aide)', () => {
  const { driver, fake } = make()
  return {
    driver,
    udid: UDID,
    touches: () => fake.touches,
    failNextDown: () => fake.failNextDown(),
    keys: () => fake.keys,
    screen: { show: (roots) => void (fake.uiScreen = roots), taps: () => fake.taps }
  }
})

describe('moteur natif : disponibilité', () => {
  it('Xcode < 27 : pas disponible, avec la raison, et AXe intact (rien n’est lancé)', async () => {
    const { driver, fake } = make(undefined, { coreSimulator: '1051.17' })
    expect(driver.unavailable()).toBe('needsXcode27')
    const check = await driver.check()
    expect(check).toEqual({ ok: false, problem: 'unavailable', detail: 'needsXcode27' })
    expect(driver.problemForAgent(check)).toContain('Xcode 27')
    await expect(driver.tap(UDID, { x: 1, y: 1 })).rejects.toThrow(/Xcode 27/)
    expect(fake.children).toHaveLength(0)
  })

  it('aide pas construite : `missing` ; hors Mac aussi', async () => {
    expect(make(undefined, { helper: undefined }).driver.unavailable()).toBe('missing')
    await expect(make(undefined, { helper: undefined }).driver.check()).resolves.toEqual({
      ok: false,
      problem: 'missing'
    })
    expect(make(undefined, { platform: 'linux' }).driver.unavailable()).toBe('missing')
  })

  it('CoreSimulator illisible : disponible, et l’aide qui dit `needs-xcode-27` désactive l’appareil', async () => {
    const fake = new FakeHelper()
    fake.options.greeting = { fatal: 'needs-xcode-27' }
    const { driver } = make(fake, { coreSimulator: undefined })
    expect(driver.unavailable()).toBeUndefined()
    await expect(driver.tap(UDID, { x: 1, y: 1 })).rejects.toThrow(/needs-xcode-27/)
    await expect(driver.tap(UDID, { x: 1, y: 1 })).rejects.toThrow(/Xcode 27/)
    expect(fake.children).toHaveLength(1)
  })

  it('version du protocole inconnue : `too-old`', async () => {
    const run: Run = () =>
      Promise.resolve({
        code: 0,
        stdout: Buffer.from('{"helper":"9.0.0","protocol":9}'),
        stderr: ''
      })
    await expect(make(undefined, { run }).driver.check()).resolves.toEqual({
      ok: false,
      problem: 'too-old',
      version: '9.0.0'
    })
  })
})

describe('moteur natif : attente de l’image après un geste (aide qui rend la main)', () => {
  /** Le toucher est-il rendu ? (sondé sans attendre) */
  const watch = (promise: Promise<void>) => {
    const state = { done: false }
    void promise.then(() => (state.done = true))
    return state
  }

  it('l’écran change au bout de 15 ms : le toucher rend la main à ce moment-là, pas avant', async () => {
    const fake = new FakeHelper()
    fake.screen = { mode: 'changed', afterMs: 15 }
    const { driver } = make(fake)
    await driver.tap(UDID, { x: 10, y: 20 }) // lancement de l'aide
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const tap = watch(driver.tap(UDID, { x: 10, y: 20 }))
      await vi.advanceTimersByTimeAsync(14)
      expect(tap.done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(tap.done).toBe(true)
      expect(fake.requests.filter((r) => r.op === 'tap').at(-1)).toMatchObject({
        x: 10,
        y: 20,
        hold: 0
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('l’écran ne change pas : le toucher rend la main au bout de l’attente bornée (100 ms), sans erreur', async () => {
    const fake = new FakeHelper()
    fake.screen = { mode: 'unchanged' }
    const { driver } = make(fake)
    await driver.tap(UDID, { x: 1, y: 1 })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const tap = watch(driver.tap(UDID, { x: 1, y: 1 }))
      await vi.advanceTimersByTimeAsync(99)
      expect(tap.done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(tap.done).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('moteur natif : vie de l’aide', () => {
  /** `xcode-select -p` lent : la promesse rendue se résout à la main. */
  const slowXcode = () => {
    let resolve: (dir: string) => void = () => {}
    const calls: number[] = []
    const developerDir = () => {
      calls.push(1)
      return new Promise<string | undefined>((r) => (resolve = r))
    }
    return {
      developerDir,
      calls,
      release: () => resolve('/Applications/Xcode.app/Contents/Developer')
    }
  }

  it('lancement lent (xcode-select) : flux et doigt posé en même temps → une seule aide (revue 337, M1)', async () => {
    const xcode = slowXcode()
    const { driver, fake } = make(undefined, { developerDir: xcode.developerDir })
    const ends: string[] = []
    const video = driver.video(
      UDID,
      { pixels: null },
      { frame: () => {}, end: (r) => ends.push(r) }
    )
    const down = driver.touchDown(UDID, { x: 5, y: 5 })
    await new Promise((r) => setImmediate(r))
    xcode.release()
    await down
    await driver.touchUp(UDID, { x: 5, y: 5 })
    await vi.waitFor(() => expect(fake.requests.map((r) => r.op)).toContain('videoStart'))
    expect(fake.children).toHaveLength(1)
    expect(xcode.calls).toHaveLength(1)
    video?.stop()
    driver.dispose()
    await new Promise((r) => setImmediate(r))
    expect(fake.children.every((c) => c.exitCode !== null)).toBe(true)
    expect(ends).toEqual([])
  })

  it('appareil oublié pendant le lancement : aucune aide ne reste (revue 337, M1)', async () => {
    const xcode = slowXcode()
    const { driver, fake } = make(undefined, { developerDir: xcode.developerDir })
    const tap = driver.tap(UDID, { x: 1, y: 1 })
    await new Promise((r) => setImmediate(r))
    driver.forget(UDID)
    xcode.release()
    await expect(tap).rejects.toThrow(/forgotten/)
    // Pas un échec de démarrage du moteur : « Automatique » ne bascule pas pour si peu (fiche 339).
    await expect(tap).rejects.not.toBeInstanceOf(DriverStartError)
    await new Promise((r) => setImmediate(r))
    expect(fake.children.filter((c) => c.exitCode === null)).toHaveLength(0)
  })

  it('flux arrêté pendant le lancement : l’aide lancée s’arrête quand même à l’inactivité (revue 337, M1)', async () => {
    const xcode = slowXcode()
    const { driver, fake } = make(undefined, { developerDir: xcode.developerDir, idleStopMs: 20 })
    const video = driver.video(UDID, { pixels: null }, { frame: () => {}, end: () => {} })
    await new Promise((r) => setImmediate(r))
    video?.stop()
    xcode.release()
    await vi.waitFor(() => expect(fake.children[0]?.exitCode).not.toBeNull())
  })

  it('commande : sous sandbox-exec avec son profil et TMP, Xcode choisi passé (revue 337, M2b)', () => {
    const xcode = '/Applications/Xcode.app/Contents/Developer'
    expect(helperCommand(helper, UDID, xcode, '/tmp/aide')).toEqual([
      '/usr/bin/sandbox-exec',
      '-f',
      '/vendor/sim-helper/sandbox.sb',
      '-D',
      'TMP=/tmp/aide',
      '/vendor/sim-helper/bobine-sim-helper',
      '--udid',
      UDID,
      '--developer-dir',
      xcode
    ])
    // Sans profil (aide imposée par BOBINE_SIM_HELPER), ni Xcode connu : l'aide seule.
    expect(
      helperCommand({ binary: '/x/aide', sandbox: undefined }, UDID, undefined, '/tmp/aide')
    ).toEqual(['/x/aide', '--udid', UDID])
  })

  it('une aide par appareil, gardée entre les gestes', async () => {
    const { driver, fake } = make()
    await driver.tap(UDID, { x: 1, y: 1 })
    await driver.swipe(UDID, { x: 1, y: 1 }, { x: 1, y: 50 }, 0.2)
    await driver.typeKeys(UDID, 'abc')
    await driver.button(UDID, 'home')
    await driver.paste(UDID)
    expect(fake.children).toHaveLength(1)
    expect(fake.requests.map((r) => r.op)).toEqual(['tap', 'swipe', 'typeKeys', 'button', 'paste'])
  })

  it('aide muette deux fois de suite : arrêtée (groupe), requêtes en attente rejetées', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const fake = new FakeHelper()
      fake.screen = { mode: 'changed', afterMs: 0 }
      const { driver } = make(fake)
      await driver.tap(UDID, { x: 1, y: 1 })
      fake.silentOps.add('tap')
      const first = driver.tap(UDID, { x: 1, y: 1 })
      const second = driver.tap(UDID, { x: 1, y: 1 })
      const third = driver.tap(UDID, { x: 1, y: 1 })
      const settled = Promise.allSettled([first, second, third])
      await vi.advanceTimersByTimeAsync(6000)
      const results = await settled
      expect(results.every((r) => r.status === 'rejected')).toBe(true)
      expect(fake.terminated).toEqual([fake.children[0]?.pid])
    } finally {
      vi.useRealTimers()
    }
  })

  it('aide tombée : relancée à la requête suivante, 3 fois par minute au plus', async () => {
    let now = 1_000_000
    const fake = new FakeHelper()
    const { driver } = make(fake, { now: () => now })
    await driver.tap(UDID, { x: 1, y: 1 })
    for (let i = 0; i < 3; i++) {
      const exited = new Promise((resolve) => fake.current?.once('exit', resolve))
      fake.crash(`crash ${i}`)
      await exited
      now += 1000
      if (i < 2) await driver.tap(UDID, { x: 1, y: 1 })
    }
    expect(fake.children).toHaveLength(3)
    await expect(driver.tap(UDID, { x: 1, y: 1 })).rejects.toThrow(/3 times in a minute/)
    // L'appareil redémarre (`forget`) : le moteur sert de nouveau.
    driver.forget(UDID)
    await driver.tap(UDID, { x: 1, y: 1 })
    expect(fake.children).toHaveLength(4)
  })

  it('sortie de l’aide pendant une requête : rejet avec la dernière ligne de son journal', async () => {
    const fake = new FakeHelper()
    const { driver } = make(fake)
    await driver.tap(UDID, { x: 1, y: 1 })
    fake.silentOps.add('tap')
    const pending = driver.tap(UDID, { x: 1, y: 1 })
    await new Promise((r) => setImmediate(r))
    fake.crash('dtuhidd went away')
    await expect(pending).rejects.toThrow(/exited \(code 1\).*dtuhidd went away/)
  })

  it('message illisible au démarrage : l’aide est arrêtée et la requête rejetée', async () => {
    const fake = new FakeHelper()
    fake.options.greeting = 'garbage'
    const { driver } = make(fake)
    await expect(driver.tap(UDID, { x: 1, y: 1 })).rejects.toThrow(/unreadable/)
    expect(fake.terminated).toHaveLength(1)
  })

  it('version de protocole inconnue au démarrage : refus', async () => {
    const fake = new FakeHelper()
    fake.options.greeting = { protocol: 9 }
    const { driver } = make(fake)
    await expect(driver.tap(UDID, { x: 1, y: 1 })).rejects.toThrow(/protocol 9/)
  })

  it('aide muette au démarrage : délai de 10 s, puis arrêt', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const fake = new FakeHelper()
      fake.options.greeting = 'silent'
      const { driver } = make(fake)
      const tap = driver.tap(UDID, { x: 1, y: 1 })
      const result = expect(tap).rejects.toThrow(/did not start within 10 s/)
      await vi.advanceTimersByTimeAsync(10_001)
      await result
      expect(fake.terminated).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('arrêt après 5 min sans requête ni flux ; pas pendant un flux', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const fake = new FakeHelper()
      fake.screen = { mode: 'changed', afterMs: 0 }
      const { driver } = make(fake, { idleStopMs: 1000 })
      await driver.tap(UDID, { x: 1, y: 1 })
      const video = driver.video(UDID, { pixels: null }, { frame: () => {}, end: () => {} })
      await vi.advanceTimersByTimeAsync(5000)
      expect(fake.current?.exitCode).toBeNull()
      video?.stop()
      await vi.advanceTimersByTimeAsync(1001)
      await new Promise((r) => setImmediate(r))
      expect(fake.current?.exitCode).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('dispose : l’aide s’arrête, et le moteur resservira', async () => {
    const { driver, fake } = make()
    await driver.tap(UDID, { x: 1, y: 1 })
    driver.dispose()
    await new Promise((r) => setImmediate(r))
    expect(fake.children[0]?.exitCode).not.toBeNull()
    await driver.tap(UDID, { x: 1, y: 1 })
    expect(fake.children).toHaveLength(2)
  })
})

describe('moteur natif : longue saisie', () => {
  it('1 200 caractères : découpés en morceaux bornés, chacun son délai, l’aide vit (revue 337)', async () => {
    const { driver, fake } = make()
    const text = 'abcdefghij'.repeat(120)
    await driver.typeKeys(UDID, text)
    const typed = fake.requests.filter((r) => r.op === 'typeKeys').map((r) => String(r['text']))
    expect(typed.join('')).toBe(text)
    expect(typed.length).toBeGreaterThan(1)
    expect(Math.max(...typed.map((t) => t.length))).toBeLessThanOrEqual(200)
    expect(fake.children).toHaveLength(1)
    expect(fake.current?.exitCode).toBeNull()
  })

  it('un caractère hors BMP n’est pas coupé en deux entre deux morceaux', async () => {
    const { driver, fake } = make()
    const text = 'a'.repeat(199) + '😀' + 'b'
    await driver.typeKeys(UDID, text)
    const typed = fake.requests.filter((r) => r.op === 'typeKeys').map((r) => String(r['text']))
    expect(typed.join('')).toBe(text)
    expect(typed.every((t) => !/[\uD800-\uDBFF]$/.test(t))).toBe(true)
  })
})

describe('moteur natif : frappes selon la disposition (fiche 338)', () => {
  const plain = (usage: number) => ({ usage, shift: false, option: false })

  it('morceaux de 200 frappes au plus, ordre et modificateurs gardés à la frontière', async () => {
    const { driver, fake } = make()
    // Touche morte avec modificateurs (⌥⇧& de « É ») en 200e, sa lettre (⇧E) en 201e.
    const strokes = [
      ...Array.from({ length: 199 }, () => plain(0x04)),
      { usage: 0x1e, shift: true, option: true },
      { usage: 0x08, shift: true, option: false },
      ...Array.from({ length: 250 }, () => plain(0x05))
    ]
    await driver.typeStrokes(UDID, strokes)
    const sent = fake.requests
      .filter((r) => r.op === 'typeKeys')
      .map((r) => String(r['keys']).split(' '))
    expect(sent.map((keys) => keys.length)).toEqual([200, 200, 51])
    expect(sent[0]?.at(-1)).toBe('30:3')
    expect(sent[1]?.[0]).toBe('8:1')
    expect(fake.keys).toEqual(
      strokes.map((s) => `${s.usage}:${(s.shift ? 1 : 0) + (s.option ? 2 : 0)}`)
    )
  })
})

describe('moteur natif : écran', () => {
  it('second flux du même appareil : le premier finit avec sa raison (revue 337)', async () => {
    const { driver, fake } = make()
    const ends: string[] = []
    driver.video(UDID, { pixels: null }, { frame: () => {}, end: (r) => ends.push(`1 ${r}`) })
    await vi.waitFor(() =>
      expect(fake.requests.filter((r) => r.op === 'videoStart')).toHaveLength(1)
    )
    driver.video(UDID, { pixels: null }, { frame: () => {}, end: (r) => ends.push(`2 ${r}`) })
    await vi.waitFor(() =>
      expect(fake.requests.filter((r) => r.op === 'videoStart')).toHaveLength(2)
    )
    expect(ends).toEqual(['1 Another stream of this device started'])
  })

  it('flux : images de l’aide vers le panneau, fin dite une fois si l’aide tombe', async () => {
    const { driver, fake } = make()
    const frames: Buffer[] = []
    const ends: string[] = []
    driver.video(UDID, { pixels: null }, { frame: (j) => frames.push(j), end: (r) => ends.push(r) })
    await vi.waitFor(() => expect(fake.requests.some((r) => r.op === 'videoStart')).toBe(true))
    const start = fake.requests.find((r) => r.op === 'videoStart')
    expect(start).toMatchObject({ fps: 30, scale: 0.5, quality: 0.7 })
    fake.frame(Number(start?.['stream']), Buffer.from('IMG1'))
    fake.frame(999, Buffer.from('AUTRE'))
    await vi.waitFor(() => expect(frames.map(String)).toEqual(['IMG1']))
    fake.crash('gone')
    await vi.waitFor(() => expect(ends).toHaveLength(1))
    expect(ends[0]).toMatch(/gone/)
  })

  it('flux arrêté : plus d’image, pas de fin, `videoStop` envoyé', async () => {
    const { driver, fake } = make()
    const frames: Buffer[] = []
    const ends: string[] = []
    const handle = driver.video(
      UDID,
      { pixels: null },
      { frame: (j) => frames.push(j), end: (r) => ends.push(r) }
    )
    await vi.waitFor(() => expect(fake.requests.some((r) => r.op === 'videoStart')).toBe(true))
    handle?.stop()
    fake.frame(1, Buffer.from('TARD'))
    await vi.waitFor(() => expect(fake.requests.some((r) => r.op === 'videoStop')).toBe(true))
    expect(frames).toEqual([])
    expect(ends).toEqual([])
  })

  it('capture en JPEG par l’aide', async () => {
    const { driver } = make()
    await expect(driver.screenshot(UDID)).resolves.toEqual(Buffer.from('JPEG'))
  })
})

describe('moteur natif : lecture de l’écran par l’aide (fiche 340)', () => {
  it('describe : l’arbre rendu par l’aide, sans AXe', async () => {
    const { driver, fake } = make()
    fake.uiScreen = [
      {
        type: 'Application',
        role: 'AXApplication',
        AXLabel: ' ',
        frame: { x: 0, y: 0, width: 402, height: 874 },
        children: [
          {
            type: 'Button',
            role: 'AXButton',
            AXLabel: 'OK',
            AXUniqueId: 'ok',
            enabled: true,
            frame: { x: 10, y: 20, width: 100, height: 40 },
            children: []
          }
        ]
      }
    ]
    const roots = await driver.describe(UDID)
    expect(roots[0]?.frame).toEqual({ x: 0, y: 0, width: 402, height: 874 })
    expect(roots[0]?.children?.[0]).toMatchObject({
      AXLabel: 'OK',
      AXUniqueId: 'ok',
      enabled: true
    })
    expect(fake.requests.map((r) => r.op)).toEqual(['describe'])
  })

  it('describe : une réponse qui n’a pas la forme attendue est refusée, jamais crue à moitié', async () => {
    const { driver, fake } = make()
    for (const bad of [
      { not: 'an array' },
      [{ AXLabel: 3 }],
      [{ frame: { x: 0, y: 0, width: 'large', height: 1 } }],
      [{ children: [{ enabled: 'yes' }] }]
    ]) {
      fake.uiScreen = bad
      await expect(driver.describe(UDID)).rejects.toThrow(/unreadable screen description/)
    }
  })

  it('describe : le refus de l’aide (service muet) va à l’agent tel quel', async () => {
    const { driver, fake } = make()
    fake.describeError = {
      code: 'accessibility-timeout',
      message: "The simulator's accessibility service did not answer within 5 s"
    }
    await expect(driver.describe(UDID)).rejects.toThrow(/did not answer within 5 s/)
  })

  it('tapLabel : le premier élément de ce libellé qui a une taille, touché en son centre', async () => {
    const { driver, fake } = make()
    fake.uiScreen = [
      {
        type: 'Application',
        frame: { x: 0, y: 0, width: 402, height: 874 },
        children: [
          { AXLabel: 'Envoyer', frame: { x: 0, y: 0, width: 0, height: 0 } },
          { AXLabel: 'envoyer', frame: { x: 0, y: 0, width: 50, height: 50 } },
          { AXLabel: 'Envoyer', frame: { x: 100, y: 200, width: 80, height: 40 } },
          { AXLabel: 'Envoyer', frame: { x: 300, y: 300, width: 10, height: 10 } }
        ]
      }
    ]
    await driver.tapLabel(UDID, 'Envoyer')
    const tap = fake.requests.find((r) => r.op === 'tap')
    expect([tap?.['x'], tap?.['y']]).toEqual([140, 220])
  })

  it('tapLabel : libellé absent → refus qui le dit, rien n’est touché', async () => {
    const { driver, fake } = make()
    await expect(driver.tapLabel(UDID, 'Absent')).rejects.toThrow(
      /No element labelled "Absent".*ios_describe/
    )
    expect(fake.requests.map((r) => r.op)).toEqual(['describe'])
  })

  it('aide qui ne démarre pas : la lecture rejette par une DriverStartError (repli possible, fiche 339)', async () => {
    const fake = new FakeHelper()
    fake.options.greeting = { fatal: 'not-booted' }
    const { driver } = make(fake)
    await expect(driver.tapLabel(UDID, 'OK')).rejects.toBeInstanceOf(DriverStartError)
    expect(fake.touches).toEqual([])
  })
})

describe('moteur natif : oubli de l’appareil', () => {
  it('doigt posé : relevé au dernier point par l’aide en place, puis l’aide s’arrête sans relance', async () => {
    const { driver, fake } = make()
    await driver.touchDown(UDID, { x: 3, y: 3 })
    driver.touchMove(UDID, { x: 3, y: 9 })
    driver.forget(UDID)
    await vi.waitFor(() => expect(fake.children[0]?.exitCode).not.toBeNull())
    expect(fake.touches.at(-1)).toBe('up 3,9')
    expect(fake.children).toHaveLength(1)
  })
})

describe('moteur natif : échec de démarrage, distingué d’un geste raté (fiche 339)', () => {
  const startFailures: Array<[string, () => { driver: NativeDriver; fake: FakeHelper }]> = [
    ['Xcode < 27', () => make(undefined, { coreSimulator: '1051.17' })],
    [
      'l’aide dit `needs-xcode-27`',
      () => {
        const fake = new FakeHelper()
        fake.options.greeting = { fatal: 'needs-xcode-27' }
        return make(fake, { coreSimulator: undefined })
      }
    ],
    [
      'message illisible au démarrage',
      () => {
        const fake = new FakeHelper()
        fake.options.greeting = 'garbage'
        return make(fake)
      }
    ],
    [
      'protocole inconnu au démarrage',
      () => {
        const fake = new FakeHelper()
        fake.options.greeting = { protocol: 9 }
        return make(fake)
      }
    ]
  ]
  for (const [name, setup] of startFailures) {
    it(`${name} : DriverStartError, rien d’envoyé à l’appareil`, async () => {
      const { driver, fake } = setup()
      const error = await driver.tap(UDID, { x: 1, y: 1 }).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(DriverStartError)
      expect(fake.requests.filter((r) => r.op === 'tap')).toHaveLength(0)
    })
    it(`${name} : frappes (fiche 338) en DriverStartError, rien d’envoyé`, async () => {
      const { driver, fake } = setup()
      const strokes = [{ usage: 4, shift: false, option: false }]
      const error = await driver.typeStrokes(UDID, strokes).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(DriverStartError)
      expect(fake.requests.filter((r) => r.op === 'typeKeys')).toHaveLength(0)
    })
  }

  it('aide tombée 3 fois en une minute : DriverStartError', async () => {
    let now = 1_000_000
    const fake = new FakeHelper()
    const { driver } = make(fake, { now: () => now })
    await driver.tap(UDID, { x: 1, y: 1 })
    for (let i = 0; i < 3; i++) {
      const exited = new Promise((resolve) => fake.current?.once('exit', resolve))
      fake.crash(`crash ${i}`)
      await exited
      now += 1000
      if (i < 2) await driver.tap(UDID, { x: 1, y: 1 })
    }
    const error = await driver.tap(UDID, { x: 1, y: 1 }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DriverStartError)
  })

  it('aide tombée pendant le geste : erreur ordinaire (le geste a pu partir)', async () => {
    const fake = new FakeHelper()
    const { driver } = make(fake)
    await driver.tap(UDID, { x: 1, y: 1 })
    fake.silentOps.add('tap')
    const pending = driver.tap(UDID, { x: 1, y: 1 }).catch((e: unknown) => e)
    await new Promise((r) => setImmediate(r))
    fake.crash('dtuhidd went away')
    const error = await pending
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(DriverStartError)
  })

  it('flux dont l’aide ne démarre pas : la fin porte la DriverStartError', async () => {
    const fake = new FakeHelper()
    fake.options.greeting = 'garbage'
    const { driver } = make(fake)
    const ends: Array<{ reason: string; cause: unknown }> = []
    driver.video(
      UDID,
      { pixels: null },
      { frame: () => {}, end: (reason, cause) => ends.push({ reason, cause }) }
    )
    await vi.waitFor(() => expect(ends).toHaveLength(1))
    expect(ends[0]?.cause).toBeInstanceOf(DriverStartError)
    expect(ends[0]?.reason).toMatch(/unreadable/)
  })
})

describe('moteur natif : saisie en plusieurs morceaux (relecture 339, M1)', () => {
  type Call = (udid: string, op: string, args: unknown, timeoutMs?: number) => Promise<unknown>
  const typing = (outcomes: Array<'ok' | Error>) => {
    const { driver } = make()
    const sent: string[] = []
    let n = 0
    vi.spyOn(driver as unknown as { call: Call }, 'call').mockImplementation(
      async (_udid, op, args) => {
        const outcome = outcomes[n++] ?? 'ok'
        if (outcome !== 'ok') throw outcome
        sent.push(`${op} ${String((args as { text: string }).text.length)}`)
        return { id: n, ok: true }
      }
    )
    return { driver, sent }
  }
  const long = 'a'.repeat(450) // 3 morceaux : 200, 200, 50

  it('le 1er morceau ne démarre pas : DriverStartError (rien n’a été tapé, le geste peut être refait)', async () => {
    const { driver, sent } = typing([new DriverStartError('helper did not start')])
    const error = await driver.typeKeys(UDID, long).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DriverStartError)
    expect(sent).toEqual([])
  })

  it('le 2ᵉ morceau ne démarre pas : erreur ordinaire, car le 1er a été tapé (pas de rejeu)', async () => {
    const { driver, sent } = typing(['ok', new DriverStartError('helper did not start')])
    const error = await driver.typeKeys(UDID, long).catch((e: unknown) => e)
    expect(sent).toEqual(['typeKeys 200'])
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(DriverStartError)
    expect(String(error)).toMatch(/helper did not start/)
  })
})
