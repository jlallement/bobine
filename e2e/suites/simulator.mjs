import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, root, sleep, check, withApp } from '../lib.mjs'

/**
 * Simulateur iOS (fiches 008, 009, 044, 344) sans simulateur : un faux `xcrun` (BOBINE_XCRUN) et
 * une fausse aide du moteur (BOBINE_SIM_HELPER, même protocole que `bobine-sim-helper`) imitent un
 * iPhone 17 démarré et notent chaque appel. L'image de test a les proportions de l'écran (402×874).
 * Puis le panneau sans moteur utilisable : aide qui ne démarre pas, Mac sans Xcode 27.
 */
export async function simulatorSuite(scheme) {
  console.log(`\n— Simulateur iOS (${scheme})`)
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-ios-'))
  mkdirSync(join(workspace, 'Demo.xcodeproj'))
  const bin = mkdtempSync(join(tmpdir(), 'bob-e2e-bin-'))
  const log = join(bin, 'appels.log')
  const jpeg = join(root, 'e2e/fixtures/simulateur.jpg')
  const devices = JSON.stringify({
    devices: {
      'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
        {
          udid: 'FAUX-1',
          name: 'iPhone factice',
          state: 'Booted',
          isAvailable: true,
          deviceTypeIdentifier: 'com.apple.CoreSimulator.SimDeviceType.iPhone-17'
        }
      ]
    }
  })
  const screen = JSON.stringify([
    {
      type: 'Application',
      AXLabel: 'Demo',
      frame: { x: 0, y: 0, width: 402, height: 874 },
      children: [
        { type: 'Button', AXLabel: 'Ajouter un', frame: { x: 150, y: 511, width: 102, height: 34 } }
      ]
    }
  ])
  writeFileSync(
    join(bin, 'xcrun'),
    `#!/bin/sh
echo "xcrun $*" >> '${log}'
case "$2" in
  list) echo '${devices}' ;;
  launch) echo "fr.bobine.demo: 42" ;;
  io) for last; do :; done; cp '${jpeg}' "$last" ;;
  pbcopy) cat > '${bin}/presse-papiers' ;;
  pbpaste) cat '${bin}/presse-papiers' 2>/dev/null ;;
esac
exit 0
`
  )
  // Fausse aide du moteur (fiche 337) : touche, filme, lit l'écran, enregistre ; son journal
  // (`aide.log`) dit chaque requête. `fond` (écrit par l'essai) impose l'image du flux (fiche 341).
  const helperLog = join(bin, 'aide.log')
  const fond = join(bin, 'fond')
  writeFileSync(
    join(bin, 'sim-helper'),
    `#!/bin/sh\nexec '${process.execPath}' '${join(root, 'e2e/fixtures/faux-sim-helper.mjs')}' "$@"\n`
  )
  chmodSync(join(bin, 'sim-helper'), 0o755)
  chmodSync(join(bin, 'xcrun'), 0o755)
  const helperCalls = () => {
    try {
      return readFileSync(helperLog, 'utf8')
    } catch {
      return ''
    }
  }
  /** Environnement d'un lancement : faux `xcrun`, fausse aide, `extra` par-dessus. */
  const env = (extra = {}) => ({
    BOBINE_WORKSPACE: workspace,
    BOBINE_XCRUN: join(bin, 'xcrun'),
    BOBINE_SIM_HELPER: join(bin, 'sim-helper'),
    FAUX_SIM_HELPER_LOG: helperLog,
    FAUX_SIM_HELPER_JPEG: jpeg,
    FAUX_SIM_HELPER_SCREEN: screen,
    FAUX_SIM_HELPER_FOND: fond,
    ...extra
  })
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('Teste l’app iOS')
        await ui.ready()
        const reply = await ui.lastAgentText()
        check(
          reply.includes('* iPhone factice') && reply.includes('fr.bobine.demo launched'),
          'appareil démarré trouvé, app lancée'
        )
        check(
          !(await ui.ev(`!!${ui.$('permission')}`)) && (await ui.ev(`!!${ui.$('simulator-tab')}`)),
          'aucune autorisation demandée ; onglet « Simulateur » ouvert tout seul'
        )
        await ui.waitFor(`!!${ui.$('simulator-live')} && ${ui.$('simulator-video')}.width > 10`)
        check(
          /^start FAUX-1/m.test(helperCalls()) &&
            /^videoStart$/m.test(helperCalls()) &&
            (await ui.ev(`${ui.$('simulator-video')}.width`)) === 402,
          'flux vidéo démarré par l’aide du moteur et dessiné'
        )
        check(
          /^describe$/m.test(helperCalls()),
          'la taille de l’écran est lue par l’aide (lecture native, fiche 340)'
        )
        // Débit calculé pendant le direct (la version du moteur en infobulle) ; en panneau étroit
        // il cède sa place au nom de l'appareil, qui reste lisible (« iPhone factice » en entier).
        await ui.waitFor(`/^\\d+ fps$/.test(${ui.$('simulator-fps')}?.textContent ?? '')`, 5000)
        check(
          await ui.ev(
            `(() => { const n = document.querySelector('.simulator-bar .ds-name'); return !!n && n.scrollWidth <= n.clientWidth + 1 })()`
          ),
          'panneau étroit : le nom de l’appareil tient en entier dans la barre'
        )
        await ui.shot('28b-simulateur-direct')
        // « Joindre au message » (fiche 066) : l'image arrive dans la zone de saisie, puis retirée.
        await ui.click(ui.$('simulator-attach'))
        await ui.waitFor(
          `[...document.querySelectorAll('[data-testid=attachment]')].some((a) => a.querySelector('img') && a.title.startsWith('${L('simulator.title', { name: 'iPhone' })}'))`
        )
        // Le « × » n'apparaît qu'au survol : retrait déclenché directement.
        await ui.ev(
          `[...document.querySelectorAll('[data-testid=attachment]')].find((a) => a.title.startsWith('${L('simulator.title', { name: 'iPhone' })}')).querySelector('.attachment-remove').click()`
        )
        await ui.waitFor(`!document.querySelector('[data-testid=attachment]')`)
        check(
          await ui.ev(
            `${ui.$('simulator-controls')}.getBoundingClientRect().top >= ${ui.$('simulator-device')}.getBoundingClientRect().bottom && !!${ui.$('simulator-controls')}.querySelector('[aria-label="${L('simulator.lock')}"]')`
          ),
          'commandes (accueil, verrouillage, joindre) dans la barre sous l’iPhone'
        )
        const video = await ui.ev(
          `(() => { const r = ${ui.$('simulator-video')}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 4, w: r.width } })()`
        )
        const since = () => {
          const before = helperCalls().length
          return () => helperCalls().slice(before)
        }
        /** Attente bornée (5 s) du dernier appel attendu par l'aide, jamais une pause fixe. */
        const received = async (calls, last) => {
          for (let i = 0; i < 50 && !last.test(calls()); i++) await sleep(100)
        }
        let after = since()
        // Vrai clic (appui puis relâchement, sans mouvement) : `drag` attend une image entre ses
        // mouvements, et sous charge son appui durait plus que `LIVE_HOLD_MS` (300 ms) — l'app
        // posait alors, à raison, un doigt en direct.
        await ui.clickAt(video)
        await received(after, /^tap \d+,\d+$/m)
        check(
          /^tap \d+,\d+$/m.test(after()) && !/^touchDown/m.test(after()),
          `clic bref : un toucher ordinaire, pas de doigt en direct (${after().trim().split('\n').join(' | ')})`
        )
        // Glisser vers la gauche sur un tiers de l'écran : le doigt suit le pointeur (fiche 336).
        after = since()
        await ui.drag(
          { x: video.x + video.w / 4, y: video.y },
          { x: video.x - video.w / 4, y: video.y }
        )
        await received(after, /^touchUp /m)
        const live = after()
        // Étapes du doigt dans l'ordre reçu par l'aide : appui, déplacements, relâchement (revue
        // 336).
        const phases = live
          .split('\n')
          .filter((line) => /^touch(Down|Move|Up) /.test(line))
          .map((line) => line.split(' ')[0])
          .join(' ')
        check(
          /^touchDown( touchMove)+ touchUp$/.test(phases) && !/^swipe/m.test(live),
          `glisser : doigt posé, déplacé, relevé en direct, dans l’ordre (${phases}) ; pas de balayage rejoué`
        )
        // Appui tenu sans bouger : le doigt se pose puis se relève (appui long dans le panneau).
        after = since()
        await ui.hold({ x: video.x, y: video.y + 40 }, 700)
        await received(after, /^touchUp /m)
        check(
          /^touchDown/m.test(after()) && /^touchUp/m.test(after()),
          'appui tenu : appui long en direct'
        )
        // Molette vers le bas sur l'écran : un balayage court vers le haut, à l'endroit du pointeur.
        after = since()
        await ui.wheel({ x: video.x, y: video.y }, 0, 240)
        await received(after, /^swipe$/m)
        check(/^swipe$/m.test(after()), 'molette : un balayage court par l’aide')
        // Le flux de l'aide ne s'arrête pas de lui-même (l'ancien faux AXe, si) : toujours en
        // direct.
        await ui.waitFor(`!${ui.$('simulator-video')}.classList.contains('hidden')`, 20000)
        // Souris hors de l'écran : pas de point de contact dessiné (fiche 341) sur cette capture.
        await ui.hover({ x: 5, y: 5 })
        await ui.waitFor(`!${ui.$('gesture-hover')}`)
        // Ni trace de la molette (elle s'efface d'elle-même) sur cette capture.
        await ui.waitFor(`!${ui.$('gesture-wheel')}`)
        await ui.shot('28-simulateur')

        // Zoom (fiche 084) : « ajuster » au départ, taille réelle (1 point de l'appareil = 1 point),
        // défilement avec la barre de commandes visible, toucher juste une fois zoomé, retour.
        const zoomButton = (id) => ui.$(`simulator-zoom-${id}`)
        const stage = ui.$('simulator-stage')
        await ui.click(zoomButton('actual'))
        await ui.waitFor(
          `Math.abs(${ui.$('simulator-display')}.getBoundingClientRect().width - 402) < 1`
        )
        check(
          await ui.ev(
            `${stage}.classList.contains('zoomed') && ${stage}.scrollHeight > ${stage}.clientHeight && ${zoomButton('level')}.innerText.startsWith('100') && ${ui.$('simulator-controls')}.getBoundingClientRect().bottom <= innerHeight && ${ui.$('simulator-controls')}.getBoundingClientRect().top >= ${stage}.getBoundingClientRect().bottom - 1`
          ),
          'taille réelle : 1 point par point, l’appareil défile, la barre de commandes reste visible'
        )
        // Milieu de la partie visible de l'écran : le zoom part du centre, pas du coin en haut à gauche.
        const visible = await ui.ev(
          `(() => { const s = ${stage}.getBoundingClientRect(); const d = ${ui.$('simulator-display')}.getBoundingClientRect(); const x = (Math.max(s.left, d.left) + Math.min(s.right, d.right)) / 2; const y = (Math.max(s.top, d.top) + Math.min(s.bottom, d.bottom)) / 2; return { x, y, fx: (x - d.left) / d.width, fy: (y - d.top) / d.height } })()`
        )
        await ui.drag(visible, visible)
        await sleep(500)
        await ui.wheel(visible, 0, 240)
        await sleep(600)
        await ui.shot('28e-simulateur-zoom')
        await ui.click(zoomButton('in'))
        await ui.waitFor(
          `Math.abs(${ui.$('simulator-display')}.getBoundingClientRect().width - 402 * 1.25) < 1`
        )
        await ui.click(zoomButton('fit'))
        await ui.waitFor(`!${stage}.classList.contains('zoomed')`)
        // La place peut avoir changé entre-temps (avis de flux interrompu) : l'appareil tient en entier.
        check(
          await ui.ev(
            `(() => { const a = ${stage}.parentElement.getBoundingClientRect(); const d = ${ui.$('simulator-device')}.getBoundingClientRect(); return d.top >= a.top - 1 && d.bottom <= a.bottom + 1 && d.left >= a.left - 1 && d.right <= a.right + 1 })()`
          ),
          '« ajuster » : l’appareil tient de nouveau en entier dans le panneau'
        )
      },
      undefined,
      'simulateur',
      env()
    )

    // Calque du pointeur (fiche 341) : flux en direct sans interruption (pas d'avis « flux
    // interrompu »), sur fond noir puis clair. Les fondus et l'anneau de l'appui long sont figés
    // avant chaque capture : `requestAnimationFrame` suspendu fige l'anneau là où il en est.
    writeFileSync(fond, 'noir')
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          await ui.send('Teste l’app iOS')
          await ui.ready()
          await ui.ev(
            `[...document.querySelectorAll('[data-testid=attachment]')].forEach((a) => a.querySelector('.attachment-remove')?.click())`
          )
          await ui.waitFor(`!document.querySelector('[data-testid=attachment]')`)
          const live = () =>
            ui.waitFor(
              `!${ui.$('simulator-video')}.classList.contains('hidden') && !document.querySelector('[data-testid=simulator-tab] .simulator-hint')`,
              10000
            )
          await live()
          const freeze = () => ui.ev(`document.getAnimations().forEach((a) => a.pause())`)
          const holdFrames = () =>
            ui.ev(
              `(() => { window.__raf = window.requestAnimationFrame; window.__held = []; window.requestAnimationFrame = (cb) => { window.__held.push(cb); return 0 }; return true })()`
            )
          // Reprise : les images retenues repartent, la boucle de l'anneau continue.
          const resumeFrames = () =>
            ui.ev(
              `(() => { if (window.__raf) { window.requestAnimationFrame = window.__raf; window.__held.splice(0).forEach((cb) => window.__raf(cb)) } return true })()`
            )
          const mouse = (type, at, buttons = 0) =>
            ui.cdp('Input.dispatchMouseEvent', {
              type,
              ...at,
              button: type === 'mouseMoved' && !buttons ? 'none' : 'left',
              buttons,
              clickCount: type === 'mouseMoved' ? 0 : 1
            })
          const box = await ui.ev(
            `(() => { const r = ${ui.$('simulator-display')}.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`
          )
          const at = (fx, fy) => ({ x: box.x + box.w * fx, y: box.y + box.h * fy })
          const released = () =>
            ui.waitFor(
              `!${ui.$('gesture-released')} && !${ui.$('gesture-press')} && !document.querySelector('[data-testid=gesture-hold]')`
            )

          // Survol.
          await ui.hover(at(0.35, 0.3))
          await ui.waitFor(`!!${ui.$('gesture-hover')}`)
          check(
            await ui.ev(
              `getComputedStyle(${ui.$('simulator-display')}).cursor === 'none' && ${ui.$('gesture-overlay')}.getAttribute('aria-hidden') === 'true'`
            ),
            'survol : point de contact dessiné, curseur du système masqué sur l’écran'
          )
          await ui.shot('28j-simulateur-pointeur')

          // Appui simple : le disque plein, avant le seuil où l'anneau de l'appui long paraît.
          await holdFrames()
          await mouse('mousePressed', at(0.35, 0.3), 1)
          await ui.waitFor(`!!${ui.$('gesture-press')}`)
          check(
            await ui.ev(
              `!document.querySelector('[data-testid=gesture-hold]') && !${ui.$('gesture-hover')}`
            ),
            'appui : disque plein à la place du point de contact, pas encore d’anneau'
          )
          await ui.shot('28j2-simulateur-appui')
          await mouse('mouseReleased', at(0.35, 0.3))
          await resumeFrames()
          await released()

          // Glissé en cours, puis trace relâchée.
          const dragFrom = at(0.65, 0.55)
          await mouse('mousePressed', dragFrom, 1)
          for (let i = 1; i <= 6; i++) {
            await mouse('mouseMoved', { x: dragFrom.x + i, y: dragFrom.y - i * box.h * 0.035 }, 1)
            await sleep(30)
          }
          await ui.waitFor(`!!${ui.$('gesture-trail')}`)
          await ui.shot('28k-simulateur-glisse')
          await mouse('mouseReleased', { x: dragFrom.x + 6, y: dragFrom.y - 6 * box.h * 0.035 })
          await ui.waitFor(`!!${ui.$('gesture-released')}`)
          await freeze()
          await ui.shot('28l-simulateur-trace-relachee')
          await ui.ev(`document.getAnimations().forEach((a) => a.play())`)
          await released()

          // Appui long en cours (arc partiel), puis accompli (double anneau).
          const holdAt = at(0.3, 0.5)
          await mouse('mousePressed', holdAt, 1)
          await ui.waitFor(
            `!!document.querySelector('[data-testid=gesture-hold]:not([data-done])')`,
            3000
          )
          await holdFrames()
          check(
            await ui.ev(
              `!!document.querySelector('[data-testid=gesture-hold]:not([data-done]) path.go-line')`
            ),
            'appui tenu : l’anneau se dessine en arc avant le seuil'
          )
          await ui.shot('28m2-simulateur-appui-long-en-cours')
          await resumeFrames()
          check(
            await ui
              .waitFor(`!!document.querySelector('[data-testid=gesture-hold][data-done]')`, 3000)
              .then(
                () => true,
                () => false
              ),
            'appui tenu : l’anneau se complète en double anneau au seuil de l’appui long'
          )
          await ui.shot('28m-simulateur-appui-long')
          check(
            await ui.ev(`!document.querySelector('[data-testid=simulator-tab] .simulator-hint')`),
            'captures du pointeur : flux en direct, sans avis de flux interrompu'
          )
          await mouse('mouseReleased', holdAt)
          await released()

          // Fond clair (fiche 341, lisibilité) : survol et appui long accompli.
          writeFileSync(fond, 'clair')
          await ui.waitFor(
            `(() => { const c = ${ui.$('simulator-video')}; const g = document.createElement('canvas'); g.width = g.height = 1; const x = g.getContext('2d'); x.drawImage(c, c.width / 2, c.height / 2, 1, 1, 0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[0] > 200 })()`,
            5000
          )
          await ui.hover(at(0.35, 0.3))
          await ui.waitFor(`!!${ui.$('gesture-hover')}`)
          await live()
          await ui.shot('28s-simulateur-pointeur-fond-clair')
          await mouse('mousePressed', at(0.3, 0.5), 1)
          await ui.waitFor(
            `!!document.querySelector('[data-testid=gesture-hold][data-done]')`,
            3000
          )
          await ui.shot('28t-simulateur-appui-long-fond-clair')
          await mouse('mouseReleased', at(0.3, 0.5))
          await released()
        },
        undefined,
        'simulateur',
        env()
      )
    } finally {
      rmSync(fond, { force: true })
    }

    // Planche contact (fiche 075) : le flux du moteur filmé pendant un balayage, en une image ; un
    // écran qui change (fond alterné) pour que la planche ait de quoi choisir.
    writeFileSync(fond, 'alterne')
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('/scenario planche-ios')
        await ui.ready()
        check(
          await ui.ev(
            `(() => { const img = [...document.querySelectorAll('[data-testid=tool-images] img')].at(-1); return !!img && img.naturalWidth > 300 })()`
          ),
          'planche contact iOS affichée dans la carte de l’outil'
        )
        await ui.shot('28c-planche-simulateur')

        // Gestes de l'agent montrés dans l'onglet (fiche 341) : figés à leur apparition (1,5 s).
        const freeze = () => ui.ev(`document.getAnimations().forEach((a) => a.pause())`)
        await ui.send('/scenario geste-ios-balayage')
        await ui.waitFor(`!!${ui.$('gesture-agent')}?.querySelector('line')`)
        await freeze()
        check(
          (await ui.ev(`${ui.$('gesture-agent-label')}.innerText.trim()`)) ===
            L('simulator.agentGesture'),
          'balayage de l’agent : trajet, sens et étiquette « Agent » dans l’onglet'
        )
        await ui.shot('28n-simulateur-agent-balayage')
        await ui.ready()
        await ui.send('/scenario geste-ios-appui')
        await ui.waitFor(
          `${ui.$('gesture-agent')}?.querySelectorAll('circle.go-line').length === 2`
        )
        await freeze()
        await ui.shot('28n3-simulateur-agent-appui-long')
        await ui.ready()
        check(
          await ui
            .waitFor(`!${ui.$('gesture-agent')} && !${ui.$('gesture-agent-label')}`, 5000)
            .then(
              () => true,
              () => false
            ),
          'geste de l’agent effacé avec son étiquette après 1,5 s'
        )
        // Toucher simple de l'agent : un seul anneau en tirets, sans second anneau.
        await ui.send('/scenario geste-ios-toucher')
        await ui.waitFor(
          `${ui.$('gesture-agent')}?.querySelectorAll('circle.go-line').length === 1`
        )
        await freeze()
        check(
          await ui.ev(`!!${ui.$('gesture-agent-label')}`),
          'toucher de l’agent : un anneau en tirets et l’étiquette « Agent »'
        )
        await ui.shot('28n2-simulateur-agent-toucher')
        await ui.ready()
      },
      undefined,
      'simulateur',
      env()
    )
    rmSync(fond, { force: true })

    // Installation neuve, aucun réglage enregistré (fiche 344 : plus de réglage du moteur) : le
    // panneau étroit, puis l'enregistrement vidéo (fiche 342) par l'aide.
    const freshData = mkdtempSync(join(tmpdir(), 'bob-e2e-natif-'))
    const recordings = mkdtempSync(join(tmpdir(), 'bob-e2e-videos-'))
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          // Réglages › Général : plus de ligne « Moteur du simulateur iOS ».
          await ui.click(ui.$('open-settings'))
          await ui.waitFor(`!!${ui.$('settings')}`)
          check(
            !(await ui.ev(`!!${ui.$('settings-simulator-driver')}`)),
            'Réglages : plus de choix du moteur du simulateur (fiche 344)'
          )
          await ui.key('Escape')
          await ui.waitFor(`!${ui.$('settings')}`)

          await ui.send('Teste l’app iOS')
          await ui.ready()
          check(
            (await ui.lastAgentText()).includes('fr.bobine.demo launched'),
            'installation neuve : appareil trouvé, app lancée'
          )
          await ui.waitFor(`!!${ui.$('simulator-live')} && ${ui.$('simulator-video')}.width > 10`)
          const since = () => {
            const before = helperCalls().length
            return () => helperCalls().slice(before)
          }
          let after = since()
          await ui.shot('28g-simulateur-natif')
          // Panneau étroit : le nom de l'appareil reste, rien ne parle d'un moteur.
          check(
            await ui.ev(
              `(() => { const name = document.querySelector('.simulator-bar .ds-name .simulator-name'); return !!name && name.getBoundingClientRect().width >= 40 })()`
            ),
            'panneau étroit : le nom de l’appareil reste (au moins son début)'
          )
          check(
            !/AXe|Natif|Native/.test(
              await ui.ev(`document.querySelector('.simulator-bar').textContent`)
            ),
            'la barre ne nomme plus de moteur (un seul, fiche 344)'
          )

          // Enregistrement vidéo (fiche 342) : ⏺ dans la barre, puis « REC », la durée et ■
          // « Arrêter » ; à la fin, le bandeau et le fichier dans le dossier des vidéos.
          const record = ui.$('simulator-record')
          check(
            await ui.ev(
              `!!${record} && ${record}.getAttribute('aria-disabled') === null && ${record}.getAttribute('aria-label') === ${JSON.stringify(L('simulator.record.start'))}`
            ),
            'enregistrement : ⏺ dans la barre, actif'
          )
          const barHeight = `document.querySelector('.simulator-bar').getBoundingClientRect().height`
          const idleHeight = await ui.ev(barHeight)
          after = since()
          await ui.click(record)
          await ui.waitFor(`!!${ui.$('simulator-recording')}`)
          check(/^recordStart$/m.test(after()), 'enregistrement : démarré par l’aide du moteur')
          await ui.waitFor(`${ui.$('simulator-recording-time')}.textContent === '0:01'`, 5000)
          // Panneau étroit (largeur par défaut) : le texte « Arrêter » cède la place, ■ garde son nom.
          const recordingBar = await ui.ev(`${ui.$('simulator-recording')}.innerText`)
          const stopLabel = await ui.ev(
            `${ui.$('simulator-record-stop')}.getAttribute('aria-label')`
          )
          check(
            recordingBar.includes(L('simulator.record.rec')) &&
              /\d:\d\d/.test(recordingBar) &&
              stopLabel === L('simulator.record.stopLabel', { time: '0:01' }),
            `enregistrement : « REC », la durée et ■ nommé « ${stopLabel} » (${recordingBar.replace(/\s+/g, ' ')})`
          )
          check(
            await ui.ev(
              `(() => { const bar = document.querySelector('.simulator-bar'); const rec = ${ui.$('simulator-recording')}.getBoundingClientRect(); const b = bar.getBoundingClientRect(); return rec.right <= b.right + 1 && rec.left >= b.left - 1 && bar.scrollWidth <= bar.clientWidth + 1 })()`
            ),
            'enregistrement, panneau étroit : le repère tient dans la barre'
          )
          const recordingHeight = await ui.ev(barHeight)
          const nameWidth = await ui.ev(`${ui.$('device-name')}.getBoundingClientRect().width`)
          check(
            recordingHeight === idleHeight && nameWidth >= 96,
            `enregistrement : barre de même hauteur (${idleHeight} → ${recordingHeight} px), nom de l’appareil gardé (${Math.round(nameWidth)} px)`
          )
          await ui.shot('28g2-enregistrement-en-cours')
          after = since()
          await ui.click(ui.$('simulator-record-stop'))
          await ui.waitFor(`!!${ui.$('simulator-recording-notice')}`)
          check(/^recordStop$/m.test(after()), 'enregistrement : arrêté par l’aide du moteur')
          const notice = await ui.ev(`${ui.$('simulator-recording-notice')}.innerText`)
          check(
            notice.includes(L('simulator.record.open')) &&
              notice.includes(L('simulator.record.reveal')) &&
              /\d:\d\d/.test(notice),
            `enregistrement : bandeau de fin avec durée, « Ouvrir » et « Afficher dans le Finder » (${notice.replace(/\s+/g, ' ')})`
          )
          const saved = readdirSync(recordings)
          check(
            saved.length === 1 &&
              /^Bobine .+ \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.mp4$/.test(saved[0] ?? ''),
            `enregistrement : un fichier daté dans le dossier des vidéos (${saved.join(', ')})`
          )
          // L'état du panneau arrive après le bandeau : attendre, sans pause fixe.
          const back = `!!${ui.$('simulator-record')} && !${ui.$('simulator-recording')}`
          const returned = await ui
            .waitFor(back, 5000)
            .then(() => true)
            .catch(() => false)
          check(
            returned,
            `enregistrement : ⏺ revient (${await ui.ev(`document.querySelector('.simulator-bar')?.innerText.replace(/\\s+/g, ' ')`)})`
          )
          check(
            (await ui.ev(barHeight)) === idleHeight,
            'enregistrement : la barre garde sa hauteur après l’arrêt'
          )
          await ui.shot('28g3-video-enregistree')
        },
        freshData,
        'simulateur',
        env({
          // Vidéos de l'essai (fiche 342) : jamais dans ~/Movies de l'utilisateur.
          BOBINE_RECORDINGS_DIR: recordings
        })
      )
    } finally {
      rmSync(freshData, { recursive: true, force: true })
      rmSync(recordings, { recursive: true, force: true })
    }

    /**
     * Panneau sans moteur utilisable (fiche 344, sans repli) : `name` pour la capture, `extra` pour
     * l'environnement, `reason` le texte attendu sous la barre. L'agent travaille quand même par
     * simctl (app lancée) ; touchers, ⏺ et rotation sont grisés avec leur raison.
     */
    const withoutEngine = async (name, extra, reason, label) => {
      const data = mkdtempSync(join(tmpdir(), 'bob-e2e-sans-moteur-'))
      try {
        await withApp(
          scheme,
          async (ui) => {
            await ui.ready()
            await ui.send('Teste l’app iOS')
            await ui.ready()
            check(
              (await ui.lastAgentText()).includes('fr.bobine.demo launched'),
              `${label} : l’agent lance l’app quand même (simctl)`
            )
            await ui.waitFor(`!!${ui.$('simulator-engine-hint')}`)
            const hint = await ui.ev(`${ui.$('simulator-engine-hint')}.innerText.trim()`)
            check(reason(hint), `${label} : la raison sous la barre, traduite (« ${hint} »)`)
            check(
              await ui.ev(
                `${ui.$('simulator-record')}?.getAttribute('aria-disabled') === 'true' && ${ui.$('simulator-record')}.getAttribute('aria-label') === ${JSON.stringify(L('simulator.record.unavailable'))}`
              ),
              `${label} : ⏺ grisé, sa raison pour le lecteur d’écran`
            )
            check(
              !(await ui.ev(`!!${ui.$('simulator-live')}`)),
              `${label} : pas de direct, les captures successives restent`
            )
            await ui.waitFor(`${ui.$('simulator-screen')}?.naturalWidth > 10`, 20000)
            await ui.shot(name)
          },
          data,
          'simulateur',
          env(extra)
        )
      } finally {
        rmSync(data, { recursive: true, force: true })
      }
    }

    // Mac sans Xcode 27 : l'aide n'est jamais lancée, le panneau dit quoi faire.
    const before = helperCalls().length
    await withoutEngine(
      '28h-simulateur-sans-xcode-27',
      { BOBINE_CORESIMULATOR_VERSION: '1051.17' },
      (hint) => hint === L('simulator.engineProblem.needsXcode27'),
      'sans Xcode 27'
    )
    check(!/^start /m.test(helperCalls().slice(before)), 'sans Xcode 27 : aucune aide lancée')

    // Aide qui ne démarre pas : essayée une fois (sa vérification), jamais relancée en silence ;
    // la raison de l'aide est dite telle quelle.
    const brokenLog = join(bin, 'aide-cassee.log')
    writeFileSync(
      join(bin, 'sim-helper-casse'),
      `#!/bin/sh\necho "$@" >> '${brokenLog}'\necho 'dyld: CoreSimulator introuvable' >&2\nexit 1\n`
    )
    chmodSync(join(bin, 'sim-helper-casse'), 0o755)
    const [unusableBefore, unusableAfter] = L('simulator.engineProblem.unusable', {
      detail: '\u0000'
    }).split('\u0000')
    await withoutEngine(
      '28i-simulateur-moteur-inutilisable',
      { BOBINE_SIM_HELPER: join(bin, 'sim-helper-casse') },
      (hint) =>
        hint.startsWith(unusableBefore) &&
        hint.endsWith(unusableAfter) &&
        hint.includes('CoreSimulator introuvable'),
      'aide qui ne démarre pas'
    )
    // Aide vérifiée (`--version` répond) mais qui refuse l'appareil au démarrage (relecture M1) :
    // l'onglet perd les touchers et dit, traduit, ce que l'aide a dit ; elle n'est pas relancée.
    const refusedBefore = helperCalls().length
    await withoutEngine(
      '28i2-simulateur-refus-au-demarrage',
      { FAUX_SIM_HELPER_FATAL: 'needs-xcode-27' },
      (hint) => hint === L('simulator.engineProblem.needsXcode27'),
      'aide qui refuse l’appareil'
    )
    const refusedStarts = helperCalls()
      .slice(refusedBefore)
      .split('\n')
      .filter((line) => line.startsWith('start '))
    check(
      refusedStarts.length === 1,
      `aide qui refuse l’appareil : lancée une fois, pas relancée (${refusedStarts.length})`
    )
    // Aide tombée en plein flux, qui ne repart pas (relecture 344) : l'onglet relance aussitôt le
    // flux, l'aide relancée refuse l'appareil ; la raison est dite traduite, une seule fois, sans
    // texte destiné à l'agent ni raison anglaise du moteur (elle va au journal). Le chemin d'un
    // geste du panneau refusé est couvert par les essais du main et de l'onglet.
    const fatalFile = join(bin, 'aide-refuse')
    const crashData = mkdtempSync(join(tmpdir(), 'bob-e2e-aide-tombee-'))
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          await ui.send('Teste l’app iOS')
          await ui.ready()
          await ui.waitFor(`!!${ui.$('simulator-live')}`, 20000)
          const pid = Number(
            [...helperCalls().matchAll(/^start FAUX-1 pid (\d+)$/gm)].at(-1)?.[1] ?? 0
          )
          check(pid > 0, `aide tombée : l’aide de l’essai est connue (pid ${pid})`)
          writeFileSync(fatalFile, 'simulator-unreachable')
          process.kill(pid, 'SIGKILL')
          await ui.waitFor(`!!${ui.$('simulator-engine-hint')}`, 20000)
          const hint = await ui.ev(`${ui.$('simulator-engine-hint')}.innerText.trim()`)
          check(
            hint.startsWith(unusableBefore) && hint.includes('simulator-unreachable'),
            `aide tombée puis refusée : la raison traduite sous la barre (« ${hint} »)`
          )
          const panel = await ui.ev(`${ui.$('simulator-tab')}.innerText`)
          check(
            !/ios_|tell the user|Meanwhile|exited|signal/i.test(panel) &&
              panel.split(hint).length === 2 &&
              !(await ui.ev(`!!${ui.$('simulator-error')}`)),
            'aide tombée puis refusée : la raison dite une fois, aucun texte anglais ni pour l’agent'
          )
          check(
            !(await ui.ev(`!!${ui.$('simulator-live')}`)) &&
              !(await ui.ev(`!!${ui.$('simulator-rotate-left')}`)),
            'aide tombée puis refusée : plus de direct ni de touchers'
          )
          // Flux arrêté : la barre a de nouveau la place, le niveau de zoom revient (fiche 346, m1).
          await ui.waitFor(
            `!!document.querySelector('[data-testid=simulator-zoom-level]')?.getBoundingClientRect().width`
          )
          check(true, 'flux arrêté : le niveau de zoom revient dans la barre')
          await ui.waitFor(`${ui.$('simulator-screen')}?.naturalWidth > 10`, 20000)
          await ui.shot('28i3-simulateur-aide-tombee')
        },
        crashData,
        'simulateur',
        env({ FAUX_SIM_HELPER_FATAL_FILE: fatalFile })
      )
    } finally {
      rmSync(crashData, { recursive: true, force: true })
      rmSync(fatalFile, { force: true })
    }
    const tries = readFileSync(brokenLog, 'utf8').trim().split('\n')
    check(
      tries.length === 1 && tries[0] === '--version',
      `aide qui ne démarre pas : vérifiée une seule fois, pas de relance (${tries.join(' | ')})`
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(bin, { recursive: true, force: true })
  }
}
