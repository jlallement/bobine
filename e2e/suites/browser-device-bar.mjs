import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, MAIN_PORT, check, mainProcess, sleep, withApp } from '../lib.mjs'
import { DEVICE_PAGE } from '../pages.mjs'

/** Vue native visible (la page de l'onglet actif), évaluée dans le main. */
const VIEW = `require('electron').BrowserWindow.getAllWindows().flatMap((w) => w.contentView.children).find((v) => v.getVisible())`
const WIN = `require('electron').BrowserWindow.getAllWindows().find((w) => w.contentView.children.length > 0)`
const MEASURE = `({ w: innerWidth, h: innerHeight, dark: matchMedia('(prefers-color-scheme: dark)').matches, coarse: matchMedia('(pointer: coarse)').matches, path: location.pathname })`

/**
 * Barre « Appareil » du navigateur intégré (fiche 295, lots 2 et 3), par l'interface, dans le vrai
 * Electron, sur une page locale servie par l'essai (jamais un vrai site), avec l'agent factice :
 * chaque planche de la maquette validée en capture ; menu au clavier qui masque la page puis la
 * rend exactement ; champs (saisie invalide, collage, flèches, Échap) ; rotation ; thème ; panneau
 * étroit et agrandi ; essai de l'agent pendant un réglage et « Reprendre la main » ; plusieurs
 * onglets, autre conversation, panneau refermé et rouvert ; Annoter et avertissement de
 * certificat avec un réglage ; molette jusqu'en bas sur la page réduite ; zone de la page
 * identique quel que soit l'état ; aucune pose en une minute de repos (thème clair) ; contrastes ;
 * barres de défilement classiques et textes hors du Mac (`BOBINE_PLATFORM=linux`, thème clair).
 */
export async function browserDeviceBarSuite(scheme) {
  console.log(`\n— Navigateur : barre « Appareil » (${scheme})`)
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(DEVICE_PAGE)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}/`
  const tls = selfSignedServer()
  await new Promise((r) => tls.server.listen(0, '127.0.0.1', r))
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ready(ui)
        const main = await mainProcess()
        try {
          const env = tools(ui, main)
          await planches(ui, main, env)
          await agentAndTabs(ui, main, env, url)
          await annotateAndCertificate(
            ui,
            main,
            env,
            `https://localhost:${tls.server.address().port}/`
          )
          await contrasts(ui, scheme)
          if (scheme === 'light') await idlePoses(ui, main, env)
        } finally {
          main.close()
        }
      },
      undefined,
      'demo',
      { MOCK_BROWSER_URL: url },
      [`--inspect=${MAIN_PORT}`]
    )
    // Barres de défilement classiques et textes hors du Mac (fiche 145) : la vue reste exacte.
    if (scheme === 'light') {
      await withApp(
        scheme,
        async (ui) => {
          await ready(ui)
          const main = await mainProcess()
          try {
            await classicScrollbars(ui, main, tools(ui, main))
          } finally {
            main.close()
          }
        },
        undefined,
        'demo',
        { MOCK_BROWSER_URL: url, BOBINE_PLATFORM: 'linux' },
        [`--inspect=${MAIN_PORT}`]
      )
    }
  } finally {
    server.close()
    tls.server.close()
    rmSync(tls.dir, { recursive: true, force: true })
  }
}

async function ready(ui) {
  await ui.ready()
  await ui.send('/scenario navigateur-vue')
  await ui.ready()
  await ui.waitFor(`${ui.$('browser-address')}?.value.endsWith('/vue')`)
}

/** Serveur HTTPS local à certificat auto-signé `CN=localhost` (avertissement, fiche 269). */
function selfSignedServer() {
  const dir = mkdtempSync(join(tmpdir(), 'bob-e2e-device-'))
  const key = join(dir, 'key.pem')
  const cert = join(dir, 'cert.pem')
  execFileSync(
    'openssl',
    ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes']
      .concat(['-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost'])
      .concat(['-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1']),
    { stdio: 'ignore' }
  )
  const server = createHttpsServer(
    { key: readFileSync(key, 'utf8'), cert: readFileSync(cert, 'utf8') },
    (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<title>HTTPS</title><h1>HTTPS</h1>')
    }
  )
  return { dir, server }
}

function tools(ui, main) {
  const id = () => ui.ev(`window.api.conversations.get().then((s) => s.activeId)`)
  const state = async () => ui.ev(`window.api.browser.getState(${JSON.stringify(await id())})`)
  const inPage = (code) =>
    main.evaluate(`${VIEW}?.webContents.executeJavaScript(${JSON.stringify(code)})`)
  const measure = () => inPage(MEASURE).catch(() => null)
  const until = async (test, ms = 8000) => {
    const start = Date.now()
    while (Date.now() - start < ms) {
      if (await test().catch(() => false)) return true
      await sleep(100)
    }
    return false
  }
  const rect = (testId) =>
    ui.ev(
      `(() => { const e = ${ui.$(testId)}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`
    )
  const geometry = async () => ({
    view: await main.evaluate(`${VIEW}?.getBounds() ?? null`),
    uiZoom: await main.evaluate(`${WIN}.webContents.getZoomFactor()`),
    area: await rect('browser-page')
  })
  /** La vue native est l'écran réduit pour tenir dans la zone, centré en haut (± 2 px). */
  const framed = (g, w, h) => {
    if (!g.view || !g.area) return false
    const z = g.uiZoom
    const scale = Math.min(1, (g.area.width * z) / w, (g.area.height * z) / h)
    return (
      Math.abs(g.view.width - w * scale) <= 2 &&
      Math.abs(g.view.height - h * scale) <= 2 &&
      Math.abs(g.view.x - (g.area.x * z + (g.area.width * z - w * scale) / 2)) <= 2 &&
      Math.abs(g.view.y - g.area.y * z) <= 1.5
    )
  }
  let m, s, g, f
  /**
   * La page **dessinée** remplit sa vue (revue du troisième passage) : une barre rouge en
   * `position: fixed; width: 100%` posée un instant dans la page, comptée en pixels sur l'image de
   * la vue (`capturePage`), rapportés à la largeur utile de la page. Les bornes de la vue et ce que la page lit d'elle-même peuvent être
   * justes alors que l'image est restée à l'ancienne échelle (Electron 45.4.1, `view-pose.ts`).
   */
  const fillRatio = () =>
    main.evaluate(`(async () => {
      const view = ${VIEW}
      // Largeur utile : sans une barre de défilement classique (≈ 15 px CSS dans une page non mobile),
      // que la barre rouge \`width: 100%\` ne couvre pas.
      const useful = await view.webContents.executeJavaScript("(() => { const b = document.createElement('div'); b.id = 'essai-remplissage'; b.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:14px;background:#f00;z-index:2147483647'; document.body.appendChild(b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.documentElement.clientWidth / innerWidth)))) })()")
      const image = await view.webContents.capturePage()
      await view.webContents.executeJavaScript("document.getElementById('essai-remplissage')?.remove(); true")
      const size = image.getSize()
      const bitmap = image.toBitmap()
      let red = 0
      for (let x = 0; x < size.width; x++) {
        const i = (2 * size.width + x) * 4
        if (bitmap[i + 2] > 200 && bitmap[i + 1] < 70 && bitmap[i] < 70) red++
      }
      return Math.round((red / size.width / useful) * 1000) / 1000
    })()`)
  /** Page, état et vue disent `want` : taille (ou largeur du panneau), thème ; page dessinée entière. */
  const settledOn = (want, ms) =>
    until(async () => {
      m = await measure()
      s = await state()
      g = await geometry()
      f = undefined
      if (!m || m.dark !== want.dark) return false
      if (want.panel) return !s.emulation && Math.abs(m.w - g.area.width * g.uiZoom) <= 1
      if (!(m.w === want.w && m.h === want.h && framed(g, want.w, want.h))) return false
      f = await fillRatio()
      return f > 0.97
    }, ms)
  const show = () =>
    `page ${JSON.stringify(m)}, état ${JSON.stringify({ e: s?.emulation, d: s?.device, c: s?.control })}, vue ${JSON.stringify(g?.view)}, zone ${JSON.stringify(g?.area)}, remplissage ${f}`
  const systemDark = () => main.evaluate(`require('electron').nativeTheme.shouldUseDarkColors`)
  const openMenu = async () => {
    await ui.click(ui.$('device-menu'))
    await ui.waitFor(`!!${ui.$('device-menu-list')}`)
  }
  const choose = async (value) => {
    await openMenu()
    await ui.click(ui.$(`device-choice-${value}`))
    await ui.waitFor(`!${ui.$('device-menu-list')}`)
  }
  const typeIn = async (field, text) => {
    // Comme un double-clic dans le champ : la valeur entière est remplacée par la frappe.
    await ui.click(ui.$(`device-${field}`))
    await ui.ev(`${ui.$(`device-${field}`)}.select()`)
    await ui.type(text)
  }
  return {
    fillRatio,
    id,
    state,
    inPage,
    measure,
    until,
    rect,
    geometry,
    settledOn,
    show,
    systemDark,
    openMenu,
    choose,
    typeIn
  }
}

/** Les planches de la maquette, une à une, avec ce qu'elles promettent. */
async function planches(ui, main, env) {
  const { state, until, rect, settledOn, show, systemDark, openMenu, choose, typeIn, geometry } =
    env
  const dark = await systemDark()
  // Panneau à la largeur des planches (558 px), comme la maquette.
  const width = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  const grip = await handle(ui)
  await ui.drag(grip, { x: grip.x - (558 - width), y: grip.y })
  await until(
    async () => (await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)) > width + 100
  )
  // Avant (aujourd'hui) puis barre repliée : rien n'est réglé, le bouton n'est pas enfoncé.
  await ui.shot('29-appareil-00-appareil-avant')
  check(
    (await ui.ev(`${ui.$('browser-device')}.getAttribute('aria-pressed')`)) === 'false' &&
      !(await ui.ev(`!!${ui.$('device-bar')}`)),
    'barre repliée par défaut, bouton « Appareil » non enfoncé'
  )
  await ui.shot('29-appareil-01-barre-repliee')

  const before = await rect('browser-page')
  await ui.click(ui.$('browser-device'))
  await ui.waitFor(`!!${ui.$('device-bar')}`)
  const area = await rect('browser-page')
  const s0 = await state()
  check(
    (await ui.ev(`${ui.$('browser-device')}.getAttribute('aria-pressed')`)) === 'true' &&
      (await ui.ev(`${ui.$('device-bar')}.getBoundingClientRect().height`)) === 37 &&
      Math.abs(area.y - before.y - 37) <= 0.5 &&
      (await settledOn({ panel: true, dark })) &&
      (await ui.ev(`${ui.$('device-width')}.value`)) === String(s0.areaSize?.width),
    `Adaptatif : barre de 37 px, la page suit le panneau, les champs disent la zone (${show()})`
  )
  await note(ui, 'champAdaptatif', '[data-testid=device-width]')
  await ui.shot('29-appareil-02-adaptatif')

  // Menu au clavier : la page se masque tant qu'il est ouvert, puis revient exactement.
  const viewBefore = (await geometry()).view
  await ui.ev(`${ui.$('device-menu')}.focus()`)
  await ui.press('Enter')
  await ui.waitFor(`!!${ui.$('device-menu-list')}`)
  check(
    await until(async () => !(await main.evaluate(`!!${VIEW}`))),
    'menu d’appareils ouvert : la page native est masquée (sinon elle le couvrirait)'
  )
  const menu = await ui.ev(`${ui.$('device-menu-list')}.innerText`)
  check(
    ['iPhone SE', 'iPhone 14', 'iPhone 14 Pro Max', 'Pixel 7', 'iPad mini', 'iPad Pro'].every(
      (name) => menu.includes(name)
    ) &&
      menu.includes(L('browser.device.laptop')) &&
      menu.includes(L('browser.device.honest')) &&
      menu.includes(L('browser.device.reload')),
    'menu : les huit appareils, la limite de ce qui est imité, le rechargement pour le tactile'
  )
  await note(ui, 'tailleMenu', '[data-testid=device-choice-iphone-se] .device-menu-size')
  await note(ui, 'limiteMenu', '.device-menu-foot p')
  await ui.shot('29-appareil-03-menu-appareils')
  await ui.press('Escape')
  await ui.waitFor(`!${ui.$('device-menu-list')}`)
  const focused = () =>
    ui.ev(`document.activeElement?.dataset?.testid ?? document.activeElement?.tagName`)
  check(
    (await until(
      async () => JSON.stringify((await geometry()).view) === JSON.stringify(viewBefore)
    )) && (await until(async () => (await focused()) === 'device-menu')),
    `menu fermé (Échap) : la page revient exactement, le focus au menu (vue ${JSON.stringify((await geometry()).view)} / ${JSON.stringify(viewBefore)}, focus ${await focused()})`
  )

  // iPhone SE au clavier : flèches puis Entrée dans le menu.
  await ui.press('Enter')
  await ui.waitFor(`!!${ui.$('device-menu-list')}`)
  await ui.press('ArrowDown')
  await ui.press('ArrowDown')
  await ui.ev(`${ui.$('device-choice-iphone-se')}.focus()`)
  await ui.press('Enter')
  check(
    (await settledOn({ w: 375, h: 667, dark })) &&
      (await until(() =>
        ui.ev(
          `${ui.$('browser-page')}.classList.contains('emulated') && !${ui.$('device-scale')} && !${ui.$('browser-emulation')}`
        )
      )),
    `iPhone SE : 375 × 667, centrée en haut sur fond gris, pas d’échelle à 100 %, pas de puce (${show()})`
  )
  await ui.shot('29-appareil-04-iphone-se')

  // iPad Pro : réduit, échelle juste (± 1 %).
  await choose('ipad-pro')
  check(await settledOn({ w: 1032, h: 1376, dark }), `iPad Pro réduit (${show()})`)
  const s1 = await state()
  const percent = Math.round(s1.emulation.scale * 100)
  check(
    (await until(
      async () =>
        (await ui.ev(`${ui.$('device-scale')}?.innerText`)) ===
        L('browser.device.scale', { percent: Math.round((await state()).emulation.scale * 100) })
    )) && percent < 100,
    `échelle affichée : ${percent} %`
  )
  await ui.shot('29-appareil-05-ipad-pro-reduit')
  await wheelToBottom(main, env)

  // Taille libre : la frappe passe le libellé à « Taille libre », Entrée applique.
  await choose('pixel-7')
  await settledOn({ w: 412, h: 915, dark })
  await typeIn('width', '600')
  check(
    (await ui.ev(`${ui.$('device-menu')}.innerText`)).includes(L('browser.device.custom')),
    'champ modifié : le libellé passe à « Taille libre »'
  )
  await ui.shot('29-appareil-06a-taille-libre-saisie')
  await ui.press('Enter')
  check(
    (await settledOn({ w: 600, h: 915, dark })) &&
      (await until(async () => (await state()).device?.kind === 'custom')),
    `Entrée : taille libre 600 × 915 (${show()})`
  )
  // Saisie invalide : rien ne part, bord rouge, message ; la page garde 600.
  await typeIn('width', '90')
  await ui.press('Enter')
  check(
    (await ui.ev(`${ui.$('device-width')}.value`)) === '90' &&
      (await ui.ev(`${ui.$('device-width')}.getAttribute('aria-invalid')`)) === 'true' &&
      (await ui.ev(`${ui.$('device-invalid')}?.getAttribute('role')`)) === 'alert' &&
      (await settledOn({ w: 600, h: 915, dark })),
    `90 refusé : bord rouge, « ${await ui.ev(`${ui.$('device-invalid')}?.innerText`)} », page inchangée`
  )
  await note(ui, 'erreur', '[data-testid=device-invalid]')
  await note(ui, 'champInvalide', '[data-testid=device-width]')
  await ui.shot('29-appareil-06b-taille-libre-invalide')
  await ui.press('Escape')
  check(
    (await ui.ev(`${ui.$('device-width')}.value`)) === '600' &&
      !(await ui.ev(`!!${ui.$('device-invalid')}`)) &&
      (await ui.ev(`document.activeElement === ${ui.$('device-menu')}`)),
    'Échap : la dernière valeur revient, le message part, le focus au menu'
  )
  // Collage « 390x844 » et flèche ↑.
  await ui.ev(`(() => {
    const field = ${ui.$('device-height')}
    field.focus()
    const data = new DataTransfer()
    data.setData('text', '390x844')
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    return true
  })()`)
  check(
    await settledOn({ w: 390, h: 844, dark }),
    `« 390x844 » collé : les deux champs (${show()})`
  )
  await ui.press('ArrowUp')
  check(await settledOn({ w: 390, h: 845, dark }), `↑ : 845 tout de suite (${show()})`)
  await openMenu()
  check(
    await until(
      async () =>
        (await ui.ev(`${ui.$('device-choice-custom')}?.getAttribute('aria-checked')`)) === 'true'
    ),
    'menu : « Taille libre » cochée sous la liste'
  )
  await ui.shot('29-appareil-06c-taille-libre-menu')
  await ui.press('Escape')

  // Rotation : iPhone 14, paysage.
  await choose('iphone-14')
  await ui.click(ui.$('device-rotate'))
  check(
    (await settledOn({ w: 844, h: 390, dark })) &&
      (await until(async () =>
        (await ui.ev(`${ui.$('device-menu')}.innerText`)).includes(
          L('browser.device.landscape', { name: 'iPhone 14' })
        )
      )),
    `rotation : 844 × 390, « iPhone 14, paysage » (${await ui.ev(`${ui.$('device-menu')}.innerText`)} ; ${show()})`
  )
  await ui.shot('29-appareil-07-rotation')
  await ui.click(ui.$('device-rotate'))
  await sameRatio(ui, env, dark)

  // Thème sombre forcé (page seule), au clavier dans le groupe.
  await ui.click(ui.$('device-theme-light'))
  await ui.press('ArrowRight')
  check(
    (await settledOn({ w: 390, h: 844, dark: true })) && (await state()).colorScheme === 'dark',
    `thème « Sombre » : la page en sombre (${show()})`
  )
  await ui.shot('29-appareil-08-theme-sombre')

  // Panneau étroit : tout tient sur une ligne, rien de coupé, le menu reste dans la fenêtre.
  const panelWidth = () => ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  const wideWidth = await panelWidth()
  const wide = await handle(ui)
  await ui.drag(wide, { x: wide.x + 600, y: wide.y })
  await ui.waitFor(`${ui.$('side-panel')}.getBoundingClientRect().width < 290`)
  const narrow = await ui.ev(`(() => {
    const bar = ${ui.$('device-bar')}
    const r = bar.getBoundingClientRect()
    const outside = [...bar.querySelectorAll('button, input')].filter((e) => e.offsetParent).filter((e) => {
      const b = e.getBoundingClientRect()
      return !(b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.top >= r.top && b.bottom <= r.bottom)
    }).map((e) => e.dataset.testid || e.className)
    return { width: r.width, height: r.height, inside: outside.length === 0, outside, overflow: bar.scrollWidth > bar.clientWidth }
  })()`)
  check(
    narrow.height === 37 &&
      narrow.inside &&
      !narrow.overflow &&
      (await settledOn({ w: 390, h: 844, dark: true })),
    `panneau étroit (${narrow.width} px) : une ligne, tout visible, rien ne déborde (${JSON.stringify(narrow)})`
  )
  await ui.shot('29-appareil-09-panneau-etroit')
  await openMenu()
  const menuBox = await ui.ev(
    `(() => { const r = ${ui.$('device-menu-list')}.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })()`
  )
  check(menuBox, 'panneau étroit : le menu ne déborde pas de la fenêtre')
  await ui.press('Escape')
  await ui.waitFor(
    `!${ui.$('device-menu-list')} && getComputedStyle(document.body).pointerEvents !== 'none'`
  )
  const narrowGrip = await handle(ui)
  const narrowWidth = await panelWidth()
  await ui.drag(narrowGrip, { x: narrowGrip.x - (wideWidth - narrowWidth), y: narrowGrip.y })
  check(
    await until(async () => (await panelWidth()) > wideWidth - 4),
    `panneau rélargi à ${await panelWidth()} px`
  )

  // Panneau agrandi : la réduction est recalculée, l'échelle disparaît à 100 %.
  await choose('ipad-mini')
  await ui.click(ui.$('device-rotate'))
  await settledOn({ w: 1024, h: 768, dark: true })
  await ui.click(ui.$('panel-maximize'))
  await ui.waitFor(`${ui.$('side-panel')}.classList.contains('maximized')`)
  check(
    await settledOn({ w: 1024, h: 768, dark: true }),
    `panneau agrandi : iPad mini paysage reposé (${show()})`
  )
  const big = await state()
  check(
    big.emulation.scale >= 0.995
      ? await until(() => ui.ev(`!${ui.$('device-scale')}`))
      : await until(() => ui.ev(`!!${ui.$('device-scale')}`)),
    `agrandi : échelle ${Math.round(big.emulation.scale * 100)} %, masquée à 100 %`
  )
  await ui.shot('29-appareil-11-panneau-agrandi')
  await ui.click(ui.$('panel-maximize'))
  await ui.waitFor(`!${ui.$('side-panel')}.classList.contains('maximized')`)
}

/**
 * La ligne de l'agent tient dans la barre : texte et « Reprendre la main » visibles entiers ;
 * `details` : ce qu'elle montre (phrase courte visible, nom du bouton).
 */
function lineFits(ui, details = false) {
  return ui.ev(`(() => {
    const bar = ${ui.$('device-bar')}.getBoundingClientRect()
    const b = ${ui.$('device-take-back')}.getBoundingClientRect()
    const shown = (e) => !!e && e.offsetParent !== null && e.getBoundingClientRect().width > 0
    const short = document.querySelector('[data-testid=device-agent] .device-agent-short')
    const ok = b.width >= 20 && b.left >= bar.left && b.right <= bar.right + 0.5 && bar.height === 37 && ${ui.$('device-bar')}.scrollWidth <= ${ui.$('device-bar')}.clientWidth
    return ${details} ? { ok, width: bar.width, short: shown(short) ? short.innerText : null, name: ${ui.$('device-take-back')}.getAttribute('aria-label') } : ok
  })()`)
}

/** Poignée de la colonne du panneau. */
const handle = (ui) =>
  ui.ev(
    `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
  )

/**
 * Même rapport, autre réduction (revue du troisième passage, étapes B et D) : iPhone 14
 * (390 × 844) puis 375 × 812, dans une zone limitée par la hauteur, gardent les mêmes bornes de
 * vue ; la page dessinée doit remplir sa vue tout de suite, et encore cinq secondes après.
 */
async function sameRatio(ui, env, dark) {
  const { settledOn, show, fillRatio, geometry } = env
  check(await settledOn({ w: 390, h: 844, dark }), `iPhone 14 avant le même rapport (${show()})`)
  const before = (await geometry()).view
  await ui.ev(`(() => {
    const field = ${ui.$('device-width')}
    field.focus()
    const data = new DataTransfer()
    data.setData('text', '375x812')
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    return true
  })()`)
  // Précondition à part : mêmes bornes de vue et page vraiment réduite ; sinon l'étape ne dit rien
  // du défaut (revue du quatrième passage).
  const target = await env.until(async () => (await env.state()).emulation?.width === 375)
  const after = (await geometry()).view
  const scale = (await env.state()).emulation?.scale ?? 1
  check(
    target && JSON.stringify(after) === JSON.stringify(before) && scale < 0.95,
    `même rapport, précondition : mêmes bornes de vue (${JSON.stringify(before)} → ${JSON.stringify(after)}) et réduction < 0,95 (${scale}) — sinon l’étape ne dit rien du défaut`
  )
  check(
    await settledOn({ w: 375, h: 812, dark }),
    `même rapport (390 × 844 → 375 × 812, mêmes bornes de vue) : la page dessinée remplit sa vue (${show()})`
  )
  await ui.shot('29-appareil-07b-meme-rapport')
  await sleep(5000)
  const later = await fillRatio()
  check(later > 0.97, `même rapport, cinq secondes après : toujours entière (${later})`)
  await env.choose('iphone-14')
  check(
    await settledOn({ w: 390, h: 844, dark }),
    `retour à iPhone 14 (mêmes bornes) : la page dessinée remplit sa vue (${show()})`
  )
}

/** Molette native sur la page réduite, jusqu'en bas (fiche 129). */
async function wheelToBottom(main, { inPage, until }) {
  await inPage(`scrollTo({ top: 0, behavior: 'instant' })`)
  const reached = await until(async () => {
    await main.evaluate(`(() => {
      const view = ${VIEW}
      view.webContents.sendInputEvent({ type: 'mouseMove', x: 40, y: 80 })
      view.webContents.sendInputEvent({ type: 'mouseWheel', x: 40, y: 80, deltaX: 0, deltaY: -1200, canScroll: true })
      return true
    })()`)
    return inPage(`Math.abs(scrollY - (document.documentElement.scrollHeight - innerHeight)) < 2`)
  }, 15000)
  check(
    reached,
    `page réduite : la molette la fait défiler jusqu’en bas (scrollY ${await inPage('scrollY')})`
  )
  await inPage(`scrollTo({ top: 0, behavior: 'instant' })`)
}

/**
 * L'agent essaie pendant un réglage, fin de tour, annulation, « Reprendre la main » ; la zone de
 * la page ne bouge pas d'un pixel avec l'état ; plusieurs onglets, nouvel onglet, autre
 * conversation, panneau refermé puis rouvert.
 */
async function agentAndTabs(ui, main, env, url) {
  const { state, settledOn, show, choose, rect, until, id } = env
  const card = `document.querySelector('[data-testid=permission]')`
  const allow = `${card}.querySelector('button[data-kind=allow_once]')`
  await choose('iphone-14')
  await ui.click(ui.$('device-theme-dark'))
  await settledOn({ w: 390, h: 844, dark: true })
  const zone = JSON.stringify(await rect('browser-page'))
  const zones = [zone]

  await ui.send('/scenario navigateur-mobile')
  await ui.waitFor(`!!${card}`)
  check(
    (await settledOn({ w: 375, h: 812, dark: true })) &&
      (await until(() =>
        ui.ev(
          `!${ui.$('device-width')} && !${ui.$('device-menu')} && !${ui.$('device-theme')} && ${ui.$('device-agent')}?.innerText.includes(${JSON.stringify(L('browser.device.agent', { what: L('browser.device.size', { width: 375, height: 812 }) }))}) && !!${ui.$('device-take-back')} && ${ui.$('browser-emulation')}?.innerText === ${JSON.stringify(L('browser.emulation.chip', { width: 375, height: 812 }))}`
        )
      )),
    `l’agent essaie 375 × 812 : une seule ligne (icône, phrase, « Reprendre la main »), puce (${show()})`
  )
  check(
    await lineFits(ui),
    `ligne de l’agent : rien ne déborde, « Reprendre la main » entier (${JSON.stringify(await lineFits(ui, true))})`
  )
  zones.push(JSON.stringify(await rect('browser-page')))
  await env.inPage(`scrollTo({ top: 0, behavior: 'instant' })`)
  await note(ui, 'reprendre', '[data-testid=device-take-back]')
  await note(ui, 'ligneAgent', '[data-testid=device-agent] .device-agent-long')
  await note(ui, 'puce', '[data-testid=browser-emulation]')
  await ui.shot('29-appareil-10-agent-essaie')
  // Panneau au plus étroit pendant l'essai : « Reprendre la main » (icône) tient encore.
  const width = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  const grip = await handle(ui)
  await ui.drag(grip, { x: grip.x + 600, y: grip.y })
  await until(
    async () => (await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)) < 290
  )
  const narrow = await lineFits(ui, true)
  check(
    narrow.ok &&
      narrow.short === L('browser.device.size', { width: 375, height: 812 }) &&
      narrow.name === L('browser.device.takeBack'),
    `panneau étroit pendant l’essai : phrase courte, « Reprendre la main » en icône nommée, rien ne déborde (${JSON.stringify(narrow)})`
  )
  await ui.shot('29-appareil-10b-agent-essaie-etroit')
  const back = await handle(ui)
  const now = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  await ui.drag(back, { x: back.x - (width - now), y: back.y })
  await until(
    async () => (await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)) > width - 4
  )
  // Largeur rendue à la poignée (au pixel près selon le glisser) : la suite compare à celle-ci.
  zones.push('largeur')
  await until(async () => (await rect('browser-page')).height === JSON.parse(zone).height)
  const resized = JSON.stringify(await rect('browser-page'))
  await ui.click(ui.$('device-take-back'))
  check(
    (await settledOn({ w: 390, h: 844, dark: true })) &&
      (await until(() =>
        ui.ev(
          `!${ui.$('browser-emulation')} && !${ui.$('device-take-back')} && document.activeElement === ${ui.$('browser-device')}`
        )
      )),
    `« Reprendre la main » : le réglage revient tout de suite, le focus au bouton « Appareil » (focus ${await ui.ev(`document.activeElement?.dataset?.testid ?? document.activeElement?.tagName`)} ; ${show()})`
  )
  zones.push(JSON.stringify(await rect('browser-page')))
  await ui.click(allow)
  await ui.ready()
  check(
    await settledOn({ w: 390, h: 844, dark: true }),
    `fin du tour : le réglage reste (${show()})`
  )

  // Fin de tour sans reprendre la main, puis tour annulé : le réglage revient exactement.
  for (const end of ['allow', 'stop']) {
    await ui.send('/scenario navigateur-mobile')
    await ui.waitFor(`!!${card}`)
    await settledOn({ w: 375, h: 812, dark: true })
    zones.push(JSON.stringify(await rect('browser-page')))
    await ui.click(end === 'allow' ? allow : ui.$('stop'))
    await ui.ready()
    check(
      (await settledOn({ w: 390, h: 844, dark: true })) && !(await state()).agent,
      `${end === 'allow' ? 'fin du tour' : 'tour annulé'} : le réglage de l’utilisateur revient exactement (${show()})`
    )
    zones.push(JSON.stringify(await rect('browser-page')))
  }
  // Thème seul essayé par l'agent par-dessus un thème clair : prouvé dans la page (fiche 295).
  await ui.click(ui.$('device-theme-light'))
  await settledOn({ w: 390, h: 844, dark: false })
  await ui.send('/scenario navigateur-sombre')
  await ui.waitFor(`!!${card}`)
  const darkWhat = L('browser.device.agentDark', {
    what: L('browser.device.size', { width: 375, height: 812 })
  })
  check(
    (await settledOn({ w: 375, h: 812, dark: true })) &&
      (await until(() =>
        ui.ev(
          `${ui.$('device-agent')}?.innerText.includes(${JSON.stringify(darkWhat)}) && ${ui.$('browser-emulation')}?.innerText === ${JSON.stringify(L('browser.emulation.chipTheme', { size: L('browser.emulation.chip', { width: 375, height: 812 }), theme: L('browser.emulation.dark') }))}`
        )
      )) &&
      (await ui.lastAgentText()).includes('Sombre : true'),
    `l’agent essaie 375 × 812 en sombre : la page en sombre, la ligne et la puce le disent (${show()})`
  )
  zones.push(JSON.stringify(await rect('browser-page')))
  await env.inPage(`scrollTo({ top: 0, behavior: 'instant' })`)
  await ui.shot('29-appareil-10c-agent-sombre')
  await ui.click(allow)
  await ui.ready()
  check(
    (await settledOn({ w: 390, h: 844, dark: false })) && !(await state()).agent,
    `fin du tour : le thème clair de l’utilisateur revient (${show()})`
  )
  zones.push(JSON.stringify(await rect('browser-page')))
  await ui.click(ui.$('device-theme-dark'))
  await settledOn({ w: 390, h: 844, dark: true })
  const cut = zones.indexOf('largeur')
  check(
    zones.slice(0, cut).every((z) => z === zone) &&
      zones.slice(cut + 1).every((z) => z === resized),
    `la zone de la page est la même dans tous les états (réglage, essai de l’agent, repris, fin de tour) : ${zone}, puis ${resized} (${zones.join(' ')})`
  )

  // Nouvel onglet : il prend le réglage ; la barre reste une seule, sous le bandeau d'onglets.
  const tabs = (await state()).tabs.length
  await main.evaluate(
    `${VIEW}.webContents.executeJavaScript(${JSON.stringify(`window.open(${JSON.stringify(`${url}deux`)}); true`)}, true)`
  )
  check(
    await until(async () => {
      const s = await state()
      const m = await env.measure()
      return s.tabs.length === tabs + 1 && m?.path === '/deux' && m.w === 390 && m.dark
    }),
    'nouvel onglet : il prend le réglage de la conversation'
  )
  check(
    (await ui.ev(`document.querySelectorAll('[data-testid=device-bar]').length`)) === 1,
    'plusieurs onglets : une seule barre'
  )
  const s = await state()
  // Onglet de fond : sa taille change sans que ses bornes changent (même rapport) ; revenu devant,
  // sa page dessinée remplit sa vue.
  const custom = { kind: 'custom', width: 375, height: 812, mobile: true, colorScheme: 'dark' }
  await ui.ev(
    `window.api.browser.setDevice(${JSON.stringify(await id())}, ${JSON.stringify(s.activeTab)}, ${JSON.stringify(custom)})`
  )
  check(await settledOn({ w: 375, h: 812, dark: true }), `onglet de devant : 375 × 812 (${show()})`)
  await ui.ev(
    `window.api.browser.selectTab(${JSON.stringify(await id())}, ${JSON.stringify(s.tabs[0].id)})`
  )
  check(
    await settledOn({ w: 375, h: 812, dark: true }),
    `onglet de fond revenu devant, même rapport : page dessinée entière (${show()})`
  )
  await choose('iphone-14')
  await ui.click(ui.$('device-theme-dark'))
  check(await settledOn({ w: 390, h: 844, dark: true }), `onglet choisi : iPhone 14 (${show()})`)
  await ui.ev(
    `window.api.browser.closeTab(${JSON.stringify(await id())}, ${JSON.stringify(s.tabs.at(-1).id)})`
  )

  // Panneau refermé puis rouvert : barre et réglage là, vue exacte.
  await ui.click(ui.$('panel-toggle'))
  await ui.waitFor(`!${ui.$('side-panel')}`)
  await ui.click(ui.$('panel-toggle'))
  await ui.waitFor(`!!${ui.$('device-bar')}`)
  check(
    await settledOn({ w: 390, h: 844, dark: true }),
    `panneau rouvert : barre et réglage (${show()})`
  )

  // Autre conversation : son navigateur n'a pas de réglage ; retour : celui-ci revient.
  const first = await id()
  await ui.click(ui.$('new-conversation'))
  await until(async () => (await id()) !== first)
  // Le fil affiché doit être celui de la nouvelle conversation (vide) avant d'envoyer : `send`
  // compte les messages déjà là ; lu sur l'ancien fil (cinq messages), il attendait un sixième
  // qui ne viendra jamais (rouge sur le Mac de GitHub, passe anglaise de `13ef1b52`).
  await ui.waitFor(
    `document.querySelectorAll('.msg-user').length === 0 && !!${ui.$('composer-input')}`
  )
  await ui.send('/scenario navigateur-vue')
  await ui.ready()
  check(
    await until(async () => !(await ui.ev(`!!${ui.$('device-bar')}`)) && !!(await state())?.url),
    'autre conversation : barre fermée, aucun réglage'
  )
  await ui.ev(`window.api.conversations.select(${JSON.stringify(first)})`)
  check(
    (await until(() => ui.ev(`!!${ui.$('device-bar')}`))) &&
      (await settledOn({ w: 390, h: 844, dark: true })),
    `retour à la conversation : son réglage (${show()})`
  )
}

/** Annoter et avertissement de certificat, une taille réglée (fiches 132, 146, 269). */
async function annotateAndCertificate(ui, main, env, httpsUrl) {
  const { state, settledOn, show, choose, until, id } = env
  await choose('ipad-pro')
  await ui.click(ui.$('device-theme-auto'))
  const dark = await env.systemDark()
  await settledOn({ w: 1032, h: 1376, dark })
  await ui.click(ui.$('browser-annotate'))
  check(
    (await ui.ev(`${ui.$('browser-annotate')}.getAttribute('aria-pressed')`)) === 'true' &&
      (await settledOn({ w: 1032, h: 1376, dark })) &&
      (await ui.ev(`!!${ui.$('device-bar')}`)),
    `Annoter avec un réglage : la page réduite reste posée, la barre aussi (${show()})`
  )
  const frozen = await ui.ev(
    `window.api.browser.freeze(${JSON.stringify(await id())}).then((f) => f && { width: f.width, height: f.height, emulated: f.emulated })`
  )
  check(
    frozen?.width === 1032 && frozen?.emulated === true,
    `capture figée d’Annoter : 1032 px CSS, émulée (${JSON.stringify(frozen)})`
  )
  await ui.click(ui.$('browser-annotate'))

  await ui.ev(
    `window.api.browser.navigate(${JSON.stringify(await id())}, ${JSON.stringify(httpsUrl)})`
  )
  await ui.waitFor(`!!document.querySelector('[data-testid=certificate-warning]')`)
  await choose('iphone-se')
  check(
    (await until(async () => (await state()).device?.id === 'iphone-se')) &&
      !(await main.evaluate(`!!${VIEW}`)) &&
      (await ui.ev(`!!document.querySelector('[data-testid=certificate-warning]')`)),
    'avertissement de certificat : la barre reste utilisable, l’avertissement reste à la place de la page'
  )
  await ui.ev(`window.api.browser.go(${JSON.stringify(await id())}, 'back')`)
  check(await settledOn({ w: 375, h: 667, dark }), `retour à la page : iPhone SE posé (${show()})`)
}

/** Contrastes relevés au fil des planches (texte sur son premier fond opaque). */
const measured = {}
const RATIO = `((e) => {
  if (!e) return null
  const rgb = (c) => (c.match(/[\\d.]+/g) || []).map(Number)
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
  const bg = (n) => { for (; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c } return [255, 255, 255] }
  const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg(e))
  return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100
})`
async function note(ui, name, selector) {
  measured[name] = await ui.ev(`${RATIO}(document.querySelector(${JSON.stringify(selector)}))`)
}

/** Contraste WCAG mesuré sur les couleurs calculées (texte sur son premier fond opaque). */
async function contrasts(ui, scheme) {
  const pairs = await ui.ev(`(() => {
    const rgb = (c) => (c.match(/[\\d.]+/g) || []).map(Number)
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
    const bg = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c } return [255, 255, 255] }
    const ratio = (e) => { if (!e) return null; const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg(e)); return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 }
    const q = (s) => document.querySelector(s)
    return {
      menu: ratio(q('[data-testid=device-menu] .device-trigger-text')),
      champ: ratio(q('[data-testid=device-width]')),
      theme: ratio(q('[data-testid=device-theme] button[aria-checked=true]')),
      themeAutre: ratio(q('[data-testid=device-theme] button[aria-checked=false]')),
      fois: ratio(q('.device-size > span')),
      echelle: ratio(q('[data-testid=device-scale]'))
    }
  })()`)
  const all = { ...pairs, ...measured }
  console.log(`    contrastes (${scheme}) : ${JSON.stringify(all)}`)
  // Champs grisés de l'agent : désactivés (WCAG 1.4.3 les exempte), relevés pour information.
  const text = Object.entries(all).filter(([k]) => k !== 'champAgent')
  check(
    text.every(([, v]) => v === null || v >= 4.5),
    `contrastes ≥ 4,5 pour le texte de la barre et du menu (${scheme}) : ${JSON.stringify(all)}`
  )
}

/**
 * Aucune pose au repos : une minute sans rien faire avec un réglage, ni commande d'émulation ni
 * vue reposée (la boucle lente que le testeur redoute : prise de Chromium → état → mise en page).
 */
async function idlePoses(ui, main, env) {
  await env.choose('ipad-pro')
  await env.settledOn({ w: 1032, h: 1376, dark: await env.systemDark() })
  await main.evaluate(`(() => {
    const view = ${VIEW}
    globalThis.__poses = { emulation: 0, bounds: 0 }
    const send = view.webContents.debugger.sendCommand.bind(view.webContents.debugger)
    view.webContents.debugger.sendCommand = (method, ...rest) => {
      if (method.startsWith('Emulation.')) globalThis.__poses.emulation++
      return send(method, ...rest)
    }
    const setBounds = view.setBounds.bind(view)
    view.setBounds = (b) => { globalThis.__poses.bounds++; return setBounds(b) }
    return true
  })()`)
  await sleep(60_000)
  const poses = await main.evaluate('globalThis.__poses')
  console.log(`    poses en une minute de repos : ${JSON.stringify(poses)}`)
  check(
    poses.emulation === 0 && poses.bounds === 0,
    `une minute de repos avec un réglage : aucune pose (${JSON.stringify(poses)})`
  )
}

/** Barres de défilement classiques, textes hors du Mac (`BOBINE_PLATFORM=linux`). */
async function classicScrollbars(ui, main, env) {
  check(
    await ui.ev(`document.documentElement.classList.contains('classic-scrollbars')`),
    'barres de défilement classiques forcées'
  )
  await ui.click(ui.$('browser-device'))
  await ui.waitFor(`!!${ui.$('device-bar')}`)
  await env.openMenu()
  const foot = await ui.ev(`${ui.$('device-menu-list')}.innerText`)
  check(
    !/\bMac\b/.test(foot),
    `hors du Mac : la limite ne nomme pas le Mac (${foot.replace(/\s+/g, ' ').slice(-160)})`
  )
  await ui.ev(`${ui.$('device-choice-ipad-pro')}.click()`)
  await ui.waitFor(`!${ui.$('device-menu-list')}`)
  check(
    await env.settledOn({ w: 1032, h: 1376, dark: await env.systemDark() }),
    `barres classiques : vue posée exactement sur l’écran réduit (${env.show()})`
  )
  await ui.shot('29-appareil-12-barres-classiques')
}
