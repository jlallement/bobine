/**
 * Passe de `pnpm simulator-smoke` (fiche 337, ADR-0087 ; seul moteur depuis la fiche 344) : la
 * vraie aide `bobine-sim-helper`, lancée comme l'app la lance (sous `sandbox-exec` avec son profil,
 * Xcode choisi), rejoue les gestes du moteur sur le simulateur de l'essai : disponibilité, toucher,
 * lecture de l'écran, bouton, saisie (longue comprise), collage, capture, flux, doigt en direct,
 * oubli de l'appareil. Jamais en CI (Xcode 27 et un simulateur demandés).
 *
 * Les modules du main s'importent tels quels sous Node : un crochet de résolution traduit les
 * chemins `@shared/…` et les imports relatifs sans extension (comme Vite).
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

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

type Check = (ok: boolean, label: string, detail?: string) => void
type Point = { x: number; y: number }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Relit `probe` jusqu'à ce que `ok` soit vrai ou que le budget soit épuisé (machine chargée : pas
 * d'attente fixe qui tombe juste à côté) ; rend la dernière lecture.
 */
async function waitUntil<T>(
  probe: () => Promise<T>,
  ok: (value: T) => boolean,
  budgetMs: number,
  everyMs = 250
): Promise<T> {
  const until = Date.now() + budgetMs
  for (;;) {
    const value = await probe()
    if (ok(value) || Date.now() >= until) return value
    await sleep(everyMs)
  }
}

/** Aides en marche pour cet appareil (ligne de commande lue par `ps`). */
const helpersFor = (udid: string) =>
  execFileSync('ps', ['-axo', 'pid=,command='])
    .toString()
    .split('\n')
    .filter((line) => line.includes('bobine-sim-helper --udid') && line.includes(udid))

export async function nativePass(udid: string, check: Check): Promise<void> {
  console.log('— Moteur du simulateur avec la vraie aide')
  const { runCommand } = await import('../src/main/simulator/run.ts')
  const { Simctl } = await import('../src/main/simulator/simctl.ts')
  const { formatScreen, TEXT_INPUTS } = await import('../src/main/simulator/screen-format.ts')
  const { coreSimulatorVersion, findHelper, nativeUnavailable } =
    await import('../src/main/simulator/native/helper-path.ts')
  const { selectedXcode } = await import('../src/main/simulator/native/native-entry.ts')
  const { NativeDriver, TYPING_CHUNK } =
    await import('../src/main/simulator/native/native-driver.ts')

  const helper = findHelper([join(root, 'vendor', 'sim-helper')])
  check(
    !!helper?.sandbox,
    'aide construite, avec son profil de bac à sable',
    helper ? helper.binary : 'lancer ./scripts/build-sim-helper'
  )
  if (!helper?.sandbox) return
  const coreSimulator = coreSimulatorVersion()
  const unavailable = nativeUnavailable(process.platform, helper, coreSimulator)
  check(
    !unavailable,
    'moteur natif disponible sur ce Mac',
    unavailable ?? `CoreSimulator ${coreSimulator}`
  )
  if (unavailable) return

  const simctl = new Simctl(runCommand)
  const driver = new NativeDriver({
    helper,
    coreSimulator,
    run: runCommand,
    tempDir: join(tmpdir(), 'bobine-sim-helper-smoke'),
    developerDir: () => selectedXcode(runCommand)
  })
  const screen = async () =>
    formatScreen(await driver.describe(udid), 20_000, () => 'ref').lines.join('\n')
  /** Ligne d'un champ de saisie dans l'écran tel que l'agent le lit (`formatScreen`, fiche 273). */
  const inputLine = new RegExp(`^\\s*- (${[...TEXT_INPUTS].join('|')})\\b`)
  /**
   * Le premier champ de saisie de l'écran lu comme l'agent le lit (vide et sans nom compris) : sa
   * ligne et le point à toucher, attendu le temps que l'app s'affiche. Une lecture refusée (écran
   * qui change, accessibilité qui démarre) est relue dans le budget, sa raison gardée.
   */
  const waitTextField = async (budgetMs: number) => {
    const until = Date.now() + budgetMs
    for (;;) {
      const points: Point[] = []
      let refused = ''
      const read = await driver.describe(udid).catch((error: unknown) => {
        refused = String(error)
        return []
      })
      const lines = formatScreen(read, 20_000, (center) => {
        points.push(center)
        return `ref_${points.length}`
      }).lines
      const index = lines.findIndex((line) => inputLine.test(line))
      const point = points[index]
      if (point) return { line: lines[index]?.trim() ?? '', point }
      if (Date.now() >= until) {
        if (refused) console.log(`  … dernière lecture refusée : ${refused}`)
        return undefined
      }
      await sleep(500)
    }
  }
  try {
    const version = await driver.check()
    check(
      version.ok,
      'aide : version et protocole',
      version.ok ? version.version : JSON.stringify(version)
    )
    if (!version.ok) return

    // Toucher : une ligne de Réglages, l'écran change.
    await simctl.terminate(udid, 'com.apple.Preferences').catch(() => {})
    await simctl.launch(udid, 'com.apple.Preferences')
    await sleep(2500)
    // Réglages affiché (liste lue) avant de toucher : jusqu'à 15 s sur une machine chargée.
    let points: Point[] = []
    let first = formatScreen([], 20_000, () => 'ref')
    for (let i = 0; i < 15; i++) {
      points = []
      // Réglages encore en train de s'ouvrir : l'aide refuse de lire un écran qui change (elle le
      // dit) ; c'est « pas encore affiché », comme une liste vide. Toute autre erreur remonte.
      const elements = await driver.describe(udid).catch((error: unknown) => {
        // Réglages pas encore affiché (écran qui change, accessibilité pas encore prête) : on
        // relit, dans la limite de la boucle ; toute autre erreur arrête l'essai.
        if (/screen changed while it was being read|did not answer within/.test(String(error)))
          return []
        throw error
      })
      first = formatScreen(elements, 20_000, (center) => {
        points.push(center)
        return `ref_${points.length}`
      })
      if (first.lines.some((line) => /^\s*- (Button|Cell)/.test(line))) break
      await sleep(1000)
    }
    const target = points[first.lines.findIndex((line) => /^\s*- (Button|Cell)/.test(line))]
    const t0 = performance.now()
    if (target) await driver.tap(udid, target)
    const tapMs = performance.now() - t0
    const firstScreen = first.lines.join('\n')
    const changed = target
      ? await waitUntil(screen, (now) => now !== firstScreen, 10_000)
      : firstScreen
    check(
      !!target && changed !== firstScreen,
      'toucher par l’aide (sous bac à sable) : l’écran a changé',
      `${tapMs.toFixed(0)} ms`
    )
    check(
      helpersFor(udid).length === 1,
      'une seule aide pour l’appareil',
      helpersFor(udid).join(' | ')
    )

    // Bouton accueil, puis saisie et collage dans le champ de recherche de Réglages.
    await driver.button(udid, 'home')
    await sleep(800)
    await simctl.terminate(udid, 'com.apple.Preferences')
    await simctl.launch(udid, 'com.apple.Preferences')
    const field = await waitTextField(10_000)
    check(
      !!field,
      'champ de recherche trouvé (lecture native, comme l’agent le lit)',
      field?.line ?? 'aucun'
    )
    if (field) {
      await driver.tap(udid, field.point)
      await sleep(800)
      const { toMacRoman } = await import('../src/main/simulator/simctl.ts')
      const { helperKeymap, KeyboardLayouts } =
        await import('../src/main/simulator/keyboard-layout.ts')
      const encoded = toMacRoman('Zoé ça')
      if ('bytes' in encoded) {
        // Comme Bobine (fiche 346) : presse-papiers relu ; pas pris, refus clair (rien collé), et
        // l'agent recommence touche par touche, comme le refus le lui dit.
        const refused = await simctl.pbcopyChecked(udid, encoded.bytes, 'Zoé ça').then(
          () => '',
          (error: unknown) => String(error)
        )
        console.log(
          `  … presse-papiers : ${refused ? `refusé (${refused.slice(0, 90)}…)` : 'pris, collé'}`
        )
        if (!refused) await driver.paste(udid)
        else {
          const keyboard = new KeyboardLayouts({
            run: runCommand,
            xcrun: 'xcrun',
            keymap: helperKeymap(runCommand, () => helper, join(tmpdir(), 'bobine-smoke-keymap'))
          })
          await driver.typeStrokes(udid, (await keyboard.plan(udid, 'Zoé ça')).strokes)
        }
        const pasted = await waitUntil(
          () => waitTextField(0),
          (now) => !!now?.line.includes('Zoé ça'),
          5000
        )
        check(
          !!pasted?.line.includes('Zoé ça'),
          'collage (⌘V), ou refus clair puis frappe touche par touche',
          pasted?.line.slice(-60) ?? ''
        )
      }
      const pid = helpersFor(udid)[0]?.trim().split(' ')[0]
      const long = '1234567890'.repeat(120)
      const started = performance.now()
      let typedError = ''
      await driver.typeKeys(udid, long).catch((error: unknown) => (typedError = String(error)))
      const seconds = (performance.now() - started) / 1000
      check(
        !typedError && helpersFor(udid)[0]?.trim().split(' ')[0] === pid,
        `longue saisie (${long.length} caractères, morceaux de ${TYPING_CHUNK}) : sans erreur, même aide`,
        typedError || `${seconds.toFixed(1)} s`
      )
      const typed = await waitUntil(
        () => waitTextField(0),
        (now) => !!now && now.line !== field.line && !now.line.includes('Zoé ça'),
        5000
      )
      check(
        !!typed && typed.line !== field.line,
        'la saisie est dans le champ',
        typed?.line.slice(0, 80) ?? ''
      )
    }

    // Capture.
    const jpeg = await driver.screenshot(udid)
    check(
      jpeg[0] === 0xff && jpeg[1] === 0xd8 && jpeg.length > 10_000,
      'capture JPEG par l’aide',
      `${Math.round(jpeg.length / 1024)} Ko`
    )

    // Flux pendant des balayages, puis doigt en direct sur l'accueil.
    await driver.button(udid, 'home')
    await sleep(800)
    let frames = 0
    const ends: string[] = []
    const video = driver.video(udid, {
      frame: () => frames++,
      end: (reason) => ends.push(reason)
    })
    for (let i = 0; i < 3; i++) {
      await driver.swipe(udid, { x: 330, y: 500 }, { x: 70, y: 500 }, 0.4)
      await driver.swipe(udid, { x: 70, y: 500 }, { x: 330, y: 500 }, 0.4)
    }
    video?.stop()
    check(
      frames >= 20 && ends.length === 0,
      'flux du panneau par l’aide pendant des balayages',
      `${frames} images`
    )

    const before = await driver.screenshot(udid)
    await driver.touchDown(udid, { x: 340, y: 500 })
    for (let x = 320; x >= 60; x -= 26) {
      driver.touchMove(udid, { x, y: 500 })
      await sleep(16)
    }
    await driver.touchUp(udid, { x: 60, y: 500 })
    const after = await waitUntil(
      () => driver.screenshot(udid),
      (now) => !before.equals(now),
      5000
    )
    check(
      !before.equals(after),
      'doigt en direct (appui, déplacements, relâchement) : l’écran a changé'
    )
    await driver.button(udid, 'home')

    // Oubli de l'appareil : l'aide s'arrête.
    driver.forget(udid)
    for (let i = 0; i < 20 && helpersFor(udid).length > 0; i++) await sleep(250)
    check(helpersFor(udid).length === 0, 'appareil oublié : plus d’aide en marche')
  } catch (error) {
    check(false, 'moteur natif', String(error))
  } finally {
    driver.dispose()
  }
}
