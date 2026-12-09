/**
 * Essai réel de la lecture native de l'écran du simulateur (fiche 340) : jamais en CI (Xcode 27,
 * un simulateur, l'aide construite par `./scripts/build-sim-helper`). La comparaison avec AXe est
 * partie avec lui (fiche 344) : la parité a été établie à la fiche 340.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/simulator-describe-smoke.mts \
 *     --udid <simulateur déjà démarré> [--repetitions 50] [--neuf]
 *
 * 1. Sur le simulateur donné (déjà démarré) : accueil puis Réglages, lus `--repetitions` fois de
 *    suite par la vraie aide, sous son bac à sable ; médiane, refus comptés, et chaque arbre
 *    accepté identique au premier (l'horloge de la barre d'état exclue).
 * 2. Toucher par libellé : le premier bouton nommé de Réglages, puis l'écran a changé ; un libellé
 *    absent est refusé.
 * 3. `--neuf` : un simulateur **neuf** (« Bobine 340 premier démarrage », créé puis supprimé) :
 *    l'aide est lancée dès la fin du démarrage (comme quand le panneau montre l'appareil), puis la
 *    lecture est demandée comme le ferait l'agent, de nouveau quand l'aide dit que l'accessibilité
 *    démarre encore.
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
    repetitions: { type: 'string', default: '50' },
    neuf: { type: 'boolean', default: false }
  }
})
if (!args.udid) {
  console.error('usage: simulator-describe-smoke.mts --udid <UDID> [--repetitions 50] [--neuf]')
  process.exit(64)
}
const udid = args.udid
const repetitions = Number(args.repetitions)

const { runCommand } = await import('../src/main/simulator/run.ts')
const { Simctl } = await import('../src/main/simulator/simctl.ts')
const { coreSimulatorVersion, findHelper } =
  await import('../src/main/simulator/native/helper-path.ts')
const { selectedXcode } = await import('../src/main/simulator/native/native-entry.ts')
const { NativeDriver } = await import('../src/main/simulator/native/native-driver.ts')
const { labelTarget } = await import('../src/main/simulator/native/screen-reading.ts')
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
if (!helper?.sandbox) {
  console.error('✗ aide du moteur absente : ./scripts/build-sim-helper')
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

type Native = InstanceType<typeof NativeDriver>

/** Écart entre deux arbres à plat : lignes propres à chacun, sinon première position différente. */
function difference(a: string[], b: string[], names: [string, string]): string {
  const onlyA = a.filter((line) => !b.includes(line))
  const onlyB = b.filter((line) => !a.includes(line))
  if (onlyA.length + onlyB.length > 0)
    return `${names[0]} seul (${onlyA.length}) ${onlyA.slice(0, 3).join(' | ')} ; ${names[1]} seul (${onlyB.length}) ${onlyB.slice(0, 3).join(' | ')}`
  const at = a.findIndex((line, i) => line !== b[i])
  const index = at === -1 ? Math.min(a.length, b.length) : at
  return `mêmes lignes, ordre ou nombre différent (${a.length} contre ${b.length}) ; position ${index} : ${a[index] ?? '—'} / ${b[index] ?? '—'}`
}

/** Une lecture native : l'arbre, ou le refus de l'aide (`screen-changed`…), jamais caché. */
async function nativeRead(native: Native) {
  const start = performance.now()
  try {
    const roots = await native.describe(udid)
    return { roots, ms: performance.now() - start }
  } catch (error) {
    return { refused: String(error).split('\n')[0] ?? '', ms: performance.now() - start }
  }
}

const refusalKind = (message: string) =>
  /screen changed/.test(message)
    ? 'écran changé'
    : /still starting/.test(message)
      ? 'démarre encore'
      : message.slice(0, 120)

const tally = (kinds: string[]) =>
  Object.entries(
    kinds.reduce<Record<string, number>>((acc, k) => ((acc[k] = (acc[k] ?? 0) + 1), acc), {})
  )
    .map(([k, n]) => `${k} ×${n}`)
    .join(', ')

/**
 * Lectures natives à la suite : refus comptés, arbres acceptés comparés au premier.
 */
async function soloReads(name: string, native: Native, count = repetitions) {
  const ms: number[] = []
  const refused: string[] = []
  const trees = new Set<string>()
  let first: string[] | undefined
  let change = ''
  for (let i = 0; i < count; i++) {
    const read = await nativeRead(native)
    ms.push(read.ms)
    if (read.roots) {
      const lines = flat(read.roots)
      trees.add(JSON.stringify(lines))
      first ??= lines
      if (!change && JSON.stringify(lines) !== JSON.stringify(first))
        change = ` ; lecture ${i + 1} : ${difference(first, lines, ['1re', 'celle-ci'])}`
    } else refused.push(refusalKind(read.refused))
  }
  console.log(
    `  ${name}, ${count} lectures natives seules : ${count - refused.length} acceptées${refused.length ? ` (refus : ${tally(refused)})` : ''} ; ${trees.size} arbre(s) différent(s) parmi les acceptées ; médiane ${median(ms).toFixed(0)} ms (max ${Math.max(...ms).toFixed(0)})`
  )
  check(
    trees.size === 1,
    `${name} : ${count} lectures natives seules, toutes acceptées identiques`,
    `${trees.size} arbre(s)${change}`
  )
  return { refused: refused.length, trees: trees.size }
}

async function warmDevice() {
  console.log(`— Simulateur déjà démarré ${udid}`)
  const native = makeNative()
  try {
    // Préalable, dit en sortie : l'accessibilité de l'appareil répond (simulateur juste démarré
    // pour l'essai : sa mise en route prend ≈ 30 s après la première question).
    const ready = performance.now()
    let first = await nativeRead(native)
    while (!first.roots && performance.now() - ready < 90_000) {
      await sleep(2000)
      first = await nativeRead(native)
    }
    console.log(
      `  accessibilité prête en ${((performance.now() - ready) / 1000).toFixed(0)} s${first.roots ? '' : ` : non (${first.refused})`}`
    )
    await simctl.terminate(udid, 'com.apple.Preferences').catch(() => {})
    await native.button(udid, 'home')
    await sleep(1500)
    await soloReads('accueil', native)
    await simctl.launch(udid, 'com.apple.Preferences')
    await sleep(3000)
    await soloReads('Réglages', native)

    // Toucher par libellé : le premier bouton nommé de la liste (hors barre d'état).
    // Libellé pris dans l'arbre lui-même : la mise en forme pour l'agent abrège les longs libellés.
    const before = await native.describe(udid)
    const buttons: string[] = []
    const collect = (el: UiElement) => {
      if (el.type === 'Button' && el.AXLabel && (el.frame?.width ?? 0) > 0) buttons.push(el.AXLabel)
      for (const child of el.children ?? []) collect(child)
    }
    before.forEach(collect)
    // Un libellé qui ne désigne qu'un élément visible (les autres sont refusés, sans deviner).
    const button = buttons.find((label) => labelTarget(before, label).kind === 'visible')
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
        attempts.push(`+${at} s ${refusalKind(message)}`)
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

await warmDevice()
if (args.neuf) await firstBoot()
console.log(failures ? `✗ ${failures} échec(s)` : '✓ tout est vert')
process.exit(failures ? 1 : 0)
