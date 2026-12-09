/**
 * Caractérisation d'`ios_boot` et d'`android_boot` (fiche 324, C36) : écrits **avant** de brancher
 * ces outils sur la file de démarrage, ils doivent rester verts après. Ils figent les textes rendus à
 * l'agent, le budget d'attente et le moment où l'appareil devient celui de la conversation.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ToolContext } from './mcp/tools'
import type { Run } from './simulator/run'
import { fixedEngine } from './simulator/engine'
import { FakeDriver } from './simulator/fake-driver'
import { SimulatorManager } from './simulator/simulator-manager'
import { simulatorToolsModule, SIM_TOOL_BUDGET_MS } from './simulator/simulator-tools'
import { XcodeBuilds } from './simulator/xcode'
import { SimulatorBoot } from './simulator/simulator-boot'
import { AndroidManager } from './android/android-manager'
import { androidToolsModule, ANDROID_TOOL_BUDGET_MS } from './android/android-tools'
import { GradleBuilds } from './android/gradle'
import { AndroidBoot } from './android/android-boot'
import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { ON_WINDOWS } from './test-platform'

const ok = (out = '') => ({ code: 0, stdout: Buffer.from(out), stderr: '' })
const fail = (stderr: string) => ({ code: 1, stdout: Buffer.alloc(0), stderr })
const codec = {
  bitmap: (_jpeg: Buffer, width: number, height: number) => ({
    width,
    height,
    data: new Uint8Array(width * height * 4)
  }),
  jpeg: () => Buffer.from('planche')
}
const resize = (_jpeg: Buffer, width: number, height: number) => ({
  data: 'AA==',
  width,
  height,
  sourceWidth: width,
  sourceHeight: height
})

function context(workspace: string, conversationId = 'c1'): ToolContext {
  return {
    workspace,
    conversationId,
    ask: vi.fn(async () => ['Compiler']),
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: () => {}
  }
}

/**
 * Deux simulateurs ; `bootstatus` répond « prêt » seulement si `ready`. `queue` : `ios_boot` passe
 * par la file du panneau (fiche 324), comme dans l'app ; sans elle, l'ancien chemin direct.
 */
function ios(options: {
  ready: boolean
  queue?: boolean
  bootFails?: boolean
  /** `simctl shutdown` lent (arrêt réel en cours, revue 324-1). */
  shutdownMs?: number
  /** Délai de C12 de la file, et budget des outils (fiche 324, b4). */
  timeoutMs?: number
  budgetMs?: number
}) {
  const state: Record<string, string> = { U1: 'Shutdown', U2: 'Booted' }
  const calls: string[] = []
  const run: Run = async (file, args) => {
    if (file === 'xcode-select') return ok('/X/Xcode.app/Contents/Developer\n')
    calls.push(args.join(' '))
    const [, sub, udid] = args
    if (sub === 'list') {
      return ok(
        JSON.stringify({
          devices: {
            'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
              { udid: 'U1', name: 'iPhone 17', state: state['U1'] },
              { udid: 'U2', name: 'iPhone Air', state: state['U2'] }
            ]
          }
        })
      )
    }
    if (sub === 'boot' && options.bootFails) {
      return fail('Unable to boot device because it cannot be located on disk.\nSecond line')
    }
    if (sub === 'boot' && udid) state[udid] = 'Booted'
    if (sub === 'bootstatus') return options.ready ? ok() : fail('Waiting on BackBoard')
    if (sub === 'shutdown' && udid) {
      await new Promise((r) => setTimeout(r, options.shutdownMs ?? 0))
      state[udid] = 'Shutdown'
    }
    return ok()
  }
  const workspace = mkdtempSync(join(tmpdir(), 'ios-boot-'))
  mkdirSync(join(workspace, 'Demo.xcodeproj'))
  const manager = new SimulatorManager({
    run,
    engine: fixedEngine(new FakeDriver()),
    resize,
    emitState: () => {}
  })
  const boot = options.queue
    ? new SimulatorBoot({
        manager,
        run,
        xcrun: 'xcrun',
        home: '/Users/u',
        env: { BOBINE_XCODE_SEARCH: '' },
        exists: () => true,
        platform: 'darwin',
        ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
      })
    : undefined
  const module = simulatorToolsModule({
    manager,
    builds: new XcodeBuilds(mkdtempSync(join(tmpdir(), 'dd-'))),
    run,
    budgetMs: options.budgetMs ?? 50,
    imageCodec: codec,
    ...(boot ? { boot } : {})
  })
  const tools = module.tools(context(workspace))
  const callAs = async (conversationId: string, name: string, args: unknown = {}) => {
    const list = conversationId === 'c1' ? tools : module.tools(context(workspace, conversationId))
    const result = await list.find((t) => t.definition.name === name)?.call(args)
    const first = result?.content[0]
    return { text: first?.type === 'text' ? first.text : '', isError: result?.isError }
  }
  const call = (name: string, args: unknown = {}) => callAs('c1', name, args)
  return { call, callAs, calls, manager, tools, boot }
}

/** Un émulateur prêt (`Pixel_Pret`), un AVD connu à l'arrêt (`Pixel_Arrete`). */
function android(
  options: {
    queue?: boolean
    exits?: boolean
    timeoutMs?: number
    budgetMs?: number
    /** `emu kill` en échec (code 1). */
    killFails?: boolean
    /** Noms d'Android Studio (`avd.ini.displayname`) par AVD. */
    displayNames?: Record<string, string>
  } = {}
) {
  const calls: string[] = []
  const run: Run = async (file, args) => {
    calls.push([file.split('/').pop(), ...args].join(' '))
    if (file.endsWith('emulator')) return ok('Pixel_Pret\nPixel_Arrete\n')
    const command = args.slice(2).join(' ')
    if (args[0] === 'devices') {
      return ok('List of devices attached\nemulator-5554\tdevice model:sdk\n')
    }
    if (command === 'emu avd name') return ok('Pixel_Pret\nOK\n')
    if (command === 'shell getprop sys.boot_completed') return ok('1\n')
    if (command === 'emu kill' && options.killFails) return fail('error: could not connect')
    return ok()
  }
  /** `<AVD>.ini` puis `config.ini` (C3), lus depuis `displayNames`. */
  const read = (path: string) => {
    const avd = /([^/\\]+)\.(?:ini|avd)/.exec(path)?.[1] ?? ''
    const name = options.displayNames?.[avd]
    if (!name) throw new Error('ENOENT')
    return path.endsWith('config.ini') ? `avd.ini.displayname=${name}\n` : ''
  }
  const workspace = mkdtempSync(join(tmpdir(), 'android-boot-'))
  writeFileSync(join(workspace, 'settings.gradle'), '')
  writeFileSync(join(workspace, ON_WINDOWS ? 'gradlew.bat' : 'gradlew'), '')
  const sdk = { root: '/sdk', adb: '/sdk/adb', emulator: '/sdk/emulator', aapt2: '/sdk/aapt2' }
  const manager = new AndroidManager({
    run,
    adb: sdk.adb,
    emulator: sdk.emulator,
    resize,
    emitState: () => {}
  })
  const launched: string[] = []
  const boot = options.queue
    ? new AndroidBoot({
        manager,
        run,
        env: { ANDROID_AVD_HOME: '/nulle-part' },
        logDir: mkdtempSync(join(tmpdir(), 'emu-log-')),
        exists: () => true,
        launch: (avd) => {
          launched.push(avd)
          const child = new EventEmitter() as ChildProcess
          if (options.exits) setTimeout(() => child.emit('exit', 1), 5)
          return child
        },
        pollMs: 5,
        killTree: async () => {},
        read,
        ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
      })
    : undefined
  const module = androidToolsModule({
    manager,
    builds: new GradleBuilds(sdk),
    sdk,
    run,
    budgetMs: options.budgetMs ?? 50,
    imageCodec: codec,
    ...(boot ? { boot } : {})
  })
  const tools = module.tools(context(workspace))
  const call = async (name: string, args: unknown = {}) => {
    const result = await tools.find((t) => t.definition.name === name)?.call(args)
    const first = result?.content[0]
    return { text: first?.type === 'text' ? first.text : '', isError: result?.isError }
  }
  return { call, calls, manager, tools, launched, boot }
}

describe.each([
  ['sans la file', false],
  ['par la file du panneau', true]
])('ios_boot (caractérisation, fiche 324) — %s', (_label, queue) => {
  it('budget par défaut de 40 s, annoncé dans la description', () => {
    expect(SIM_TOOL_BUDGET_MS).toBe(40_000)
    const module = simulatorToolsModule({
      manager: ios({ ready: true, queue }).manager,
      builds: new XcodeBuilds(mkdtempSync(join(tmpdir(), 'dd-'))),
      run: async () => ok(),
      imageCodec: codec
    })
    const boot = module.tools(context('/tmp')).find((t) => t.definition.name === 'ios_boot')
    expect(boot?.definition.description).toContain('Waits up to 40 s')
  })

  it('prêt : texte rendu, appareil de la conversation', async () => {
    const t = ios({ ready: true, queue })
    const { text } = await t.call('ios_boot', { device: 'iPhone 17' })
    expect(text).toBe('"iPhone 17" (iOS 26.5) is booted and used for this conversation.')
    expect(t.calls).toContain('simctl boot U1')
    expect((await t.manager.device('c1'))?.udid).toBe('U1')
  })

  it('pas prêt dans le budget : « still booting », mais déjà choisi pour la conversation', async () => {
    const t = ios({ ready: false, queue })
    const { text } = await t.call('ios_boot', { device: 'U1' })
    expect(text).toBe('"iPhone 17" is still booting. Call ios_boot again to keep waiting.')
    // Choisi à la demande, pas une fois prêt : les outils suivants visent cet appareil.
    expect((await t.manager.device('c1'))?.udid).toBe('U1')
  })

  it('appareil inconnu : erreur, rien de démarré', async () => {
    const t = ios({ ready: true, queue })
    const { text, isError } = await t.call('ios_boot', { device: 'iPhone 99' })
    expect(text).toBe('Unknown simulator "iPhone 99" (see ios_devices).')
    expect(isError).toBe(true)
    expect(t.calls.some((c) => c.includes('boot '))).toBe(false)
  })

  it('`simctl boot` en échec : même message d’erreur qu’avant (première ligne)', async () => {
    const t = ios({ ready: true, queue, bootFails: true })
    const tool = t.tools.find((x) => x.definition.name === 'ios_boot')
    await expect(tool?.call({ device: 'iPhone 17' })).rejects.toThrow(
      /^simctl boot : Unable to boot device because it cannot be located on disk\.$/
    )
  })

  it('appareil déjà démarré : pas de `simctl boot`', async () => {
    const t = ios({ ready: true, queue })
    await t.call('ios_boot', { device: 'iPhone Air' })
    expect(t.calls).not.toContain('simctl boot U2')
    expect((await t.manager.device('c1'))?.udid).toBe('U2')
  })
})

describe.each([
  ['sans la file', false],
  ['par la file du panneau', true]
])('android_boot (caractérisation, fiche 324) — %s', (_label, queue) => {
  it('budget par défaut de 40 s, annoncé dans la description', () => {
    expect(ANDROID_TOOL_BUDGET_MS).toBe(40_000)
  })

  it('AVD inconnu : erreur avec la liste des AVD', async () => {
    const t = android({ queue })
    const { text, isError } = await t.call('android_boot', { avd: 'Pixel_99' })
    expect(text).toBe('Unknown AVD "Pixel_99". Available: Pixel_Pret, Pixel_Arrete')
    expect(isError).toBe(true)
  })

  it('émulateur déjà prêt, désigné par son AVD : choisi pour la conversation', async () => {
    const t = android({ queue })
    const { text } = await t.call('android_boot', { avd: 'Pixel_Pret' })
    expect(text).toBe('"Pixel_Pret" (emulator-5554) is ready and used for this conversation.')
    expect((await t.manager.device('c1'))?.serial).toBe('emulator-5554')
  })

  it.runIf(queue)(
    'AVD à l’arrêt : lancé une fois par la file, « still booting » au-delà du budget',
    async () => {
      const t = android({ queue })
      const { text } = await t.call('android_boot', { avd: 'Pixel_Arrete' })
      expect(text).toBe('"Pixel_Arrete" is still booting. Call android_boot again to keep waiting.')
      await t.call('android_boot', { avd: 'Pixel_Arrete' })
      expect(t.launched).toEqual(['Pixel_Arrete'])
    }
  )

  it.runIf(queue)(
    'émulateur sorti avant d’être prêt : l’échec est dit (seul changement de réponse)',
    async () => {
      const t = android({ queue, exits: true })
      const { text, isError } = await t.call('android_boot', { avd: 'Pixel_Arrete' })
      expect(text).toMatch(/^"Pixel_Arrete" did not start: /)
      expect(isError).toBe(true)
    }
  )
})

describe('ios_boot et le panneau sur le même démarrage (revue 324-1)', () => {
  it('échec : l’agent reçoit la raison, le panneau la montre encore', async () => {
    const t = ios({ ready: true, queue: true, bootFails: true })
    await t.boot?.start('c1', 'U1', 'panel')
    const tool = t.tools.find((x) => x.definition.name === 'ios_boot')
    await expect(tool?.call({ device: 'U1' })).rejects.toThrow(/^simctl boot : Unable to boot/)
    expect(t.boot?.view('c1')?.status).toBe('failed')
  })

  it('deux agents sur le même échec : les deux reçoivent la raison', async () => {
    const t = ios({ ready: true, queue: true, bootFails: true })
    const [a, b] = await Promise.allSettled([
      t.callAs('c1', 'ios_boot', { device: 'U1' }),
      t.callAs('c2', 'ios_boot', { device: 'U1' })
    ])
    const reasons = [a, b].map((r) => (r.status === 'rejected' ? String(r.reason) : r.value.text))
    expect(reasons).toEqual([
      expect.stringContaining('simctl boot : Unable to boot device'),
      expect.stringContaining('simctl boot : Unable to boot device')
    ])
  })

  it('demande de l’agent pendant l’arrêt réel : attend la fin, puis relance (jamais éteinte)', async () => {
    const t = ios({ ready: false, queue: true, shutdownMs: 80 })
    await t.boot?.start('c1', 'U1', 'panel')
    await vi.waitFor(() => expect(t.calls).toContain('simctl boot U1'))
    const stopping = t.boot?.stopBoot('c1', 'U1')
    const agent = t.call('ios_boot', { device: 'U1' })
    await stopping
    // L'agent rend « still booting » au bout de son budget ; le démarrage neuf part après l'arrêt.
    expect((await agent).text).toBe(
      '"iPhone 17" is still booting. Call ios_boot again to keep waiting.'
    )
    await vi.waitFor(() =>
      expect(t.calls.filter((c) => /simctl (boot|shutdown) U1/.test(c))).toEqual([
        'simctl boot U1',
        'simctl shutdown U1',
        'simctl boot U1'
      ])
    )
  })
})

describe('« arrêté avant d’avoir fini de démarrer », la réponse des outils (revue 324-1b, b4)', () => {
  it('ios_boot : le démarrage qu’il attendait est arrêté au-delà du délai', async () => {
    const t = ios({ ready: false, queue: true, timeoutMs: 20, budgetMs: 3000 })
    const agent = t.call('ios_boot', { device: 'U1' })
    await vi.waitFor(() => expect(t.boot?.view('c1')?.status).toBe('timeout'))
    expect(await t.boot?.stopBoot('c1', 'U1')).toBe(true)
    expect((await agent).text).toBe('"iPhone 17" was stopped before it finished booting.')
  })

  it('android_boot : le démarrage qu’il attendait est arrêté au-delà du délai', async () => {
    const t = android({ queue: true, timeoutMs: 20, budgetMs: 3000 })
    const agent = t.call('android_boot', { avd: 'Pixel_Arrete' })
    await vi.waitFor(() => expect(t.boot?.view('c1')?.status).toBe('timeout'))
    expect(await t.boot?.stopBoot('c1', 'Pixel_Arrete')).toBe(true)
    expect((await agent).text).toBe('"Pixel_Arrete" was stopped before it finished booting.')
  })
})

describe('ligne pour l’agent quand l’utilisateur change ou arrête l’appareil (fiche 324, C28, Q2)', () => {
  it('iOS : le prochain résultat de la famille commence par la ligne, une seule fois', async () => {
    const t = ios({ ready: true, queue: true })
    t.manager.select('c1', 'U2')
    expect(await t.boot?.select('c1', 'U2')).toBe(true)
    // Même appareil : rien à dire.
    expect((await t.call('ios_devices')).text).not.toContain('The user')
    await t.boot?.start('c1', 'U1', 'panel')
    expect((await t.call('ios_devices')).text).toMatch(
      /^The user switched this conversation's simulator to "iPhone 17"\.\n/
    )
    expect((await t.call('ios_devices')).text).not.toContain('The user')
    expect(await t.boot?.shutdown('c1', 'U2')).toBe(true)
    expect((await t.call('ios_devices')).text).toMatch(/^The user stopped "iPhone Air"\.\n/)
  })

  it('Android : choisir un autre appareil prêt, puis l’arrêter', async () => {
    const t = android({ queue: true })
    t.manager.select('c1', 'emulator-9999')
    expect(await t.boot?.select('c1', 'emulator-5554')).toBe(true)
    expect((await t.call('android_devices')).text).toMatch(
      /^The user switched this conversation's Android device to "Pixel_Pret"\.\n/
    )
    expect(await t.boot?.shutdown('c1', 'emulator-5554')).toBe(true)
    expect((await t.call('android_devices')).text).toMatch(/^The user stopped "Pixel_Pret"\.\n/)
  })

  it('Android : arrêt refusé par l’émulateur (`emu kill` en échec) : pas de ligne', async () => {
    const t = android({ queue: true, killFails: true })
    t.manager.select('c1', 'emulator-5554')
    expect(await t.boot?.shutdown('c1', 'emulator-5554')).toBe(false)
    expect((await t.call('android_devices')).text).not.toContain('The user')
  })

  it('Android : choisir l’appareil déjà celui de la conversation : pas de ligne', async () => {
    const t = android({ queue: true })
    t.manager.select('c1', 'emulator-5554')
    expect(await t.boot?.select('c1', 'emulator-5554')).toBe(true)
    expect((await t.call('android_devices')).text).not.toContain('The user')
  })

  it('Android : le nom d’Android Studio, avec l’AVD, partout (I12)', async () => {
    const t = android({ queue: true, displayNames: { Pixel_Pret: 'Pixel Prêt API 37' } })
    t.manager.select('c1', 'emulator-9999')
    expect(await t.boot?.select('c1', 'emulator-5554')).toBe(true)
    expect((await t.manager.state('c1')).displayName).toBe('Pixel Prêt API 37')
    expect((await t.call('android_devices')).text).toMatch(
      /^The user switched this conversation's Android device to "Pixel Prêt API 37" \(AVD Pixel_Pret\)\.\n/
    )
    expect(await t.boot?.shutdown('c1', 'emulator-5554')).toBe(true)
    expect((await t.call('android_devices')).text).toMatch(
      /^The user stopped "Pixel Prêt API 37" \(AVD Pixel_Pret\)\.\n/
    )
  })
})

describe('un autre appareil n’a pas démarré : l’agent n’apprend aucun changement (revue 324-4, B2)', () => {
  it('Android : échec puis retour à l’ancien, pas de « switched » vers l’AVD en échec', async () => {
    const t = android({ queue: true, exits: true })
    t.manager.select('c1', 'emulator-5554')
    t.manager.want('c1', 'Pixel_Pret')
    const started = await t.boot?.start('c1', 'Pixel_Arrete', 'panel')
    expect((await started?.done)?.outcome).toBe('failed')
    expect(await t.boot?.select('c1', 'emulator-5554')).toBe(true)
    expect((await t.call('android_devices')).text).not.toContain('The user')
  })

  it('iOS : échec puis retour à l’ancien, aucune ligne (rien n’a changé pour l’agent)', async () => {
    const t = ios({ ready: true, queue: true, bootFails: true })
    t.manager.select('c1', 'U2')
    const started = await t.boot?.start('c1', 'U1', 'panel')
    expect((await started?.done)?.outcome).toBe('failed')
    expect(await t.boot?.select('c1', 'U2')).toBe(true)
    expect((await t.call('ios_devices')).text).not.toContain('The user')
  })

  it('iOS : changement réussi puis retour à l’ancien avant tout appel : aucune ligne', async () => {
    const t = ios({ ready: true, queue: true })
    t.manager.select('c1', 'U2')
    expect(await t.boot?.select('c1', 'U2')).toBe(true)
    await (
      await t.boot?.start('c1', 'U1', 'panel')
    )?.done
    expect(await t.boot?.select('c1', 'U2')).toBe(true)
    expect((await t.call('ios_devices')).text).not.toContain('The user')
  })
})
