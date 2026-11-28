// Revue adverse fiche 295, troisième passage, gardée comme essai permanent (assertions intactes) :
// la page remplit-elle sa vue réduite ? Ajouts du quatrième passage : préconditions de B et D dites à
// part, remplissage rapporté à la largeur utile (sans barre de défilement classique).
import { createServer } from 'node:http'
import { check, mainProcess, sleep, withApp, MAIN_PORT } from '../lib.mjs'
import { DEVICE_PAGE } from '../pages.mjs'

const within2 = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r('PENDU'), ms))])
const VIEW = `require('electron').BrowserWindow.getAllWindows().flatMap((w) => w.contentView.children).find((v) => v.getVisible())`
const PROBE = `JSON.stringify({ iw: innerWidth, ih: innerHeight, vv: visualViewport && { s: +visualViewport.scale.toFixed(4), w: Math.round(visualViewport.width), h: Math.round(visualViewport.height) }, header: Math.round(document.querySelector('header').getBoundingClientRect().width), cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, sy: scrollY })`

export async function revueScaleSuite(scheme) {
  console.log(`\n— Revue 295 (3) : la page remplit-elle sa vue réduite ? (${scheme})`)
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    if (req.url.startsWith('/alerte'))
      res.end(
        '<!doctype html><meta name="viewport" content="width=device-width"><title>Alerte</title><h1>Alerte</h1><script>alert("tôt")</script>'
      )
    else res.end(DEVICE_PAGE)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}/`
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
          const id = await ui.ev(`window.api.conversations.get().then((s) => s.activeId)`)
          const state = () => ui.ev(`window.api.browser.getState(${JSON.stringify(id)})`)
          const set = (d) =>
            ui.ev(
              `window.api.browser.getState(${JSON.stringify(id)}).then((s) => window.api.browser.setDevice(${JSON.stringify(id)}, s.activeTab, ${JSON.stringify(d)})).then(() => 'ok', (e) => String(e))`
            )
          const probe = async (label) => {
            const page = JSON.parse(
              await main.evaluate(`${VIEW}.webContents.executeJavaScript(${JSON.stringify(PROBE)})`)
            )
            const lm = await main.evaluate(
              `${VIEW}.webContents.debugger.sendCommand('Page.getLayoutMetrics').then((m) => ({ zoom: m.cssVisualViewport.zoom, scale: m.cssVisualViewport.scale, cw: m.cssVisualViewport.clientWidth, lw: m.cssLayoutViewport.clientWidth }))`
            )
            const view = await main.evaluate(`${VIEW}.getBounds()`)
            const s = await state()
            const area = await ui.ev(
              `(() => { const r = ${ui.$('browser-page')}.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) } })()`
            )
            const px = await main.evaluate(
              `(async () => { const v = ${VIEW}; const useful = await v.webContents.executeJavaScript("(() => { let b = document.getElementById('revue-bar'); if (!b) { b = document.createElement('div'); b.id = 'revue-bar'; b.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:14px;background:#f00;z-index:2147483647'; document.body.appendChild(b) } return document.documentElement.clientWidth / innerWidth })()"); await new Promise((r) => setTimeout(r, 250)); const img = await v.webContents.capturePage(); const sz = img.getSize(); const bmp = img.toBitmap(); let red = 0; const y = 2; for (let x = 0; x < sz.width; x++) { const i = (y * sz.width + x) * 4; if (bmp[i + 2] > 200 && bmp[i + 1] < 70 && bmp[i] < 70) red++ } return { w: sz.width, red, useful } })()`
            )
            const fill = +(px.red / px.w / px.useful).toFixed(3)
            console.log(
              `    ${label}: page ${JSON.stringify(page)} · CDP ${JSON.stringify(lm)} · vue ${view.width}×${view.height} · zone ${area.w}×${area.h} · état ${JSON.stringify(s.emulation)} · remplissage (pixels rouges / largeur de l'image de la vue) ${fill} ${JSON.stringify(px)}`
            )
            return { page, view, s, fill }
          }
          await ui.ev(`window.api.browser.navigate(${JSON.stringify(id)}, ${JSON.stringify(url)})`)
          const pw = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
          const target = Number(process.env.REVUE_PANEL ?? 476)
          const grip = await ui.ev(
            `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
          )
          await ui.drag(grip, { x: grip.x - (target - pw), y: grip.y })
          await sleep(800)
          console.log(
            '    panneau :',
            await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
          )
          await sleep(1500)
          await probe('adaptatif')
          const clickProbe = async (label) => {
            // Clic natif (comme l'utilisateur) au centre visuel attendu de #cible, une échelle puis deux.
            const r = JSON.parse(
              await main.evaluate(
                `${VIEW}.webContents.executeJavaScript("scrollTo(0,0); window.clics = 0; JSON.stringify(document.getElementById('cible').getBoundingClientRect())")`
              )
            )
            const st = await state()
            const k = st.emulation?.scale ?? 1
            const out = {}
            for (const [name, f] of [
              ['x1', k],
              ['x2', k * k]
            ]) {
              const x = Math.round((r.x + r.width / 2) * f),
                y = Math.round((r.y + r.height / 2) * f)
              await main.evaluate(
                `(() => { const w = ${VIEW}.webContents; w.sendInputEvent({ type: 'mouseDown', x: ${x}, y: ${y}, button: 'left', clickCount: 1 }); w.sendInputEvent({ type: 'mouseUp', x: ${x}, y: ${y}, button: 'left', clickCount: 1 }); return true })()`
              )
              await sleep(300)
              out[name] = await main.evaluate(
                `${VIEW}.webContents.executeJavaScript("window.clics || 0")`
              )
              await main.evaluate(`${VIEW}.webContents.executeJavaScript("window.clics = 0")`)
            }
            console.log(
              `    clics natifs ${label} : à CSS×échelle → ${out.x1}, à CSS×échelle² → ${out.x2}`
            )
            return out
          }
          const custom = (w, h) => ({
            kind: 'custom',
            width: w,
            height: h,
            mobile: true,
            colorScheme: null
          })
          // A. Adaptatif → 375×812 (bornes de la vue changées).
          await set(null)
          await sleep(1200)
          await set(custom(375, 812))
          await sleep(2000)
          const a1 = await probe('A adaptatif → 375×812')
          check(a1.fill > 0.97, `A : vue changée, la page remplit (${a1.fill})`)
          // B. 390×844 → 375×812 : mêmes bornes de vue (319×691).
          await set(custom(390, 844))
          await sleep(2000)
          const b0 = await probe('B 390×844')
          await set(custom(375, 812))
          await sleep(2000)
          const b1 = await probe('B 390×844 → 375×812')
          // Précondition à part (quatrième passage) : sinon l'étape ne dit rien du défaut.
          const pre = (a, b) =>
            JSON.stringify(a.view) === JSON.stringify(b.view) && b.s.emulation?.scale < 0.95
          check(
            pre(b0, b1),
            `B, précondition : mêmes bornes de vue et réduction < 0,95 (${JSON.stringify(b0.view)} → ${JSON.stringify(b1.view)}, ${b1.s.emulation?.scale})`
          )
          await clickProbe('B (cassé ?)')
          await ui.shot('revue-scale-B-casse')
          check(b1.fill > 0.97, `B : mêmes bornes de vue, la page remplit (${b1.fill})`)
          // C. Panneau bougé d'un pixel : réparé ?
          const grip2 = await ui.ev(
            `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
          )
          await ui.drag(grip2, { x: grip2.x - 3, y: grip2.y })
          await sleep(1500)
          const c1 = await probe('C après panneau bougé de 3 px')
          await clickProbe('C')
          check(c1.fill > 0.97, `C : après un changement de bornes, la page remplit (${c1.fill})`)
          // D. Reste stable 5 s ?
          await set(custom(390, 844))
          await sleep(1500)
          const d0 = await probe('D 390×844')
          await set(custom(375, 812))
          await sleep(5000)
          const d1 = await probe('D 5 s après')
          check(
            pre(d0, d1),
            `D, précondition : mêmes bornes de vue et réduction < 0,95 (${JSON.stringify(d0.view)} → ${JSON.stringify(d1.view)}, ${d1.s.emulation?.scale})`
          )
          check(d1.fill > 0.97, `D : 5 s après, la page remplit (${d1.fill})`)
          // E. Expériences de cause : invalider, puis secouer les bornes d'un pixel.
          await main.evaluate(`(${VIEW}.webContents.invalidate(), true)`)
          await sleep(800)
          const e1 = await probe('E1 après webContents.invalidate()')
          await main.evaluate(
            `(() => { const v = ${VIEW}; const b = v.getBounds(); v.setBounds({ ...b, width: b.width + 1 }); v.setBounds(b); return true })()`
          )
          await sleep(800)
          const e2 = await probe('E2 après setBounds(+1) puis setBounds(b) dans la même tâche')
          await set(custom(390, 844))
          await sleep(1500)
          await set(custom(375, 812))
          await sleep(1500)
          await main.evaluate(
            `(() => { const v = ${VIEW}; const b = v.getBounds(); v.setBounds({ ...b, width: b.width + 1 }); return true })()`
          )
          await sleep(300)
          await main.evaluate(
            `(() => { const v = ${VIEW}; const b = v.getBounds(); v.setBounds({ ...b, width: b.width - 1 }); return true })()`
          )
          await sleep(800)
          const e3 = await probe('E3 après setBounds(+1), attente, setBounds(b)')
          console.log('    E :', e1.fill, e2.fill, e3.fill)
          // G. Boîte ouverte par le script en ligne du nouveau document, juste après la navigation.
          for (let i = 0; i < 5; i++) {
            await ui.ev(
              `window.api.browser.navigate(${JSON.stringify(id)}, ${JSON.stringify(url + 'alerte?' + i)})`
            )
            await sleep(1500)
            const t0 = Date.now()
            const r = await within2(set(custom(i % 2 ? 390 : 412, 844)), 6000)
            const waited = Date.now() - t0
            const shot = await within2(
              main.evaluate(
                `${VIEW}.webContents.debugger.sendCommand('Page.handleJavaScriptDialog', { accept: true }).then(() => 'boîte fermée', (e) => 'pas de boîte : ' + e.message)`
              ),
              3000
            )
            console.log(`    G${i} : setDevice → ${r} en ${waited} ms ; ${shot}`)
            check(
              waited < 3000,
              `G${i} : boîte du nouveau document, le réglage ne reste pas pendu (${r}, ${waited} ms)`
            )
            await sleep(800)
          }
          // F. Sans réglage (chemin 1.2) : deux tailles de même rapport, mêmes bornes.
          await set(null)
          await sleep(1500)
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
