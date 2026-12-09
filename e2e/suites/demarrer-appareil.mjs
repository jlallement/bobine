import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FEATURES, L, root, check, withApp } from '../lib.mjs'
import { demarrerAppareilEtats } from './demarrer-appareil-etats.mjs'

/**
 * Démarrer un appareil depuis le panneau (fiche 324), sans vrai simulateur ni émulateur : un faux
 * `xcrun` dont `simctl boot` fait passer un fichier d'état à « Booted » après une seconde et demie
 * (`bootstatus` l'attend ; jamais tant que le fichier `lent` existe), un faux `xcode-select`, et un
 * faux SDK Android dont `emulator -avd` écrit un marqueur que le faux `adb` lit, puis s'arrête seul
 * (rien ne survit à la suite).
 * L'onglet est ouvert par le menu « + » du panneau : l'agent ne fait rien.
 */
export async function demarrerAppareilSuite(scheme) {
  console.log(`\n— Démarrer un appareil depuis le panneau (${scheme})`)
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-demarrer-'))
  const bin = mkdtempSync(join(tmpdir(), 'bob-e2e-demarrer-bin-'))
  const jpeg = join(root, 'e2e/fixtures/simulateur.jpg')
  const log = join(bin, 'appels.log')
  const developer = join(bin, 'Xcode.app', 'Contents', 'Developer')
  mkdirSync(developer, { recursive: true })
  writeFileSync(join(bin, 'etat-U2'), 'Shutdown')
  const device = (udid, name, type) =>
    `{"udid":"${udid}","name":"${name}","state":"'"$(cat '${bin}/etat-${udid}' 2>/dev/null || echo Shutdown)"'","isAvailable":true,"deviceTypeIdentifier":"com.apple.CoreSimulator.SimDeviceType.${type}"}`
  const program = (name, script) => {
    writeFileSync(join(bin, name), script)
    chmodSync(join(bin, name), 0o755)
  }
  // Le fichier `developer`, s'il existe, remplace le chemin choisi (incrément 3 : Xcode pas choisi).
  program('xcode-select', `#!/bin/sh\ncat '${bin}/developer' 2>/dev/null || echo '${developer}'\n`)
  program(
    'xcrun',
    `#!/bin/sh
echo "xcrun $*" >> '${log}'
# Incrément 3 : \`simctl-ko\` fait répondre une erreur à toute liste, \`echec\` fait échouer \`boot\`.
if [ -f '${bin}/simctl-ko' ] && [ "$2" = list ]; then
  echo 'An error was encountered processing the command (domain=com.apple.CoreSimulator.SimError, code=2):' >&2
  echo 'Unable to locate device set.' >&2
  exit 1
fi
if [ -f '${bin}/echec' ] && [ "$2" = boot ]; then
  echo 'An error was encountered processing the command (domain=com.apple.CoreSimulator.SimError, code=405):' >&2
  echo 'Unable to boot the Simulator.' >&2
  echo 'launchd failed to respond.' >&2
  exit 1
fi
case "$2" in
  list)
    if [ "$3" = runtimes ]; then
      echo '{"runtimes":[{"identifier":"com.apple.CoreSimulator.SimRuntime.iOS-26-5","platform":"iOS","name":"iOS 26.5","isAvailable":true}]}'
    else
      echo '{"devices":{"com.apple.CoreSimulator.SimRuntime.iOS-26-5":[${device('U1', 'iPhone 17', 'iPhone-17')},${device('U2', 'iPhone 17 Pro', 'iPhone-17-Pro')},${device('U4', 'iPhone 17 Pro Max', 'iPhone-17-Pro-Max')},${device('U5', 'iPhone Air', 'iPhone-Air')},${device('U6', 'iPhone 16e', 'iPhone-16e')},${device('U3', 'iPad Pro 13-inch (M5)', 'iPad-Pro-13-inch-M5')}]}}'
    fi ;;
  boot)
    # Comme \`simctl\` : un appareil déjà en démarrage refuse \`boot\` (revue 324-inc3, B2).
    if [ "$(cat '${bin}'/etat-"$3" 2>/dev/null)" = Booting ]; then
      echo 'Unable to boot device in current state: Booting' >&2
      exit 149
    fi
    echo Booting > '${bin}'/etat-"$3"
    [ -f '${bin}/lent' ] || (sleep 1.5; echo Booted > '${bin}'/etat-"$3") >/dev/null 2>&1 & ;;
  bootstatus) [ "$(cat '${bin}'/etat-"$3" 2>/dev/null)" = Booted ] || { sleep 0.3; exit 1; } ;;
  shutdown) echo Shutdown > '${bin}'/etat-"$3" ;;
  io) for last; do :; done; cp '${jpeg}' "$last" ;;
esac
exit 0
`
  )
  const calls = () => {
    try {
      return readFileSync(log, 'utf8')
    } catch {
      return ''
    }
  }
  /** Ouvre l'onglet par le menu « + » ; `ready` : ce qu'on attend (par défaut « Démarrer »). */
  const startTab = async (ui, tab, ready) => {
    await ui.send('/scenario echo Bonjour')
    await ui.ready()
    if (!(await ui.ev(`!!${ui.$('side-panel')}`))) await ui.click(ui.$('panel-toggle'))
    await ui.click(ui.$('panel-more'))
    await ui.waitFor(`!!${ui.$('panel-more-menu')}`)
    await ui.click(`${ui.$('panel-more-menu')}.querySelector('[role=menuitem][data-tab=${tab}]')`)
    await ui.waitFor(ready ?? `!!${ui.$('device-start-button')}`, 10_000)
    // Ni infobulle ni anneau du « + » sur les captures : souris sur la conversation, focus rendu.
    await ui.hover({ x: 700, y: 600 })
    await ui.ev(`document.activeElement?.blur(), true`)
    await ui.waitFor(`!document.querySelector('[role=tooltip]')`, 3000)
  }
  const flat = (expression) => `(${expression}).replace(/\\s+/g, ' ')`
  /**
   * Preuves de la liste de contrôle (I1, I2, I3, I11) sur l'état « choix » : thème Aurore du même
   * mode, fenêtre à 820, 760 et 640 px, panneau à 340 px, menu de six choix en bas d'une fenêtre
   * basse, bords mesurés.
   */
  const proofs = async (ui, scheme) => {
    const palette = scheme === 'dark' ? 'auroraNight' : 'aurora'
    const key = scheme === 'dark' ? 'darkTheme' : 'lightTheme'
    await ui.ev(`window.api.settings.setPreferences({ ${key}: '${palette}' }).then(() => true)`)
    await ui.waitFor(`document.documentElement.dataset.palette === '${palette}'`)
    await ui.shot(`324-choix-${palette}`)
    await ui.ev(`window.api.settings.setPreferences({ ${key}: '${scheme}' }).then(() => true)`)
    await ui.waitFor(`!document.documentElement.dataset.palette`)
    const edges = () =>
      ui.ev(`(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect()
        const p = box('[data-testid=device-start-picker]'), b = box('[data-testid=device-start-button]')
        const t = box('[data-testid=device-start] .side-panel-empty-title'), z = box('[data-testid=device-start]')
        const panel = box('[data-testid=side-panel]')
        const body = box('.side-panel-body'), icon = box('[data-testid=device-start] svg')
        return { top: Math.round(icon.top - body.top), bodyHeight: Math.round(body.height), picker: [Math.round(p.left), Math.round(p.right)], pickerCenter: (p.left + p.right) / 2,
          buttonCenter: (b.left + b.right) / 2, titleCenter: (t.left + t.right) / 2,
          zoneCenter: (z.left + z.right) / 2, inside: p.left >= panel.left && p.right <= panel.right,
          panel: Math.round(panel.width) }
      })()`)
    const measured = await edges()
    check(
      Math.abs(measured.pickerCenter - measured.buttonCenter) < 1 &&
        Math.abs(measured.pickerCenter - measured.titleCenter) < 1 &&
        Math.abs(measured.pickerCenter - measured.zoneCenter) < 1,
      `alignement : sélecteur, bouton et titre sur le même axe (x ${JSON.stringify(measured)})`
    )
    // Hauteur : la marge haute des états vides du panneau, `clamp(48px, 14vh, 120px)` (fiche 311),
    // celle de la maquette (115 px dans une fenêtre de 820 px, 120 px dans la maquette).
    const expectedTop = Math.min(120, Math.max(48, 0.14 * (await ui.ev('innerHeight'))))
    check(
      Math.abs(measured.top - expectedTop) <= 1,
      `hauteur : pastille à ${measured.top} px du haut du panneau (attendu ${expectedTop.toFixed(1)})`
    )
    for (const width of [820, 760, 640]) {
      await ui.viewport(width)
      // Fenêtre étroite : le panneau se replie ; il est rouvert pour la preuve (I2).
      if (!(await ui.ev(`!!${ui.$('side-panel')}`))) {
        await ui.click(ui.$('panel-toggle'))
        await ui.waitFor(`!!${ui.$('device-start-picker')}`, 5000)
      }
      const at = await ui.ev(`!!${ui.$('side-panel')}`)
      check(at, `fenêtre à ${width} px : panneau visible`)
      if (at) {
        const m = await edges()
        check(
          m.inside,
          `fenêtre à ${width} px : le sélecteur tient dans le panneau (${JSON.stringify(m)})`
        )
      }
      await ui.shot(`324-choix-${width}`)
    }
    await ui.viewport()
    // Panneau à 340 px : la poignée glissée de 20 px vers la gauche (320 par défaut). La place
    // se compte sur la vraie fenêtre : la barre latérale est masquée le temps de la capture.
    await ui.click(ui.$('sidebar-hide'))
    const handle = await ui.ev(
      `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
    )
    // Largeur = fenêtre − abscisse du pointeur (`SidePanel`) : on relâche à `innerWidth − 340`.
    await ui.drag(handle, { x: (await ui.ev('innerWidth')) - 340, y: handle.y })
    const panelWidth = `${ui.$('side-panel')}.getBoundingClientRect().width`
    await ui.waitFor(`Math.abs(${panelWidth} - 340) <= 2`).catch(() => {})
    check(
      Math.abs((await ui.ev(panelWidth)) - 340) <= 2,
      `panneau à 340 px (${await ui.ev(panelWidth)} px, poignée ${JSON.stringify(handle)}, fenêtre ${await ui.ev('innerWidth')})`
    )
    await ui.shot('324-choix-p340')
    await ui.click(`document.querySelector('[aria-label="${L('app.showSidebar')}"]')`)
    await ui.waitFor(`!!${ui.$('sidebar-hide')}`)
    // Fenêtre basse : le menu de six choix s'ouvre du côté où il y a la place, borné, défilant.
    await ui.viewport(1280, 420)
    await ui.click(ui.$('device-start-picker'))
    await ui.waitFor(`!!${ui.$('device-start-menu')}`)
    // Le fondu suit une ligne de temps de défilement, posée une image après l'ouverture : attendu,
    // pas lu tout de suite (relevé : « 0px » une fois sous charge).
    await ui
      .waitFor(
        `getComputedStyle(document.querySelector('[data-testid=device-start-menu-list]')).getPropertyValue('--ds-more').trim() === '28px'`,
        3000
      )
      .catch(() => {})
    const menu = await ui.ev(`(() => {
      const m = document.querySelector('[data-testid=device-start-menu]').getBoundingClientRect()
      const list = document.querySelector('[data-testid=device-start-menu-list]')
      return { top: m.top, bottom: m.bottom, height: innerHeight,
        scroll: list.scrollHeight > list.clientHeight,
        fade: getComputedStyle(list).getPropertyValue('--ds-more').trim() }
    })()`)
    check(
      menu.top >= 12 && menu.bottom <= menu.height - 12,
      `menu en fenêtre basse : à 12 px au moins des bords (${JSON.stringify(menu)})`
    )
    check(
      menu.scroll && menu.fade === '28px',
      `menu en fenêtre basse : la liste défile et s'efface en bas, il reste des appareils (${JSON.stringify(menu)})`
    )
    await ui.shot('324-choix-menu-bas')
    // Au bout de la liste, le fondu disparaît : le dernier appareil est net.
    await ui.ev(
      `(() => { const l = document.querySelector('[data-testid=device-start-menu-list]'); l.scrollTop = l.scrollHeight; return true })()`
    )
    await ui.waitFor(
      `getComputedStyle(document.querySelector('[data-testid=device-start-menu-list]')).getPropertyValue('--ds-more').trim() === '0px'`,
      3000
    )
    await ui.shot('324-choix-menu-bas-fin')
    await ui.key('Escape')
    await ui.viewport()
  }
  try {
    if (FEATURES.simulator) {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          await startTab(ui, 'simulator')
          const zone = ui.$('device-start')
          const picker = ui.$('device-start-picker')
          check(
            (await ui.ev(flat(`${zone}.innerText`))).includes(L('deviceStart.noSimulator')) &&
              // Proposé d'office : le premier iPhone dans l'ordre d'Xcode (décision du 2026-12-04).
              (await ui.ev(`${picker}.innerText`)).startsWith('iPhone 17\n') &&
              (await ui.ev(`${zone}.querySelectorAll('.btn.primary').length`)) === 1,
            'onglet iOS vide : titre, sélecteur, un seul bouton plein « Démarrer »'
          )
          await ui.shot('324-choix')
          await proofs(ui, scheme)
          // Sélecteur au clavier : ouvert, flèches, Entrée choisit, focus rendu au sélecteur.
          await ui.ev(`${picker}.focus()`)
          await ui.press('Enter')
          await ui.waitFor(`!!${ui.$('device-start-menu')}`)
          await ui.shot('324-choix-menu')
          const order = await ui.ev(
            `[...${ui.$('device-start-menu')}.querySelectorAll('[role=menuitemradio]')].map((e) => e.innerText.trim()).join(' | ')`
          )
          check(
            (await ui.ev(`${ui.$('device-start-menu')}.innerText.includes('iOS 26.5')`)) &&
              // L'ordre du faux `simctl` (celui d'Xcode), pas l'ordre alphabétique.
              order ===
                'iPhone 17 | iPhone 17 Pro | iPhone 17 Pro Max | iPhone Air | iPhone 16e | iPad Pro 13-inch (M5)',
            `menu : groupe du runtime, six simulateurs, dans l’ordre d’Xcode (${order})`
          )
          // Le menu s'ouvre sur le choix coché (iPhone 17) : ↓ va à « iPhone 17 Pro ».
          await ui.arrow('ArrowDown')
          await ui.waitFor(`document.activeElement === ${ui.$('device-start-choice-U2')}`)
          await ui.enter()
          await ui.waitFor(`!${ui.$('device-start-menu')}`)
          // Radix rend le focus au bouton à la fermeture du menu, une image plus tard.
          await ui.waitFor(`document.activeElement === ${picker}`, 2000).catch(() => {})
          const focused = await ui.ev(
            `document.activeElement?.dataset?.testid ?? document.activeElement?.tagName`
          )
          check(
            focused === 'device-start-picker' &&
              (await ui.ev(`${picker}.innerText`)).includes('iPhone 17 Pro'),
            `Entrée choisit « iPhone 17 Pro » ; focus rendu au sélecteur (focus : ${focused})`
          )
          // « Démarrer » au clavier, démarrage qui n'aboutit pas (`lent`) : titre, temps écoulé, un
          // seul bouton « Arrêter » en contour, focus dessus (C8, C30).
          writeFileSync(join(bin, 'lent'), '')
          const booting = L('deviceStart.booting', { name: 'iPhone 17 Pro' }).replace(/\s+/g, ' ')
          const elapsed = ui.$('device-start-elapsed')
          await ui.ev(`${ui.$('device-start-button')}.focus()`)
          await ui.enter()
          await ui.waitFor(`!!${ui.$('device-start-stop')}`)
          check(
            (await ui.ev(flat(`${zone}.innerText`))).includes(booting) &&
              (await ui.ev(`document.activeElement === ${ui.$('device-start-stop')}`)),
            'démarrage : titre, temps écoulé, focus sur « Arrêter »'
          )
          check(
            (await ui.ev(`${zone}.querySelectorAll('.btn.primary').length`)) === 0 &&
              (await ui.ev(`${zone}.querySelectorAll('button').length`)) === 1,
            'démarrage : un seul bouton, « Arrêter », en contour'
          )
          // L'écran « Démarrage de … » s'affiche avant que le processus principal ait lancé
          // `simctl boot` : on attend l'appel (borné), on ne le lit pas une seule fois.
          for (let i = 0; i < 50 && !calls().includes('xcrun simctl boot U2'); i++)
            await new Promise((r) => setTimeout(r, 100))
          check(calls().includes('xcrun simctl boot U2'), '`simctl boot` demandé pour U2')
          // Un vrai temps écoulé à l'écran (au moins 2 s), pas « < 1 s ».
          const seconds = `(Number((${elapsed}?.textContent ?? '').match(/(\\d+)\\s?s/)?.[1] ?? 0))`
          await ui.waitFor(`${seconds} >= 2`, 10_000)
          await ui.shot('324-demarrage-sans-fin')
          // Aller-retour Session → iOS pendant le démarrage : même démarrage, le temps a avancé (C9).
          const before = await ui.ev(seconds)
          await ui.click(
            `document.querySelector('.side-panel-tab[data-tab=session] .side-panel-tab-main')`
          )
          await ui.waitFor(`!${ui.$('device-start')}`)
          // Le temps passé ailleurs est le scénario lui-même (pas une attente de stabilité).
          await new Promise((resolve) => setTimeout(resolve, 1500))
          await ui.click(
            `document.querySelector('.side-panel-tab[data-tab=simulator] .side-panel-tab-main')`
          )
          await ui.waitFor(`!!${ui.$('device-start-stop')}`)
          const after = await ui.ev(seconds)
          check(
            (await ui.ev(flat(`${zone}.innerText`))).includes(booting) && after >= before + 1,
            `aller-retour d’onglet pendant le démarrage : le même démarrage, le temps a avancé (${before} s → ${after} s)`
          )
          await ui.shot('324-demarrage-aller-retour')
          // « Arrêter » le rend au choix, l'appareil reste celui de la conversation (« est
          // arrêté », C2), focus sur « Démarrer », « arrêté » annoncé (C11, C30, C31).
          await ui.ev(`${ui.$('device-start-stop')}.focus()`)
          await ui.enter()
          await ui.waitFor(`!!${ui.$('device-start-button')}`)
          await ui
            .waitFor(`document.activeElement === ${ui.$('device-start-button')}`, 2000)
            .catch(() => {})
          const afterStop = {
            title: await ui.ev(flat(`${zone}.querySelector('.side-panel-empty-title').innerText`)),
            focus: await ui.ev(
              `document.activeElement?.dataset?.testid ?? document.activeElement?.tagName`
            ),
            announce: await ui.ev(flat(`${ui.$('device-start-announce')}.textContent`)),
            picker: await ui.ev(`${picker}.innerText`)
          }
          check(
            afterStop.title ===
              L('deviceStart.stopped', { name: 'iPhone 17 Pro' }).replace(/\s+/g, ' ') &&
              afterStop.focus === 'device-start-button' &&
              afterStop.announce.includes(
                L('deviceStart.announce.stopped', { name: 'iPhone 17 Pro' }).replace(/\s+/g, ' ')
              ) &&
              afterStop.picker.includes('iPhone 17 Pro') &&
              calls().includes('xcrun simctl shutdown U2'),
            `« Arrêter » : « est arrêté », sélecteur sur lui, focus sur « Démarrer », annonce (${JSON.stringify(afterStop)})`
          )
          await ui.shot('324-arrete')
          rmSync(join(bin, 'lent'), { force: true })
          // Puis « Démarrer » de nouveau : cette fois il aboutit (en 1,5 s : le démarrage peut
          // passer avant d'être vu, seul l'écran est attendu).
          await ui.enter()
          // Prêt : l'écran arrive sans autre clic, et c'est annoncé.
          await ui.waitFor(`!!${ui.$('simulator-tab')}`, 15_000)
          await ui.waitFor(`${ui.$('simulator-screen')}?.naturalWidth > 10`, 15_000)
          check(
            (await ui.ev(flat(`${ui.$('device-start-announce')}.textContent`))).includes(
              L('deviceStart.announce.ready', { name: 'iPhone 17 Pro' }).replace(/\s+/g, ' ')
            ),
            'prêt : l’écran remplace l’état vide, « est prêt » annoncé'
          )
          await ui.shot('324-pret')
          check(
            (
              await ui.ev(`${ui.$('simulator-tab')}.querySelector('.simulator-name').innerText`)
            ).startsWith('iPhone 17 Pro'),
            'mêmes noms : « iPhone 17 Pro » dans le sélecteur, le titre du démarrage et la barre'
          )
        },
        undefined,
        'demo',
        {
          BOBINE_WORKSPACE: workspace,
          BOBINE_XCRUN: join(bin, 'xcrun'),
          BOBINE_XCODE_SELECT: join(bin, 'xcode-select'),
          BOBINE_XCODE_SEARCH: ''
        }
      )
    }
    // Android, partout : AVD nommé par Android Studio (config.ini), émulateur lancé puis prêt.
    const sdk = join(bin, 'sdk')
    const avdHome = join(bin, 'avd')
    mkdirSync(join(sdk, 'platform-tools'), { recursive: true })
    mkdirSync(join(sdk, 'emulator'), { recursive: true })
    mkdirSync(join(avdHome, 'Pixel_E2E.avd'), { recursive: true })
    writeFileSync(join(avdHome, 'Pixel_E2E.ini'), `path=${join(avdHome, 'Pixel_E2E.avd')}\n`)
    writeFileSync(
      join(avdHome, 'Pixel_E2E.avd', 'config.ini'),
      'avd.ini.displayname=Pixel E2E API 37\n'
    )
    const marker = join(bin, 'emulateur-lance')
    // L'émulateur n'est « prêt » qu'une fois ce fichier posé par l'essai : le démarrage reste
    // visible le temps de le vérifier, quelle que soit la charge (sinon il pouvait finir avant).
    const go = join(bin, 'emulateur-go')
    program(
      'sdk/emulator/emulator',
      `#!/bin/sh
if [ "$1" = -list-avds ]; then echo Pixel_E2E; exit 0; fi
echo "emulator $*" >> '${log}'
i=0; while [ ! -f '${go}' ] && [ $i -lt 300 ]; do sleep 0.1; i=$((i+1)); done
echo lance > '${marker}'
# S'arrête seul, après « prêt » : rien ne survit à la suite.
sleep 4
`
    )
    program(
      'sdk/platform-tools/adb',
      `#!/bin/sh
[ "$1" = "-s" ] && shift 2
case "$*" in
  "devices -l")
    printf 'List of devices attached\n'
    [ -f '${marker}' ] && printf 'emulator-5554\tdevice model:sdk_gphone64\n' ;;
  "emu avd name") printf 'Pixel_E2E\nOK\n' ;;
  "shell getprop sys.boot_completed") echo 1 ;;
  "shell wm size") echo "Physical size: 1080x2400" ;;
  "shell wm density") echo "Physical density: 420" ;;
esac
exit 0
`
    )
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await startTab(ui, 'android')
        const zone = ui.$('device-start')
        check(
          (await ui.ev(flat(`${zone}.innerText`))).includes(L('deviceStart.noAndroid')) &&
            (await ui.ev(`${ui.$('device-start-picker')}.innerText`)).includes('Pixel E2E API 37'),
          'onglet Android vide : titre, AVD sous son nom d’Android Studio'
        )
        await ui.shot('324-android-choix')
        // Le menu liste l'AVD (revue 324-1b, b1 : il était masqué comme un téléphone branché).
        await ui.click(ui.$('device-start-picker'))
        await ui.waitFor(`!!${ui.$('device-start-menu')}`)
        check(
          (await ui.ev(
            `${ui.$('device-start-menu')}.querySelectorAll('[role=menuitemradio]').length`
          )) === 1 &&
            (await ui.ev(`${ui.$('device-start-menu')}.innerText`)).includes('Pixel E2E API 37'),
          'menu Android : l’AVD, sous son nom d’Android Studio'
        )
        await ui.shot('324-android-menu')
        await ui.key('Escape')
        await ui.waitFor(`!${ui.$('device-start-menu')}`)
        await ui.click(ui.$('device-start-button'))
        await ui.waitFor(`!!${ui.$('device-start-stop')}`)
        await ui.shot('324-android-demarrage')
        writeFileSync(go, '')
        await ui.waitFor(`!${ui.$('device-start')}`, 15_000)
        check(
          calls().includes('emulator -avd Pixel_E2E -no-window -no-audio -no-boot-anim'),
          'émulateur lancé sans fenêtre, puis l’onglet passe à l’appareil'
        )
        // Un seul nom (I12) : celui d'Android Studio dans la barre comme dans le menu.
        await ui.waitFor(`${ui.$('device-name')}?.innerText.trim() === 'Pixel E2E API 37'`, 5000)
        check(
          (await ui.ev(`${ui.$('device-name')}.innerText.trim()`)) === 'Pixel E2E API 37',
          'barre (Android) : le nom d’Android Studio, pas l’AVD brut'
        )
        // Menu du nom, Android (C25) : l'émulateur dans « Démarrés », « Arrêter » proposé.
        await ui.click(ui.$('device-name'))
        await ui.waitFor(`!!${ui.$('device-name-running-Pixel_E2E')}`)
        check(
          (await ui.ev(`${ui.$('device-name-menu')}.innerText`)).includes('Pixel E2E API 37') &&
            (await ui.ev(flat(`${ui.$('device-name-stop')}.innerText`))).includes(
              'Pixel E2E API 37'
            ),
          'menu du nom (Android) : l’émulateur dans « Démarrés », « Arrêter » proposé'
        )
        await ui.shot('324-android-en-marche-menu')
        await ui.key('Escape')
      },
      undefined,
      'demo',
      {
        BOBINE_WORKSPACE: workspace,
        ANDROID_HOME: sdk,
        ANDROID_SDK_ROOT: sdk,
        ANDROID_AVD_HOME: avdHome
      }
    )
    // Incrément 3 : délai, échecs, outils absents.
    await demarrerAppareilEtats(scheme, { bin, workspace, startTab, flat, program })
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(bin, { recursive: true, force: true })
  }
}
