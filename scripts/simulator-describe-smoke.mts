/**
 * Essai réel de la lecture native de l'écran du simulateur (fiche 340) : jamais en CI (Xcode 27,
 * un simulateur, l'aide construite par `./scripts/build-sim-helper` et AXe 2.0.4 pour comparer).
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/simulator-describe-smoke.mts \
 *     --udid <simulateur déjà démarré> [--axe <chemin d'AXe>] [--repetitions 15] [--neuf]
 *
 * 1. Sur le simulateur donné (déjà démarré) : accueil puis Réglages, lus `--repetitions` fois par
 *    le moteur natif (la vraie aide, sous son bac à sable) et par AXe, en alternance ; médianes, et
 *    parité du contenu (éléments, libellés, cadres, rôles ; l'horloge de la barre d'état exclue).
 * 2. Toucher par libellé : le premier bouton nommé de Réglages, puis l'écran a changé ; un libellé
 *    absent est refusé.
 * 3. `--neuf` : un simulateur **neuf** (« Bobine 340 premier démarrage », créé puis supprimé) :
 *    l'aide est lancée dès la fin du démarrage (comme quand le panneau montre l'appareil), puis la
 *    lecture est demandée comme le ferait l'agent, de nouveau quand l'aide dit que l'accessibilité
 *    démarre encore ; AXe est essayé au même moment, pour comparer.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// Modules du main importés tels quels, comme `simulator-smoke-native.mts`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@shared/'))
      return nextResolve(
        pathToFileURL(join(root, 'src', 'shared', `${specifier.slice(8)}.ts`)).href,
        context
      )
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts')) {
      const base = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier)
      for (const candidate of [`${base}.ts`, join(base, 'index.ts')])
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
    }
    return nextResolve(specifier, context)
  }
})

const { values: args } = parseArgs({
  options: {
    udid: { type: 'string' },
    axe: { type: 'string' },
    repetitions: { type: 'string', default: '15' },
    neuf: { type: 'boolean', default: false }
  }
})
if (!args.udid) {
  console.error('usage: simulator-describe-smoke.mts --udid <UDID> [--axe <axe>] [--neuf]')
  process.exit(64)
}
const udid = args.udid
const repetitions = Number(args.repetitions)

const { runCommand } = await import('../src/main/simulator/run.ts')
const { Simctl } = await import('../src/main/simulator/simctl.ts')
const { AxeDriver } = await import('../src/main/simulator/axe-driver.ts')
const { findAxe } = await import('../src/main/simulator/axe.ts')
const { coreSimulatorVersion, findHelper } =
  await import('../src/main/simulator/native/helper-path.ts')
const { selectedXcode } = await import('../src/main/simulator/native/native-entry.ts')
const { NativeDriver } = await import('../src/main/simulator/native/native-driver.ts')
type UiElement = import('../src/main/simulator/driver.ts').UiElement

let failures = 0
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`)
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const at = (index: number) => sorted[index] ?? Number.NaN
  return sorted.length % 2 ? at(mid) : (at(mid - 1) + at(mid)) / 2
}

const helper = findHelper([join(root, 'vendor', 'sim-helper')])
const axeBinary = args.axe ?? findAxe(process.env, [join(root, 'vendor', 'axe', 'axe')])
if (!helper?.sandbox || !axeBinary) {
  console.error('✗ aide native (./scripts/build-sim-helper) ou AXe (--axe) absents')
  process.exit(1)
}
const simctl = new Simctl(runCommand)
const makeNative = () =>
  new NativeDriver({
    helper,
    coreSimulator: coreSimulatorVersion(),
    run: runCommand,
    tempDir: join(tmpdir(), 'bobine-sim-helper-describe-smoke'),
    developerDir: () => selectedXcode(runCommand)
  })
const axe = new AxeDriver(runCommand, axeBinary)

/** Éléments à plat : rôle, libellé, cadre arrondi au dixième ; horloge de la barre d'état exclue. */
function flat(roots: readonly UiElement[]): string[] {
  const out: string[] = []
  const walk = (el: UiElement) => {
    const label = el.AXLabel ?? ''
    if (!/^\d{1,2}:\d{2}$/.test(label)) {
      const f = el.frame
      const frame = f ? [f.x, f.y, f.width, f.height].map((n) => n.toFixed(1)).join(',') : '-'
      out.push(`${el.role ?? '?'} "${label}" ${el.AXUniqueId ?? ''} [${frame}]`)
    }
    for (const child of el.children ?? []) walk(child)
  }
  roots.forEach(walk)
  return out
}

async function timed<T>(run: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = performance.now()
  const value = await run()
  return { value, ms: performance.now() - start }
}

async function compareScreen(name: string, native: InstanceType<typeof NativeDriver>) {
  const nativeMs: number[] = []
  const axeMs: number[] = []
  let same = 0
  let last: { native: string[]; axe: string[] } = { native: [], axe: [] }
  let firstDiff = ''
  // Lecture native avant et après celle d'AXe : un écran qui bouge entre deux lectures (et non
  // une lecture fausse) se voit à ce que les deux lectures natives diffèrent entre elles.
  let unstable = 0
  for (let i = 0; i < repetitions; i++) {
    const n = await timed(() => native.describe(udid))
    const a = await timed(() => axe.describe(udid))
    const after = flat(await native.describe(udid))
    nativeMs.push(n.ms)
    axeMs.push(a.ms)
    last = { native: flat(n.value), axe: flat(a.value) }
    const moved = JSON.stringify(after) !== JSON.stringify(last.native)
    if (moved) unstable++
    if (JSON.stringify(last.native) === JSON.stringify(last.axe)) same++
    else if (!firstDiff) {
      const onlyNative = last.native.filter((line) => !last.axe.includes(line))
      const onlyAxe = last.axe.filter((line) => !last.native.includes(line))
      firstDiff = ` ; lecture ${i + 1}${moved ? ' (écran changé entre deux lectures natives)' : ''} : natif seul (${onlyNative.length}) ${onlyNative.slice(0, 3).join(' | ')} ; AXe seul (${onlyAxe.length}) ${onlyAxe.slice(0, 3).join(' | ')}`
    }
  }
  const labelled = last.native.filter((line) => !line.includes('""')).length
  console.log(
    `  ${name} : natif médiane ${median(nativeMs).toFixed(0)} ms (min ${Math.min(...nativeMs).toFixed(0)}, max ${Math.max(...nativeMs).toFixed(0)}) ; AXe médiane ${median(axeMs).toFixed(0)} ms (min ${Math.min(...axeMs).toFixed(0)}, max ${Math.max(...axeMs).toFixed(0)}) ; ${last.native.length} éléments dont ${labelled} nommés ; écran changé pendant ${unstable}/${repetitions} comparaisons`
  )
  check(
    same === repetitions,
    `${name} : même arbre qu'AXe (rôles, libellés, identifiants, cadres) à chaque lecture`,
    `${same}/${repetitions}${firstDiff}`
  )
  return { native: median(nativeMs), axe: median(axeMs) }
}

async function warmDevice() {
  console.log(`— Simulateur déjà démarré ${udid}`)
  const native = makeNative()
  try {
    await simctl.terminate(udid, 'com.apple.Preferences').catch(() => {})
    await native.button(udid, 'home')
    await sleep(1500)
    await compareScreen('accueil', native)
    await simctl.launch(udid, 'com.apple.Preferences')
    await sleep(3000)
    await compareScreen('Réglages', native)

    // Toucher par libellé : le premier bouton nommé de la liste (hors barre d'état).
    // Libellé pris dans l'arbre lui-même : la mise en forme pour l'agent abrège les longs libellés.
    const before = await native.describe(udid)
    const buttons: string[] = []
    const collect = (el: UiElement) => {
      if (el.type === 'Button' && el.AXLabel && (el.frame?.width ?? 0) > 0) buttons.push(el.AXLabel)
      for (const child of el.children ?? []) collect(child)
    }
    before.forEach(collect)
    const button = buttons[0]
    check(!!button, 'Réglages : un bouton nommé à toucher', button ?? '')
    if (button) {
      const t = await timed(() => native.tapLabel(udid, button))
      let changed = false
      for (let i = 0; i < 20 && !changed; i++) {
        await sleep(250)
        changed = JSON.stringify(flat(await native.describe(udid))) !== JSON.stringify(flat(before))
      }
      check(
        changed,
        `toucher par libellé « ${button} » : l'écran a changé`,
        `${t.ms.toFixed(0)} ms`
      )
    }
    let refused = ''
    await native
      .tapLabel(udid, 'Aucun élément ne porte ce libellé 340')
      .catch((error: unknown) => (refused = String(error)))
    check(/No element labelled/.test(refused), 'libellé absent : refusé', refused)
  } finally {
    native.dispose()
    await simctl.terminate(udid, 'com.apple.Preferences').catch(() => {})
  }
}

const xcrun = (...a: string[]) => execFileSync('xcrun', a, { encoding: 'utf8' }).trim()

async function firstBoot() {
  console.log('— Simulateur neuf (premier démarrage)')
  // Même runtime et même modèle que le simulateur de l'essai.
  const devices = (
    JSON.parse(xcrun('simctl', 'list', 'devices', '-j')) as {
      devices: Record<string, { udid: string; deviceTypeIdentifier?: string }[]>
    }
  ).devices
  const [runtime, model] =
    Object.entries(devices)
      .map(([id, list]) => [id, list.find((d) => d.udid === udid)?.deviceTypeIdentifier] as const)
      .find(([, type]) => !!type) ?? []
  if (!runtime || !model) return check(false, 'runtime et modèle du simulateur de l’essai')
  const fresh = xcrun('simctl', 'create', 'Bobine 340 premier démarrage', model, runtime)
  console.log(`  créé ${fresh}`)
  const native = makeNative()
  try {
    xcrun('simctl', 'boot', fresh)
    const bootStart = performance.now()
    xcrun('simctl', 'bootstatus', fresh, '-b')
    console.log(
      `  démarré (bootstatus) en ${((performance.now() - bootStart) / 1000).toFixed(0)} s`
    )
    // L'aide est lancée dès la fin du démarrage, comme quand le panneau montre l'appareil (flux).
    const helperStart = performance.now()
    await native.screenshot(fresh)
    // AXe au même moment, une fois (pour comparer ; il échouait au premier démarrage).
    const axeFirst = await axe.describe(fresh).then(
      (roots) => `lu (${flat(roots).length} éléments)`,
      (error: unknown) => `échec : ${String(error).split('\n')[0]?.slice(0, 140)}`
    )
    console.log(`  AXe, aussitôt après le démarrage : ${axeFirst}`)
    // L'agent lit l'écran ; si l'aide répond que l'accessibilité démarre, il relit plus tard.
    const attempts: string[] = []
    let roots: UiElement[] | undefined
    while (!roots && performance.now() - helperStart < 120_000) {
      const at = ((performance.now() - helperStart) / 1000).toFixed(0)
      try {
        roots = await native.describe(fresh)
        attempts.push(`+${at} s lu`)
      } catch (error) {
        const message = String(error)
        attempts.push(`+${at} s ${/still starting/.test(message) ? 'démarre encore' : message}`)
        if (!/still starting/.test(message)) break
        await sleep(5000)
      }
    }
    console.log(`  lectures natives : ${attempts.join(', ')}`)
    check(
      !!roots && flat(roots).length > 5,
      'premier démarrage : la lecture native rend l’écran',
      roots ? `${flat(roots).length} éléments` : 'rien'
    )
    const axeAfter = await axe.describe(fresh).then(
      (r) => `lu (${flat(r).length} éléments)`,
      (error: unknown) => `échec : ${String(error).split('\n')[0]?.slice(0, 140)}`
    )
    console.log(`  AXe, ensuite : ${axeAfter}`)
  } finally {
    native.dispose()
    try {
      xcrun('simctl', 'shutdown', fresh)
    } catch {
      // déjà arrêté
    }
    xcrun('simctl', 'delete', fresh)
    console.log(`  supprimé ${fresh}`)
  }
}

try {
  await warmDevice()
  if (args.neuf) await firstBoot()
} finally {
  axe.dispose()
}
console.log(failures ? `✗ ${failures} échec(s)` : '✓ tout est vert')
process.exit(failures ? 1 : 0)
