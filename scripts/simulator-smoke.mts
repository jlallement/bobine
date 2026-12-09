/**
 * Essai manuel du simulateur iOS avec la vraie aide du moteur (fiches 043, 337, 344 ; ADR-0093) : à
 * lancer avant une version de l'app, et après une mise à jour d'Xcode. Jamais en CI.
 *
 *   pnpm simulator-smoke [--keep] [--udid <simulateur déjà démarré>]
 *
 * Crée son propre simulateur (« Bobine Smoke », jamais celui de l'utilisateur), le démarre, ouvre
 * Réglages, puis la passe du moteur (`simulator-smoke-native.mts`) : la vraie aide sous son bac à
 * sable lit l'écran, touche, colle et tape du texte, capture, filme ; enfin supprime le simulateur
 * (sauf --keep). `--udid` : un simulateur d'essai déjà démarré, pris tel quel (ni créé, ni arrêté,
 * ni supprimé ; Réglages y est ouvert et fermé). L'aide se construit d'abord :
 * `./scripts/build-sim-helper` (Xcode 27).
 */
import { parseArgs } from 'node:util'
import { runCommand } from '../src/main/simulator/run.ts'
import { Simctl } from '../src/main/simulator/simctl.ts'

const { values } = parseArgs({
  options: {
    keep: { type: 'boolean' },
    udid: { type: 'string' }
  }
})
const DEVICE_NAME = 'Bobine Smoke'

let failures = 0
const check = (ok: boolean, label: string, detail = ''): void => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const text = (buffer: Buffer) => buffer.toString('utf8').trim()

interface Runtime {
  identifier: string
  name: string
  platform?: string
  isAvailable?: boolean
  version?: string
  supportedDeviceTypes?: { identifier: string; name: string }[]
}

/** Runtime iOS disponible le plus récent et un iPhone qu'il accepte. */
async function pickRuntime(): Promise<{ runtime: Runtime; deviceType: string } | undefined> {
  const out = await runCommand('xcrun', ['simctl', 'list', 'runtimes', '-j'])
  if (out.code !== 0) return undefined
  const runtimes = (JSON.parse(text(out.stdout)) as { runtimes?: Runtime[] }).runtimes ?? []
  const ios = runtimes
    .filter((r) => r.isAvailable !== false && (r.platform ?? r.name).includes('iOS'))
    .sort((a, b) => (b.version ?? '').localeCompare(a.version ?? '', undefined, { numeric: true }))
  // Un iPhone ordinaire d'abord, sur tous les runtimes : Xcode 27 range l'iPhone Duo (deux écrans)
  // dans un runtime iOS à part, que le tri peut mettre en tête ; il ne sert qu'en dernier recours.
  for (const pattern of [/^iPhone \d+$/, /^iPhone(?! Duo)/, /iPhone/]) {
    for (const runtime of ios) {
      const phone = (runtime.supportedDeviceTypes ?? []).find((t) => pattern.test(t.name))
      if (phone) return { runtime, deviceType: phone.identifier }
    }
  }
  return undefined
}

/** Réglages ouvert ; juste après un démarrage, SpringBoard peut refuser (machine chargée). */
async function openSettings(simctl: Simctl, udid: string): Promise<void> {
  // Réessayé pendant 30 s au plus, chaque refus dit avec sa cause.
  for (let attempt = 1, until = Date.now() + 30_000; ; attempt++) {
    try {
      await simctl.launch(udid, 'com.apple.Preferences')
      break
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error)
      console.log(`  … lancement de Réglages refusé (essai ${attempt}) : ${cause.trim()}`)
      if (Date.now() >= until) throw error
      await sleep(2000)
    }
  }
  await sleep(2500)
}

/**
 * Simulateur d'essai déjà démarré (`--udid`) : la passe du moteur seule, rien d'autre n'y change.
 */
async function reuse(simctl: Simctl, udid: string): Promise<void> {
  const device = (await simctl.devices()).find((d) => d.udid === udid)
  check(
    device?.state === 'Booted',
    'simulateur donné, démarré',
    device ? `${device.name} — ${device.state}` : 'introuvable'
  )
  if (device?.state !== 'Booted') return
  await openSettings(simctl, udid)
  const { nativePass } = await import('./simulator-smoke-native.mts')
  await nativePass(udid, check)
  await simctl.terminate(udid, 'com.apple.Preferences').catch(() => {})
}

async function main(): Promise<void> {
  console.log('— Simulateur iOS')
  const simctl = new Simctl(runCommand)
  if (values.udid) return reuse(simctl, values.udid)

  const picked = await pickRuntime()
  check(!!picked, 'runtime iOS et type d’iPhone', picked ? `${picked.runtime.name}` : 'aucun')
  if (!picked) return

  const created = await runCommand('xcrun', [
    'simctl',
    'create',
    DEVICE_NAME,
    picked.deviceType,
    picked.runtime.identifier
  ])
  const udid = text(created.stdout)
  check(created.code === 0 && !!udid, 'simulateur créé', udid || created.stderr.trim())
  if (!udid) return

  try {
    await simctl.boot(udid)
    const booted = await simctl.waitBooted(udid, 180_000)
    check(booted, 'simulateur démarré')
    if (!booted) return

    await openSettings(simctl, udid)

    const { nativePass } = await import('./simulator-smoke-native.mts')
    await nativePass(udid, check)
  } finally {
    if (values.keep) {
      console.log(`  (simulateur gardé : ${udid})`)
    } else {
      await runCommand('xcrun', ['simctl', 'shutdown', udid], { timeoutMs: 60_000 })
      const deleted = await runCommand('xcrun', ['simctl', 'delete', udid], { timeoutMs: 60_000 })
      check(deleted.code === 0, 'simulateur supprimé')
    }
  }
}

await main()
console.log(failures ? `\n✗ ${failures} échec(s)` : '\n✓ simulateur ok')
process.exit(failures ? 1 : 0)
