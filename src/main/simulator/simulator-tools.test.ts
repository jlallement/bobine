import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ToolContext } from '../mcp/tools'
import { fixedEngine } from './engine'
import { FakeDriver } from './fake-driver'
import { NativeDriver } from './native/native-driver'
import type { Run } from './run'
import { SimulatorManager } from './simulator-manager'
import { simulatorToolsModule } from './simulator-tools'
import { XcodeBuilds } from './xcode'
import type { SimulatorAgentGesture } from '@shared/simulator'

const UI = JSON.stringify([
  {
    type: 'Application',
    AXLabel: 'Demo',
    frame: { x: 0, y: 0, width: 402, height: 874 },
    children: [
      { type: 'Button', AXLabel: 'Valider', frame: { x: 100, y: 400, width: 200, height: 50 } }
    ]
  }
])

/** Faux `xcrun simctl` et `plutil` : enregistre les appels, simule un iPhone. */
const HELPER = '/vendor/sim-helper/bobine-sim-helper'

function fakeEnvironment(
  options: {
    booted?: boolean
    clipboard?: 'ok' | 'stale' | 'unreadable'
    slowClipboard?: boolean
  } = {}
) {
  let booted = options.booted ?? true
  const calls: string[] = []
  // Presse-papiers de l'appareil : `stale` imite Xcode 27 (fiche 346), `pbcopy` rend 0 sans écrire.
  let clipboard: Buffer = Buffer.from('ancien texte du Mac')
  const ok = (stdout: string | Buffer = '') => ({
    code: 0,
    stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout),
    stderr: ''
  })
  const run: Run = async (file, args, opts) => {
    const line = [file.split('/').pop(), ...args].join(' ')
    const input = Buffer.isBuffer(opts?.input) ? opts.input.toString('latin1') : opts?.input
    calls.push(input ? `${line} <<< ${input}` : line)
    if (file === 'xcrun') {
      const [, sub] = args
      if (sub === 'list') {
        return ok(
          JSON.stringify({
            devices: {
              'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
                { udid: 'U1', name: 'iPhone 17', state: booted ? 'Booted' : 'Shutdown' }
              ]
            }
          })
        )
      }
      // Réglages de clavier de l'appareil (fiche 338) : langue anglaise, liste jamais réglée.
      if (sub === 'spawn' && args.includes('export'))
        return ok(
          args.includes('-g')
            ? '<plist version="1.0"><dict><key>AppleLanguages</key><array><string>en-US</string></array></dict></plist>\n'
            : '<plist version="1.0"><dict/></plist>\n'
        )
      // Presse-papiers lent (fiche 349) : laisse deux saisies s'entrelacer.
      if ((sub === 'pbcopy' || sub === 'pbpaste') && options.slowClipboard)
        await new Promise((resolve) => setTimeout(resolve, 5))
      if (sub === 'pbcopy' && options.clipboard !== 'stale' && Buffer.isBuffer(opts?.input))
        clipboard = opts.input
      if (sub === 'pbpaste')
        return options.clipboard === 'unreadable'
          ? { code: 1, stdout: Buffer.alloc(0), stderr: 'timed out' }
          : ok(clipboard)
      if (sub === 'boot') booted = true
      if (sub === 'launch') return ok('com.demo.app: 77')
      if (sub === 'io') return ok(Buffer.from('jpeg'))
      return ok()
    }
    if (file === 'plutil') return ok('com.demo.app\n')
    return { code: 1, stdout: Buffer.alloc(0), stderr: 'inconnu' }
  }
  return { run, calls, clipboard: () => clipboard.toString('latin1') }
}

function setup(
  options: {
    booted?: boolean
    clipboard?: 'ok' | 'stale' | 'unreadable'
    slowClipboard?: boolean
    /** Moteur sur un Mac sans Xcode 27 (fiche 344) : il ne démarre rien et dit pourquoi. */
    noXcode27?: boolean
    answer?: string[] | null
    onAgentGesture?: (gesture: SimulatorAgentGesture) => void
  } = {}
) {
  const env = fakeEnvironment(options)
  const driver = new FakeDriver(HELPER)
  driver.screen = JSON.parse(UI)
  const engine = options.noXcode27
    ? new NativeDriver({
        helper: { binary: HELPER, sandbox: undefined },
        coreSimulator: '1051.17',
        platform: 'darwin',
        run: env.run,
        tempDir: '/tmp/bobine-344'
      })
    : driver
  const workspace = mkdtempSync(join(tmpdir(), 'ios-'))
  mkdirSync(join(workspace, 'Demo.xcodeproj'))
  const manager = new SimulatorManager({
    run: env.run,
    engine: fixedEngine(engine),
    resize: (_jpeg, width, height) => ({
      data: 'AA==',
      width,
      height,
      sourceWidth: 1206,
      sourceHeight: 2622
    }),
    emitState: () => {}
  })
  const module = simulatorToolsModule({
    manager,
    builds: new XcodeBuilds(mkdtempSync(join(tmpdir(), 'dd-'))),
    run: env.run,
    budgetMs: 200,
    ...(options.onAgentGesture ? { onAgentGesture: options.onAgentGesture } : {}),
    imageCodec: {
      bitmap: (jpeg, width, height) => ({
        width,
        height,
        data: new Uint8Array(width * height * 4).fill(jpeg[0] ?? 0)
      }),
      jpeg: () => Buffer.from('planche')
    }
  })
  const context: ToolContext = {
    workspace,
    conversationId: 'c1',
    ask: vi.fn(async () => options.answer ?? ['Compiler']),
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: () => {}
  }
  const tools = module.tools(context)
  const call = async (name: string, args: unknown = {}) => {
    const result = await tools.find((t) => t.definition.name === name)?.call(args)
    const first = result?.content[0]
    return { text: first?.type === 'text' ? first.text : '', result }
  }
  return { ...env, driver, module, context, call, workspace, manager }
}

describe('outils du simulateur iOS', () => {
  it('proposés seulement pour un projet Apple, autorisés d’office, onglet « Simulateur »', () => {
    const t = setup()
    expect(t.module.enabled?.({ ...t.context })).toBe(true)
    expect(
      t.module.enabled?.({ ...t.context, workspace: mkdtempSync(join(tmpdir(), 'web-')) })
    ).toBe(false)
    const tools = t.module.tools(t.context)
    expect(tools.every((tool) => tool.autoAllow && tool.panel === 'simulator')).toBe(true)
  })

  it('démarrage d’un appareil par son nom, puis utilisé par la conversation', async () => {
    const t = setup({ booted: false })
    expect((await t.call('ios_boot', { device: 'iphone 17' })).text).toContain('is booted')
    expect(t.calls).toContain('xcrun simctl boot U1')
    expect((await t.call('ios_devices')).text).toContain('* iPhone 17 — iOS 26.5 — Booted — U1')
  })

  it('installer et lancer un .app : identifiant de bundle lu, taille de l’écran en points', async () => {
    const t = setup()
    const { text } = await t.call('ios_launch', { app_path: '/build/Demo.app' })
    expect(t.calls).toContain('xcrun simctl install U1 /build/Demo.app')
    expect(t.calls).toContain('xcrun simctl launch --terminate-running-process U1 com.demo.app')
    expect(text).toContain('com.demo.app launched on "iPhone 17" (pid 77)')
    expect(text).toContain('402×874 points')
  })

  it('presse-papiers que `pbcopy` n’a pas rempli (Xcode 27) : rien collé, refus clair', async () => {
    const t = setup({ clipboard: 'stale' })
    await expect(t.call('ios_type', { text: 'Ada' })).rejects.toThrow(
      "The simulator's clipboard did not take the text"
    )
    await expect(t.call('ios_type', { text: 'Ada' })).rejects.toThrow('keystrokes: true')
    expect(t.calls).toContain('xcrun simctl pbpaste U1')
    expect(t.driver.calls).not.toContain('paste')
    // Refus, pas une panne : l'appareil reste mémorisé (une seule lecture de la liste).
    expect(t.calls.filter((c) => c.startsWith('xcrun simctl list'))).toHaveLength(1)
    // La frappe touche par touche, elle, passe.
    await t.call('ios_type', { text: 'Ada', keystrokes: true })
    expect(t.driver.calls).toContain('strokes 3')
  })

  it('presse-papiers illisible après `pbcopy` : rien collé, un autre message', async () => {
    const t = setup({ clipboard: 'unreadable' })
    const refused = t.call('ios_type', { text: 'Ada' })
    await expect(refused).rejects.toThrow('could not be read back')
    await expect(refused).rejects.not.toThrow('wrote nothing')
    expect(t.driver.calls).not.toContain('paste')
  })

  it('deux saisies collées en même temps sur un appareil : chacune colle son texte (fiche 349)', async () => {
    const t = setup({ slowClipboard: true })
    // ⌘V colle ce que l'appareil a dans son presse-papiers à cet instant.
    const pasted: string[] = []
    t.driver.paste = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      pasted.push(t.clipboard())
    }
    const typing = ['Ada', 'Bob', 'Cyd'].map((text, i) => t.manager.type(`c${i + 1}`, text))
    const results = await Promise.allSettled(typing)
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled'])
    expect([...pasted].sort()).toEqual(['Ada', 'Bob', 'Cyd'])
    // Chaque relecture suit son `pbcopy`, sans `pbcopy` d'une autre saisie entre les deux.
    const steps = t.calls.filter((c) => / pb(copy|paste) /.test(c))
    expect(steps).toHaveLength(6)
    for (let i = 0; i < steps.length; i += 2) {
      expect(steps[i]).toMatch(/pbcopy U1 <<< /)
      expect(steps[i + 1]).toBe('xcrun simctl pbpaste U1')
    }
  })

  it('capture à l’échelle des points, puis l’image', async () => {
    const t = setup()
    const { text, result } = await t.call('ios_screenshot', { scale: 0.5 })
    expect(text).toContain('201×437')
    expect(result?.content[1]).toEqual({ type: 'image', data: 'AA==', mimeType: 'image/jpeg' })
  })

  it('lire l’écran puis toucher par référence ; saisie et bouton passent par le moteur', async () => {
    const t = setup()
    expect((await t.call('ios_describe')).text).toContain('- Button "Valider" [ref_1]')
    await t.call('ios_tap', { ref: 'ref_1' })
    expect(t.driver.calls).toContain('tap 200,425')
    await t.call('ios_tap', { x: 10, y: 20, duration: 1 })
    expect(t.driver.calls).toContain('tap 10,20 hold 1')
    // Saisie collée : presse-papiers de l'appareil (MacRoman pour simctl), puis ⌘V par le moteur.
    await t.call('ios_type', { text: 'Zoé' })
    expect(t.calls).toContain('xcrun simctl pbcopy U1 <<< Zo\u008e')
    expect(t.driver.calls.at(-1)).toBe('paste')
    // Touche par touche (fiche 338) : disposition de l'appareil (US ici), trois frappes.
    const typed = await t.call('ios_type', { text: 'Ada', keystrokes: true })
    expect(typed.text).toBe("Text entered. Typed for the simulator's US keyboard layout.")
    expect(t.driver.calls).toContain('strokes 3')
    await expect(t.call('ios_type', { text: 'é', keystrokes: true })).rejects.toThrow(
      "These characters cannot be typed key by key with the simulator's US keyboard layout: é."
    )
    await expect(t.call('ios_type', { text: '🚀' })).rejects.toThrow('🚀')
    await t.call('ios_button', { button: 'home' })
    expect(t.driver.calls).toContain('button home')
    // Moteur vérifié une seule fois, et sa version donnée à l'onglet.
    expect(t.driver.calls.filter((c) => c === 'check')).toHaveLength(1)
    expect(await t.manager.state('c1')).toMatchObject({
      touch: true,
      engine: { version: '1.0.0', path: HELPER }
    })
  })

  it('sans Xcode 27 : touchers et lecture refusés avec la marche à suivre, le reste marche (fiche 344)', async () => {
    const t = setup({ noXcode27: true })
    await expect(t.call('ios_tap', { x: 1, y: 2 })).rejects.toThrow(
      /needs Xcode 27: tell the user to install Xcode 27.*ios_screenshot/
    )
    await expect(t.call('ios_describe')).rejects.toThrow(/install Xcode 27/)
    expect((await t.call('ios_open_url', { url: 'demo://accueil' })).text).toContain('Opened')
    expect(t.calls).toContain('xcrun simctl openurl U1 demo://accueil')
    expect(await t.manager.state('c1')).toMatchObject({
      touch: false,
      engine: { error: expect.stringContaining('Installez Xcode 27') }
    })
  })

  it('pas d’appareil démarré : l’agent sait quoi faire', async () => {
    const t = setup({ booted: false })
    await expect(t.call('ios_screenshot')).rejects.toThrow('ios_boot')
  })

  it('compilation refusée par l’utilisateur : xcodebuild n’est pas lancé', async () => {
    const t = setup({ answer: ['Refuser'] })
    const { text } = await t.call('ios_build', { scheme: 'Demo' })
    expect(text).toContain('refused')
    expect(t.context.ask).toHaveBeenCalledWith(
      expect.objectContaining({ question: expect.stringContaining('xcodebuild -project') }),
      expect.any(Function)
    )
  })
})

describe('gestes de l’agent montrés dans l’onglet (fiche 341)', () => {
  it('toucher (référence, point, appui long) et balayage réussis : signalés, en points', async () => {
    const gestures: SimulatorAgentGesture[] = []
    const t = setup({ onAgentGesture: (g) => gestures.push(g) })
    await t.call('ios_describe')
    await t.call('ios_tap', { ref: 'ref_1' })
    await t.call('ios_tap', { x: 10, y: 20, duration: 1.2 })
    await t.call('ios_swipe', { from: [200, 600], to: [200, 200] })
    expect(gestures).toEqual([
      { conversationId: 'c1', kind: 'tap', at: { x: 200, y: 425 } },
      { conversationId: 'c1', kind: 'tap', at: { x: 10, y: 20 }, holdMs: 1200 },
      { conversationId: 'c1', kind: 'swipe', from: { x: 200, y: 600 }, to: { x: 200, y: 200 } }
    ])
  })

  it('toucher par libellé : point inconnu, rien de dessiné ; geste raté : rien non plus', async () => {
    const gestures: SimulatorAgentGesture[] = []
    const t = setup({ onAgentGesture: (g) => gestures.push(g) })
    await t.call('ios_tap', { label: 'Valider' })
    expect(gestures).toEqual([])
    const without = setup({ noXcode27: true, onAgentGesture: (g) => gestures.push(g) })
    await expect(without.call('ios_tap', { x: 1, y: 2 })).rejects.toThrow('Xcode 27')
    await expect(without.call('ios_swipe', { from: [1, 2], to: [3, 4] })).rejects.toThrow(
      'Xcode 27'
    )
    expect(gestures).toEqual([])
  })

  it('gestes d’ios_filmstrip : signalés comme les autres', async () => {
    const gestures: SimulatorAgentGesture[] = []
    const t = setup({ onAgentGesture: (g) => gestures.push(g) })
    vi.spyOn(t.manager, 'film').mockImplementation(async (_id, run) => {
      await run()
      return [0, 30].map((at, i) => ({ at, jpeg: Buffer.from([i * 50]) }))
    })
    await t.call('ios_filmstrip', {
      actions: [{ tool: 'ios_swipe', args: { from: [200, 600], to: [200, 200] } }],
      duration_ms: 500,
      frames: 2
    })
    expect(gestures).toEqual([
      { conversationId: 'c1', kind: 'swipe', from: { x: 200, y: 600 }, to: { x: 200, y: 200 } }
    ])
  })
})

describe('planche contact du simulateur (fiche 075)', () => {
  it('fait le geste pendant le film du flux, rend une planche aux coordonnées des touchers', async () => {
    const t = setup()
    const film = vi.spyOn(t.manager, 'film').mockImplementation(async (_id, run) => {
      await run()
      return [0, 30, 60, 400].map((at, i) => ({ at, jpeg: Buffer.from([i * 50]) }))
    })
    const { text, result } = await t.call('ios_filmstrip', {
      actions: [{ tool: 'ios_swipe', args: { from: [200, 600], to: [200, 200] } }],
      duration_ms: 1000,
      frames: 3
    })
    expect(film).toHaveBeenCalledWith('c1', expect.any(Function), 1000)
    expect(t.driver.calls.some((c) => c.startsWith('swipe 200,600 200,200'))).toBe(true)
    expect(text).toContain('Contact sheet over 1000 ms: 3 frames')
    expect(text).toContain('ios_tap')
    expect(result?.isError).toBeUndefined()
    expect(result?.content[1]).toMatchObject({ type: 'image', mimeType: 'image/jpeg' })
    expect(result?.content.at(-1)).toMatchObject({ text: expect.stringContaining('Swiped from') })
  })

  it('seulement des gestes : une capture ou une compilation pendant le film est refusée', async () => {
    const t = setup()
    vi.spyOn(t.manager, 'film').mockImplementation(async (_id, run) => {
      await run()
      return [{ at: 0, jpeg: Buffer.from([1]) }]
    })
    const { result } = await t.call('ios_filmstrip', { actions: [{ tool: 'ios_build' }] })
    expect(result?.isError).toBe(true)
    expect(result?.content.at(-1)).toMatchObject({
      text: expect.stringContaining('not filmable (ios_build)')
    })
  })

  it('sans Xcode 27 : pas de film, l’agent sait quoi faire', async () => {
    const t = setup({ noXcode27: true })
    await expect(t.call('ios_filmstrip')).rejects.toThrow(/no video stream to film.*ios_screenshot/)
  })
})

describe('réglage « Toujours demander avant que Bobine lance une commande » (fiche 318)', () => {
  it('la compilation consulte le réglage à chaque appel ; refusée, xcodebuild ne part pas', async () => {
    const t = setup({ answer: ['Refuser'] })
    const askEvery = vi.fn(() => true)
    t.context.askEveryCommand = askEvery
    await t.call('ios_build', { scheme: 'Demo' })
    await t.call('ios_build', { scheme: 'Demo' })
    expect(askEvery).toHaveBeenCalledTimes(2)
    expect(t.context.ask).toHaveBeenCalledTimes(2)
    expect(t.calls.some((c) => c.startsWith('xcodebuild') && !c.includes('-list'))).toBe(false)
  })
})
