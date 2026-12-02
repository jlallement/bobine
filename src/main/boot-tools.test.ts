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
import { SimulatorManager } from './simulator/simulator-manager'
import { simulatorToolsModule, SIM_TOOL_BUDGET_MS } from './simulator/simulator-tools'
import { XcodeBuilds } from './simulator/xcode'
import { AndroidManager } from './android/android-manager'
import { androidToolsModule, ANDROID_TOOL_BUDGET_MS } from './android/android-tools'
import { GradleBuilds } from './android/gradle'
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

/** Deux simulateurs ; `bootstatus` répond « prêt » seulement si `ready`. */
function ios(options: { ready: boolean }) {
  const state: Record<string, string> = { U1: 'Shutdown', U2: 'Booted' }
  const calls: string[] = []
  const run: Run = async (_file, args) => {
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
    if (sub === 'boot' && udid) state[udid] = 'Booted'
    if (sub === 'bootstatus') return options.ready ? ok() : fail('Waiting on BackBoard')
    return ok()
  }
  const workspace = mkdtempSync(join(tmpdir(), 'ios-boot-'))
  mkdirSync(join(workspace, 'Demo.xcodeproj'))
  const manager = new SimulatorManager({ run, axeBinary: undefined, resize, emitState: () => {} })
  const module = simulatorToolsModule({
    manager,
    builds: new XcodeBuilds(mkdtempSync(join(tmpdir(), 'dd-'))),
    run,
    budgetMs: 50,
    imageCodec: codec
  })
  const tools = module.tools(context(workspace))
  const call = async (name: string, args: unknown = {}) => {
    const result = await tools.find((t) => t.definition.name === name)?.call(args)
    const first = result?.content[0]
    return { text: first?.type === 'text' ? first.text : '', isError: result?.isError }
  }
  return { call, calls, manager, tools }
}

/** Un émulateur prêt (`Pixel_Pret`), un AVD connu à l'arrêt (`Pixel_Arrete`). */
function android() {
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
    return ok()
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
  const module = androidToolsModule({
    manager,
    builds: new GradleBuilds(sdk),
    sdk,
    run,
    budgetMs: 50,
    imageCodec: codec
  })
  const tools = module.tools(context(workspace))
  const call = async (name: string, args: unknown = {}) => {
    const result = await tools.find((t) => t.definition.name === name)?.call(args)
    const first = result?.content[0]
    return { text: first?.type === 'text' ? first.text : '', isError: result?.isError }
  }
  return { call, calls, manager, tools }
}

describe('ios_boot (caractérisation, fiche 324)', () => {
  it('budget par défaut de 40 s, annoncé dans la description', () => {
    expect(SIM_TOOL_BUDGET_MS).toBe(40_000)
    const module = simulatorToolsModule({
      manager: ios({ ready: true }).manager,
      builds: new XcodeBuilds(mkdtempSync(join(tmpdir(), 'dd-'))),
      run: async () => ok(),
      imageCodec: codec
    })
    const boot = module.tools(context('/tmp')).find((t) => t.definition.name === 'ios_boot')
    expect(boot?.definition.description).toContain('Waits up to 40 s')
  })

  it('prêt : texte rendu, appareil de la conversation', async () => {
    const t = ios({ ready: true })
    const { text } = await t.call('ios_boot', { device: 'iPhone 17' })
    expect(text).toBe('"iPhone 17" (iOS 26.5) is booted and used for this conversation.')
    expect(t.calls).toContain('simctl boot U1')
    expect((await t.manager.device('c1'))?.udid).toBe('U1')
  })

  it('pas prêt dans le budget : « still booting », mais déjà choisi pour la conversation', async () => {
    const t = ios({ ready: false })
    const { text } = await t.call('ios_boot', { device: 'U1' })
    expect(text).toBe('"iPhone 17" is still booting. Call ios_boot again to keep waiting.')
    // Choisi à la demande, pas une fois prêt : les outils suivants visent cet appareil.
    expect((await t.manager.device('c1'))?.udid).toBe('U1')
  })

  it('appareil inconnu : erreur, rien de démarré', async () => {
    const t = ios({ ready: true })
    const { text, isError } = await t.call('ios_boot', { device: 'iPhone 99' })
    expect(text).toBe('Unknown simulator "iPhone 99" (see ios_devices).')
    expect(isError).toBe(true)
    expect(t.calls.some((c) => c.includes('boot '))).toBe(false)
  })

  it('appareil déjà démarré : pas de `simctl boot`', async () => {
    const t = ios({ ready: true })
    await t.call('ios_boot', { device: 'iPhone Air' })
    expect(t.calls).not.toContain('simctl boot U2')
    expect((await t.manager.device('c1'))?.udid).toBe('U2')
  })
})

describe('android_boot (caractérisation, fiche 324)', () => {
  it('budget par défaut de 40 s, annoncé dans la description', () => {
    expect(ANDROID_TOOL_BUDGET_MS).toBe(40_000)
  })

  it('AVD inconnu : erreur avec la liste des AVD', async () => {
    const t = android()
    const { text, isError } = await t.call('android_boot', { avd: 'Pixel_99' })
    expect(text).toBe('Unknown AVD "Pixel_99". Available: Pixel_Pret, Pixel_Arrete')
    expect(isError).toBe(true)
  })

  it('émulateur déjà prêt, désigné par son AVD : choisi pour la conversation', async () => {
    const t = android()
    const { text } = await t.call('android_boot', { avd: 'Pixel_Pret' })
    expect(text).toBe('"Pixel_Pret" (emulator-5554) is ready and used for this conversation.')
    expect((await t.manager.device('c1'))?.serial).toBe('emulator-5554')
  })
})
