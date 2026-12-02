import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { L, LANG, captures, check, mainProcess } from '../lib.mjs'

/**
 * Carte d'un modèle refusé au message, selon la spec v5 de la fiche 323 (tableau des états) : un
 * parcours au clavier (états 1, 2, Échap, 3, 5, 6), un choix par la puce de la saisie (états 3 et 6
 * par un nouveau message), par la puce de Session (état 3), et la liste à huit modèles ouverte
 * depuis une carte en bas de fenêtre (placement, fondus, état 7). Captures `323-v5-*`.
 */

const card = `document.querySelector('[data-testid=blocker-auth]')`
const $ = (id) => `document.querySelector('[data-testid="${id}"]')`
const text = (selector) => `(${selector}?.textContent ?? '')`

/** Ce que montre la carte : titre, sous-titre, corps, boutons (texte, plein, grisé). */
const cardState = (ui) =>
  ui.ev(`(() => {
    const c = ${card}
    if (!c) return null
    return {
      title: c.querySelector('.pc-title')?.textContent ?? '',
      sub: c.querySelector('.pc-sub')?.textContent ?? '',
      body: c.querySelector('.blocker-body')?.textContent ?? '',
      buttons: [...c.querySelectorAll('button')].map((b) => [b.textContent.trim(), b.classList.contains('primary'), b.disabled]),
      placeholder: document.querySelector('[data-testid=composer-input]').placeholder,
      inputDisabled: document.querySelector('[data-testid=composer-input]').disabled
    }
  })()`)

/** Le contrôle qui a le focus, et s'il montre l'anneau (`:focus-visible`). */
const focus = (ui) =>
  ui.ev(`(() => {
    const a = document.activeElement
    if (!a || a === document.body) return { id: 'aucun', ring: false }
    return { id: a.dataset.testid || a.getAttribute('role') || a.tagName, ring: a.matches(':focus-visible') }
  })()`)

/** Capture zoomée autour de `selector` (anneau de focus, I5). */
async function zoom(ui, name, selector, pad = 18) {
  const r = await ui.ev(
    `(() => { const r = ${selector}.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`
  )
  const shot = await ui.cdp('Page.captureScreenshot', {
    format: 'png',
    clip: {
      x: Math.max(0, r.x - pad),
      y: Math.max(0, r.y - pad),
      width: r.w + 2 * pad,
      height: r.h + 2 * pad,
      scale: 2
    }
  })
  const file = `${LANG === 'fr' ? '' : `${LANG}-`}${name}-${ui.scheme}.png`
  writeFileSync(join(captures, file), Buffer.from(shot.result.data, 'base64'))
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** États 1 à 6 au clavier, sur `quota-gratuit-apres-outils` (avec outils). */
export async function cardKeyboard(ui, shoot, { audit }) {
  await ui.ready()
  await ui.send('Ajoute une section Installation au README')
  await ui.waitFor(`!!${card}`, 30000)
  const [before, after] = L('blocker.auth.modelTitle', { model: '§' }).split('§')
  // État 1.
  const s1 = await cardState(ui)
  check(
    s1.title.startsWith(before) &&
      s1.title.endsWith(after) &&
      s1.sub === L('blocker.auth.modelQuotaSubtitle') &&
      s1.body === L('blocker.auth.modelRetry') &&
      same(s1.buttons, [
        [L('blocker.auth.chooseModel'), true, false],
        [L('blocker.auth.useApiKey'), false, false],
        [L('blocker.retry'), false, false]
      ]) &&
      s1.placeholder === L('composer.placeholder.modelRefusedKey') &&
      s1.inputDisabled,
    `état 1 : titre, sous-titre, corps, boutons, saisie (${JSON.stringify(s1)})`
  )
  await ui.reveal(card)
  await shoot('323-v5-etat-1')
  // Largeurs, contrastes (quatre thèmes) et alignement de la carte (I1, I2, I11).
  await audit(ui, '323-v5-etat-1', {
    inside: '[data-testid=blocker-auth]',
    texts: ['[data-testid=blocker-auth] .pc-sub', '[data-testid=blocker-auth] .blocker-body p'],
    aligned: '[data-testid=blocker-auth], form.composer'
  })

  // État 2 au clavier : Entrée sur « Choisir un autre modèle » ouvre la liste.
  await ui.ev(`${$('auth-choose-model')}.focus()`)
  await ui.enter()
  await ui.waitFor(`!!${$('model-menu-content')}`)
  const f2 = await focus(ui)
  check(f2.id === 'listbox', `état 2 : le focus dans la liste (${JSON.stringify(f2)})`)
  await shoot('323-v5-etat-2')
  await zoom(ui, '323-v5-etat-2-focus', $('model-menu-content'), 8)
  // Échap rend le focus au bouton, avec l'anneau.
  await ui.press('Escape')
  await ui.waitFor(`!${$('model-menu-content')}`)
  await ui
    .waitFor(`document.activeElement?.dataset.testid === 'auth-choose-model'`, 3000)
    .catch(() => {})
  const fEsc = await focus(ui)
  check(
    fEsc.id === 'auth-choose-model' && fEsc.ring,
    `Échap : le focus rendu à « Choisir un autre modèle », anneau visible (${JSON.stringify(fEsc)})`
  )
  await zoom(ui, '323-v5-echap-focus', $('auth-choose-model'))

  // État 3 (avec outils : état 4) : Entrée dans la liste choisit le premier modèle disponible.
  await ui.enter()
  await ui.waitFor(`!!${$('model-menu-content')}`)
  await ui.enter()
  await ui.waitFor(
    `${text(`${card}?.querySelector('.pc-title')`)}.startsWith(${JSON.stringify(L('blocker.auth.modelChosen', { model: '§' }).split('§')[0])})`
  )
  await ui.waitFor(`document.activeElement?.dataset.testid === 'retry'`, 5000).catch(() => {})
  const s3 = await cardState(ui)
  const chosenName = s3.title.slice(
    L('blocker.auth.modelChosen', { model: '§' }).split('§')[0].length
  )
  const f3 = await focus(ui)
  const live = await ui.ev(`${text($('auth-model-chosen-live'))}`)
  check(
    s3.title === L('blocker.auth.modelChosen', { model: chosenName }) &&
      s3.sub.endsWith(L('blocker.auth.modelChosenSubtitle', { model: '§' }).split('§')[1]) &&
      s3.body === '' &&
      same(s3.buttons, [
        [L('blocker.auth.changeModel'), false, false],
        [L('blocker.auth.useApiKey'), false, false],
        [L('blocker.retry'), true, false]
      ]) &&
      s3.placeholder === L('composer.placeholder.modelChosen') &&
      !s3.inputDisabled &&
      !/choisissez un autre modèle|choose another model/i.test(
        s3.title + s3.sub + s3.placeholder
      ) &&
      f3.id === 'retry' &&
      f3.ring &&
      live === s3.title,
    `états 3 et 4 : ${JSON.stringify({ ...s3, focus: f3, live })}`
  )
  await ui.reveal(card)
  await shoot('323-v5-etat-3')
  await audit(ui, '323-v5-etat-3', {
    inside: '[data-testid=blocker-auth]',
    texts: ['[data-testid=blocker-auth] .pc-title', '[data-testid=blocker-auth] .pc-sub']
  })
  // L'audit a changé la largeur et le thème : le focus revient à « Réessayer » pour la suite.
  await ui.ev(`${$('retry')}.focus()`)
  await zoom(ui, '323-v5-etat-3-focus', $('retry'))

  // État 5 : Entrée sur « Réessayer » (des outils avaient tourné) : la question.
  await ui.enter()
  await ui.waitFor(`!!${$('retry-confirm')}`)
  const s5 = await cardState(ui)
  const f5 = await focus(ui)
  check(
    same(s5.buttons.slice(-2), [
      [L('common.cancel'), false, false],
      [L('blocker.auth.rerun'), true, false]
    ]) &&
      !(await ui.ev(`!!${$('retry')}`)) &&
      (await ui.ev(`${card}.innerText`)).includes(L('blocker.auth.confirmToolsRan')) &&
      f5.id === 'retry-confirm' &&
      f5.ring,
    `état 5 : question, « Réessayer » retiré du pied, focus sur « Relancer » (${JSON.stringify({ buttons: s5.buttons, focus: f5 })})`
  )
  await ui.reveal(card)
  await shoot('323-v5-etat-5')
  await zoom(ui, '323-v5-etat-5-focus', $('retry-confirm'))
  // Échap : la question se ferme, le focus revient à « Réessayer ».
  await ui.press('Escape')
  await ui.waitFor(`!${$('retry-confirm')}`)
  const fBack = await focus(ui)
  check(
    fBack.id === 'retry',
    `état 5, Échap : focus rendu à « Réessayer » (${JSON.stringify(fBack)})`
  )
  await shoot('323-v5-etat-5-echap')
  await zoom(ui, '323-v5-etat-5-echap-focus', $('retry'))

  // État 6 : « Réessayer », puis « Relancer ».
  await ui.enter()
  await ui.waitFor(`!!${$('retry-confirm')}`)
  await ui.enter()
  await ui.waitFor(`!${card}`, 30000)
  await ui.ready()
  const line = L('agentHost.modelChanged', { model: chosenName })
  await ui.waitFor(
    `[...document.querySelectorAll('[data-testid=notice-model-changed]')].some((n) => n.textContent === ${JSON.stringify(line)} && n.getAttribute('role') === 'status')`
  )
  const f6 = await focus(ui)
  check(
    f6.id === 'composer-input' &&
      !(await ui.ev(
        `document.querySelector('.scroll').innerText.includes(${JSON.stringify(L('agentHost.modelChangedResent', { model: chosenName }))})`
      )),
    `état 6 : ligne « ${line} » annoncée, sans « Message renvoyé », focus dans la saisie (${JSON.stringify(f6)})`
  )
  await ui.waitFor(
    `document.querySelector('.scroll').innerText.includes('Ce modèle a encore du quota')`
  )
  await shoot('323-v5-etat-6')
}

/** États 3 et 6 quand le modèle est choisi par la puce de la saisie, puis un nouveau message. */
export async function cardComposerChip(ui, shoot) {
  await ui.ready()
  await ui.send('Ajoute une section Installation au README')
  await ui.waitFor(`!!${card}`, 30000)
  await ui.click(`document.querySelector('form.composer [data-testid=model-chip]')`)
  await ui.waitFor(`!!${$('control-model-factice-precis')}`)
  await ui.click($('control-model-factice-precis'))
  const prefix = L('blocker.auth.modelChosen', { model: '§' }).split('§')[0]
  await ui.waitFor(
    `${text(`${card}?.querySelector('.pc-title')`)}.startsWith(${JSON.stringify(prefix)})`
  )
  const s3 = await cardState(ui)
  check(
    s3.placeholder === L('composer.placeholder.modelChosen') && !s3.inputDisabled,
    `puce de la saisie : état 3 (${JSON.stringify(s3)})`
  )
  await shoot('323-v5-puce-saisie-etat-3')
  // Un nouveau message part avec le modèle choisi et ferme la carte.
  await ui.send('Autre chose, plutôt')
  await ui.waitFor(`!${card}`, 30000)
  await ui.ready()
  const chosenName = s3.title.slice(prefix.length)
  await ui.waitFor(
    `[...document.querySelectorAll('[data-testid=notice-model-changed]')].some((n) => n.textContent === ${JSON.stringify(L('agentHost.modelChanged', { model: chosenName }))})`
  )
  check(
    true,
    'puce de la saisie : un nouveau message ferme la carte, « Modèle changé » dans le fil'
  )
  await shoot('323-v5-nouveau-message')
}

/** État 3 quand le modèle est choisi par la puce de l'onglet Session ; le refusé ramène à l'état 1. */
export async function cardSessionChip(ui, shoot) {
  await ui.ready()
  await ui.send('Ajoute une section Installation au README')
  await ui.waitFor(`!!${card}`, 30000)
  const chip = `document.querySelector('[data-testid=session-environment] [data-testid=model-chip]')`
  await ui.click(chip)
  await ui.waitFor(`!!${$('control-model-factice-precis')}`)
  await ui.click($('control-model-factice-precis'))
  const prefix = L('blocker.auth.modelChosen', { model: '§' }).split('§')[0]
  await ui.waitFor(
    `${text(`${card}?.querySelector('.pc-title')`)}.startsWith(${JSON.stringify(prefix)})`
  )
  check(true, 'puce de Session : état 3')
  await shoot('323-v5-puce-session-etat-3')
  // Reprendre le modèle refusé ramène à l'état 1.
  await ui.click(chip)
  await ui.waitFor(`!!${$('control-model-factice-rapide')}`)
  await ui.click($('control-model-factice-rapide'))
  await ui.waitFor(
    `!${text(`${card}?.querySelector('.pc-title')`)}.startsWith(${JSON.stringify(prefix)})`
  )
  check(
    (await ui.ev(`${$('auth-choose-model')}.textContent`)).includes(L('blocker.auth.chooseModel')),
    'le modèle refusé repris : retour à l’état 1'
  )
}

/** Mesure de la liste ouverte : lignes, lignes visibles, côté, écarts, fondus, gouttière. */
const measureList = (ui) =>
  ui.ev(`(() => {
    const menu = ${$('model-menu-content')}
    const r = menu.getBoundingClientRect()
    const c = ${card}.getBoundingClientRect()
    const b = ${$('auth-choose-model')}.getBoundingClientRect()
    const list = menu.querySelector('.model-list')
    const rows = [...menu.querySelectorAll('[role=option]')]
    const box = list.getBoundingClientRect()
    const visible = rows.filter((o) => { const q = o.getBoundingClientRect(); return q.top >= box.top - 1 && q.bottom <= box.bottom + 1 }).length
    // Part visible de la première ligne coupée (revue v5 : une demi-ligne dépasse).
    const cutRow = rows.find((o) => { const q = o.getBoundingClientRect(); return q.bottom > box.bottom + 1 && q.top < box.bottom })
    const partial = cutRow ? (box.bottom - cutRow.getBoundingClientRect().top) / cutRow.getBoundingClientRect().height : 0
    const wrap = menu.querySelector('.model-list-wrap')
    return {
      rows: rows.length, visible, side: menu.dataset.side,
      belowButton: r.top - b.bottom, aboveCard: c.top - r.bottom, top: r.top, bottom: innerHeight - r.bottom,
      fadeTop: wrap.hasAttribute('data-fade-top'), fadeBottom: wrap.hasAttribute('data-fade-bottom'),
      gutter: list.offsetWidth - list.clientWidth,
      partial: Math.round(partial * 100) / 100
    }
  })()`)

/** Ouvre la liste depuis la carte au clavier, et attend deux images (placement, fondus). */
async function openList(ui) {
  await ui.ev(`${$('auth-choose-model')}.focus()`)
  await ui.enter()
  await ui.waitFor(`!!${$('model-menu-content')}`)
  await ui.frames()
}

/**
 * Redimensionne la vraie fenêtre (`BrowserWindow.setContentSize` dans le main, lancé avec
 * `--inspect`), pas une émulation, et attend que la page ait cette taille. Faux sinon.
 */
async function realWindowSize(ui, width, height) {
  // Une émulation laissée par l'audit des largeurs masquerait la vraie taille.
  await ui.cdp('Emulation.clearDeviceMetricsOverride')
  const main = await mainProcess()
  try {
    await main.evaluate(`(() => {
      const w = require('electron').BrowserWindow.getAllWindows()
        .find((w) => !w.isDestroyed() && w.isVisible() && !w.getParentWindow())
      w.setContentSize(${width}, ${height})
      return true
    })()`)
    await ui.waitFor(`innerWidth === ${width} && innerHeight === ${height}`, 5000)
    await ui.frames()
    return true
  } catch (error) {
    const seen = await ui.ev('[innerWidth, innerHeight].join(" × ")')
    console.log(`fenêtre réelle non redimensionnée (${seen}) : ${error.message}`)
    return false
  } finally {
    main.close()
  }
}

/**
 * Huit modèles, carte en bas : sous le bouton quand 4 lignes y tiennent ; fenêtre plus basse,
 * au-dessus de la carte ; fondus selon le défilement ; puis l'état 7.
 */
export async function cardEightModels(ui, shoot) {
  await ui.ready()
  await ui.send('Ajoute un test')
  await ui.waitFor(`!!${card}`, 30000)
  const [w, h] = await ui.ev('[innerWidth, innerHeight]')
  // Fenêtre d'origine : 4 lignes tiennent sous le bouton.
  await openList(ui)
  const below = await measureList(ui)
  check(
    below.rows >= 8 &&
      below.side === 'bottom' &&
      below.visible >= 4 &&
      below.belowButton >= 0 &&
      below.bottom >= 11.5 &&
      !below.fadeTop &&
      below.fadeBottom === below.visible < below.rows &&
      below.gutter > 0 &&
      below.partial >= 0.4 &&
      below.partial <= 0.6,
    `liste à ${below.rows} modèles, place sous le bouton : dessous, ≥ 4 lignes, 12 px du bas, fondus justes, gouttière (${JSON.stringify(below)})`
  )
  await shoot('323-v5-liste-8-dessous')
  // Défilée jusqu'au bout : fondu du haut seulement.
  await ui.ev(
    `(() => { const l = ${$('model-menu-content')}.querySelector('.model-list'); l.scrollTop = l.scrollHeight; return true })()`
  )
  await ui.waitFor(
    `${$('model-menu-content')}.querySelector('.model-list-wrap').hasAttribute('data-fade-top')`
  )
  const belowEnd = await measureList(ui)
  check(
    belowEnd.fadeTop && !belowEnd.fadeBottom,
    `liste sous le bouton, défilée au bout : fondu du haut seulement (${JSON.stringify(belowEnd)})`
  )
  await shoot('323-v5-liste-8-dessous-defilee')
  await ui.press('Escape')
  await ui.waitFor(`!${$('model-menu-content')}`)
  // Plus petite fenêtre prise en charge (800 × 500, `minWidth` / `minHeight` de
  // `renderer-windows.ts`) : la vraie fenêtre est redimensionnée par le main ; la carte et la saisie restent en bas, la liste s'ouvre toujours dessous.
  const real = await realWindowSize(ui, 800, 500)
  await openList(ui)
  const low = await measureList(ui)
  const size = await ui.ev('[innerWidth, innerHeight]')
  check(
    real &&
      size[0] === 800 &&
      size[1] === 500 &&
      low.side === 'bottom' &&
      low.visible >= 4 &&
      low.bottom >= 11.5 &&
      low.belowButton >= 0 &&
      low.partial >= 0.4 &&
      low.partial <= 0.6,
    `plus petite fenêtre (vraie fenêtre ${size.join(' × ')}) : sous le bouton, ≥ 4 lignes entières et une demie, 12 px du bas (${JSON.stringify(low)})`
  )
  await shoot('323-v5-liste-fenetre-min')
  await zoom(ui, '323-v5-liste-demi-ligne', $('model-menu-content'))
  await ui.press('Escape')
  await ui.waitFor(`!${$('model-menu-content')}`)
  await realWindowSize(ui, w, h)
  // Moins de 4 lignes sous le bouton : condition simulée (cadre de saisie masqué, la carte descend
  // au bas de la fenêtre), la mise en page réelle laissant toujours ≈ 270 px sous le bouton.
  await ui.ev(
    `(() => { const s = document.createElement('style'); s.id = 'e2e-sim-peu-de-place'; s.textContent = '.composer-dock > .composer { display: none !important }'; document.head.append(s); return true })()`
  )
  await ui.frames()
  await openList(ui)
  const above = await measureList(ui)
  check(
    above.side === 'top' &&
      above.visible >= 4 &&
      above.aboveCard >= 0 &&
      above.top >= 12 &&
      !above.fadeTop &&
      above.fadeBottom === above.visible < above.rows,
    `peu de place dessous : au-dessus de la carte (sans la couvrir), ≥ 4 lignes, 12 px du haut, fondus justes (${JSON.stringify(above)})`
  )
  await shoot('323-v5-liste-8-dessus-non-defilee')
  // Défilée jusqu'au bout : fondu du haut seulement.
  if (above.visible < above.rows) {
    await ui.ev(
      `(() => { const l = ${$('model-menu-content')}.querySelector('.model-list'); l.scrollTop = l.scrollHeight; return true })()`
    )
    await ui.waitFor(
      `${$('model-menu-content')}.querySelector('.model-list-wrap').hasAttribute('data-fade-top')`
    )
    const scrolled = await measureList(ui)
    check(
      scrolled.fadeTop && !scrolled.fadeBottom,
      `liste défilée au bout : fondu du haut seulement (${JSON.stringify(scrolled)})`
    )
    await shoot('323-v5-liste-8-dessus-defilee')
    await ui.ev(
      `(() => { const l = ${$('model-menu-content')}.querySelector('.model-list'); l.scrollTop = 0; l.focus(); return true })()`
    )
  }
  await ui.ev(`(() => { document.getElementById('e2e-sim-peu-de-place').remove(); return true })()`)
  await ui.frames()
  // État 7 : Entrée sur le premier modèle disponible (indisponible, sans outil) : renvoi d'office.
  await ui.enter()
  await ui.waitFor(`!${card}`, 30000)
  await ui.ready()
  await ui.waitFor(
    `[...document.querySelectorAll('[data-testid=notice-model-changed]')].some((n) => n.getAttribute('role') === 'status' && n.textContent.startsWith(${JSON.stringify(L('agentHost.modelChangedResent', { model: '§' }).split('§')[0])}))`
  )
  const f7 = await focus(ui)
  check(
    f7.id === 'composer-input',
    `état 7 : renvoyé d’office, annoncé, focus dans la saisie (${JSON.stringify(f7)})`
  )
  await shoot('323-v5-etat-7')
}

/**
 * Le menu de modèles ouvert, hors de la carte : hauteur, défilement, demi-ligne, fondus. En
 * valeurs de mise en page (`offset*`, `scrollTop`) : l'animation d'ouverture (`menu-in`, une
 * échelle) fausserait les rectangles ; on l'attend quand même finie.
 */
async function measureMenu(ui) {
  await ui.waitFor(`${$('model-menu-content')}.getAnimations().length === 0`)
  return ui.ev(`(() => {
    const menu = ${$('model-menu-content')}
    const list = menu.querySelector('.model-list')
    const end = list.scrollTop + list.clientHeight
    const rows = [...menu.querySelectorAll('[role=option]')]
    const cutRow = rows.find((o) => o.offsetTop < end - 1 && o.offsetTop + o.offsetHeight > end + 1)
    const partial = cutRow ? (end - cutRow.offsetTop) / cutRow.offsetHeight : 0
    const wrap = menu.querySelector('.model-list-wrap')
    const r = menu.getBoundingClientRect()
    return {
      height: menu.offsetHeight,
      rows: rows.length,
      scrolls: list.scrollHeight > list.clientHeight + 1,
      partial: Math.round(partial * 100) / 100,
      fadeTop: wrap.hasAttribute('data-fade-top'),
      fadeBottom: wrap.hasAttribute('data-fade-bottom'),
      top: r.top,
      bottom: innerHeight - r.bottom
    }
  })()`)
}

/**
 * Le fondu commun hors de la carte (revue v5-revue), liste avec recherche (`fixedMenu`) : demi-ligne
 * et fondu, hauteur du menu fixe pendant la frappe.
 */
export async function chipLists(ui, shoot) {
  await ui.ready()
  // Liste avec recherche (plus de dix modèles).
  await ui.click(ui.$('model-chip'))
  await ui.waitFor(`!!${$('model-search')}`)
  await ui.frames()
  const open = await measureMenu(ui)
  check(
    open.scrolls && open.partial >= 0.4 && open.partial <= 0.6 && open.fadeBottom && !open.fadeTop,
    `puce de la saisie, liste avec recherche (${open.rows} modèles) : demi-ligne sous le dernier modèle entier, fondu du bas (${JSON.stringify(open)})`
  )
  await shoot('323-v5-puce-recherche')
  const heights = [open.height]
  for (const letter of ['a', 'l', 'p']) {
    await ui.type(letter)
    await ui.frames()
    heights.push((await measureMenu(ui)).height)
  }
  const typed = await measureMenu(ui)
  check(
    heights.every((x) => Math.abs(x - heights[0]) <= 0.5),
    `liste avec recherche : hauteur du menu fixe pendant la frappe (${heights.join(' → ')} px, ${typed.rows} modèle(s) trouvé(s))`
  )
  await shoot('323-v5-puce-recherche-frappe')
  await ui.press('Escape')
  await ui.waitFor(`!${$('model-menu-content')}`)
}

/** Le fondu commun hors de la carte, liste sans recherche qui défile (dix modèles). */
export async function chipScroll(ui, shoot) {
  await ui.ready()
  await ui.click(ui.$('model-chip'))
  await ui.waitFor(`!!${$('model-menu-content')}`)
  await ui.frames()
  const m = await measureMenu(ui)
  check(
    m.rows <= 10 &&
      m.scrolls &&
      m.partial >= 0.4 &&
      m.partial <= 0.6 &&
      m.fadeBottom &&
      m.top >= 11.5 &&
      m.bottom >= 11.5,
    `puce de la saisie, liste sans recherche (${m.rows} modèles) : elle défile, demi-ligne, fondu du bas, 12 px des bords (${JSON.stringify(m)})`
  )
  await shoot('323-v5-puce-saisie-liste-defile')
  await zoom(ui, '323-v5-puce-saisie-demi-ligne', $('model-menu-content'))
  await ui.press('Escape')
  await ui.waitFor(`!${$('model-menu-content')}`)
}
