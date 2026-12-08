/**
 * Essai réel de la saisie touche par touche selon la disposition du clavier (fiche 338) : jamais en
 * CI (Xcode 27, un simulateur et l'aide native construite : `./scripts/build-sim-helper`).
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/simulator-keyboard-smoke.mts \
 *     [--keep] [--captures <dossier>] [--texte "…"] [--dispositions en_US,fr_FR,de_DE,en_GB]
 *
 * Crée son propre simulateur (« Bobine Keyboard Smoke », jamais celui de l'utilisateur). Pour chaque
 * mode de saisie : le règle comme mode en cours (ses seuls réglages), redémarre l'appareil, ouvre
 * dans Safari une page servie ici (le champ renvoie sa valeur à ce serveur), y tape le texte touche
 * par touche par le vrai code de Bobine (disposition lue sur l'appareil, table de l'aide), avec le
 * moteur natif puis avec AXe, compare, capture l'écran. Supprime le simulateur à la fin (sauf --keep).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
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
  const { AxeDriver } = await import('../src/main/simulator/axe-driver.ts')
  const { findAxe } = await import('../src/main/simulator/axe.ts')
  const { findHelper } = await import('../src/main/simulator/native/helper-path.ts')
  const { selectedXcode } = await import('../src/main/simulator/native/native-entry.ts')
  const { NativeDriver } = await import('../src/main/simulator/native/native-driver.ts')
  const { helperKeymap, KeyboardLayouts } = await import('../src/main/simulator/keyboard-layout.ts')

  const helper = findHelper([join(root, 'vendor', 'sim-helper')])
  const axeBinary = findAxe(process.env, [join(root, 'vendor', 'axe', 'axe')])
  if (!helper?.sandbox || !axeBinary) {
    console.log('✗ aide native ou AXe absents : ./scripts/build-sim-helper, pnpm fetch-axe')
    process.exit(1)
  }
  mkdirSync(CAPTURES, { recursive: true })
  const tempDir = join(tmpdir(), 'bobine-sim-helper-keyboard-smoke')
  const keyboard = new KeyboardLayouts({
    run: runCommand,
    xcrun: 'xcrun',
    keymap: helperKeymap(runCommand, () => helper, tempDir)
  })
  const axe = new AxeDriver(runCommand, axeBinary)
  const native = new NativeDriver({
    helper,
    run: runCommand,
    tempDir,
    developerDir: () => selectedXcode(runCommand),
    accessibility: axe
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
  try {
    for (const mode of MODES) {
      const sw = mode.startsWith('fr') ? 'AZERTY' : mode.startsWith('de') ? 'QWERTZ' : 'QWERTY'
      const input = `${mode}@sw=${sw};hw=Automatic`
      console.log(`— ${input}`)
      // Ses seuls réglages : le mode de saisie en cours, puis redémarrage (pris au démarrage).
      xcrun('simctl', 'bootstatus', udid, '-b')
      const spawnDefaults = (...args: string[]) =>
        xcrun('simctl', 'spawn', udid, 'defaults', 'write', ...args)
      // Liste « réglée » : sans elle, iOS ignore la liste et suit la langue (fiche 338).
      spawnDefaults('-g', 'AppleKeyboardsExpanded', '-int', '1')
      spawnDefaults('-g', 'AppleKeyboards', '-array', input)
      spawnDefaults('com.apple.Preferences', 'KeyboardLastUsed', input)
      spawnDefaults('com.apple.Preferences', 'KeyboardLastChosen', input)
      spawnDefaults('com.apple.Preferences', 'KeyboardsCurrentAndNext', '-array', input, input)
      execFileSync('xcrun', ['simctl', 'shutdown', udid])
      xcrun('simctl', 'boot', udid)
      xcrun('simctl', 'bootstatus', udid)

      for (const [label, driver] of [
        ['moteur natif', native],
        ['AXe 2.0.4', axe]
      ] as const) {
        page.reset()
        xcrun('simctl', 'openurl', udid, `${page.url}?${Date.now()}`)
        // Essai manuel : on attend ce que la page signale (chargée, champ au point), borné.
        for (let i = 0; i < 120 && !page.loaded(); i++) await sleep(250)
        // Champ mis au point par AXe (seul compte ici le moteur qui tape), retouché s'il le faut.
        for (let i = 0; i < 10 && !page.focused(); i++) {
          await axe.tap(udid, { x: 200, y: 140 })
          for (let j = 0; j < 8 && !page.focused(); j++) await sleep(250)
        }
        check(page.focused(), `${label} : champ au point`)
        await sleep(1500) // clavier affiché : une frappe pendant son animation se perd
        const plan = await keyboard.plan(udid, TEXT)
        await driver.typeStrokes(udid, plan.strokes)
        for (let i = 0; i < 20 && page.value() !== TEXT; i++) await sleep(250)
        const shot = join(CAPTURES, `338-${mode}-${label.startsWith('AXe') ? 'axe' : 'natif'}.png`)
        // Par un fichier : avec Xcode 27, `screenshot -` écrit un fichier nommé « - » (simctl.ts).
        execFileSync('xcrun', ['simctl', 'io', udid, 'screenshot', shot], { stdio: 'ignore' })
        check(
          page.value() === TEXT,
          `${label} : « ${page.value()} »`,
          `${plan.note} ${plan.strokes.length} frappes ; ${shot}`
        )
      }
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
