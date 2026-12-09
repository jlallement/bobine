// Fausse aide native du simulateur (fiche 337) pour les essais de bout en bout : parle le protocole
// de `bobine-sim-helper` (hello, réponses par identifiant, images du flux) et note chaque requête
// dans le fichier `FAUX_SIM_HELPER_LOG`, une ligne par requête (`tap 201,437`, `touchDown …`).
// Image : `FAUX_SIM_HELPER_JPEG` ; écran lu (`describe`, fiche 340) : `FAUX_SIM_HELPER_SCREEN`, JSON.
// Enregistrement (fiche 342) : `recordStart` écrit un MP4 de synthèse (structure d'un fichier fini,
// sans image) au chemin demandé, `recordStop` le finit et rend sa durée.
// Rotation et posture (fiche 343, protocole 4) : `FAUX_SIM_HELPER_DEVICE=duo` imite un iPhone Duo
// (deux écrans) ; tant que le fichier `FAUX_SIM_HELPER_REFUSE` existe, l'app ne suit pas les
// rotations. Les images couchées ou du Duo sont les voisines de `FAUX_SIM_HELPER_JPEG`.
// Fond imposé (fiche 341, captures du pointeur ; fiche 344 : remplace celui du faux AXe) : le
// fichier `FAUX_SIM_HELPER_FOND`, relu à chaque image, contient `noir`, `clair` (images voisines
// `simulateur-noir.jpg`, `simulateur-clair.jpg`) ou `alterne` (l'image de l'appareil et le fond
// clair, cinq images chacune : un écran qui change, pour la planche contact, fiche 075).
// Lancée par l'app via `BOBINE_SIM_HELPER`.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'

if (process.argv.includes('--version')) {
  process.stdout.write('{"helper":"0.4.0","protocol":4}\n')
  process.exit(0)
}
const log = process.env.FAUX_SIM_HELPER_LOG
const upright = readFileSync(process.env.FAUX_SIM_HELPER_JPEG).toString('base64')
const sibling = (name) =>
  readFileSync(join(dirname(process.env.FAUX_SIM_HELPER_JPEG), name)).toString('base64')
const duo = process.env.FAUX_SIM_HELPER_DEVICE === 'duo'
const ORIENTATIONS = ['portrait', 'landscapeLeft', 'portraitUpsideDown', 'landscapeRight']
/** Appareil : orientation (index, gauche = +1), rotation de l'interface, écran allumé du Duo. */
const device = { orientation: 0, rotation: 0, lit: 'outer' }
const view = () => {
  if (duo && device.lit === 'inner')
    return {
      width: 951,
      height: 669,
      rotation: 90,
      display: 'LCD-1',
      displayIndex: 0,
      primary: false
    }
  const [w, h] = duo ? [466, 678] : [402, 874]
  const swap = device.rotation % 180 !== 0
  return {
    width: swap ? h : w,
    height: swap ? w : h,
    rotation: device.rotation,
    display: 'LCD',
    displayIndex: duo ? 1 : 0,
    ...(duo ? { primary: true } : {})
  }
}
const images = {}
const fond = () => {
  const file = process.env.FAUX_SIM_HELPER_FOND
  return file && existsSync(file) ? readFileSync(file, 'utf8').trim() : ''
}
const solid = {}
const image = (seq = 0) => {
  const choice = fond()
  const pick = choice === 'alterne' ? (Math.floor(seq / 5) % 2 ? 'clair' : '') : choice
  if (pick === 'noir' || pick === 'clair')
    return (solid[pick] ??= sibling(`simulateur-${pick}.jpg`))
  const key = duo ? device.lit : device.rotation % 180 !== 0 ? 'landscape' : 'upright'
  images[key] ??= {
    upright: () => upright,
    landscape: () => sibling('simulateur-paysage.jpg'),
    outer: () => sibling('simulateur-duo-exterieur.jpg'),
    inner: () => sibling('simulateur-duo-interieur.jpg')
  }[key]()
  return images[key]
}
const udid = process.argv[process.argv.indexOf('--udid') + 1]
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)
const note = (line) => log && appendFileSync(log, `${line}\n`)

note(`start ${udid} pid ${process.pid}`)
// Refus au démarrage (fiche 344) : `--version` a répondu, mais l'aide ne sert pas cet appareil.
// Variante par fichier : les lancements suivants refusent dès que le fichier existe (aide tombée en
// plein flux, puis qui ne repart pas).
const fatalFile = process.env.FAUX_SIM_HELPER_FATAL_FILE
const fatal =
  process.env.FAUX_SIM_HELPER_FATAL ||
  (fatalFile && existsSync(fatalFile) ? readFileSync(fatalFile, 'utf8').trim() : '')
if (fatal) {
  out({ type: 'fatal', code: fatal, message: `faux refus : ${fatal}` })
  process.exit(1)
}
out({
  type: 'hello',
  protocol: 4,
  helper: '0.4.0',
  coreSimulator: '1174.21',
  hid: 'dtuhid',
  frames: true,
  screen: { ...view(), scale: 3, displays: duo ? 2 : 1 }
})

const streams = new Map()

/** MP4 fini de synthèse : `ftyp`, `mdat`, `moov` avec `mvhd` (échelle 600). */
const box = (type, content) => {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(8 + content.length, 0)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, content])
}
const mp4 = (durationMs) => {
  const mvhd = Buffer.alloc(20)
  mvhd.writeUInt32BE(600, 12)
  mvhd.writeUInt32BE(Math.round((durationMs / 1000) * 600), 16)
  return Buffer.concat([
    box('ftyp', Buffer.from('mp42\0\0\0\0mp42isom', 'latin1')),
    box('mdat', Buffer.alloc(4096, 7)),
    box('moov', box('mvhd', mvhd))
  ])
}
let recording
createInterface({ input: process.stdin })
  .on('line', (line) => {
    const request = JSON.parse(line)
    const { id, op } = request
    const at = 'x' in request ? ` ${Math.round(request.x)},${Math.round(request.y)}` : ''
    note(`${op}${at}`)
    switch (op) {
      case 'describe':
        return out({
          id,
          ok: true,
          elements: JSON.parse(process.env.FAUX_SIM_HELPER_SCREEN ?? '[]')
        })
      case 'screenshot':
        return out({ id, ok: true, format: 'jpeg', data: image() })
      case 'videoStart': {
        let seq = 0
        const timer = setInterval(
          () => out({ type: 'frame', stream: request.stream, seq: ++seq, jpeg: image(seq) }),
          50
        )
        streams.set(request.stream, timer)
        return out({ id, ok: true })
      }
      case 'videoStop':
        clearInterval(streams.get(request.stream))
        streams.delete(request.stream)
        return out({ id, ok: true })
      case 'recordStart':
        if (recording)
          return out({ id, ok: false, error: { code: 'recording-busy', message: 'busy' } })
        recording = { path: request.path, at: Date.now() }
        writeFileSync(request.path, mp4(0))
        return out({ id, ok: true, width: 1206, height: 2622, maxSeconds: request.maxSeconds })
      case 'recordStop': {
        if (!recording)
          return out({ id, ok: false, error: { code: 'not-recording', message: 'none' } })
        const durationMs = Date.now() - recording.at
        const file = mp4(durationMs)
        writeFileSync(recording.path, file)
        const path = recording.path
        recording = undefined
        return out({
          id,
          ok: true,
          path,
          reason: 'stopped',
          durationMs,
          frames: Math.round(durationMs / 33),
          bytes: file.length,
          width: 1206,
          height: 2622
        })
      }
      case 'rotate': {
        if (recording)
          return out({ id, ok: false, error: { code: 'recording', message: 'recording' } })
        const step = request.direction === 'left' ? 1 : 3
        device.orientation = (device.orientation + step) % 4
        const follows = !existsSync(process.env.FAUX_SIM_HELPER_REFUSE ?? '/nonexistent')
        // L'écran intérieur ouvert du Duo reste comme il est dans la fausse aide.
        const changed = follows && !(duo && device.lit === 'inner')
        if (changed) {
          // Contrat relevé à l'essai réel (2026-12-09) : à gauche → interface à 270°.
          device.rotation = (device.rotation + 360 - step * 90) % 360
          out({ type: 'screen', ...view() })
        }
        return out({
          id,
          ok: true,
          orientation: ORIENTATIONS[device.orientation],
          changed,
          settled: true,
          settleMs: 0,
          screen: view()
        })
      }
      case 'posture': {
        if (!duo) return out({ id, ok: false, error: { code: 'no-hinge', message: 'no hinge' } })
        const wanted =
          request.posture === 'closed' ? 'outer' : request.posture === 'open' ? 'inner' : device.lit
        const changed = wanted !== device.lit
        // Changement d'écran : quelques dixièmes de seconde, comme un vrai (en plus court).
        setTimeout(
          () => {
            if (changed) {
              device.lit = wanted
              device.rotation = 0
              out({ type: 'screen', ...view() })
            }
            out({
              id,
              ok: true,
              posture: request.posture,
              changed,
              waited: changed,
              lit: wanted === 'outer' ? 'LCD' : 'LCD-1',
              screen: view()
            })
          },
          changed ? 600 : 0
        )
        return
      }
      case 'tap':
      case 'swipe':
      case 'typeKeys':
      case 'paste':
      case 'button':
        return out({ id, ok: true, settled: true, settleMs: 20 })
      default:
        return out({ id, ok: true })
    }
  })
  .on('close', () => {
    note(`exit ${udid}`)
    process.exit(0)
  })
