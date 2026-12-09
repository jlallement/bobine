/**
 * Moteur natif : lecture de l'écran par l'aide (fiche 340, ADR-0090) — réponse vérifiée, toucher
 * par libellé, refus de l'aide, repli sur AXe, arbre tronqué, lectures en file.
 */
import { describe, expect, it, vi } from 'vitest'
import { formatScreen } from '../axe'
import { DriverStartError, SCREEN_NOTE, type UiElement } from '../driver'
import type { Run } from '../run'
import { FakeHelper, HELPER_REFUSALS } from './fake-helper.testing'
import { NativeDriver, type NativeDriverOptions } from './native-driver'

const UDID = 'FAUX-340'
const helper = {
  binary: '/vendor/sim-helper/bobine-sim-helper',
  sandbox: '/vendor/sim-helper/sandbox.sb'
}

const versionRun: Run = () =>
  Promise.resolve({ code: 0, stdout: Buffer.from('{"helper":"0.4.0","protocol":4}\n'), stderr: '' })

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

const APP: UiElement[] = [
  {
    type: 'Application',
    role: 'AXApplication',
    AXLabel: 'Démo',
    frame: { x: 0, y: 0, width: 402, height: 874 },
    children: [{ type: 'Button', AXLabel: 'OK', frame: { x: 10, y: 20, width: 100, height: 40 } }]
  }
]

const notes = (roots: UiElement[]) =>
  (roots[0]?.children ?? []).filter((c) => c.type === SCREEN_NOTE).map((c) => c.AXLabel)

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

  it('tapLabel : le seul élément visible de ce libellé exact et de taille non nulle, en son centre', async () => {
    const { driver, fake } = make()
    fake.uiScreen = [
      {
        type: 'Application',
        frame: { x: 0, y: 0, width: 402, height: 874 },
        children: [
          { AXLabel: 'Envoyer', frame: { x: 0, y: 0, width: 0, height: 0 } },
          { AXLabel: 'envoyer', frame: { x: 0, y: 0, width: 50, height: 50 } },
          { AXLabel: 'Envoyer', frame: { x: 100, y: 200, width: 80, height: 40 } },
          { AXLabel: 'Envoyer', frame: { x: 300, y: 2000, width: 10, height: 10 } }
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

describe('moteur natif : repli de lecture sur AXe (fiche 340, revue M2)', () => {
  it('accessibilité jamais démarrée : AXe lit l’écran de cet appareil, l’agent le sait, l’aide n’est plus sollicitée', async () => {
    const fake = new FakeHelper()
    fake.describeError = HELPER_REFUSALS.unavailable
    const axe = { describe: vi.fn(() => Promise.resolve(APP)), dispose: vi.fn() }
    const { driver } = make(fake, { accessibilityFallback: () => axe })
    const roots = await driver.describe(UDID)
    expect(notes(roots)).toEqual([expect.stringMatching(/^Read by AXe/)])
    expect(roots[0]?.children?.at(-1)?.AXLabel).toBe('OK')
    // Toucher par libellé : lu par AXe, touché par l'aide, mêmes règles.
    await driver.tapLabel(UDID, 'OK')
    expect(fake.taps).toEqual(['tap 60,40'])
    expect(axe.describe).toHaveBeenCalledTimes(2)
    expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(1)
    driver.dispose()
    expect(axe.dispose).toHaveBeenCalled()
  })

  it('repli sur AXe, puis aide relancée : elle repose la question, lecture native de nouveau (revue MA2)', async () => {
    const fake = new FakeHelper()
    fake.uiScreen = APP
    fake.describeError = HELPER_REFUSALS.unavailable
    const axe = { describe: vi.fn(() => Promise.resolve(APP)) }
    const { driver } = make(fake, { accessibilityFallback: () => axe, idleStopMs: 20 })
    expect(notes(await driver.describe(UDID))).toEqual([expect.stringMatching(/^Read by AXe/)])
    expect(notes(await driver.describe(UDID))).toEqual([expect.stringMatching(/^Read by AXe/)])
    expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(1)
    // L'aide s'arrête (inactivité) ; l'accessibilité de l'appareil a fini par démarrer.
    await vi.waitFor(() => expect(fake.children[0]?.exitCode).not.toBeNull())
    fake.describeError = undefined
    const roots = await driver.describe(UDID)
    expect(notes(roots)).toEqual([])
    expect(fake.children).toHaveLength(2)
    expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(2)
    expect(axe.describe).toHaveBeenCalledTimes(2)
  })

  it('sans AXe : erreur claire, sans arbre', async () => {
    const fake = new FakeHelper()
    fake.describeError = HELPER_REFUSALS.unavailable
    const { driver } = make(fake, { accessibilityFallback: () => undefined })
    await expect(driver.describe(UDID)).rejects.toThrow(
      /not available on this simulator.*AXe.*not available: use ios_screenshot/
    )
  })

  it('« démarre encore » et « écran changé » ne basculent pas sur AXe', async () => {
    const fake = new FakeHelper()
    const axe = { describe: vi.fn(() => Promise.resolve(APP)) }
    const { driver } = make(fake, { accessibilityFallback: () => axe })
    fake.describeError = HELPER_REFUSALS.starting
    await expect(driver.describe(UDID)).rejects.toThrow(/still starting/)
    fake.describeError = HELPER_REFUSALS['screen-changed']
    await expect(driver.describe(UDID)).rejects.toThrow(/screen changed/)
    expect(axe.describe).not.toHaveBeenCalled()
  })
})

describe('moteur natif : arbre tronqué (fiche 340)', () => {
  it('l’aide dit combien d’éléments sont laissés de côté : l’agent le lit, sans référence à toucher', async () => {
    const { driver, fake } = make()
    fake.uiScreen = APP
    fake.describeTruncated = 7
    const roots = await driver.describe(UDID)
    expect(notes(roots)).toEqual([expect.stringMatching(/truncated: 7 elements not read/)])
    const formatted = formatScreen(roots, 10_000, () => 'ref')
    expect(formatted.lines[0]).toMatch(/^\[Screen tree truncated: 7 elements/)
    expect(formatted.lines[0]).not.toMatch(/ref/)
    fake.describeTruncated = 0
    expect(notes(await driver.describe(UDID))).toEqual([])
  })
})

describe('moteur natif : lectures en file (fiche 340, revue M5)', () => {
  it('deux lectures concurrentes sur un arbre lent : la seconde part à la fin de la première, aucune n’expire, l’aide vit', async () => {
    const { driver, fake } = make()
    fake.uiScreen = APP
    await driver.describe(UDID) // lancement de l'aide, minuteurs réels
    fake.requests.length = 0
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      fake.describeMs = 10_000 // deux lectures à la suite : 20 s, plus que le délai d'une (17 s)
      const first = driver.describe(UDID)
      const second = driver.tapLabel(UDID, 'OK')
      await vi.advanceTimersByTimeAsync(100)
      expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(10_000)
      await expect(first).resolves.toHaveLength(1)
      expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(2)
      await vi.advanceTimersByTimeAsync(10_200)
      await expect(second).resolves.toBeUndefined()
      expect(fake.taps).toEqual(['tap 60,40'])
      expect(fake.children).toHaveLength(1)
      expect(fake.children[0]?.exitCode).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('lectures qui expirent : ni l’aide tuée, ni comptées comme chutes ; les gestes passent encore', async () => {
    const { driver, fake } = make()
    await driver.describe(UDID) // lancement de l'aide, minuteurs réels
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      fake.silentOps.add('describe')
      for (let i = 0; i < 3; i++) {
        const read = driver.describe(UDID)
        const settled = expect(read).rejects.toThrow(/did not answer describe in time/)
        // La première : son délai (17 s) ; les suivantes attendent d'abord, au plus 5 s, la réponse
        // tardive de la précédente.
        await vi.advanceTimersByTimeAsync(i === 0 ? 17_000 : 22_000)
        await settled
      }
      expect(fake.children).toHaveLength(1)
      expect(fake.children[0]?.exitCode).toBeNull()
      const tap = driver.tap(UDID, { x: 5, y: 5 })
      await vi.advanceTimersByTimeAsync(100)
      await expect(tap).resolves.toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })

  it('délais en cascade : la lecture suivante attend la réponse tardive de la précédente avant de partir', async () => {
    const { driver, fake } = make()
    fake.uiScreen = APP
    await driver.describe(UDID) // lancement de l'aide, minuteurs réels
    fake.requests.length = 0
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      // La première dure 20 s côté aide (plus que son délai de 17 s) ; la seconde 15 s. Envoyée à
      // 17 s, la seconde finirait à 35 s, après son propre délai (34 s) ; envoyée à la réponse
      // tardive (20 s), elle finit à 35 s, avant son délai (37 s).
      fake.describeMs = 20_000
      const first = driver.describe(UDID)
      const firstFails = expect(first).rejects.toThrow(/did not answer describe in time/)
      await vi.advanceTimersByTimeAsync(100)
      fake.describeMs = 15_000
      await vi.advanceTimersByTimeAsync(16_900)
      await firstFails
      const second = driver.describe(UDID)
      await vi.advanceTimersByTimeAsync(2_900)
      expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(200)
      expect(fake.requests.filter((r) => r.op === 'describe')).toHaveLength(2)
      await vi.advanceTimersByTimeAsync(15_000)
      await expect(second).resolves.toHaveLength(1)
      expect(fake.children[0]?.exitCode).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
