// Revue adverse fiche 295, quatrième passage, gardée comme essai permanent. Seule adaptation : le
// remplissage est rapporté à la largeur utile de la page (sans barre de défilement classique, point
// 9 du tech lead ; l'étape 1, non mobile, en montrait une sur le Mac de GitHub). Question : la page dessinée remplit-elle sa vue réduite dans
// les cas que la secousse d'un pixel (`view-pose.ts`) ne voit peut-être pas ? Chaque étape vérifie
// d'abord sa précondition (mêmes bornes de vue, page réduite sous 0,95) : une précondition non
// remplie est dite comme telle, jamais confondue avec le défaut.
import { createServer } from 'node:http'
import { check, mainProcess, sleep, withApp, MAIN_PORT } from '../lib.mjs'
import { DEVICE_PAGE } from '../pages.mjs'

const VIEWS = `require('electron').BrowserWindow.getAllWindows().flatMap((w) => w.contentView.children)`
const VIEW = `${VIEWS}.find((v) => v.getVisible())`

/** Part de la largeur de l'image de la vue couverte par une barre rouge `width: 100%` (en haut). */
const FILL = `(async () => {
  const view = ${VIEW}
  const useful = await view.webContents.executeJavaScript("(() => { let b = document.getElementById('revue4'); if (!b) { b = document.createElement('div'); b.id = 'revue4'; b.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:14px;background:#f00;z-index:2147483647'; document.body.appendChild(b) } return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.documentElement.clientWidth / innerWidth)))) })()")
  const image = await view.webContents.capturePage()
  const size = image.getSize()
  const bitmap = image.toBitmap()
  let red = 0
  for (let x = 0; x < size.width; x++) {
    const i = (2 * size.width + x) * 4
    if (bitmap[i + 2] > 200 && bitmap[i + 1] < 70 && bitmap[i] < 70) red++
  }
  return Math.round((red / size.width / useful) * 1000) / 1000
})()`

export async function revue4Suite(scheme) {
  console.log(`\n— Revue 295 (4) : la page remplit sa vue, cas sans secousse ? (${scheme})`)
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(DEVICE_PAGE)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const url = `http://127.0.0.1:${port}/`
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('/scenario navigateur-vue')
        await ui.ready()
        await ui.waitFor(`${ui.$('browser-address')}?.value.endsWith('/vue')`)
        const main = await mainProcess()
        try {
          const id = JSON.stringify(
            await ui.ev(`window.api.conversations.get().then((s) => s.activeId)`)
          )
          const state = () => ui.ev(`window.api.browser.getState(${id})`)
          const set = (d) =>
            ui.ev(
              `window.api.browser.getState(${id}).then((s) => window.api.browser.setDevice(${id}, s.activeTab, ${JSON.stringify(d)})).then(() => 'ok', (e) => String(e))`
            )
          const bounds = () => main.evaluate(`${VIEW}?.getBounds() ?? null`)
          const fill = () => main.evaluate(FILL)
          const until = async (test, ms = 8000) => {
            const start = Date.now()
            while (Date.now() - start < ms) {
              if (await test().catch(() => false)) return true
              await sleep(150)
            }
            return false
          }
          const settled = (w, h) =>
            until(async () => {
              const s = await state()
              return s.emulation?.width === w && s.emulation?.height === h
            })
          const custom = (w, h, mobile = true) => ({
            kind: 'custom',
            width: w,
            height: h,
            mobile,
            colorScheme: null
          })
          /** Étape : précondition, puis la page dessinée remplit sa vue (tout de suite et 3 s après). */
          const step = async (label, pre, act) => {
            const before = await bounds()
            await act()
            await sleep(1500)
            const after = await bounds()
            const s = await state()
            const why = pre({ before, after, s })
            if (why) {
              check(
                false,
                `${label} : PRÉCONDITION NON REMPLIE (${why}) — l'étape ne dit rien du défaut`
              )
              return
            }
            const f1 = await fill()
            await sleep(3000)
            const f2 = await fill()
            check(
              f1 > 0.97 && f2 > 0.97,
              `${label} : la page dessinée remplit sa vue (${f1}, puis ${f2} ; vue ${JSON.stringify(after)}, échelle ${s.emulation?.scale})`
            )
          }
          const sameBounds = ({ before, after, s }) =>
            JSON.stringify(before) !== JSON.stringify(after)
              ? `bornes changées ${JSON.stringify(before)} → ${JSON.stringify(after)}`
              : !(s.emulation?.scale < 0.95)
                ? `page peu réduite (${s.emulation?.scale})`
                : undefined
          const reduced = ({ s }) =>
            !(s.emulation?.scale < 0.95) ? `page peu réduite (${s.emulation?.scale})` : undefined

          await ui.ev(`window.api.browser.navigate(${id}, ${JSON.stringify(url)})`)
          // Panneau large et zone basse : réduction limitée par la hauteur.
          const pw = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
          const grip = await ui.ev(
            `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
          )
          await ui.drag(grip, { x: grip.x - (476 - pw), y: grip.y })
          await sleep(800)

          // 1. Type d'écran seul (mobile → non mobile), même taille, même réduction, mêmes bornes :
          //    la clé de `view-pose.ts` ne change pas (pas de secousse).
          await set(custom(375, 812, true))
          await settled(375, 812)
          await sleep(1000)
          await step('1 type d’écran seul (mobile → non mobile)', sameBounds, async () => {
            await set(custom(375, 812, false))
            await until(async () => (await state()).emulation?.mobile === false)
          })

          // 2. Navigation vers un autre site (autre processus de rendu, sonde S11), réglage gardé.
          await set(custom(390, 844))
          await settled(390, 844)
          await step('2 autre site (127.0.0.1 → localhost, autre processus)', reduced, async () => {
            await ui.ev(
              `window.api.browser.navigate(${id}, ${JSON.stringify(`http://localhost:${port}/`)})`
            )
            await until(async () => (await state()).url?.includes('localhost'))
          })

          // 3. Page plantée puis rechargée, réglage gardé (sonde S12).
          await step('3 page plantée puis rechargée', reduced, async () => {
            await main.evaluate(`(${VIEW}.webContents.forcefullyCrashRenderer(), true)`)
            await sleep(1000)
            await main.evaluate(`(${VIEW}.webContents.reload(), true)`)
            await sleep(1500)
          })

          // 4. Onglet de fond : la taille change pendant qu'il est caché, puis on y revient.
          await step('4 onglet de fond, taille changée en arrière-plan', reduced, async () => {
            const first = (await state()).activeTab
            const before = (await state()).tabs.length
            await main.evaluate(
              `${VIEW}.webContents.executeJavaScript(${JSON.stringify(`window.open(${JSON.stringify(url + 'deux')}); true`)}, true)`
            )
            await until(async () => (await state()).tabs.length === before + 1)
            await set(custom(375, 812))
            await sleep(1500)
            await ui.ev(`window.api.browser.selectTab(${id}, ${JSON.stringify(first)})`)
          })

          // 5. Chemin de la 1.2 (agent seul, sans réglage) : page réduite par la largeur, puis le
          //    panneau change de largeur pendant l'essai (bornes posées avant la nouvelle réduction).
          await set(null)
          await sleep(1000)
          const pw2 = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
          const grip2 = await ui.ev(
            `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
          )
          await ui.drag(grip2, { x: grip2.x + (pw2 - 340), y: grip2.y })
          await sleep(800)
          await ui.send('/scenario navigateur-mobile')
          await ui.waitFor(`!!document.querySelector('[data-testid=permission]')`)
          await step('5 agent seul, panneau élargi pendant l’essai', reduced, async () => {
            const g = await ui.ev(
              `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
            )
            await ui.drag(g, { x: g.x - 30, y: g.y })
          })
          await ui.click(
            `document.querySelector('[data-testid=permission] button[data-kind=allow_once]')`
          )
          await ui.ready()
        } finally {
          main.close()
        }
      },
      undefined,
      'demo',
      { MOCK_BROWSER_URL: url },
      [`--inspect=${MAIN_PORT}`]
    )
  } finally {
    server.close()
  }
}
