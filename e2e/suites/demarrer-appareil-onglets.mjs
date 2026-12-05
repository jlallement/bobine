import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, root, check, withApp } from '../lib.mjs'

/**
 * Fiche 324, défaut vu en recette le 2026-12-05 : l'état « en cours de démarrage » de l'onglet iOS
 * était perdu au retour sur l'onglet (choix affiché, plus de temps écoulé, « Démarrer » sans effet).
 * Parcours de Jérôme : iOS → Démarrer → Android → Démarrer → retour sur iOS, puis l'inverse, avec
 * les deux démarrages en même temps. Faux outils : un simulateur que `simctl` dit « Booted » aussitôt
 * mais dont `bootstatus` n'est prêt (et la capture possible) qu'une fois `ios-pret` posé ; un émulateur
 * prêt une fois `android-pret` posé. Le vrai simulateur est ainsi à la fin de son démarrage, là où
 * l'état relu tardait (capture d'un écran pas encore dessiné).
 */
export async function demarrerAppareilOngletsSuite(scheme) {
  console.log(`\n— Démarrer un appareil : retour sur l'onglet pendant le démarrage (${scheme})`)
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-onglets-'))
  const bin = mkdtempSync(join(tmpdir(), 'bob-e2e-onglets-bin-'))
  const jpeg = join(root, 'e2e/fixtures/simulateur.jpg')
  const developer = join(bin, 'Xcode.app', 'Contents', 'Developer')
  mkdirSync(developer, { recursive: true })
  const program = (name, script) => {
    writeFileSync(join(bin, name), script)
    chmodSync(join(bin, name), 0o755)
  }
  const iosReady = join(bin, 'ios-pret')
  const androidReady = join(bin, 'android-pret')
  const state = (udid) => `$(cat '${bin}/etat-${udid}' 2>/dev/null || echo Shutdown)`
  program('xcode-select', `#!/bin/sh\necho '${developer}'\n`)
  program(
    'xcrun',
    `#!/bin/sh
case "$2" in
  list)
    if [ "$3" = runtimes ]; then
      echo '{"runtimes":[{"identifier":"com.apple.CoreSimulator.SimRuntime.iOS-26-5","platform":"iOS","name":"iOS 26.5","isAvailable":true}]}'
    else
      echo '{"devices":{"com.apple.CoreSimulator.SimRuntime.iOS-26-5":[{"udid":"U2","name":"iPhone 17 Pro","state":"'"${state('U2')}"'","isAvailable":true,"deviceTypeIdentifier":"com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro"}]}}'
    fi ;;
  boot) echo Booted > '${bin}'/etat-"$3" ;;
  bootstatus) [ -f '${iosReady}' ] || { sleep 0.3; exit 1; } ;;
  shutdown) echo Shutdown > '${bin}'/etat-"$3" ;;
  io)
    # Comme un simulateur qui ne dessine pas encore : la capture tarde jusqu'à être prête.
    i=0; while [ ! -f '${iosReady}' ] && [ $i -lt 120 ]; do sleep 0.1; i=$((i+1)); done
    for last; do :; done; cp '${jpeg}' "$last" ;;
esac
exit 0
`
  )
  const sdk = join(bin, 'sdk')
  const avdHome = join(bin, 'avd')
  mkdirSync(join(sdk, 'platform-tools'), { recursive: true })
  mkdirSync(join(sdk, 'emulator'), { recursive: true })
  mkdirSync(join(avdHome, 'Pixel_E2E.avd'), { recursive: true })
  writeFileSync(join(avdHome, 'Pixel_E2E.ini'), `path=${join(avdHome, 'Pixel_E2E.avd')}\n`)
  writeFileSync(join(avdHome, 'Pixel_E2E.avd', 'config.ini'), 'avd.ini.displayname=Pixel E2E\n')
  const marker = join(bin, 'emulateur-lance')
  program(
    'sdk/emulator/emulator',
    `#!/bin/sh
if [ "$1" = -list-avds ]; then echo Pixel_E2E; exit 0; fi
echo lance > '${marker}'
# Reste en vie jusqu'à « prêt » (au plus 30 s), puis s'arrête seul : rien ne survit à la suite.
i=0; while [ ! -f '${androidReady}' ] && [ $i -lt 300 ]; do sleep 0.1; i=$((i+1)); done
sleep 2
`
  )
  program(
    'sdk/platform-tools/adb',
    `#!/bin/sh
[ "$1" = "-s" ] && shift 2
case "$*" in
  "devices -l")
    printf 'List of devices attached\\n'
    [ -f '${marker}' ] && printf 'emulator-5554\\tdevice model:sdk_gphone64\\n' ;;
  "emu avd name") printf 'Pixel_E2E\\nOK\\n' ;;
  "shell getprop sys.boot_completed") [ -f '${androidReady}' ] && echo 1 || echo ;;
  "shell wm size") echo "Physical size: 1080x2400" ;;
  "shell wm density") echo "Physical density: 420" ;;
esac
exit 0
`
  )
  const tab = (id) =>
    `document.querySelector('.side-panel-tab[data-tab=${id}] .side-panel-tab-main')`
  const flat = (expression) => `(${expression}).replace(/\\s+/g, ' ')`
  const zone = `document.querySelector('[data-testid=device-start]')`
  /** Va sur l'onglet ; vrai si le choix (« Démarrer ») est apparu entre le clic et l'état réel. */
  const visit = async (ui, id) => {
    await ui.ev(`(() => {
      window.__choixVu = false
      window.__observer?.disconnect()
      window.__observer = new MutationObserver(() => {
        if (document.querySelector('[data-testid=device-start-button]')) window.__choixVu = true
      })
      window.__observer.observe(document.body, { subtree: true, childList: true })
      return true
    })()`)
    await ui.click(tab(id))
    await ui.waitFor(`!!${ui.$('device-start-stop')}`, 5000).catch(() => {})
    return ui.ev(`(window.__observer.disconnect(), window.__choixVu)`)
  }
  const openTab = async (ui, id) => {
    await ui.click(ui.$('panel-more'))
    await ui.waitFor(`!!${ui.$('panel-more-menu')}`)
    await ui.click(`${ui.$('panel-more-menu')}.querySelector('[role=menuitem][data-tab=${id}]')`)
    await ui.waitFor(`!!${ui.$('device-start-button')}`, 10_000)
  }
  /** Secondes affichées par le temps écoulé (-1 sans temps). */
  const elapsedExpr = `(() => {
      const text = document.querySelector('[data-testid=device-start-elapsed]')?.textContent ?? ''
      const m = text.replace(/\\s+/g, ' ').match(/(?:(\\d+) min )?(\\d+) s/)
      return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : -1
    })()`
  const elapsed = (ui) => ui.ev(elapsedExpr)
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('/scenario echo Bonjour')
        await ui.ready()
        if (!(await ui.ev(`!!${ui.$('side-panel')}`))) await ui.click(ui.$('panel-toggle'))
        // 1. iOS : Démarrer ; le démarrage s'affiche avec son temps.
        await openTab(ui, 'simulator')
        await ui.click(ui.$('device-start-button'))
        await ui.waitFor(`!!${ui.$('device-start-stop')}`)
        // Au moins 2 s de démarrage avant de partir : le temps relevé au retour doit continuer.
        await ui.waitFor(`(${elapsedExpr}) >= 2`, 10_000)
        const beforeLeaving = await elapsed(ui)
        await ui.shot('324-onglets-ios-pendant')
        // 2. Android : Démarrer, pendant que le simulateur démarre encore.
        await openTab(ui, 'android')
        await ui.click(ui.$('device-start-button'))
        await ui.waitFor(`!!${ui.$('device-start-stop')}`)
        // 3. Retour sur iOS : l'état réel, sans passer par le choix ; le temps compte depuis le vrai début.
        await ui.waitFor(
          `/\\d/.test(document.querySelector('[data-testid=device-start-elapsed]')?.textContent ?? '')`
        )
        const iosChoice = await visit(ui, 'simulator')
        const iosTitle = await ui.ev(flat(`${zone}?.innerText ?? ''`))
        check(
          !iosChoice &&
            iosTitle.includes(
              L('deviceStart.booting', { name: 'iPhone 17 Pro' }).replace(/\s+/g, ' ')
            ) &&
            (await ui.ev(`!!${ui.$('device-start-stop')}`)) &&
            (await elapsed(ui)) >= beforeLeaving,
          `retour sur iOS : démarrage en cours, temps depuis le vrai début, « Arrêter » ; jamais le choix entre-temps (choix vu : ${iosChoice}, temps : ${beforeLeaving} s au départ, ${await elapsed(ui)} s au retour)`
        )
        await ui.shot('324-onglets-ios-retour')
        // 4. L'inverse : retour sur Android, son démarrage est toujours là.
        const androidChoice = await visit(ui, 'android')
        check(
          !androidChoice &&
            (await ui.ev(flat(`${zone}?.innerText ?? ''`))).includes(
              L('deviceStart.booting', { name: 'Pixel E2E' }).replace(/\s+/g, ' ')
            ) &&
            (await elapsed(ui)) >= 1,
          `retour sur Android : démarrage en cours et son temps, jamais le choix (choix vu : ${androidChoice})`
        )
        await ui.shot('324-onglets-android-retour')
        // 5. Les deux finissent : chaque écran arrive seul, sur son onglet.
        writeFileSync(androidReady, '')
        await ui.waitFor(`!${ui.$('device-start')}`, 15_000)
        writeFileSync(iosReady, '')
        await ui.click(tab('simulator'))
        await ui.waitFor(`!!${ui.$('simulator-tab')}`, 15_000)
        check(
          await ui.ev(`!${ui.$('device-start')} && !!${ui.$('simulator-tab')}`),
          'les deux démarrages aboutissent : écran d’Android puis d’iOS, sans autre clic'
        )
        await ui.shot('324-onglets-ios-pret')
      },
      undefined,
      'demo',
      {
        BOBINE_WORKSPACE: workspace,
        BOBINE_XCRUN: join(bin, 'xcrun'),
        BOBINE_XCODE_SELECT: join(bin, 'xcode-select'),
        BOBINE_XCODE_SEARCH: '',
        ANDROID_HOME: sdk,
        ANDROID_SDK_ROOT: sdk,
        ANDROID_AVD_HOME: avdHome
      }
    )
  } finally {
    writeFileSync(iosReady, '')
    writeFileSync(androidReady, '')
    rmSync(workspace, { recursive: true, force: true })
    rmSync(bin, { recursive: true, force: true })
  }
}
