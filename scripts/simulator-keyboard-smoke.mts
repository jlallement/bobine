/**
 * Essai réel de la saisie touche par touche selon la disposition du clavier (fiche 338) : jamais en
 * CI (Xcode 27, un simulateur et l'aide native construite : `./scripts/build-sim-helper`).
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/simulator-keyboard-smoke.mts \
 *     [--keep] [--captures <dossier>] [--texte "…"] [--dispositions en_US,fr_FR,de_DE,en_GB]
 *
 * Crée son propre simulateur (« Bobine Keyboard Smoke », jamais celui de l'utilisateur). Ouvre dans
 * Safari une page servie ici (le champ renvoie sa valeur à ce serveur), y tape le texte touche par
 * touche par le vrai code de Bobine (disposition lue sur l'appareil, table de l'aide), avec le
 * moteur du simulateur (le seul depuis la fiche 344), capture l'écran :
 * 1. appareil **neuf**, liste des claviers jamais réglée : la disposition de la langue du Mac ;
 * 2. pour chaque mode de `--dispositions` : réglé comme mode en cours (ses seuls réglages),
 *    appareil redémarré ;
 * à chaque étape, le même texte est aussi **collé** (⌘V, fiche 346) ;
 * La bascule à chaud (⌃Espace au clavier matériel) n'est plus essayée ici : elle passait par AXe,
 * retiré (fiche 344) ; la relecture de la disposition avant chaque saisie reste couverte par les
 * tests de `keyboard-layout.ts`.
 * Supprime le simulateur à la fin (sauf --keep).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { registerHooks } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// Modules du main importés tels quels (chemins `@shared/…`, imports sans extension), comme
// `simulator-smoke-native.mts`.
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
  options: {
    keep: { type: 'boolean' },
    captures: { type: 'string' },
    texte: { type: 'string' },
    dispositions: { type: 'string' }
  }
})
const TEXT = values.texte ?? 'Zoé a 12 € @home #1'
const MODES = (values.dispositions ?? 'en_US,fr_FR').split(',').filter(Boolean)
const inputMode = (mode: string) =>
  `${mode}@sw=${mode.startsWith('fr') ? 'AZERTY' : mode.startsWith('de') ? 'QWERTZ' : 'QWERTY'};hw=Automatic`
const CAPTURES = values.captures ?? join(tmpdir(), 'bobine-keyboard-smoke')
const DEVICE_NAME = 'Bobine Keyboard Smoke'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let failures = 0
const check = (ok: boolean, label: string, detail = ''): void => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

const xcrun = (...args: string[]) => execFileSync('xcrun', args).toString().trim()

/** Page de saisie : le champ envoie sa valeur au serveur à chaque frappe. */
interface Page {
  url: string
  value: () => string
  /** La page est chargée, et son champ a le point (signalés par la page). */
  loaded: () => boolean
  focused: () => boolean
  reset: () => void
  stop: () => void
}

function startPage(): Promise<Page> {
  let value = ''
  /** Envois de la page numérotés : un ancien arrivé après le dernier ne l'écrase pas. */
  let latest = 0
  let loaded = false
  let focused = false
  const page = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<textarea id=t autocapitalize=off autocorrect=off spellcheck=false style="width:95%;height:160px;font-size:22px"></textarea>
<pre id=c style="font-size:13px;white-space:pre-wrap"></pre>
<script>fetch('/loaded',{method:'POST'});t.onfocus=()=>fetch('/focused',{method:'POST'});
t.oninput=()=>{c.textContent=[...t.value].map(x=>x+' U+'+x.codePointAt(0).toString(16).toUpperCase()).join('\\n');
fetch('/value',{method:'POST',body:JSON.stringify([++n,t.value])})};let n=0</script>`
  const server = createServer((req, res) => {
    if (req.method === 'POST') {
      let body = ''
      req.setEncoding('utf8')
      req.on('data', (chunk: string) => (body += chunk))
      req.on('end', () => {
        if (req.url === '/loaded') loaded = true
        else if (req.url === '/focused') focused = true
        else {
          const [n, text] = JSON.parse(body) as [number, string]
          if (n > latest) [latest, value] = [n, text]
        }
        res.end()
      })
      return
    }
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(page)
  })
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo
      resolve({
        url: `http://127.0.0.1:${port}/`,
        value: () => value,
        loaded: () => loaded,
        focused: () => focused,
        reset: () => {
          value = ''
          latest = 0
          loaded = false
          focused = false
        },
        stop: () => server.close()
      })
    })
  )
}

async function main(): Promise<void> {
  const { runCommand } = await import('../src/main/simulator/run.ts')
  const { findHelper } = await import('../src/main/simulator/native/helper-path.ts')
  const { selectedXcode } = await import('../src/main/simulator/native/native-entry.ts')
  const { NativeDriver } = await import('../src/main/simulator/native/native-driver.ts')
  const { clipboardHolds, toMacRoman } = await import('../src/main/simulator/simctl.ts')
  const { DEFAULT_HW_LAYOUTS, helperKeymap, KeyboardLayouts } =
    await import('../src/main/simulator/keyboard-layout.ts')

  const helper = findHelper([join(root, 'vendor', 'sim-helper')])
  if (!helper?.sandbox) {
    console.log('✗ aide du moteur absente : ./scripts/build-sim-helper')
    process.exit(1)
  }
  mkdirSync(CAPTURES, { recursive: true })
  const tempDir = join(tmpdir(), 'bobine-sim-helper-keyboard-smoke')
  const keyboard = new KeyboardLayouts({
    run: runCommand,
    xcrun: 'xcrun',
    keymap: helperKeymap(runCommand, () => helper, tempDir)
  })
  const native = new NativeDriver({
    helper,
    run: runCommand,
    tempDir,
    developerDir: () => selectedXcode(runCommand)
  })
  const page = await startPage()

  const runtimes = JSON.parse(xcrun('simctl', 'list', 'runtimes', '-j')) as {
    runtimes: { identifier: string; platform?: string; isAvailable?: boolean }[]
  }
  const runtime = runtimes.runtimes.filter((r) => r.platform === 'iOS' && r.isAvailable).at(-1)
  if (!runtime) throw new Error('aucun runtime iOS')
  const udid = xcrun(
    'simctl',
    'create',
    DEVICE_NAME,
    'com.apple.CoreSimulator.SimDeviceType.iPhone-17',
    runtime.identifier
  )
  console.log(`Simulateur ${DEVICE_NAME} ${udid} (${runtime.identifier}), texte « ${TEXT} »`)
  const spawnDefaults = (...args: string[]) =>
    xcrun('simctl', 'spawn', udid, 'defaults', 'write', ...args)
  const exported = (domain: string) =>
    xcrun('simctl', 'spawn', udid, 'defaults', 'export', domain, '-')
  const reboot = () => {
    execFileSync('xcrun', ['simctl', 'shutdown', udid])
    xcrun('simctl', 'boot', udid)
    screenReady()
  }
  const KEYBOARD = 'com.apple.keyboard.preferences'
  const deleteDefault = (domain: string, key: string) => {
    try {
      execFileSync('xcrun', ['simctl', 'spawn', udid, 'defaults', 'delete', domain, key], {
        stdio: 'ignore'
      })
    } catch {
      // clé absente : rien à effacer
    }
  }
  /**
   * Ses seuls réglages, ceux d'un utilisateur qui a réglé sa liste de claviers : la liste, marquée
   * réglée ; le mode en cours est celui qu'iOS note lui-même (au démarrage : le premier de la
   * liste).
   */
  const setKeyboards = (modes: string[]) => {
    spawnDefaults('-g', 'AppleKeyboardsExpanded', '-int', '1')
    spawnDefaults('-g', 'AppleKeyboards', '-array', ...modes)
    for (const key of [
      'KeyboardLastUsed',
      'KeyboardLastChosen',
      'KeyboardsCurrentAndNext',
      'KeyboardLastUsedForLanguage'
    ])
      deleteDefault(KEYBOARD, key)
  }
  /** Exports réels gardés pour les fixtures des tests (même appareil, même instant). */
  const saveExports = (name: string) => {
    writeFileSync(join(CAPTURES, `${name}-global.xml`), exported('-g'))
    writeFileSync(join(CAPTURES, `${name}-keyboard.xml`), exported(KEYBOARD))
  }
  const keyboardKeys = () => {
    const xml = exported(KEYBOARD)
    return ['KeyboardLastUsed', 'KeyboardLastChosen', 'KeyboardsCurrentAndNext']
      .map((key) => {
        const value = new RegExp(
          `<key>${key}</key>\\s*(<string>[^<]*</string>|<array>[\\s\\S]*?</array>)`
        ).exec(xml)?.[1]
        return `${key}=${value ? value.replace(/<\/?(string|array)>|\s+/g, ' ').trim() : '—'}`
      })
      .join(' ; ')
  }
  /** Page ouverte, champ au point par le moteur qui tape ensuite. */
  const openField = async (label: string, driver: typeof native) => {
    page.reset()
    xcrun('simctl', 'openurl', udid, `${page.url}?${Date.now()}`)
    // Essai manuel : on attend ce que la page signale (chargée, champ au point), borné.
    for (let i = 0; i < 120 && !page.loaded(); i++) await sleep(250)
    for (let i = 0; i < 10 && !page.focused(); i++) {
      await driver.tap(udid, { x: 200, y: 140 })
      for (let j = 0; j < 8 && !page.focused(); j++) await sleep(250)
    }
    check(page.focused(), `${label} : champ au point`)
    await sleep(1500) // clavier affiché : une frappe pendant son animation se perd
  }
  /**
   * Le texte tapé touche par touche dans le champ de la page ; un échec est rouge, sans relance.
   */
  const typeAndCheck = async (step: string, expectedLayout: string) => {
    try {
      await openField('moteur', native)
      const plan = await keyboard.plan(udid, TEXT)
      check(
        plan.note === `Typed for the simulator's ${expectedLayout} keyboard layout.`,
        'disposition lue',
        plan.note
      )
      await native.typeStrokes(udid, plan.strokes)
      for (let i = 0; i < 20 && page.value() !== TEXT; i++) await sleep(250)
      const shot = join(CAPTURES, `338-${step}.png`)
      // Par un fichier : avec Xcode 27, `screenshot -` écrit un fichier nommé « - » (simctl.ts).
      execFileSync('xcrun', ['simctl', 'io', udid, 'screenshot', shot], { stdio: 'ignore' })
      check(
        page.value() === TEXT,
        `« ${page.value()} »`,
        `${plan.strokes.length} frappes ; ${shot}`
      )
    } catch (error) {
      check(false, 'échec', String(error).split('\n')[0])
    }
  }
  /**
   * Collage (⌘V) dans le même champ, par le vrai chemin de Bobine (`simctl pbcopy` en MacRoman puis
   * `paste` de l'aide) : il doit marcher quelle que soit la disposition (fiche 346, A1).
   */
  const pasteAndCheck = async (step: string) => {
    try {
      await openField('collage', native)
      const encoded = toMacRoman(TEXT)
      if ('missing' in encoded)
        throw new Error(`texte hors MacRoman : ${encoded.missing.join(' ')}`)
      execFileSync('xcrun', ['simctl', 'pbcopy', udid], { input: encoded.bytes })
      // Relu comme le fait Bobine (fiche 346) : pas pris, Bobine refuse (rien collé) et l'agent
      // recommence touche par touche.
      const read = execFileSync('xcrun', ['simctl', 'pbpaste', udid])
      const taken = clipboardHolds(read, TEXT, encoded.bytes)
      console.log(
        `  presse-papiers relu : ${taken ? 'pris' : `pas pris (« ${read.toString('utf8')} »), refus puis frappe`}`
      )
      if (taken) await native.paste(udid)
      else await native.typeStrokes(udid, (await keyboard.plan(udid, TEXT)).strokes)
      for (let i = 0; i < 20 && page.value() !== TEXT; i++) await sleep(250)
      const shot = join(CAPTURES, `346-colle-${step}.png`)
      execFileSync('xcrun', ['simctl', 'io', udid, 'screenshot', shot], { stdio: 'ignore' })
      check(
        page.value() === TEXT,
        `${taken ? 'collé' : 'refusé puis tapé'} « ${page.value()} »`,
        shot
      )
    } catch (error) {
      check(false, 'échec du collage', String(error).split('\n')[0])
    }
  }
  const layoutName = (mode: string) => {
    const name = DEFAULT_HW_LAYOUTS[mode]
    if (!name) throw new Error(`pas de disposition connue pour ${mode}`)
    return name
  }

  /**
   * Condition attendue avant le premier geste : l'appareil démarré (`bootstatus -b`), Safari lancé
   * (`simctl launch` rend la main une fois l'app lancée : un `openurl` juste après un démarrage a
   * échoué à chaque fois, « Operation timed out »), puis la page qui signale « chargée » et
   * « champ au point » (états réels, relevés par la page), sans lecture de l'écran. Un geste en
   * échec est rouge, sans relance.
   */
  const screenReady = () => {
    xcrun('simctl', 'bootstatus', udid, '-b')
    xcrun('simctl', 'launch', udid, 'com.apple.mobilesafari')
  }

  try {
    // 1. Appareil neuf : liste jamais réglée, la disposition suit la langue (celle du Mac).
    screenReady()
    const global = exported('-g')
    const language = /<key>AppleLanguages<\/key>\s*<array>\s*<string>([^<]+)</.exec(global)?.[1]
    console.log(`— appareil neuf, langue ${language}`)
    check(
      !global.includes('AppleKeyboards') && !exported(KEYBOARD).includes('Keyboard'),
      'appareil neuf : aucune liste de claviers ni mode noté'
    )
    if (!language) throw new Error('appareil neuf sans langue')
    saveExports('neuf-demarrage')
    await typeAndCheck(`neuf-${language}`, layoutName(language.replace('-', '_')))
    await pasteAndCheck(`neuf-${language}`)
    // Après le premier affichage du clavier : ce qu'iOS a noté de lui-même (contre-relecture, M1).
    saveExports('neuf-apres-clavier')
    console.log(`  après le premier clavier : ${keyboardKeys()}`)

    // 2. Chaque mode, seul dans la liste, appareil redémarré.
    for (const mode of MODES) {
      const input = inputMode(mode)
      console.log(`— ${input}`)
      setKeyboards([input])
      reboot()
      await typeAndCheck(mode, layoutName(mode))
      await pasteAndCheck(mode)
    }
  } finally {
    native.dispose()
    page.stop()
    if (!values.keep) {
      execFileSync('xcrun', ['simctl', 'shutdown', udid], { stdio: 'ignore' })
      execFileSync('xcrun', ['simctl', 'delete', udid])
      console.log(`Simulateur ${udid} supprimé`)
    }
  }
  console.log(failures ? `✗ ${failures} échec(s)` : '✓ tout est arrivé tel qu’écrit')
  process.exit(failures ? 1 : 0)
}

void main()
