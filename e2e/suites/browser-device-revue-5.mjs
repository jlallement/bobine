// Revue adverse fiche 295, cinquième passage : lequel des trois évènements de `reshape`
// (`did-navigate`, `dom-ready`, `did-finish-load`) répare la page dessinée, et quand ? Une page
// dont une image arrive 6 s après le document : entre `dom-ready` et `did-finish-load`, la page
// est-elle déjà entière ? À faire tourner sur trois branches jetables qui n'en gardent qu'un.
//
// Mise en place rendue déterministe (2026-11-28, après le rouge du Mac de GitHub, run 46184227147,
// précondition ratée) : `browser:navigate` attend la fin du chargement (`loadWithin` attend
// `loadURL`, résolu à `did-finish-load`), donc l'essai qui l'attendait ne mesurait qu'après les trois
// évènements. La navigation n'est plus attendue, et l'image bloquante n'est rendue par le serveur
// d'essai que sur ordre de l'essai (`release`), après la première mesure.
import { createServer } from 'node:http'
import { check, mainProcess, sleep, withApp, MAIN_PORT } from '../lib.mjs'
import { DEVICE_PAGE } from '../pages.mjs'

const VIEW = `require('electron').BrowserWindow.getAllWindows().flatMap((w) => w.contentView.children).find((v) => v.getVisible())`
const FILL = `(async () => {
  const view = ${VIEW}
  const useful = await view.webContents.executeJavaScript("(() => { let b = document.getElementById('revue5'); if (!b) { b = document.createElement('div'); b.id = 'revue5'; b.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:14px;background:#f00;z-index:2147483647'; document.body.appendChild(b) } return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.documentElement.clientWidth / innerWidth)))) })()")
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
const SLOW = `<!doctype html><meta name="viewport" content="width=device-width"><title>Lente</title><h1>Lente</h1><img src="/image-lente" width="10" height="10">`

export async function revue5Suite(scheme) {
  console.log(
    `\n— Revue 295 (5) : quel évènement repose la vue sur un nouveau document ? (${scheme})`
  )
  // Image du document lent, tenue jusqu'à l'ordre de l'essai : `did-finish-load` ne peut pas venir avant.
  const held = []
  const release = () => {
    for (const res of held.splice(0)) {
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' })
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')
    }
  }
  const server = createServer((req, res) => {
    if (req.url.startsWith('/image-lente')) {
      held.push(res)
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(req.url.startsWith('/lente') ? SLOW : DEVICE_PAGE)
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
          await ui.ev(`window.api.browser.navigate(${id}, ${JSON.stringify(url)})`)
          const pw = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
          const grip = await ui.ev(
            `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
          )
          await ui.drag(grip, { x: grip.x - (476 - pw), y: grip.y })
          await sleep(800)
          await set({ kind: 'custom', width: 390, height: 844, mobile: true, colorScheme: null })
          await sleep(1500)
          // Autre site, document lent : mesuré avant la fin du chargement (`did-finish-load` pas encore là).
          await main.evaluate(
            `(() => { globalThis.__revue5 = []; const w = ${VIEW}.webContents; for (const e of ['did-navigate', 'dom-ready', 'did-finish-load']) w.once(e, () => globalThis.__revue5.push(e)); return true })()`
          )
          // Pas attendue : `browser:navigate` ne rend la main qu'au chargement fini.
          await ui.ev(
            `(window.api.browser.navigate(${id}, ${JSON.stringify(`http://localhost:${port}/lente`)}).catch(() => {}), true)`
          )
          let seen = []
          for (let i = 0; i < 40 && !seen.includes('dom-ready'); i++) {
            await sleep(100)
            seen = await main.evaluate('globalThis.__revue5')
          }
          await sleep(500)
          const early = await main.evaluate(FILL)
          seen = await main.evaluate('globalThis.__revue5')
          const s = await state()
          check(
            s.emulation?.scale < 0.95 && !seen.includes('did-finish-load'),
            `précondition : page réduite (${s.emulation?.scale}) et chargement pas fini (${seen.join(', ')})`
          )
          check(
            early > 0.97,
            `autre site, document chargé à moitié : la page dessinée remplit sa vue (${early} ; évènements vus ${seen.join(', ')})`
          )
          release()
          for (let i = 0; i < 100 && !seen.includes('did-finish-load'); i++) {
            await sleep(100)
            seen = await main.evaluate('globalThis.__revue5')
          }
          check(
            seen.includes('did-finish-load'),
            `image rendue : chargement fini (${seen.join(', ')})`
          )
          const late = await main.evaluate(FILL)
          check(
            late > 0.97,
            `autre site, chargement fini : la page dessinée remplit sa vue (${late})`
          )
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
    release()
    server.close()
  }
}
