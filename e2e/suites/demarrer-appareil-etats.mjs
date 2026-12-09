import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FEATURES, L, check, withApp } from '../lib.mjs'

/**
 * Fiche 324, incrément 3 : « toujours pas prêt » (délai raccourci pour l'essai,
 * `BOBINE_BOOT_TIMEOUT_MS`), échecs (fermé ailleurs, `simctl boot` en erreur) et outils absents
 * (Xcode absent, pas choisi, simulateurs muets ; SDK Android absent, aucun AVD). Les faux outils
 * sont ceux de `demarrer-appareil.mjs` : des fichiers drapeaux dans `bin` changent leurs réponses
 * (`lent`, `echec`, `simctl-ko`, `developer`). Aucune vraie app ne s'ouvre (`BOBINE_OPEN_LOG`).
 */
export async function demarrerAppareilEtats(scheme, { bin, workspace, startTab, flat, program }) {
  const flag = (name, on) =>
    on
      ? writeFileSync(join(bin, name), on === true ? '' : on)
      : rmSync(join(bin, name), { force: true })
  const openLog = join(bin, 'ouvertures.log')
  const opened = () => (existsSync(openLog) ? readFileSync(openLog, 'utf8') : '')
  /** Attend que le journal des ouvertures contienne `text` (l'IPC passe par le main). */
  const openedWith = async (text) => {
    for (let i = 0; i < 100 && !opened().includes(text); i++) {
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    return opened().includes(text)
  }
  const T = (key, values) => L(key, values).replace(/\s+/g, ' ')
  const zone = (ui) => ui.$('device-start')
  const text = (ui) => ui.ev(flat(`${zone(ui)}.innerText`))
  const view = (name, tools) =>
    `!!document.querySelector('[data-testid=device-start] [data-view=${name}]${tools ? `[data-tools=${tools}]` : ''}')`
  /** Hauteur et haut de chaque bouton de la rangée d'actions (I10 : même gabarit côte à côte). */
  const actionBoxes = (ui) =>
    ui.ev(
      `[...${zone(ui)}.querySelectorAll('.ds-actions button')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height * 10) / 10, top: Math.round(r.top * 10) / 10, primary: b.classList.contains('primary') } })`
    )
  /**
   * Deux boutons, même hauteur ; sur une même ligne, même haut. Comme la maquette, la rangée passe
   * à la ligne quand le panneau est trop étroit (« Copier la commande » à 320 px).
   */
  const sameGauge = (boxes) =>
    boxes.length === 2 &&
    boxes[0].h === boxes[1].h &&
    (boxes[0].top === boxes[1].top || Math.abs(boxes[0].top - boxes[1].top) >= boxes[0].h)
  const panelWidth = (ui) => ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  /** Poignée du panneau glissée : largeur = fenêtre − abscisse du pointeur (`SidePanel`). */
  const resizePanel = async (ui, width) => {
    // Un premier clic dans le panneau (sur le titre, sans effet) : le glissé suivant est bien reçu,
    // comme dans `demarrer-appareil.mjs` où un clic le précède.
    await ui.click(`document.querySelector('.side-panel-tab.active .side-panel-tab-main')`)
    const handle = await ui.ev(
      `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
    )
    await ui.drag(handle, { x: (await ui.ev('innerWidth')) - width, y: handle.y })
    await ui
      .waitFor(`Math.abs(${ui.$('side-panel')}.getBoundingClientRect().width - ${width}) <= 2`)
      .catch(() => {})
  }
  /** Rien de la zone ne sort du panneau (I2) ; le texte caché au lecteur d'écran n'est pas compté. */
  const fitsPanel = (ui, root = '[data-testid=device-start]') =>
    ui.ev(`(() => {
      const p = document.querySelector('[data-testid=side-panel]').getBoundingClientRect()
      return [...document.querySelectorAll('${root} *:not(.sr-only)')].every((e) => {
        const r = e.getBoundingClientRect()
        return r.width === 0 || (r.left >= p.left - 0.5 && r.right <= p.right + 0.5)
      })
    })()`)
  /**
   * Preuves d'un état (I1, I2) : Aurore du même mode ; panneau à 280 px, puis agrandi. Le panneau
   * revient ensuite à 320 px et au thème de la suite.
   */
  const proofs = async (ui, name, { themes = true, widths = true, root } = {}) => {
    if (themes) {
      const palette = scheme === 'dark' ? 'auroraNight' : 'aurora'
      const key = scheme === 'dark' ? 'darkTheme' : 'lightTheme'
      await ui.ev(`window.api.settings.setPreferences({ ${key}: '${palette}' }).then(() => true)`)
      await ui.waitFor(`document.documentElement.dataset.palette === '${palette}'`)
      await ui.shot(`${name}-${palette}`)
      await ui.ev(`window.api.settings.setPreferences({ ${key}: '${scheme}' }).then(() => true)`)
      await ui.waitFor(`!document.documentElement.dataset.palette`)
    }
    if (widths) {
      await resizePanel(ui, 280)
      const width = await panelWidth(ui)
      check(
        Math.abs(width - 280) <= 2 && (await fitsPanel(ui, root)),
        `${name} : panneau à 280 px (${Math.round(width)} px), rien ne sort`
      )
      await ui.shot(`${name}-p280`)
      await resizePanel(ui, 320)
      await ui.click(ui.$('panel-maximize'))
      await ui.waitFor(`${ui.$('side-panel')}.getBoundingClientRect().width > 500`)
      check(await fitsPanel(ui, root), `${name} : panneau agrandi, rien ne sort`)
      await ui.shot(`${name}-agrandi`)
      await ui.click(ui.$('panel-maximize'))
      await ui.waitFor(`${ui.$('side-panel')}.getBoundingClientRect().width < 500`)
    }
  }
  const calls = () =>
    existsSync(join(bin, 'appels.log')) ? readFileSync(join(bin, 'appels.log'), 'utf8') : ''
  const ios = {
    BOBINE_WORKSPACE: workspace,
    BOBINE_XCRUN: join(bin, 'xcrun'),
    BOBINE_XCODE_SELECT: join(bin, 'xcode-select'),
    BOBINE_XCODE_SEARCH: '',
    BOBINE_OPEN_LOG: openLog
  }

  if (FEATURES.simulator) {
    // Délai, puis fermé ailleurs, puis `simctl boot` en erreur.
    for (const name of ['echec', 'simctl-ko', 'developer']) flag(name, false)
    flag('lent', true)
    for (const udid of ['U1', 'U2']) writeFileSync(join(bin, `etat-${udid}`), 'Shutdown')
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await startTab(ui, 'simulator')
        // Proposé d'office : « iPhone 17 » (U1).
        await ui.click(ui.$('device-start-button'))
        // Délai d'essai de 61 s : l'écran livré, avec sa phrase des minutes (revue 324-inc3, m8).
        await ui.waitFor(view('timeout'), 90_000)
        const boxes = await actionBoxes(ui)
        check(
          (await text(ui)).includes(T('deviceStart.notReady', { name: 'iPhone 17' })) &&
            (await text(ui)).includes(T('deviceStart.notReadyText', { count: 1 })) &&
            boxes.filter((b) => b.primary).length === 1 &&
            sameGauge(boxes),
          `toujours pas prêt : titre, « Attendre encore » seul bouton plein, « Arrêter » à côté, même gabarit (${JSON.stringify(boxes)})`
        )
        await ui.shot('324-pas-pret')
        // « Attendre encore » : le démarrage reprend (le délai repart).
        await ui.click(ui.$('device-start-wait-more'))
        await ui.waitFor(view('booting'), 4000)
        check(true, '« Attendre encore » : le démarrage reprend')
        // Fermé ailleurs (Xcode, `simctl shutdown`) : échec à raison reconnue.
        writeFileSync(join(bin, 'etat-U1'), 'Shutdown')
        await ui.waitFor(view('failed'), 20_000)
        check(
          (await text(ui)).includes(T('deviceStart.failed', { name: 'iPhone 17' })) &&
            (await text(ui)).includes(T('deviceStart.reason.closed', { name: 'iPhone 17' })) &&
            (await ui.ev(`${ui.$('device-start-button')}.innerText`)) === L('deviceStart.retry'),
          'fermé ailleurs : « n’a pas démarré », la raison, « Réessayer »'
        )
        await ui.shot('324-echec-ferme')
        // `simctl boot` en erreur : « Xcode a répondu : » et sa dernière ligne ; « Détails ».
        flag('echec', true)
        await ui.click(ui.$('device-start-button'))
        await ui.waitFor(
          `${zone(ui)}.innerText.includes('launchd failed to respond.') && ${view('failed')}`,
          10_000
        )
        check(
          (await text(ui)).includes(`${T('deviceStart.xcodeSaid')} launchd failed to respond.`),
          'échec non reconnu : « Xcode a répondu : » et la dernière ligne utile'
        )
        await ui.click(ui.$('device-start-details'))
        await ui.waitFor(`!!${ui.$('device-start-log')}`)
        check(
          (await ui.ev(`${ui.$('device-start-log')}.innerText`)).includes('code=405') &&
            (await ui.ev(`!!document.querySelector('.device-start.has-details')`)),
          '« Détails » : la sortie complète, la marge haute réduite'
        )
        await ui.shot('324-echec-details')
        await proofs(ui, '324-echec-details')
        // Un autre appareil choisi : le bouton redevient « Démarrer ».
        await ui.click(ui.$('device-start-picker'))
        await ui.waitFor(`!!${ui.$('device-start-choice-U2')}`)
        await ui.click(ui.$('device-start-choice-U2'))
        await ui.waitFor(
          `${ui.$('device-start-button')}.innerText === ${JSON.stringify(L('deviceStart.start'))}`
        )
        check(true, 'échec, autre appareil choisi : « Réessayer » devient « Démarrer »')
      },
      undefined,
      'demo',
      { ...ios, BOBINE_BOOT_TIMEOUT_MS: '61000' }
    )
    flag('echec', false)
    flag('lent', false)

    // C10 : démarrage vu ailleurs (Xcode, terminal) : aucun appareil choisi, U2 `Booting`.
    for (const udid of ['U1', 'U2', 'U3', 'U4', 'U5', 'U6']) {
      writeFileSync(join(bin, `etat-${udid}`), udid === 'U2' ? 'Booting' : 'Shutdown')
    }
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await startTab(ui, 'simulator', view('booting'))
        const seconds = `(Number((${zone(ui)}.innerText.match(/(\\d+)\\s?s\\b/) ?? [])[1] ?? 0))`
        await ui.waitFor(`${seconds} >= 2`, 10_000)
        check(
          (await text(ui)).includes(T('deviceStart.elsewhere', { name: 'iPhone 17 Pro' })) &&
            (await text(ui)).includes(
              T('deviceStart.seenFor', { duration: '' }).replace(/ ?\.$/, '').trim()
            ) &&
            !(await ui.ev(`!!${ui.$('device-start-elapsed')}`)) &&
            !(await ui.ev(`!!${ui.$('device-start-stop')}`)) &&
            (await ui.ev(`${ui.$('device-start-other')}.className`)) === 'btn',
          'vu ailleurs : « est en train de démarrer », « depuis au moins », « Choisir un autre appareil » seul, en contour'
        )
        await ui.shot('324-ailleurs')
        const before = calls().length
        await ui.click(ui.$('device-start-other'))
        await ui.waitFor(`!!${ui.$('device-start-picker')}`)
        check(
          !calls().slice(before).includes('simctl shutdown'),
          '« Choisir un autre appareil » : retour au choix, rien n’est arrêté'
        )
        // « Démarrer » sur ce même appareil, encore en démarrage dans Xcode : le panneau le rejoint,
        // jamais « n'a pas démarré » (revue 324-inc3, B2).
        await ui.click(ui.$('device-start-picker'))
        await ui.waitFor(`!!${ui.$('device-start-choice-U2')}`)
        await ui.click(ui.$('device-start-choice-U2'))
        await ui.waitFor(`!${ui.$('device-start-menu')}`)
        const bootCalls = calls().length
        await ui.click(ui.$('device-start-button'))
        await ui.waitFor(view('booting'))
        check(
          (await text(ui)).includes(T('deviceStart.booting', { name: 'iPhone 17 Pro' })) &&
            !(await ui.ev(view('failed'))),
          '« Démarrer » un appareil qu’Xcode démarre déjà : « Démarrage de … », pas d’échec'
        )
        // Il finit de démarrer : l'écran arrive.
        writeFileSync(join(bin, 'etat-U2'), 'Booted')
        await ui.waitFor(`!!${ui.$('simulator-tab')}`, 15_000)
        check(
          !calls().slice(bootCalls).includes('simctl boot U2') && !(await ui.ev(view('failed'))),
          'rejoint sans `simctl boot`, l’écran arrive'
        )
      },
      undefined,
      'demo',
      ios
    )
    writeFileSync(join(bin, 'etat-U2'), 'Shutdown')

    // Q5 : vu ailleurs au-delà du délai (3 s pour l'essai) : « Attendre encore » et « Choisir un
    // autre appareil », sur une ligne, de même hauteur ; jamais « Arrêter ».
    for (const udid of ['U1', 'U2', 'U3', 'U4', 'U5', 'U6']) {
      writeFileSync(join(bin, `etat-${udid}`), udid === 'U4' ? 'Booting' : 'Shutdown')
    }
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await startTab(ui, 'simulator', view('timeout'))
        const boxes = await actionBoxes(ui)
        check(
          (await text(ui)).includes(T('deviceStart.notReady', { name: 'iPhone 17 Pro Max' })) &&
            !(await ui.ev(`!!${ui.$('device-start-stop')}`)) &&
            (await ui.ev(`${ui.$('device-start-wait-more')}.className`)) === 'btn primary' &&
            (await ui.ev(`${ui.$('device-start-other')}.className`)) === 'btn' &&
            boxes.length === 2 &&
            boxes[0].h === boxes[1].h &&
            boxes[0].top === boxes[1].top,
          `vu ailleurs, toujours pas prêt : « Attendre encore » et « Choisir un autre appareil » sur une ligne, même hauteur, pas d’« Arrêter » (${JSON.stringify(boxes)})`
        )
        await ui.hover({ x: 700, y: 600 })
        await ui.shot('324-ailleurs-pas-pret')
        const before = calls().length
        await ui.click(ui.$('device-start-other'))
        await ui.waitFor(`!!${ui.$('device-start-picker')}`)
        check(
          !calls().slice(before).includes('simctl shutdown'),
          '« Choisir un autre appareil » : retour au choix, rien n’est éteint'
        )
      },
      undefined,
      'demo',
      { ...ios, BOBINE_BOOT_TIMEOUT_MS: '3000' }
    )
    writeFileSync(join(bin, 'etat-U4'), 'Shutdown')

    // Outils absents : Xcode absent, puis présent mais pas choisi, puis choisi et muet.
    const apps = join(bin, 'apps')
    mkdirSync(apps, { recursive: true })
    flag('developer', '/Library/Developer/CommandLineTools\n')
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await startTab(ui, 'simulator', view('tools', 'no-xcode'))
        check(
          (await text(ui)).includes(T('deviceStart.tools.noXcode')) &&
            (await ui.ev(`${zone(ui)}.querySelectorAll('.btn.primary').length`)) === 1,
          'Xcode absent : titre, un seul bouton plein'
        )
        await ui.shot('324-sans-xcode')
        await ui.click(ui.$('device-start-tool'))
        check(
          await openedWith('external macappstore://'),
          `« Obtenir Xcode » : la page de l’App Store (${opened().trim()})`
        )
        // Xcode installé, pas choisi : l'onglet rouvert le voit.
        mkdirSync(join(apps, 'Xcode.app', 'Contents', 'Developer'), { recursive: true })
        await ui.click(
          `document.querySelector('.side-panel-tab[data-tab=session] .side-panel-tab-main')`
        )
        await ui.waitFor(`!${zone(ui)}`)
        await ui.click(
          `document.querySelector('.side-panel-tab[data-tab=simulator] .side-panel-tab-main')`
        )
        await ui.waitFor(view('tools', 'xcode-not-selected'), 10_000)
        const boxes = await actionBoxes(ui)
        check(
          (await ui.ev(`${ui.$('device-start-command')}.innerText`)).includes(
            `sudo xcode-select -s '${join(apps, 'Xcode.app')}'`
          ) &&
            boxes.filter((b) => b.primary).length === 1 &&
            sameGauge(boxes),
          `Xcode pas choisi : la commande, « Ouvrir Xcode » et « Copier la commande », même gabarit (${JSON.stringify(boxes)})`
        )
        await ui.hover({ x: 700, y: 600 })
        await ui.shot('324-xcode-non-selectionne')
        await proofs(ui, '324-xcode-non-selectionne')
        // Xcode choisi ; `simctl` en erreur : la relecture légère (3 s) le voit, sans autre geste.
        flag('simctl-ko', true)
        flag('developer', `${join(apps, 'Xcode.app', 'Contents', 'Developer')}\n`)
        await ui.waitFor(view('tools', 'error'), 15_000)
        check(
          (await text(ui)).includes(T('deviceStart.tools.unresponsive')) &&
            (await text(ui)).includes(
              `${T('deviceStart.xcodeSaid')} Unable to locate device set.`
            ) &&
            (await ui.ev(`${zone(ui)}.querySelectorAll('.btn.primary').length`)) === 0,
          'Xcode choisi entre-temps, `simctl` muet : vu sans geste, « Xcode a répondu : », aucun bouton plein'
        )
        await ui.click(ui.$('device-start-details'))
        await ui.waitFor(`!!${ui.$('device-start-log')}`)
        await ui.shot('324-simulateurs-muets')
      },
      undefined,
      'demo',
      { ...ios, BOBINE_XCODE_SEARCH: apps }
    )
    flag('simctl-ko', false)
    flag('developer', false)
  }

  // Android, partout. SDK absent : un dossier vide, et un dossier personnel sans SDK.
  mkdirSync(join(bin, 'sans-sdk'), { recursive: true })
  mkdirSync(join(bin, 'maison-sans-sdk'), { recursive: true })
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await startTab(ui, 'android', view('tools', 'no-sdk'))
      check(
        (await text(ui)).includes(T('deviceStart.tools.noSdk')) &&
          (await ui.ev(`${zone(ui)}.querySelector('p code')?.innerText`)) === 'ANDROID_HOME',
        'SDK Android absent : titre, ANDROID_HOME nommé'
      )
      await ui.shot('324-sans-sdk')
      await ui.click(ui.$('device-start-tool'))
      check(
        await openedWith('external https://developer.android.com/studio'),
        '« Obtenir Android Studio » : sa page web'
      )
    },
    undefined,
    'demo',
    {
      BOBINE_WORKSPACE: workspace,
      BOBINE_OPEN_LOG: openLog,
      // Aucun SDK nulle part : ni le neutre des essais, ni celui du dossier personnel de la machine.
      ANDROID_HOME: join(bin, 'sans-sdk'),
      ANDROID_SDK_ROOT: join(bin, 'sans-sdk'),
      HOME: join(bin, 'maison-sans-sdk')
    }
  )

  // Aucun AVD, Android Studio introuvable : aucun bouton (C20, C32).
  const sdk = join(bin, 'sdk-sans-avd')
  mkdirSync(join(sdk, 'platform-tools'), { recursive: true })
  mkdirSync(join(sdk, 'emulator'), { recursive: true })
  mkdirSync(join(bin, 'avd-vide'), { recursive: true })
  program('sdk-sans-avd/emulator/emulator', '#!/bin/sh\nexit 0\n')
  program(
    'sdk-sans-avd/platform-tools/adb',
    `#!/bin/sh\n[ "$1" = devices ] && printf 'List of devices attached\\n'\nexit 0\n`
  )
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await startTab(ui, 'android', view('tools', 'no-avd'))
      check(
        (await text(ui)).includes(T('deviceStart.tools.noAvd')) &&
          (await ui.ev(`${zone(ui)}.querySelectorAll('button').length`)) === 0,
        'aucun AVD, Android Studio introuvable : la phrase, aucun bouton'
      )
      await ui.shot('324-aucun-avd')
    },
    undefined,
    'demo',
    {
      BOBINE_WORKSPACE: workspace,
      ANDROID_HOME: sdk,
      ANDROID_SDK_ROOT: sdk,
      ANDROID_AVD_HOME: join(bin, 'avd-vide')
    }
  )

  // Incrément 4 : appareil en marche, nom en bouton-menu (C25), autre appareil en échec (C26),
  // arrêt depuis le menu (C27).
  if (FEATURES.simulator) {
    for (const name of ['echec', 'simctl-ko', 'developer', 'lent']) flag(name, false)
    for (const udid of ['U1', 'U2', 'U3', 'U4', 'U5', 'U6']) {
      writeFileSync(join(bin, `etat-${udid}`), ['U2', 'U6'].includes(udid) ? 'Booted' : 'Shutdown')
    }
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await startTab(ui, 'simulator', `!!${ui.$('device-name')}`)
        const name = ui.$('device-name')
        /** Focus après un geste du menu : où il doit être, jamais dans la saisie (I5, C30). */
        const focusAt = (selector) =>
          ui.ev(
            `(() => { const a = document.activeElement; return { ok: a === ${selector}, where: (a?.dataset?.testid || a?.tagName || '').toString() } })()`
          )
        const focusCheck = async (selector, label) => {
          await ui.waitFor(`document.activeElement === ${selector}`, 3000).catch(() => {})
          const f = await focusAt(selector)
          check(f.ok, `${label} (focus : ${f.where})`)
        }
        // Aucun appareil choisi : le premier démarré (règle de `device()`, par nom) : « iPhone 16e ».
        check(
          (await ui.ev(`${name}.innerText.trim()`)) === 'iPhone 16e' &&
            (await ui.ev(`${name}.title`)) === 'iPhone 16e · iOS 26.5',
          'barre : le nom en bouton, le runtime dans l’infobulle'
        )
        await ui.click(name)
        await ui.waitFor(`!!${ui.$('device-name-running-U2')}`)
        const running = await ui.ev(
          `[...${ui.$('device-name-menu')}.querySelectorAll('[role=menuitemradio]')].map((e) => [e.innerText.split('\\n')[0], e.getAttribute('aria-checked')])`
        )
        check(
          JSON.stringify(running) ===
            JSON.stringify([
              ['iPhone 17 Pro', 'false'],
              ['iPhone 16e', 'true']
            ]),
          `menu du nom : « Démarrés », coche sur celui de la conversation (${JSON.stringify(running)})`
        )
        await ui.shot('324-en-marche-menu')
        // En choisir un autre en fait celui de la conversation, sans le redémarrer.
        const beforeChoice = calls().length
        await ui.click(ui.$('device-name-running-U2'))
        await ui.waitFor(`${name}?.innerText.trim() === 'iPhone 17 Pro'`, 10_000)
        check(
          !calls().slice(beforeChoice).includes('simctl boot U2'),
          'choisi dans « Démarrés » : il devient celui de la conversation, sans redémarrer'
        )
        await focusCheck(name, 'choisi dans « Démarrés » : le focus revient au nom')
        // Largeur par défaut, sans flux en direct : le niveau de zoom tient à côté du nom entier
        // (fiche 324) ; avec le flux, il cède la place au nom (fiche 344, suite « simulator »).
        check(
          (await ui.ev(
            `!!document.querySelector('[data-testid=simulator-zoom-level]')?.getBoundingClientRect().width`
          )) &&
            (await ui.ev(
              `(() => { const n = ${name}.querySelector('.simulator-name'); return n.scrollWidth <= n.clientWidth })()`
            )),
          'largeur par défaut : le niveau de zoom reste affiché, le nom entier'
        )
        await ui.shot('324-en-marche')
        await proofs(ui, '324-en-marche', { root: '.simulator-bar' })
        // 280 px : le nom entier, le niveau de zoom et « 1:1 » partent d'abord (C25, revue M5) ;
        // le menu ouvert tient dans la fenêtre.
        await resizePanel(ui, 280)
        const bar280 = await ui.ev(`(() => {
          const n = ${name}.querySelector('.simulator-name')
          const shown = (s) => { const e = document.querySelector(s); return !!e && e.getBoundingClientRect().width > 0 }
          return { whole: n.scrollWidth <= n.clientWidth, level: shown('[data-testid=simulator-zoom-level]'), actual: shown('[data-testid=simulator-zoom-actual]'), fit: shown('[data-testid=simulator-zoom-fit]') }
        })()`)
        check(
          bar280.whole && !bar280.level && !bar280.actual && bar280.fit,
          `280 px : le nom entier, niveau et « 1:1 » masqués, « ajuster » gardé (${JSON.stringify(bar280)})`
        )
        await ui.click(name)
        await ui.waitFor(`!!${ui.$('device-name-running-U2')}`)
        check(
          await ui.ev(
            `(() => { const r = ${ui.$('device-name-menu')}.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })()`
          ),
          '280 px : le menu du nom tient dans la fenêtre'
        )
        await ui.shot('324-en-marche-menu-p280')
        await ui.key('Escape')
        await ui.waitFor(`!${ui.$('device-name-menu')}`)
        await resizePanel(ui, 320)
        await ui.click(name)
        await ui.waitFor(`!!${ui.$('device-name-running-U2')}`)
        await ui.click(ui.$('device-name-start-other'))
        await ui.waitFor(`!!${ui.$('device-name-back')}`)
        const others = await ui.ev(`${ui.$('device-name-menu')}.innerText`)
        check(
          others.includes('iPhone Air') && !others.includes('iPhone 16e'),
          '« Démarrer un autre appareil » : la liste remplace le menu, sans ceux qui tournent'
        )
        await ui.shot('324-en-marche-sous-menu')
        await ui.key('Escape')
        await ui.waitFor(`!!${ui.$('device-name-start-other')}`)
        check(
          await ui.ev(`${ui.$('device-name-menu')}.contains(document.activeElement)`),
          'Échap revient au menu, le focus dans le menu'
        )
        // Un autre appareil qui n'a pas démarré : retour à l'ancien, bandeau (C26).
        flag('echec', true)
        await ui.click(ui.$('device-name-start-other'))
        await ui.waitFor(`!!${ui.$('device-name-other-U5')}`)
        await ui.click(ui.$('device-name-other-U5'))
        await ui.waitFor(`!!${ui.$('device-other-failed')}`, 15_000)
        check(
          (await ui.ev(`${name}.innerText.trim()`)) === 'iPhone 17 Pro' &&
            (await ui.ev(flat(`${ui.$('device-other-failed')}.innerText`))).includes(
              T('deviceStart.failed', { name: 'iPhone Air' })
            ) &&
            (await ui.ev(`${ui.$('device-other-failed')}.getAttribute('role')`)) === null,
          'autre appareil en échec : retour à l’ancien, bandeau « n’a pas démarré » (sans rôle alert)'
        )
        // B1 (revue 324-4) : le focus revient au nom de l'ancien appareil, jamais dans la saisie.
        await focusCheck(name, 'autre appareil en échec : le focus revient au nom')
        await ui.shot('324-autre-echec')
        await proofs(ui, '324-autre-echec', { widths: false })
        await ui.click(ui.$('device-other-dismiss'))
        await ui.waitFor(`!${ui.$('device-other-failed')}`)
        flag('echec', false)
        // « Arrêter « … » » depuis le menu : « est arrêté », focus sur « Démarrer » (C27).
        await ui.click(name)
        await ui.waitFor(`!!${ui.$('device-name-stop')}`)
        await ui.click(ui.$('device-name-stop'))
        await ui.waitFor(`!!${ui.$('device-start-button')}`, 10_000)
        await ui
          .waitFor(`document.activeElement === ${ui.$('device-start-button')}`, 3000)
          .catch(() => {})
        check(
          (await text(ui)).includes(T('deviceStart.stopped', { name: 'iPhone 17 Pro' })) &&
            calls().includes('simctl shutdown U2') &&
            (await ui.ev(`document.activeElement === ${ui.$('device-start-button')}`)),
          'arrêté depuis le menu : « est arrêté », focus sur « Démarrer »'
        )
        check(
          (await ui.ev(flat(`${ui.$('device-start-announce')}.textContent`))) ===
            T('deviceStart.announce.stopped', { name: 'iPhone 17 Pro' }),
          'arrêté depuis le menu : annoncé (C31)'
        )
        await ui.shot('324-apres-arreter-menu')
      },
      undefined,
      'demo',
      ios
    )
    for (const udid of ['U2', 'U6']) writeFileSync(join(bin, `etat-${udid}`), 'Shutdown')
  }

  // C10 Android : émulateur `offline` lancé ailleurs, puis « ne répond pas » (60 s raccourcies).
  const avdHome = join(bin, 'avd')
  for (const [name, devices] of [
    ['sdk-offline', 'emulator-5556\\toffline'],
    ['sdk-telephone', 'R58N12ABCDE\\tunauthorized usb:1-1 transport_id:3']
  ]) {
    mkdirSync(join(bin, name, 'platform-tools'), { recursive: true })
    mkdirSync(join(bin, name, 'emulator'), { recursive: true })
    program(
      `${name}/emulator/emulator`,
      '#!/bin/sh\n[ "$1" = -list-avds ] && echo Pixel_E2E\nexit 0\n'
    )
    program(
      `${name}/platform-tools/adb`,
      `#!/bin/sh\n[ "$1" = devices ] && printf 'List of devices attached\\n${devices}\\n'\nexit 0\n`
    )
  }
  const android = (sdkName) => ({
    BOBINE_WORKSPACE: workspace,
    ANDROID_HOME: join(bin, sdkName),
    ANDROID_SDK_ROOT: join(bin, sdkName),
    ANDROID_AVD_HOME: avdHome
  })
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await startTab(ui, 'android', view('booting'))
      check(
        (await text(ui)).includes(T('deviceStart.elsewhere', { name: 'emulator-5556' })) &&
          (await ui.ev(`!!${ui.$('device-start-other')}`)),
        'émulateur `offline` lancé ailleurs : « est en train de démarrer », « Choisir un autre appareil »'
      )
      // « depuis au moins » n'apparaît qu'après une seconde (revue 324-inc3, B1).
      await ui.waitFor(
        `${zone(ui)}.innerText.includes(${JSON.stringify(T('deviceStart.seenFor', { duration: '' }).replace(/ ?\.$/, '').trim())})`
      )
      await ui.shot('324-android-ailleurs')
      await ui.waitFor(view('unresponsive'), 10_000)
      check(
        (await text(ui)).includes(T('deviceStart.unresponsive', { name: 'emulator-5556' })) &&
          (await text(ui)).includes(T('deviceStart.unresponsiveText')) &&
          (await ui.ev(`${zone(ui)}.querySelectorAll('button').length`)) === 1,
        '`offline` trop longtemps : « ne répond pas », la phrase sur adb, un seul bouton'
      )
      await ui.shot('324-ne-repond-pas')
      await ui.click(ui.$('device-start-other'))
      await ui.waitFor(`!!${ui.$('device-start-picker')}`)
      check(true, '« ne répond pas » : « Choisir un autre appareil » revient au choix')
    },
    undefined,
    'demo',
    { ...android('sdk-offline'), BOBINE_UNRESPONSIVE_MS: '2500' }
  )

  // Téléphone non autorisé : sa série, lisible à 280 px (avis au-dessus du choix, C20).
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await startTab(ui, 'android', `!!${ui.$('device-start-unauthorized')}`)
      await resizePanel(ui, 280)
      const notice = await ui.ev(`(() => {
        const b = document.querySelector('[data-testid=device-start-unauthorized] b')
        return { text: b.innerText, clipped: b.scrollWidth > b.clientWidth + 1 }
      })()`)
      check(
        notice.text.includes('R58N12ABCDE') && !notice.clipped && (await fitsPanel(ui)),
        `téléphone non autorisé à 280 px : la série entière, rien ne sort (${JSON.stringify(notice)})`
      )
      await ui.shot('324-telephone-non-autorise-p280')
    },
    undefined,
    'demo',
    android('sdk-telephone')
  )
}
