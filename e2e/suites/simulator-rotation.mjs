import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, root, check, withApp } from '../lib.mjs'
import { streamGeometry } from '../../src/main/simulator/bgra-frames.ts'

/**
 * Rotation et posture du simulateur iOS (fiche 343), sans simulateur : faux `xcrun`, faux AXe et
 * fausse aide native (`e2e/fixtures/faux-sim-helper.mjs`, protocole 4) qui imite un iPhone, puis un
 * iPhone Duo. Images d'essai : `simulateur*.jpg` (debout, couchée, écrans du Duo).
 */
export async function simulatorRotationSuite(scheme) {
  console.log(`\n— Simulateur iOS : rotation et posture (${scheme})`)
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-rot-'))
  const bin = mkdtempSync(join(tmpdir(), 'bob-e2e-rot-bin-'))
  const helperLog = join(bin, 'aide.log')
  const refuse = join(bin, 'refuser')
  const jpeg = join(root, 'e2e/fixtures/simulateur.jpg')
  mkdirSync(join(workspace, 'Demo.xcodeproj'))
  for (const device of ['iphone', 'duo']) {
    const name = device === 'duo' ? 'iPhone Duo factice' : 'iPhone factice'
    const type = device === 'duo' ? 'iPhone-Duo' : 'iPhone-17'
    const list = JSON.stringify({
      devices: {
        'com.apple.CoreSimulator.SimRuntime.iOS-27-0': [
          {
            udid: 'FAUX-1',
            name,
            state: 'Booted',
            isAvailable: true,
            deviceTypeIdentifier: `com.apple.CoreSimulator.SimDeviceType.${type}`
          }
        ]
      }
    })
    writeFileSync(
      join(bin, `xcrun-${device}`),
      `#!/bin/sh
case "$2" in
  list) echo '${list}' ;;
  launch) echo "fr.bobine.demo: 42" ;;
  io) for last; do :; done; cp '${jpeg}' "$last" ;;
esac
exit 0
`
    )
    chmodSync(join(bin, `xcrun-${device}`), 0o755)
  }
  // Faux AXe : version, et un flux BGRA (noir uni) le temps de l'essai, pour que le panneau soit
  // en direct comme avec un vrai AXe.
  const frame = Buffer.alloc(streamGeometry({ width: 402, height: 874 }).frameSize)
  for (let p = 0; p < frame.length; p += 4) frame.set([0, 0, 0, 255], p)
  writeFileSync(join(bin, 'noir.bgra'), frame)
  writeFileSync(
    join(bin, 'axe'),
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo v2.0.4; exit 0; fi
if [ "$1" = "stream-video" ]; then
  i=0
  while [ $i -lt 1200 ]; do cat '${join(bin, 'noir.bgra')}'; i=$((i + 1)); sleep 0.05; done
fi
exit 0
`
  )
  chmodSync(join(bin, 'axe'), 0o755)
  writeFileSync(
    join(bin, 'sim-helper'),
    `#!/bin/sh\nexec '${process.execPath}' '${join(root, 'e2e/fixtures/faux-sim-helper.mjs')}' "$@"\n`
  )
  chmodSync(join(bin, 'sim-helper'), 0o755)
  const calls = () => {
    try {
      return readFileSync(helperLog, 'utf8')
    } catch {
      return ''
    }
  }
  const env = (device) => ({
    BOBINE_WORKSPACE: workspace,
    BOBINE_XCRUN: join(bin, `xcrun-${device}`),
    BOBINE_AXE: join(bin, 'axe'),
    BOBINE_SIM_HELPER: join(bin, 'sim-helper'),
    FAUX_SIM_HELPER_LOG: helperLog,
    FAUX_SIM_HELPER_JPEG: jpeg,
    FAUX_SIM_HELPER_DEVICE: device,
    FAUX_SIM_HELPER_REFUSE: refuse,
    FAUX_SIM_HELPER_SCREEN: '[]'
  })
  /** Proportions de l'appareil dessiné et de son écran. */
  const box = (ui) =>
    ui.ev(
      `(() => { const d = ${ui.$('simulator-device')}.getBoundingClientRect(); const s = ${ui.$('simulator-display')}.getBoundingClientRect(); return { dw: d.width, dh: d.height, sw: s.width, sh: s.height } })()`
    )
  /** La pastille et le choix de posture tiennent dans le panneau, sans rien couper. */
  const fits = (ui, id) =>
    ui.ev(
      `(() => { const el = ${ui.$(id)}; const p = el.closest('.simulator-screen').getBoundingClientRect(); const r = el.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1 && r.bottom <= p.bottom + 1 && el.scrollWidth <= el.clientWidth + 1 })()`
    )

  try {
    // iPhone : tourner à gauche, l'appareil se couche ; app qui refuse : bandeau d'information.
    const data = mkdtempSync(join(tmpdir(), 'bob-e2e-rot-data-'))
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          await ui.send('Teste l’app iOS')
          await ui.ready()
          await ui.waitFor(`!!${ui.$('simulator-live')} && ${ui.$('simulator-video')}.width > 10`)
          const left = ui.$('simulator-rotate-left')
          check(
            (await ui.ev(`${left}.getAttribute('aria-label')`)) === L('simulator.rotation.left') &&
              (await ui.ev(`${left}.getAttribute('aria-disabled')`)) === null,
            'rotation : « Tourner à gauche » actif avec le moteur natif'
          )
          check(
            await fits(ui, 'simulator-controls'),
            'rotation : la pastille tient dans le panneau'
          )
          await ui.shot('28r-simulateur-debout')
          await ui.click(left)
          await ui.waitFor(
            `(() => { const d = ${ui.$('simulator-device')}.getBoundingClientRect(); return d.width > d.height })()`
          )
          check(/^rotate$/m.test(calls()), 'rotation : demandée à l’aide native')
          const lying = await box(ui)
          check(
            Math.abs(lying.sw / lying.sh - 874 / 402) < 0.02,
            `rotation : l’écran couché garde ses proportions (${Math.round(lying.sw)}×${Math.round(lying.sh)})`
          )
          await ui.waitFor(`${ui.$('simulator-video')}.width > ${ui.$('simulator-video')}.height`)
          check(
            !(await ui.ev(`!!${ui.$('simulator-rotation-notice')}`)),
            'rotation suivie par l’app : pas de bandeau'
          )
          await ui.shot('28r2-simulateur-paysage')
          // L'app ne suit plus : le téléphone reste comme il est, le bandeau le dit.
          await ui.click(ui.$('simulator-rotate-right'))
          await ui.waitFor(
            `(() => { const d = ${ui.$('simulator-device')}.getBoundingClientRect(); return d.height > d.width })()`
          )
          writeFileSync(refuse, '1')
          await ui.click(ui.$('simulator-rotate-left'))
          await ui.waitFor(`!!${ui.$('simulator-rotation-notice')}`)
          const notice = await ui.ev(`${ui.$('simulator-rotation-notice')}.innerText`)
          check(
            notice.trim() ===
              L('simulator.rotation.notFollowed', {
                app: L('simulator.rotation.words.portrait'),
                device: L('simulator.rotation.words.landscape')
              }) &&
              (await ui.ev(`${ui.$('simulator-rotation-notice')}.getAttribute('role')`)) ===
                'status',
            'app qui ne tourne pas : bandeau d’information en mots, téléphone debout'
          )
          const standing = await box(ui)
          check(standing.dh > standing.dw, 'app qui ne tourne pas : le téléphone reste debout')
          check(
            !(await ui.ev(`!!${ui.$('simulator-posture')}`)),
            'iPhone sans charnière : pas de choix de posture'
          )
          await ui.shot('28r3-simulateur-app-ne-tourne-pas')
          rmSync(refuse, { force: true })
        },
        data,
        'simulateur',
        env('iphone')
      )
    } finally {
      rmSync(data, { recursive: true, force: true })
    }

    // iPhone Duo : écran extérieur fermé, puis « Ouvert » : l'écran intérieur, large.
    const duoData = mkdtempSync(join(tmpdir(), 'bob-e2e-rot-duo-'))
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          await ui.send('Teste l’app iOS')
          await ui.ready()
          await ui.waitFor(`!!${ui.$('simulator-posture')}`)
          await ui.waitFor(`${ui.$('simulator-video')}.width > 10`)
          const checked = () =>
            ui.ev(
              `document.querySelector('[data-testid^="simulator-posture-"][aria-checked="true"]')?.dataset.testid`
            )
          check((await checked()) === 'simulator-posture-closed', 'Duo : « Fermé » coché au départ')
          check(
            (await ui.ev(`${ui.$('simulator-lit')}.innerText`)).trim() ===
              `${L('simulator.posture.lit')} ${L('simulator.posture.screens.outer')}`,
            'Duo : « Écran allumé : extérieur » en texte'
          )
          check(
            await fits(ui, 'simulator-posture'),
            'Duo : le choix de posture tient dans le panneau'
          )
          await ui.shot('28r4-duo-ferme')
          await ui.click(ui.$('simulator-posture-open'))
          await ui.waitFor(
            `${ui.$('simulator-lit')}.innerText.trim() === ${JSON.stringify(L('simulator.posture.changing'))}`
          )
          check(
            (await ui.ev(`${ui.$('simulator-posture-open')}.getAttribute('aria-disabled')`)) ===
              'true' && (await checked()) === 'simulator-posture-open',
            'Duo : pendant le changement, « Ouvert » marqué et les choix bloqués'
          )
          await ui.shot('28r5-duo-changement')
          await ui.waitFor(
            `${ui.$('simulator-lit')}.innerText.trim() === ${JSON.stringify(`${L('simulator.posture.lit')} ${L('simulator.posture.screens.inner')}`)}`
          )
          check(/^posture$/m.test(calls()), 'Duo : posture demandée à l’aide native')
          await ui.waitFor(
            `(() => { const d = ${ui.$('simulator-device')}.getBoundingClientRect(); return d.width > d.height })()`
          )
          const open = await box(ui)
          check(
            Math.abs(open.sw / open.sh - 951 / 669) < 0.02,
            'Duo ouvert : l’écran intérieur, plus large que haut'
          )
          await ui.shot('28r6-duo-ouvert')
        },
        duoData,
        'simulateur',
        env('duo')
      )
    } finally {
      rmSync(duoData, { recursive: true, force: true })
    }

    // Moteur AXe (pas d'aide native) : boutons grisés, la raison reliée.
    const axeData = mkdtempSync(join(tmpdir(), 'bob-e2e-rot-axe-'))
    try {
      const axeEnv = { ...env('iphone') }
      delete axeEnv.BOBINE_SIM_HELPER
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          await ui.send('Teste l’app iOS')
          await ui.ready()
          await ui.waitFor(`!!${ui.$('simulator-rotate-left')} && !!${ui.$('simulator-live')}`)
          const left = ui.$('simulator-rotate-left')
          check(
            (await ui.ev(`${left}.getAttribute('aria-disabled')`)) === 'true' &&
              (await ui.ev(
                `document.getElementById(${left}.getAttribute('aria-describedby'))?.textContent`
              )) === L('simulator.rotation.blocked.needsNative'),
            'AXe : rotation grisée, la raison reliée au bouton'
          )
          await ui.ev(`${left}.focus()`)
          await ui.waitFor(`!!document.querySelector('[role="tooltip"]')`)
          await ui.shot('28r7-rotation-axe')
        },
        axeData,
        'simulateur',
        axeEnv
      )
    } finally {
      rmSync(axeData, { recursive: true, force: true })
    }
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(bin, { recursive: true, force: true })
  }
}
