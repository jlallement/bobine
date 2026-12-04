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
        await ui.waitFor(view('timeout'), 10_000)
        const boxes = await actionBoxes(ui)
        check(
          (await text(ui)).includes(T('deviceStart.notReady', { name: 'iPhone 17' })) &&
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
      { ...ios, BOBINE_BOOT_TIMEOUT_MS: '2500' }
    )
    flag('echec', false)
    flag('lent', false)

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
}
