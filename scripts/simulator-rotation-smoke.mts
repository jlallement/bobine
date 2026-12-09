/**
 * Essai réel des deux critères de la fiche 343 restés ouverts (fiche 346) : jamais en CI (Xcode 27,
 * un simulateur **déjà démarré** et l'aide construite : `./scripts/build-sim-helper`).
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/simulator-rotation-smoke.mts \
 *     --udid <simulateur démarré> [--captures <dossier>] [--etape simulator-app|video|tout|lecture]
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
  // Relit l'écran jusqu'à trouver un élément de ce libellé (ou jusqu'à la limite) : on attend
  // ce que l'on veut voir, pas une durée.
  const untilFound = async (label: RegExp, limitMs: number): Promise<Element | undefined> => {
    const end = Date.now() + limitMs
    while (Date.now() < end) {
      // Un écran qui bouge encore est refusé par l'aide (elle le dit) : relu jusqu'à la limite.
      const read = await request('describe').catch((error: unknown) => {
        if (/screen-changed|accessibility-timeout/.test(String(error))) return {} as Message
        throw error
      })
      const found = flat((read['elements'] as Element[] | undefined) ?? []).find(
        (e) => !!e.AXLabel && label.test(e.AXLabel)
      )
      if (found) return found
      await sleep(250)
    }
    return undefined
  }

  try {
    await helloSeen
    const start = hello?.['screen'] as Message | undefined
    console.log(`Aide ${String(hello?.['helper'])}, écran ${JSON.stringify(start)}`)

    if (STEP === 'lecture') {
      // Ce que l'aide lit de l'écran tel qu'il est : pour écrire une vérification sur les vrais
      // libellés plutôt que sur ceux qu'on suppose.
      const read = await request('describe')
      for (const e of flat((read['elements'] as Element[] | undefined) ?? []))
        if (e.AXLabel) console.log(`  ${e.role ?? '?'} « ${e.AXLabel} »`)
    }

    if (STEP === 'tout' || STEP === 'simulator-app') {
      console.log('— 1. Rotation faite dans Simulator.app')
      // Une page (même en erreur) plutôt qu'un simple lancement : Safari quitte la vue des
      // onglets d'un essai précédent et montre sa barre, donc le bouton « Onglets ».
      execFileSync('xcrun', ['simctl', 'openurl', UDID, 'http://localhost:9/'], { stdio: 'ignore' })
      await sleep(2000) // Safari s'affiche (essai mené à la main, pas un test)
      const before = await shot('346-c1-avant')
      console.log(`  capture droite ${before.width}×${before.height}`)
      screens.length = 0
      console.log('  >>> Tournez l’appareil dans Simulator.app : Appareil › Tourner à gauche (⌘←)')
      const turned = await screenWhere((m) => m['rotation'] !== 0, 90_000)
      check(!!turned, 'message `screen` après la rotation de Simulator.app', JSON.stringify(turned))
      // La barre de Safari revient une fois la rotation finie : on attend son bouton « Onglets »,
      // puis la capture montre l'écran posé.
      const target = await untilFound(/^(onglets|tabs)$/i, 10_000)
      check(!!target, 'lecture couchée : bouton « Onglets » trouvé', target?.AXLabel ?? 'absent')
      const after = await shot('346-c1-couche')
      check(
        after.width > after.height,
        'capture couchée',
        `${after.width}×${after.height} ; ${after.path}`
      )
      if (target?.frame) {
        const { x, y, width, height } = target.frame
        const tapped = await request('tap', { x: x + width / 2, y: y + height / 2 })
        // La preuve que le toucher est tombé sur « Onglets » : la vue des onglets s'ouvre, avec
        // son bouton « OK » (le seul de ses libellés que Safari garde en paysage comme en
        // portrait). `settled` ne dit que si l'écran a fini de bouger.
        const overview = await untilFound(/^(ok|done)$/i, 10_000)
        check(
          !!overview,
          'toucher par libellé en paysage : la vue des onglets s’ouvre',
          `${JSON.stringify(tapped)} ; ${overview?.AXLabel ?? 'vue absente'}`
        )
        await shot('346-c1-apres-toucher')
      }
      screens.length = 0
      console.log('  >>> Remettez l’appareil droit dans Simulator.app : Tourner à droite (⌘→)')
      const back = await screenWhere((m) => m['rotation'] === 0, 90_000)
      check(!!back, 'message `screen` au retour droit', JSON.stringify(back))
    }

    if (STEP === 'tout' || STEP === 'video') {
      console.log('— 2. Enregistrement pendant que l’app tourne d’elle-même')
      try {
        execFileSync('xcrun', ['simctl', 'terminate', UDID, SAFARI], { stdio: 'ignore' })
      } catch {
        // Safari pas lancé : rien à fermer
      }
      await request('button', { button: 'home' })
      // Appareil remis droit (un essai interrompu a pu le laisser tourné) : quart de tour à droite
      // jusqu'au portrait, quatre au plus.
      for (let turn = 0; turn < 4; turn++) {
        const answer = await request('rotate', { direction: 'right' })
        if (answer['orientation'] === 'portrait') break
      }
      await sleep(1000)
      const rotated = await request('rotate', { direction: 'left' })
      console.log(`  appareil tourné, accueil droit : ${JSON.stringify(rotated)}`)
      const path = join(CAPTURES, `346-c2-${Date.now()}.mp4`)
      const started = await request('recordStart', { path, maxSeconds: 30 })
      console.log(`  enregistrement ${JSON.stringify(started)}`)
      await sleep(2000)
      screens.length = 0
      // Une page (comme en 1) : Safari quitte sa vue des onglets et montre sa barre.
      execFileSync('xcrun', ['simctl', 'openurl', UDID, 'http://localhost:9/'], { stdio: 'ignore' })
      const turned = await screenWhere((m) => m['rotation'] !== 0, 15_000)
      check(!!turned, 'Safari tourne de lui-même pendant l’enregistrement', JSON.stringify(turned))
      // Safari affiché en paysage (sa barre lue), une capture de référence, puis encore une
      // seconde d'images de cet écran dans la vidéo.
      // Démarrage à froid lent sous charge : l'écran de l'appareil reste noir plusieurs secondes
      // (mesuré), la vidéo aussi.
      const bar = await untilFound(/^(onglets|tabs)$/i, 60_000)
      check(!!bar, 'Safari affiché en paysage pendant l’enregistrement', bar?.AXLabel ?? 'absent')
      const reference = await shot('346-c2-reference')
      await sleep(1000)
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
      // Luminance moyenne (0-255) : l'écran de Safari est clair ; une image noire (≈ 16 en
      // YUV limité) dirait que le paysage n'est pas enregistré.
      const luma = (file: string) =>
        Number(
          /YAVG=([\d.]+)/.exec(
            execFileSync('ffmpeg', [
              '-v',
              'error',
              '-i',
              file,
              '-vf',
              'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-',
              '-f',
              'null',
              '-'
            ]).toString()
          )?.[1] ?? 0
        )
      const lastLuma = luma(last)
      check(
        lastLuma > 40,
        'dernière image de la vidéo : l’écran paysage (pas noire)',
        `luminance ${lastLuma.toFixed(1)}, référence ${luma(reference.path).toFixed(1)}`
      )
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
