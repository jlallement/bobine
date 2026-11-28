// Revue adverse fiche 295, troisième passage, gardée comme essai permanent (assertions intactes) :
// redémarrage, IPC hostile, collages.
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check, mainProcess, sleep, withApp, MAIN_PORT } from '../lib.mjs'
import { DEVICE_PAGE } from '../pages.mjs'

export async function revueUiSuite(scheme) {
  console.log(`\n— Revue 295 (3) : redémarrage, IPC hostile, collages (${scheme})`)
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(DEVICE_PAGE)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}/`
  const data = mkdtempSync(join(tmpdir(), 'bob-e2e-revue-'))
  let convId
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
          convId = await ui.ev(`window.api.conversations.get().then((s) => s.activeId)`)
          const id = JSON.stringify(convId)
          const state = () => ui.ev(`window.api.browser.getState(${id})`)
          const call = (args) =>
            ui.ev(
              `window.api.browser.getState(${id}).then((s) => window.api.browser.setDevice(${id}, s.activeTab, ${args})).then(() => 'ok', (e) => 'refus : ' + String(e.message).slice(0, 80))`
            )
          const raw = (args) =>
            ui.ev(
              `window.api.browser.setDevice(${args}).then(() => 'ok', (e) => 'refus : ' + String(e.message).slice(0, 80))`
            )
          // IPC hostile depuis le renderer.
          const hostile = {
            'width 2^53': `{ kind: 'custom', width: 9007199254740993, height: 800, mobile: true, colorScheme: null }`,
            'width -0': `{ kind: 'custom', width: -0, height: 800, mobile: true, colorScheme: null }`,
            'width NaN': `{ kind: 'custom', width: NaN, height: 800, mobile: true, colorScheme: null }`,
            'width "400"': `{ kind: 'custom', width: '400', height: 800, mobile: true, colorScheme: null }`,
            'id __proto__': `{ kind: 'preset', id: '__proto__', landscape: false, colorScheme: null }`,
            'scale en plus': `{ kind: 'preset', id: 'iphone-14', landscape: false, colorScheme: null, scale: 0.1 }`,
            'userAgent en plus': `{ kind: 'responsive', colorScheme: null, userAgent: 'x' }`,
            'thème hostile': `{ kind: 'responsive', colorScheme: 'no-preference' }`,
            Map: `new Map([['kind','responsive']])`,
            tableau: `['responsive']`,

            chaîne: `'responsive'`,
            Date: `new Date()`
          }
          for (const [name, args] of Object.entries(hostile)) {
            const r = await call(args)
            check(r.startsWith('refus'), `IPC hostile « ${name} » : refusé (${r})`)
          }
          const r1 = await raw(`${id}, 'onglet-zzz', null`)
          check(r1.startsWith('refus'), `IPC : onglet inconnu refusé (${r1})`)
          const r2 = await raw(
            `'conversation-inconnue', 'onglet-1', { kind: 'responsive', colorScheme: null }`
          )
          check(r2.startsWith('refus'), `IPC : conversation inconnue refusée (${r2})`)
          const r3 = await raw(`${id}`)
          check(r3.startsWith('refus'), `IPC : arguments manquants refusés (${r3})`)
          // Rafale : 300 appels sans attendre ; l'app répond, l'état finit sur le dernier.
          const t0 = Date.now()
          await ui.ev(
            `window.api.browser.getState(${id}).then((s) => Promise.all(Array.from({ length: 300 }, (_, i) => window.api.browser.setDevice(${id}, s.activeTab, { kind: 'custom', width: 200 + i, height: 600, mobile: i % 2 === 0, colorScheme: i % 3 ? 'dark' : null }))))`
          )
          let last
          for (let i = 0; i < 40; i++) {
            last = await state()
            if (last.emulation?.width === 499) break
            await sleep(150)
          }
          check(
            last.emulation?.width === 499 && last.device?.width === 499,
            `rafale de 300 réglages : fini sur le dernier en ${Date.now() - t0} ms (${JSON.stringify(last.emulation)})`
          )
          // Collages dans le champ largeur.
          await ui.ev(
            `window.api.browser.getState(${id}).then((s) => window.api.browser.setDevice(${id}, s.activeTab, { kind: 'preset', id: 'iphone-14', landscape: false, colorScheme: null }))`
          )
          await sleep(800)
          const paste = async (text) => {
            await ui.ev(
              `(() => { const f = ${ui.$('device-width')}; f.focus(); const d = new DataTransfer(); d.setData('text/plain', ${JSON.stringify(text)}); f.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); return true })()`
            )
            await sleep(600)
            const s = await state()
            const inv = await ui.ev(`!!${ui.$('device-invalid')}`)
            await ui.ev(
              `(() => { const f = ${ui.$('device-width')}; f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); f.blur(); return true })()`
            )
            await sleep(300)
            return { w: s.device?.width ?? s.device?.id, h: s.device?.height, inv }
          }
          for (const text of [
            '390x844',
            '390 × 844',
            '390,844',
            ' 412 915 ',
            '390*844',
            '-390x844',
            '199x844',
            '4001x844',
            '390X844'
          ]) {
            console.log(`    collage « ${text} » →`, JSON.stringify(await paste(text)))
          }
          // Réglage gardé pour l'essai de redémarrage.
          await ui.ev(
            `window.api.browser.getState(${id}).then((s) => window.api.browser.setDevice(${id}, s.activeTab, { kind: 'preset', id: 'ipad-mini', landscape: true, colorScheme: 'dark' }))`
          )
          await sleep(1000)
          check((await state()).device?.id === 'ipad-mini', 'iPad mini réglé avant le redémarrage')
        } finally {
          main.close()
        }
      },
      data,
      'demo',
      { MOCK_BROWSER_URL: url },
      [`--inspect=${MAIN_PORT}`]
    )
    // Redémarrage avec le même profil : rien ne doit revenir.
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        const main = await mainProcess()
        try {
          await sleep(1500)
          const ids = await ui.ev(
            `window.api.conversations.get().then((s) => s.conversations.map((c) => c.id))`
          )
          const id = JSON.stringify(convId)
          console.log('    après redémarrage : conversations', JSON.stringify(ids).slice(0, 200))
          await ui
            .ev(`window.api.conversations.select ? window.api.conversations.select(${id}) : null`)
            .catch(() => null)
          const s = await ui
            .ev(`window.api.browser.getState(${id})`)
            .catch((e) => ({ error: String(e) }))
          console.log(
            '    état du navigateur après redémarrage :',
            JSON.stringify(
              s && { device: s.device, emulation: s.emulation, colorScheme: s.colorScheme }
            )
          )
          check(
            !s?.device && !s?.emulation && !s?.colorScheme,
            `après redémarrage : aucun réglage, aucune taille, aucun thème (${JSON.stringify(s && { d: s.device, e: s.emulation })})`
          )
        } finally {
          main.close()
        }
      },
      data,
      'demo',
      { MOCK_BROWSER_URL: url },
      [`--inspect=${MAIN_PORT}`]
    )
  } finally {
    server.close()
    rmSync(data, { recursive: true, force: true })
  }
}
