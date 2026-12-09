/**
 * Essai réel des deux critères de la fiche 343 restés ouverts (fiche 346) : jamais en CI (Xcode 27,
 * un simulateur **déjà démarré** et l'aide construite : `./scripts/build-sim-helper`).
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/simulator-rotation-smoke.mts \
 *     --udid <simulateur démarré> [--captures <dossier>] [--etape simulator-app|video|tout]
 *
 * L'aide est lancée comme l'app la lance (sous `sandbox-exec` avec son profil, Xcode choisi) et
 * pilotée par son protocole (une ligne JSON par message) : les messages `screen` et les champs
 * `copies` / `late` de la fin d'enregistrement se lisent tels quels.
 * 1. `simulator-app` : Safari au premier plan, **la personne qui mène l'essai tourne l'appareil dans
 *    Simulator.app** (Appareil › Tourner à gauche, ⌘←) quand le script le demande. Attendus : un
 *    message `screen` qui dit la rotation, une capture couchée, un toucher par libellé juste
 *    (l'écran change). Puis remise droite dans Simulator.app (⌘→), message `screen` à 0°.
 * 2. `video` : écran d'accueil (qui reste droit), appareil tourné par l'aide, enregistrement
 *    lancé, puis Safari ouvert : **l'app tourne d'elle-même** pendant l'enregistrement. Attendus :
 *    vidéo lisible (`ffprobe`), taille du départ (portrait), 30 images/s, images d'après la
 *    rotation ajustées entières avec des bandes (image extraite par `ffmpeg`), `late` relevé.
 * Remet l'appareil droit et l'écran d'accueil à la fin. Ne crée ni ne touche aucun autre
 * simulateur ; n'arrête rien d'autre que sa propre aide.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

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

const { values } = parseArgs({
  options: { udid: { type: 'string' }, captures: { type: 'string' }, etape: { type: 'string' } }
})
const UDID = values.udid ?? ''
const STEP = values.etape ?? 'tout'
const CAPTURES = values.captures ?? join(tmpdir(), 'bobine-rotation-smoke')
const SAFARI = 'com.apple.mobilesafari'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let failures = 0
const check = (ok: boolean, label: string, detail = ''): void => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const xcrun = (...args: string[]) => execFileSync('xcrun', args).toString().trim()

type Message = Record<string, unknown>
interface Element {
  AXLabel?: string | null
  role?: string | null
  frame?: { x: number; y: number; width: number; height: number }
  children?: Element[]
}

async function main(): Promise<void> {
  if (!UDID) throw new Error('--udid manquant (un simulateur déjà démarré)')
  const booted = xcrun('simctl', 'list', 'devices', 'booted')
  if (!booted.includes(UDID)) throw new Error(`le simulateur ${UDID} n'est pas démarré`)
  const { runCommand } = await import('../src/main/simulator/run.ts')
  const { findHelper } = await import('../src/main/simulator/native/helper-path.ts')
  const { selectedXcode } = await import('../src/main/simulator/native/native-entry.ts')
  const { helperCommand } = await import('../src/main/simulator/native/native-driver.ts')
  const helper = findHelper([join(root, 'vendor', 'sim-helper')])
  if (!helper?.sandbox) throw new Error('aide absente : ./scripts/build-sim-helper')
  mkdirSync(CAPTURES, { recursive: true })
  const tempDir = join(tmpdir(), 'bobine-sim-helper-rotation-smoke')
  mkdirSync(tempDir, { recursive: true })
  const [file, ...args] = helperCommand(
    helper,
    UDID,
    await selectedXcode(runCommand),
    tempDir,
    CAPTURES
  ) as [string, ...string[]]
  const child = spawn(file, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, TMPDIR: tempDir }
  })
  const log: string[] = []
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => log.push(chunk))
  const replies = new Map<number, (message: Message) => void>()
  const screens: Message[] = []
  let hello: Message | undefined
  const helloSeen = new Promise<void>((resolve) => {
    createInterface({ input: child.stdout }).on('line', (line) => {
      const message = JSON.parse(line) as Message
      if (message['type'] === 'hello') {
        hello = message
        resolve()
      } else if (message['type'] === 'screen') screens.push(message)
      else if (typeof message['id'] === 'number') replies.get(message['id'])?.(message)
    })
  })
  let next = 1
  const request = (op: string, more: Message = {}, timeoutMs = 15_000) =>
    new Promise<Message>((resolve, reject) => {
      const id = next++
      const timer = setTimeout(() => reject(new Error(`${op} : pas de réponse`)), timeoutMs)
      replies.set(id, (message) => {
        clearTimeout(timer)
        if (message['ok'] === false) reject(new Error(`${op} : ${JSON.stringify(message)}`))
        else resolve(message)
      })
      child.stdin.write(`${JSON.stringify({ id, op, ...more })}\n`)
    })
  /** Attend un message `screen` qui vérifie `wanted`, au plus `ms` (essai mené à la main). */
  const screenWhere = async (wanted: (m: Message) => boolean, ms: number) => {
    const until = Date.now() + ms
    for (;;) {
      const found = screens.find(wanted)
      if (found) return found
      if (Date.now() > until) return undefined
      await sleep(200)
    }
  }
  const shot = async (name: string) => {
    const reply = await request('screenshot', { format: 'png' })
    const path = join(CAPTURES, `${name}.png`)
    execFileSync('sh', ['-c', `base64 -d > '${path}'`], {
      input: String(reply['data'])
    })
    const size = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', path])
      .toString()
      .match(/\d+/g)
      ?.slice(-2)
      .map(Number) ?? [0, 0]
    return { path, width: size[0] ?? 0, height: size[1] ?? 0 }
  }
  const flat = (elements: Element[]): Element[] =>
    elements.flatMap((e) => [e, ...flat(e.children ?? [])])

  try {
    await helloSeen
    const start = hello?.['screen'] as Message | undefined
    console.log(`Aide ${String(hello?.['helper'])}, écran ${JSON.stringify(start)}`)

    if (STEP === 'tout' || STEP === 'simulator-app') {
      console.log('— 1. Rotation faite dans Simulator.app')
      execFileSync('xcrun', ['simctl', 'launch', UDID, SAFARI], { stdio: 'ignore' })
      await sleep(2000) // Safari s'affiche (essai mené à la main, pas un test)
      const before = await shot('346-c1-avant')
      console.log(`  capture droite ${before.width}×${before.height}`)
      screens.length = 0
      console.log('  >>> Tournez l’appareil dans Simulator.app : Appareil › Tourner à gauche (⌘←)')
      const turned = await screenWhere((m) => m['rotation'] !== 0, 90_000)
      check(!!turned, 'message `screen` après la rotation de Simulator.app', JSON.stringify(turned))
      await sleep(1500) // l'animation de rotation finit
      const after = await shot('346-c1-couche')
      check(
        after.width > after.height,
        'capture couchée',
        `${after.width}×${after.height} ; ${after.path}`
      )
      const read = await request('describe')
      const all = flat((read['elements'] as Element[] | undefined) ?? [])
      const target = all.find(
        (e) =>
          e.role === 'AXButton' &&
          !!e.AXLabel &&
          /onglets|tabs/i.test(e.AXLabel) &&
          !!e.frame &&
          e.frame.width > 0
      )
      check(!!target, 'lecture couchée : bouton « Onglets » trouvé', target?.AXLabel ?? 'absent')
      if (target?.frame) {
        const { x, y, width, height } = target.frame
        const tapped = await request('tap', { x: x + width / 2, y: y + height / 2 })
        check(
          tapped['changed'] === true || tapped['settled'] === true,
          'toucher par libellé en paysage : l’écran change',
          JSON.stringify(tapped)
        )
        await sleep(1000)
        await shot('346-c1-apres-toucher')
        await request('button', { button: 'home' }).catch(() => undefined)
      }
      screens.length = 0
      console.log('  >>> Remettez l’appareil droit dans Simulator.app : Tourner à droite (⌘→)')
      const back = await screenWhere((m) => m['rotation'] === 0, 90_000)
      check(!!back, 'message `screen` au retour droit', JSON.stringify(back))
    }

    if (STEP === 'tout' || STEP === 'video') {
      console.log('— 2. Enregistrement pendant que l’app tourne d’elle-même')
      execFileSync('xcrun', ['simctl', 'terminate', UDID, SAFARI], { stdio: 'ignore' })
      await request('button', { button: 'home' })
      await sleep(1000)
      const rotated = await request('rotate', { direction: 'left' })
      console.log(`  appareil tourné, accueil droit : ${JSON.stringify(rotated)}`)
      const path = join(CAPTURES, `346-c2-${Date.now()}.mp4`)
      const started = await request('recordStart', { path, maxSeconds: 30 })
      console.log(`  enregistrement ${JSON.stringify(started)}`)
      await sleep(2000)
      screens.length = 0
      execFileSync('xcrun', ['simctl', 'launch', UDID, SAFARI], { stdio: 'ignore' })
      const turned = await screenWhere((m) => m['rotation'] !== 0, 15_000)
      check(!!turned, 'Safari tourne de lui-même pendant l’enregistrement', JSON.stringify(turned))
      await sleep(3000)
      const ended = await request('recordStop', {}, 20_000)
      console.log(`  fin : ${JSON.stringify(ended)}`)
      check(!ended['failure'], 'enregistrement fini sans échec', String(ended['failure'] ?? ''))
      check(
        typeof ended['late'] === 'number',
        `late = ${String(ended['late'])}, copies = ${String(ended['copies'])}, images = ${String(ended['frames'])}`
      )
      const probe = execFileSync('ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-count_frames',
        '-show_entries',
        'stream=width,height,avg_frame_rate,nb_read_frames:format=duration',
        '-of',
        'json',
        path
      ]).toString()
      console.log(`  ffprobe : ${probe.replace(/\s+/g, ' ')}`)
      const info = JSON.parse(probe) as {
        streams: { width: number; height: number; nb_read_frames: string; avg_frame_rate: string }[]
      }
      const video = info.streams[0]
      check(
        !!video && Number(video.nb_read_frames) > 0 && video.height > video.width,
        'vidéo lisible, taille du départ (portrait)',
        `${statSync(path).size} octets`
      )
      const last = join(CAPTURES, '346-c2-image-apres-rotation.png')
      execFileSync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-sseof',
        '-1',
        '-i',
        path,
        '-frames:v',
        '1',
        last
      ])
      console.log(`  image d'après la rotation (bandes attendues) : ${last}`)
      // Remise droite : Safari fermé, accueil, appareil tourné dans l'autre sens.
      execFileSync('xcrun', ['simctl', 'terminate', UDID, SAFARI], { stdio: 'ignore' })
      await request('button', { button: 'home' })
      await request('rotate', { direction: 'right' })
    }
  } catch (error) {
    check(false, 'échec', String(error).split('\n')[0])
  } finally {
    child.stdin.end()
    await new Promise((resolve) => child.once('exit', resolve))
    const ended = log.join('').match(/recording ended[^\n]*/g)
    if (ended) console.log(`  journal de l'aide : ${ended.join(' | ')}`)
  }
  console.log(failures ? `✗ ${failures} échec(s)` : '✓ critères vérifiés')
  process.exit(failures ? 1 : 0)
}

void main()
