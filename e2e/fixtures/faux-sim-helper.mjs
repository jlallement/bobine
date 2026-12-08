// Fausse aide native du simulateur (fiche 337) pour les essais de bout en bout : parle le protocole
// de `bobine-sim-helper` (hello, réponses par identifiant, images du flux) et note chaque requête
// dans le fichier `FAUX_SIM_HELPER_LOG`, une ligne par requête (`tap 201,437`, `touchDown …`).
// Image : `FAUX_SIM_HELPER_JPEG` ; écran lu (`describe`, fiche 340) : `FAUX_SIM_HELPER_SCREEN`, JSON.
// Lancée par l'app via `BOBINE_SIM_HELPER`.
import { appendFileSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

if (process.argv.includes('--version')) {
  process.stdout.write('{"helper":"0.2.0","protocol":2}\n')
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
  protocol: 2,
  helper: '0.2.0',
  coreSimulator: '1174.21',
  hid: 'dtuhid',
  frames: true,
  screen: { width: 402, height: 874, scale: 3 }
})

const streams = new Map()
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
