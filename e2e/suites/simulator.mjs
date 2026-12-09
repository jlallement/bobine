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
import { streamGeometry } from '../../src/main/simulator/bgra-frames.ts'

/**
 * Simulateur iOS (fiches 008, 009, 044) sans simulateur : de faux `xcrun` et `axe` (BOBINE_XCRUN,
 * BOBINE_AXE) imitent un iPhone 17 démarré et notent chaque appel. L'image de test a les proportions
 * de l'écran (402×874) ; le faux flux BGRA a la taille que l'app en déduit.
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
  pbcopy) cat > /dev/null ;;
esac
exit 0
`
  )
  // Image BGRA opaque (alpha FF) de la taille attendue pour une capture de 402×874 pixels.
  const geometry = streamGeometry({ width: 402, height: 874 })
  // Deux couleurs, cinq images chacune : le flux change, comme un écran qui défile (fiche 075).
  for (const [name, color] of [
    ['frame.bgra', [40, 90, 200, 255]],
    ['frame2.bgra', [200, 120, 40, 255]],
    // Fonds unis des captures du pointeur (fiche 341), en BGRA : noir, puis gris clair d'iOS.
    ['noir.bgra', [0, 0, 0, 255]],
    ['clair.bgra', [247, 242, 242, 255]]
  ]) {
    const frame = Buffer.alloc(geometry.frameSize)
    for (let p = 0; p < geometry.frameSize; p += 4) frame.set(color, p)
    writeFileSync(join(bin, name), frame)
  }
  // Faux AXe : `--version` répond comme AXe 2 (« v2.0.4 », fiche 273).
  writeFileSync(
    join(bin, 'axe'),
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo v2.0.4; exit 0; fi
echo "axe $*" >> '${log}'
if [ "$1" = "describe-ui" ]; then echo '${screen}'; fi
# Doigt en direct (fiche 336) : écran actif, puis jeton de contact (AXe 2.0.4, entrée selected).
if [ "$1" = "--output" ] && [ "$3" = "displays" ]; then
  echo '{"data":{"result":{"activeScreen":{"id":1,"uuid":"ECRAN-1","width":402,"height":874}}},"didError":false}'
fi
if [ "$1" = "--output" ] && [ "$3" = "touch" ]; then
  echo '{"data":{"result":{"outcome":"completed","token":"JETON-1"}},"didError":false}'
fi
if [ "$1" = "stream-video" ] && [ "$5" = "bgra" ]; then
  i=0
  # Fiche 341 : \`fond\` (écrit par l'essai) impose un fond uni et un flux qui ne s'arrête pas.
  while [ $i -lt 80 ] || [ -s '${join(bin, 'fond')}' ]; do
    choice=$(cat '${join(bin, 'fond')}' 2>/dev/null)
    if [ -n "$choice" ]; then cat '${bin}'/"$choice".bgra
    elif [ $(( (i / 5) % 2 )) -eq 0 ]; then cat '${join(bin, 'frame.bgra')}'; else cat '${join(bin, 'frame2.bgra')}'; fi
    i=$((i + 1))
    sleep 0.05
  done
  echo "Simulateur perdu" >&2
  exit 1
fi
if [ "$1" = "stream-video" ]; then
  size=$(wc -c < '${jpeg}' | tr -d ' ')
  printf 'HTTP/1.1 200 OK\r\nContent-Type: multipart/x-mixed-replace; boundary=--mjpegstream\r\n\r\n'
  i=0
  while [ $i -lt 60 ]; do
    printf -- '--mjpegstream\r\nContent-Type: image/jpeg\r\nContent-Length: %s\r\n\r\n' "$size"
    cat '${jpeg}'
    printf '\r\n'
    i=$((i + 1))
    sleep 0.05
  done
  echo "Simulateur perdu" >&2
  exit 1
fi
exit 0
`
  )
  chmodSync(join(bin, 'xcrun'), 0o755)
  chmodSync(join(bin, 'axe'), 0o755)
  const calls = () => {
    try {
      return readFileSync(log, 'utf8')
    } catch {
      return ''
    }
  }
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        // La version laisse sa place aux FPS après la première seconde de direct : la relever
        // à son apparition plutôt qu'après la réponse complète de l'agent.
        await ui.ev(`(() => {
          window.__axeVersionSeen = null
          const expected = ${JSON.stringify(L('simulator.axe', { version: '2.0.4' }))}
          const observer = new MutationObserver(() => {
            const version = [...document.querySelectorAll('.simulator-bar .simulator-name')]
              .find((el) => el.innerText.trim() === expected)
            if (version) { window.__axeVersionSeen = version.innerText.trim(); observer.disconnect() }
          })
          observer.observe(document.body, { subtree: true, childList: true, characterData: true })
          return true
        })()`)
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
          calls().includes(
            `axe stream-video --udid FAUX-1 --format bgra --fps 30 --scale ${geometry.scale}`
          ) && (await ui.ev(`${ui.$('simulator-video')}.width`)) === geometry.width,
          'flux vidéo démarré (AXe, image de l’appareil en BGRA, encodée en JPEG) et dessiné'
        )
        // Débit affiché dans la barre à la place de la version d'AXe pendant le direct.
        await ui.waitFor(`/^\\d+ fps$/.test(${ui.$('simulator-fps')}?.innerText ?? '')`, 5000)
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
          const before = calls().length
          return () => calls().slice(before)
        }
        let after = since()
        await ui.drag(video, video)
        await sleep(500)
        check(
          /axe tap -x \d+ -y \d+ --udid FAUX-1/.test(after()) && !after().includes(' touch '),
          'clic bref : un toucher ordinaire, pas de doigt en direct'
        )
        // Glisser vers la gauche sur un tiers de l'écran : le doigt suit le pointeur (fiche 336).
        after = since()
        await ui.drag(
          { x: video.x + video.w / 4, y: video.y },
          { x: video.x - video.w / 4, y: video.y }
        )
        await sleep(500)
        const live = after()
        // Étapes du doigt dans l'ordre reçu par AXe : appui, déplacements, relâchement (revue 336).
        const phases = live
          .split('\n')
          .filter((line) => / touch /.test(line))
          .map((line) =>
            line.includes('--up') ? 'up' : line.includes('--contact-token') ? 'move' : 'down'
          )
          .join(' ')
        check(
          /^down( move)+ up$/.test(phases),
          `glisser : appui, déplacements, relâchement dans l’ordre (${phases})`
        )
        check(
          /touch -x \d+ -y \d+ --down --input-mode selected --screen-id 1 --screen-uuid ECRAN-1 --udid FAUX-1/.test(
            live
          ) &&
            /--down --input-mode selected .*--contact-token JETON-1/.test(live) &&
            /--up --input-mode selected .*--contact-token JETON-1/.test(live) &&
            !live.includes('axe swipe'),
          'glisser : doigt posé, déplacé, relevé en direct (pas de balayage rejoué au relâchement)'
        )
        // Appui tenu sans bouger : le doigt se pose puis se relève (appui long dans le panneau).
        after = since()
        await ui.hold({ x: video.x, y: video.y + 40 }, 700)
        await sleep(300)
        check(
          /--down --input-mode selected/.test(after()) &&
            /--up --input-mode selected/.test(after()),
          'appui tenu : appui long en direct'
        )
        // Molette vers le bas sur l'écran : un balayage court vers le haut, à l'endroit du pointeur.
        await ui.wheel({ x: video.x, y: video.y }, 0, 240)
        await sleep(600)
        await ui.waitFor(`${ui.$('simulator-screen')}?.naturalWidth > 10`, 20000)
        // Souris hors de l'écran : pas de point de contact dessiné (fiche 341) sur cette capture.
        await ui.hover({ x: 5, y: 5 })
        await ui.waitFor(`!${ui.$('gesture-hover')}`)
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
      {
        BOBINE_WORKSPACE: workspace,
        BOBINE_XCRUN: join(bin, 'xcrun'),
        BOBINE_AXE: join(bin, 'axe')
      }
    )

    // Calque du pointeur (fiche 341) : flux en direct sans interruption (pas d'avis « flux
    // interrompu »), sur fond noir puis clair. Les fondus et l'anneau de l'appui long sont figés
    // avant chaque capture : `requestAnimationFrame` suspendu fige l'anneau là où il en est.
    const fond = join(bin, 'fond')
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
        {
          BOBINE_WORKSPACE: workspace,
          BOBINE_XCRUN: join(bin, 'xcrun'),
          BOBINE_AXE: join(bin, 'axe')
        }
      )
    } finally {
      rmSync(fond, { force: true })
    }

    // Planche contact (fiche 075) : le flux d'AXe filmé pendant un balayage, en une image.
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
      {
        BOBINE_WORKSPACE: workspace,
        BOBINE_XCRUN: join(bin, 'xcrun'),
        BOBINE_AXE: join(bin, 'axe')
      }
    )

    // Moteur natif (fiche 337) par « Automatique », le réglage par défaut (fiche 339) : une fausse
    // aide (même protocole que `bobine-sim-helper`) touche, filme et lit l'écran (fiche 340) : AXe
    // n'est plus appelé du tout. Aucun réglage enregistré : c'est le cas d'une installation neuve.
    const nativeData = mkdtempSync(join(tmpdir(), 'bob-e2e-natif-'))
    const recordings = mkdtempSync(join(tmpdir(), 'bob-e2e-videos-'))
    const helperLog = join(bin, 'aide.log')
    writeFileSync(
      join(bin, 'sim-helper'),
      `#!/bin/sh\nexec '${process.execPath}' '${join(root, 'e2e/fixtures/faux-sim-helper.mjs')}' "$@"\n`
    )
    chmodSync(join(bin, 'sim-helper'), 0o755)
    const helperCalls = () => {
      try {
        return readFileSync(helperLog, 'utf8')
      } catch {
        return ''
      }
    }
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          // Appels d'AXe de ce lancement seulement (le journal sert aux blocs d'avant).
          const axeStart = calls().length
          const axeCalls = () => calls().slice(axeStart)
          await ui.click(ui.$('open-settings'))
          await ui.waitFor(`!!${ui.$('settings-simulator-driver')}`)
          const row = ui.$('settings-simulator-driver')
          const autoNative = L('settings.general.simulatorDriver.options.auto', {
            engine: L('settings.general.simulatorDriver.engine.native')
          })
          check(
            await ui.ev(
              `(() => { const s = ${row}; const o = [...s.options].find((o) => o.value === 'native'); return s.value === 'auto' && s.options[0].innerText === ${JSON.stringify(autoNative)} && !!o && !o.disabled && o.innerText === ${JSON.stringify(L('settings.general.simulatorDriver.options.native'))} })()`
            ),
            'Réglages : « Automatique (natif) » par défaut, « Natif » choisissable'
          )
          check(
            !/bêta|beta/i.test(await ui.ev(`${row}.closest('.settings-row').textContent`)),
            'Réglages : plus de mention « bêta » pour le moteur'
          )
          await ui.ev(`${row}.scrollIntoView({ block: 'center' })`)
          await ui.shot('28f-reglages-moteur-natif')
          await ui.key('Escape')
          await ui.waitFor(`!${ui.$('settings')}`)

          await ui.send('Teste l’app iOS')
          await ui.ready()
          check(
            (await ui.lastAgentText()).includes('fr.bobine.demo launched'),
            'moteur natif : appareil trouvé, app lancée'
          )
          await ui.waitFor(`!!${ui.$('simulator-live')} && ${ui.$('simulator-video')}.width > 10`)
          check(
            /^start FAUX-1/m.test(helperCalls()) && /^videoStart$/m.test(helperCalls()),
            'moteur natif : aide lancée pour l’appareil, flux du panneau par elle'
          )
          check(!axeCalls().includes('axe stream-video'), 'moteur natif : AXe ne filme pas')
          check(
            /^describe$/m.test(helperCalls()),
            'moteur natif : la taille de l’écran est lue par l’aide (lecture native)'
          )
          const video = await ui.ev(
            `(() => { const r = ${ui.$('simulator-video')}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 4, w: r.width } })()`
          )
          const since = () => {
            const before = helperCalls().length
            return () => helperCalls().slice(before)
          }
          let after = since()
          await ui.drag(video, video)
          await sleep(500)
          check(/^tap \d+,\d+$/m.test(after()), 'moteur natif : clic bref → toucher par l’aide')
          after = since()
          await ui.drag(
            { x: video.x + video.w / 4, y: video.y },
            { x: video.x - video.w / 4, y: video.y }
          )
          await sleep(500)
          const phases = after()
            .split('\n')
            .filter((line) => /^touch(Down|Move|Up) /.test(line))
            .map((line) => line.split(' ')[0])
            .join(' ')
          check(
            /^touchDown( touchMove)+ touchUp$/.test(phases),
            `moteur natif : glisser en direct, dans l’ordre (${phases})`
          )
          check(
            !/axe (tap|swipe|touch|--output|describe-ui)/.test(axeCalls()),
            'moteur natif : ni geste ni lecture de l’écran par AXe (fiche 340)'
          )
          await ui.shot('28g-simulateur-natif')
          // Panneau étroit : le moteur reste lisible en entier, à côté du nom de l'appareil.
          const engineName = L('settings.general.simulatorDriver.options.native')
          check(
            await ui.ev(
              `(() => { const el = ${ui.$('simulator-engine')}; return !!el && el.innerText.trim() === ${JSON.stringify(engineName)} && el.offsetParent !== null && el.scrollWidth <= el.clientWidth + 1 })()`
            ),
            'moteur natif, panneau étroit : « Natif » lisible en entier'
          )
          check(
            await ui.ev(
              `(() => { const name = document.querySelector('.simulator-bar .ds-name .simulator-name'); return !!name && name.getBoundingClientRect().width >= 40 })()`
            ),
            'moteur natif, panneau étroit : le nom de l’appareil reste (au moins son début)'
          )
          check(
            !(await ui.ev(`document.querySelector('.simulator-bar').textContent`)).includes(
              L('simulator.axe', { version: '0.1.0' })
            ),
            'moteur natif : la barre ne dit jamais « AXe <version de l’aide> »'
          )

          // Enregistrement vidéo (fiche 342) : ⏺ dans la barre, puis « REC », la durée et ■
          // « Arrêter » ; à la fin, le bandeau et le fichier dans le dossier des vidéos.
          const record = ui.$('simulator-record')
          check(
            await ui.ev(
              `!!${record} && ${record}.getAttribute('aria-disabled') === null && ${record}.getAttribute('aria-label') === ${JSON.stringify(L('simulator.record.start'))}`
            ),
            'enregistrement : ⏺ dans la barre, actif avec le moteur natif'
          )
          const barHeight = `document.querySelector('.simulator-bar').getBoundingClientRect().height`
          const idleHeight = await ui.ev(barHeight)
          after = since()
          await ui.click(record)
          await ui.waitFor(`!!${ui.$('simulator-recording')}`)
          check(/^recordStart$/m.test(after()), 'enregistrement : démarré par l’aide native')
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
          check(/^recordStop$/m.test(after()), 'enregistrement : arrêté par l’aide native')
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
          const back = `!!${ui.$('simulator-record')} && !${ui.$('simulator-recording')} && ${ui.$('simulator-engine')}?.offsetParent != null`
          const returned = await ui
            .waitFor(back, 5000)
            .then(() => true)
            .catch(() => false)
          check(
            returned,
            `enregistrement : ⏺ et le nom du moteur reviennent (${await ui.ev(`document.querySelector('.simulator-bar')?.innerText.replace(/\\s+/g, ' ')`)})`
          )
          check(
            (await ui.ev(barHeight)) === idleHeight,
            'enregistrement : la barre garde sa hauteur après l’arrêt'
          )
          await ui.shot('28g3-video-enregistree')
        },
        nativeData,
        'simulateur',
        {
          BOBINE_WORKSPACE: workspace,
          BOBINE_XCRUN: join(bin, 'xcrun'),
          BOBINE_AXE: join(bin, 'axe'),
          BOBINE_SIM_HELPER: join(bin, 'sim-helper'),
          FAUX_SIM_HELPER_LOG: helperLog,
          FAUX_SIM_HELPER_JPEG: jpeg,
          FAUX_SIM_HELPER_SCREEN: screen,
          // Vidéos de l'essai (fiche 342) : jamais dans ~/Movies de l'utilisateur.
          BOBINE_RECORDINGS_DIR: recordings
        }
      )
    } finally {
      rmSync(nativeData, { recursive: true, force: true })
      rmSync(recordings, { recursive: true, force: true })
    }

    // « Automatique » et une aide native qui ne démarre pas (fiche 339) : AXe prend le relais, une
    // fois, avec une ligne au journal ; les Réglages disent « Automatique (AXe) » et pourquoi.
    const brokenData = mkdtempSync(join(tmpdir(), 'bob-e2e-natif-casse-'))
    const brokenLog = join(bin, 'aide-cassee.log')
    writeFileSync(
      join(bin, 'sim-helper-casse'),
      `#!/bin/sh\necho "$@" >> '${brokenLog}'\necho 'dyld: CoreSimulator introuvable' >&2\nexit 1\n`
    )
    chmodSync(join(bin, 'sim-helper-casse'), 0o755)
    try {
      await withApp(
        scheme,
        async (ui) => {
          await ui.ready()
          const axeStart = calls().length
          await ui.send('Teste l’app iOS')
          await ui.ready()
          check(
            (await ui.lastAgentText()).includes('fr.bobine.demo launched'),
            'natif qui ne démarre pas : l’agent travaille quand même (AXe)'
          )
          await ui.waitFor(`!!${ui.$('simulator-live')} && ${ui.$('simulator-video')}.width > 10`)
          check(
            calls().slice(axeStart).includes('axe stream-video'),
            'natif qui ne démarre pas : le flux du panneau vient d’AXe'
          )
          check(
            !(await ui.ev(`!!${ui.$('simulator-engine')}`)),
            'natif qui ne démarre pas : la barre ne dit plus « Natif »'
          )
          const tries = readFileSync(brokenLog, 'utf8').trim().split('\n')
          check(
            tries.length === 1 && tries[0] === '--version',
            `natif qui ne démarre pas : essayé une seule fois, pas de relance (${tries.join(' | ')})`
          )
          const fallbackLines = readFileSync(join(brokenData, 'logs', 'main.log'), 'utf8')
            .split('\n')
            .filter((line) => line.includes('AXe prend le relais'))
          check(
            fallbackLines.length === 1 && fallbackLines[0].includes('CoreSimulator introuvable'),
            `natif qui ne démarre pas : une ligne au journal, avec la raison (${fallbackLines.length})`
          )
          await ui.click(ui.$('open-settings'))
          await ui.waitFor(`!!${ui.$('settings-simulator-driver')}`)
          const row = ui.$('settings-simulator-driver')
          const autoAxe = L('settings.general.simulatorDriver.options.auto', {
            engine: L('settings.general.simulatorDriver.engine.axe')
          })
          check(
            await ui.ev(
              `${row}.value === 'auto' && ${row}.options[0].innerText === ${JSON.stringify(autoAxe)}`
            ),
            'Réglages : « Automatique (AXe) » après l’échec du natif'
          )
          check(
            await ui.ev(
              `document.body.innerText.includes(${JSON.stringify(L('settings.general.simulatorDriver.autoFellBack'))})`
            ),
            'Réglages : la raison du repli est dite sous la ligne'
          )
          await ui.ev(`${row}.scrollIntoView({ block: 'center' })`)
          await ui.shot('28i-reglages-moteur-auto-repli')
          await ui.key('Escape')
          await ui.waitFor(`!${ui.$('settings')}`)
        },
        brokenData,
        'simulateur',
        {
          BOBINE_WORKSPACE: workspace,
          BOBINE_XCRUN: join(bin, 'xcrun'),
          BOBINE_AXE: join(bin, 'axe'),
          BOBINE_SIM_HELPER: join(bin, 'sim-helper-casse')
        }
      )
    } finally {
      rmSync(brokenData, { recursive: true, force: true })
    }
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(bin, { recursive: true, force: true })
  }
}
