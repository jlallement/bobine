// Fausse aide native du simulateur (fiche 337) pour les essais de bout en bout : parle le protocole
// de `bobine-sim-helper` (hello, réponses par identifiant, images du flux) et note chaque requête
// dans le fichier `FAUX_SIM_HELPER_LOG`, une ligne par requête (`tap 201,437`, `touchDown …`).
// Image : `FAUX_SIM_HELPER_JPEG` ; écran lu (`describe`, fiche 340) : `FAUX_SIM_HELPER_SCREEN`, JSON.
// Enregistrement (fiche 342) : `recordStart` écrit un MP4 de synthèse (structure d'un fichier fini,
// sans image) au chemin demandé, `recordStop` le finit et rend sa durée.
// Lancée par l'app via `BOBINE_SIM_HELPER`.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

if (process.argv.includes('--version')) {
  process.stdout.write('{"helper":"0.3.0","protocol":3}\n')
  process.exit(0)
}
const log = process.env.FAUX_SIM_HELPER_LOG
const jpeg = readFileSync(process.env.FAUX_SIM_HELPER_JPEG).toString('base64')
const udid = process.argv[process.argv.indexOf('--udid') + 1]
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)
const note = (line) => log && appendFileSync(log, `${line}\n`)

note(`start ${udid} pid ${process.pid}`)
out({
  type: 'hello',
  protocol: 3,
  helper: '0.2.0',
  coreSimulator: '1174.21',
  hid: 'dtuhid',
  frames: true,
  screen: { width: 402, height: 874, scale: 3 }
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
        return out({ id, ok: true, format: 'jpeg', data: jpeg })
      case 'videoStart': {
        let seq = 0
        const timer = setInterval(
          () => out({ type: 'frame', stream: request.stream, seq: ++seq, jpeg }),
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
