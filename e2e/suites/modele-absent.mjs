import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  L,
  LANG,
  M,
  MAIN_PORT,
  captures,
  NEUTRAL_AGENT_ENV,
  check,
  mainProcess,
  withApp
} from '../lib.mjs'
import { withPalette } from '../palette.mjs'

/**
 * Modèle courant absent de la liste annoncée par l'agent (fiche 314), avec l'agent factice :
 * - conversation, `modele-courant-absent` : l'agent prend `openai/gpt-5.6`, que sa liste n'a pas ;
 *   avis dans le fil, puce « Modèle à choisir », Entrée n'envoie rien et ouvre la liste, le texte
 *   reste ; un modèle choisi, le message part ;
 * - conversation, `modele-courant-absent-apres-maj` : le modèle devient absent en plein tour
 *   (`config_option_update`) ; le message suivant attend un choix ;
 * - conversation, `modele-indisponible` : le modèle par défaut refusé au tour (fiche 259), carte
 *   « Modèle refusé », un autre modèle renvoie le message ;
 * - accueil, essai : modèle absent (aucun message, choix d'un modèle, l'essai repart et répond) ;
 *   modèle par défaut refusé au tour (carte, autre modèle, l'essai répond).
 * Captures `314-*`.
 */
export async function modeleAbsentSuite(scheme) {
  console.log(`\n— Modèle courant absent de la liste de l’agent (${scheme})`)
  await withApp(scheme, missingAtStart, undefined, 'modele-courant-absent')
  // L'avis arrive pendant le tour (pause du scénario) : bouton grisé avec sa raison (liste I6).
  await withApp(
    scheme,
    (ui) => missingAfterUpdate(ui, scheme),
    undefined,
    'modele-courant-absent-apres-maj-lent'
  )
  await withApp(scheme, refusedAtTurn, undefined, 'modele-indisponible')
  await notOfferedAfterRelaunch(scheme)
  await onboardingTrial(scheme, 'modele-courant-absent', trialMissing)
  await onboardingTrial(scheme, 'modele-indisponible', trialRefused)
}

const ABSENT = 'openai/gpt-5.6'
const AGENT = () => L('profiles.mock.label')
const noticeText = () => L('agentHost.modelMissing', { agent: AGENT(), model: ABSENT })
const midTurnText = () => L('agentHost.modelMissingMidTurn', { agent: AGENT(), model: ABSENT })
const inThread = (text) =>
  `document.querySelector('.scroll')?.innerText.includes(${JSON.stringify(text)})`
const chipToChoose = (ui) => `${ui.$('model-chip')}?.dataset.toChoose === 'true'`
const users = `document.querySelectorAll('.msg-user').length`

/** Entrée dans la saisie, le texte tapé ; rien ne doit partir. */
async function tryToSend(ui, text) {
  await ui.ev(`${ui.$('composer-input')}.focus()`)
  await ui.type(text)
  // Texte tapé, modèle à choisir : le bouton n'a pas la teinte d'un envoi (seconde revue, C).
  const send = await ui.ev(
    `(() => { const b = ${ui.$('send')}; const s = getComputedStyle(b); return { cls: b.className, image: s.backgroundImage, color: s.backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() } })()`
  )
  check(
    send.cls.includes('to-choose') && send.image === 'none',
    `bouton d’envoi à la teinte de la puce, pas d’un envoi (${JSON.stringify(send)})`
  )
  await ui.enter()
  await ui.waitFor(`!!${ui.$('model-menu-content')}`)
  check(
    (await ui.ev(`${ui.$('composer-input')}.value`)) === text,
    'envoi retenu : le texte reste dans la saisie'
  )
}

async function missingAtStart(ui) {
  await ui.ready()
  await ui.waitFor(chipToChoose(ui))
  // Conversation sans message : l'avis sur l'accueil, au-dessus de la saisie (chasse de la 1.4).
  await ui.waitFor(
    `!!${ui.$('welcome-notices')}?.innerText.includes(${JSON.stringify(noticeText().slice(0, 40))})`
  )
  check(
    (await ui.ev(`${ui.$('model-chip')}.innerText`)).includes(L('sessionSettings.modelToChoose')),
    'puce « Modèle à choisir »'
  )
  await ui.shot('314-1-avis-et-puce')
  await tryToSend(ui, 'Ajoute un test')
  check((await ui.ev(users)) === 0, 'modèle à choisir : aucun message parti')
  await ui.shot('314-2-envoi-retenu-liste')
  await ui.click(ui.$('control-model-interne/qwen3-32b'))
  await ui.waitFor(`!(${chipToChoose(ui)})`)
  await ui.enter()
  await ui.waitFor(`${users} === 1`)
  await ui.ready()
  await ui.waitFor(inThread(M('Réponse du modèle choisi.')))
  await ui.shot('314-3-modele-choisi-reponse')
}

/**
 * Chasse de la 1.4 : Qwen3 32B choisi avec `modele-courant-absent`, puis Bobine relancée avec
 * l'agent factice ordinaire, qui ne le propose pas. L'avis dit le geste qui existe (la liste des
 * modèles, avec son bouton), et l'accueil reste : suggestions et saisie, l'avis au-dessus de la
 * saisie, rien ne bouge quand il arrive ou part. Puis deux avis à la fois (modèle retenu plus
 * proposé et modèle courant absent), en petite hauteur aussi ; au premier message, le fil, avis à
 * leur place. Les captures précèdent les vérifications : jouées sur l'ancienne version, elles
 * donnent l'« avant ».
 */
async function notOfferedAfterRelaunch(scheme) {
  // Repère : la place de la saisie sur l'accueil d'une conversation sans avis.
  let composerTop = 0
  await withApp(scheme, async (ui) => {
    await ui.ready()
    await ui.frames()
    check((await ui.ev(welcomeNotices)) === 0, 'repère : accueil sans avis')
    composerTop = (await ui.ev(composerBox)).top
  })
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-'))
  await withApp(scheme, pickQwen, userData, 'modele-courant-absent')
  // Cinq modèles de plus chez l'agent : une liste longue, ouverte en bas de fenêtre (liste I3).
  const many =
    'p/alpha=Fournisseur/Alpha,p/beta=Fournisseur/Beta,p/gamma=Fournisseur/Gamma,p/delta=Fournisseur/Delta,p/epsilon=Fournisseur/Epsilon'
  await withApp(scheme, (ui) => oneNotice(ui, scheme, composerTop), userData, 'demo', {
    MOCK_MODELS: many
  })
  await withApp(
    scheme,
    (ui) => twoNotices(ui, scheme, composerTop),
    userData,
    'modele-courant-absent'
  )
  // Liste avec recherche (plus de 10 modèles), en bas de fenêtre : même fondu, même demi-ligne.
  const fourteen = Array.from({ length: 12 }, (_, i) => `p/m${i}=Fournisseur/Modèle ${i + 1}`).join(
    ','
  )
  await withApp(scheme, (ui) => searchableList(ui, scheme), undefined, 'demo', {
    MOCK_MODELS: fourteen
  })
}

/** Liste de la puce avec recherche, fenêtre basse (fiche 323 reprise par la 314). */
async function searchableList(ui, scheme) {
  await ui.ready()
  await ui.viewport(1100, 470)
  await ui.click(ui.$('model-chip'))
  await ui.waitFor(`!!${ui.$('model-search')}`)
  await ui.frames()
  const box = await ui.ev(
    `(() => { const m = ${ui.$('model-menu-content')}; const r = m.getBoundingClientRect(); const list = m.querySelector('.model-list'); return { top: Math.round(r.top), bottom: Math.round(innerHeight - r.bottom), faded: list.parentElement.hasAttribute('data-fade-bottom'), half: [...list.querySelectorAll('[role=option]')].some((o) => { const t = o.offsetTop - list.scrollTop; return t < list.clientHeight && t + o.offsetHeight > list.clientHeight + 1 }) } })()`
  )
  console.log(`  liste avec recherche : ${JSON.stringify(box)}`)
  check(
    box.top >= 12 && box.bottom >= 12 && box.faded && box.half,
    `liste avec recherche : dans l’écran, fondu et demi-ligne (${JSON.stringify(box)})`
  )
  await ui.shot('314-23-liste-recherche')
  await zoomShot(ui, scheme, '314-23-liste-recherche-zoom', ui.$('model-menu-content'), 4)
  await ui.key('Escape')
  await ui.viewport(0)
}

const welcomeNotices = `document.querySelectorAll('.welcome .notice').length`
const composerBox = `(() => { const c = document.querySelector('.welcome .composer'); if (!c) return { top: -1, bottom: -1 }; const r = c.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) } })()`
const noticeWith = (text) =>
  `[...document.querySelectorAll('.notice')].find((n) => n.innerText.includes(${JSON.stringify(text)}))`

/** Capture dans le mode, puis dans sa variante Aurore. */
async function shots(ui, scheme, name) {
  await ui.shot(name)
  await withPalette(ui, scheme === 'dark' ? 'auroraNight' : 'aurora', async () => {
    await ui.frames()
    await ui.shot(`${name}-aurore`)
  })
}

async function pickQwen(ui) {
  await ui.ready()
  await ui.waitFor(chipToChoose(ui))
  await ui.click(ui.$('model-chip'))
  await ui.click(ui.$('control-model-interne/qwen3-32b'))
  await ui.waitFor(`!(${chipToChoose(ui)})`)
}

/** Bords d'une carte d'avis et du cadre de la saisie (revue UI : mêmes bords). */
const edges = (card) =>
  `(() => { const c = ${card}.getBoundingClientRect(); const s = document.querySelector('.composer').getBoundingClientRect(); return { left: Math.round(c.left - s.left), right: Math.round(s.right - c.right) } })()`
/** Le bouton d'un avis sous son texte, aligné sur lui (avis étroit, revue UI). */
const buttonBelow = (card) =>
  `(() => { const n = ${card}; const t = n.querySelector(':scope > span').getBoundingClientRect(); const b = n.querySelector('[data-testid="notice-choose-model"]').getBoundingClientRect(); return { width: Math.round(n.getBoundingClientRect().width), below: b.top >= t.bottom - 1, aligned: Math.abs(b.left - t.left) <= 1 } })()`
const buttons = `document.querySelectorAll('[data-testid="notice-choose-model"]').length`
/** Capture agrandie (×3) d'un élément et de ses abords : anneau de focus, bouton grisé. */
async function zoomShot(ui, scheme, name, selector, margin = 16) {
  const box = await ui.ev(
    `(() => { const r = ${selector}.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`
  )
  const clip = {
    x: Math.max(0, box.x - margin),
    y: Math.max(0, box.y - margin),
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
    scale: 3
  }
  const shot = await ui.cdp('Page.captureScreenshot', { format: 'png', clip })
  const file = `${LANG === 'fr' ? '' : `${LANG}-`}${name}-${scheme}.png`
  writeFileSync(join(captures, file), Buffer.from(shot.result.data, 'base64'))
}

/** Contraste WCAG du texte d'un élément sur son fond (couleurs calculées). */
const contrastOf = (selector) =>
  `(() => { const el = ${selector}; const parse = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number); const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }; let bg = el; while (bg && getComputedStyle(bg).backgroundColor.match(/[\\d.]+/g)?.[3] === '0') bg = bg.parentElement; const a = lum(parse(getComputedStyle(el).color)); const b = lum(parse(getComputedStyle(bg).backgroundColor)); return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 })()`
/** Élément qui a le focus, décrit pour le rapport. */
const focused = `(() => { const e = document.activeElement; return e ? (e.dataset.testid || e.getAttribute('role') || e.tagName.toLowerCase()) : 'aucun' })()`

/** La liste des modèles ouverte : celle de la puce de la saisie, dans la colonne du fil. */
async function menuOnChip(ui) {
  await ui.waitFor(`!!${ui.$('model-menu-content')}`)
  const box = await ui.ev(
    `(() => { const m = ${ui.$('model-menu-content')}.getBoundingClientRect(); const chip = ${ui.$('model-chip')}.getBoundingClientRect(); const col = document.querySelector('.composer').getBoundingClientRect(); return { inside: m.left >= col.left - 1 && m.right <= col.right + 1, nearChip: Math.abs(m.right - chip.right) <= 40 || Math.abs(m.left - chip.left) <= 40 } })()`
  )
  check(box.inside, `liste des modèles dans la colonne de la saisie (${JSON.stringify(box)})`)
  check(box.nearChip, `liste des modèles ancrée sur la puce de la saisie (${JSON.stringify(box)})`)
}

/** Un avis : l'accueil reste, la saisie à la place qu'elle a sans avis. */
async function oneNotice(ui, scheme, composerTop) {
  await ui.ready()
  const card = noticeWith('Qwen3 32B')
  await ui.waitFor(`!!${card}`)
  await ui.frames()
  await shots(ui, scheme, '314-10-un-avis-accueil')
  const text = await ui.ev(`${card}.innerText`)
  check(!text.includes(L('settings.title')), `avis : pas de réglage introuvable (${text})`)
  check(
    (await ui.ev(`${card}.querySelector('[data-testid="notice-choose-model"]')?.innerText`)) ===
      L('transcript.notice.chooseModel'),
    'un modèle en cours : « Choisir un autre modèle »'
  )
  check(
    await ui.ev(`!!${ui.$('welcome')} && !!${ui.$('suggestions')}`),
    'avis seul : l’accueil et ses suggestions restent'
  )
  check((await ui.ev(welcomeNotices)) === 1, 'l’avis est dans l’accueil')
  const top = (await ui.ev(composerBox)).top
  check(
    top === composerTop,
    `un avis : la saisie à sa place (${top} px, sans avis ${composerTop} px)`
  )
  const side = await ui.ev(edges(card))
  check(
    side.left === 0 && side.right === 0,
    `avis aux bords de la saisie (${JSON.stringify(side)})`
  )
  // Panneau latéral ouvert : l'avis étroit, son bouton sous le texte.
  const opened = !(await ui.ev(`!!${ui.$('side-panel')}`))
  if (opened) await ui.click(ui.$('panel-toggle'))
  await ui.waitFor(`!!${ui.$('side-panel')}`)
  await ui.frames()
  await shots(ui, scheme, '314-15-un-avis-panneau-ouvert')
  // Panneau agrandi (liste I2) : il couvre la conversation ; rétréci, l'avis revient entier.
  await ui.click(ui.$('panel-maximize'))
  await ui.waitFor(`!!document.querySelector('.side-panel.maximized')`)
  await ui.frames()
  await shots(ui, scheme, '314-18-un-avis-panneau-agrandi')
  await ui.click(ui.$('panel-maximize'))
  await ui.waitFor(`!document.querySelector('.side-panel.maximized')`)
  await ui.frames()
  check(
    await ui.ev(`${card}.scrollWidth <= ${card}.clientWidth`),
    'panneau rétréci : l’avis entier'
  )
  {
    // Panneau à 340 px (liste I2).
    const pw = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
    const g = await ui.ev(
      `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
    )
    await ui.drag(g, { x: g.x + (pw - 340), y: g.y })
    await ui.frames()
    await ui.shot('314-18-un-avis-p340')
    const flat = await ui.ev(`${card}.scrollWidth <= ${card}.clientWidth`)
    check(flat, 'panneau à 340 px : l’avis entier')
    const g2 = await ui.ev(
      `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
    )
    const now = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
    await ui.drag(g2, { x: g2.x - (pw - now), y: g2.y })
    await ui.frames()
  }
  const narrow = await ui.ev(buttonBelow(card))
  check(
    narrow.width > 600 || (narrow.below && narrow.aligned),
    `avis étroit : le bouton sous le texte, aligné (${JSON.stringify(narrow)})`
  )
  // Panneau élargi (une fenêtre étroite le replie) : l'avis sous 520 px, le bouton sous le texte.
  const panelWidth = () => ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  const grip = () =>
    ui.ev(
      `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
    )
  const before = await panelWidth()
  const from = await grip()
  await ui.drag(from, { x: from.x - (560 - before), y: from.y })
  await ui.frames()
  await shots(ui, scheme, '314-17-un-avis-etroit')
  const slim = await ui.ev(buttonBelow(card))
  check(
    await ui.ev(`${card}.scrollWidth <= ${card}.clientWidth`),
    'avis étroit : rien ne déborde de côté'
  )
  check(
    slim.width < 520 && slim.below && slim.aligned,
    `avis sous 520 px : le bouton sous le texte, aligné (${JSON.stringify(slim)})`
  )
  // Largeur d'avant : les captures suivantes ne changent pas.
  const back = await grip()
  await ui.drag(back, { x: back.x + ((await panelWidth()) - before), y: back.y })
  await ui.frames()
  if (opened) {
    await ui.click(ui.$('panel-toggle'))
    await ui.waitFor(`!${ui.$('side-panel')}`)
  }
  await ui.frames()
  // Largeurs de fenêtre (liste I2) : rien ne sort du cadre, rien n'est coupé.
  for (const width of [640, 760, 820]) {
    await ui.viewport(width, 820)
    await ui.frames()
    await ui.shot(`314-18-un-avis-${width}`)
    const fit = await ui.ev(
      `(() => { const n = ${card}; const r = n.getBoundingClientRect(); return { inside: r.left >= 0 && r.right <= innerWidth, flat: n.scrollWidth <= n.clientWidth, button: !!n.querySelector('[data-testid="notice-choose-model"]') } })()`
    )
    check(
      fit.inside && fit.flat && fit.button,
      `fenêtre ${width} px : l’avis entier (${JSON.stringify(fit)})`
    )
  }
  await ui.viewport(0)
  // Clavier (liste I5) : Maj+Tab depuis la saisie jusqu'au bouton, Entrée ouvre la liste, Échap la
  // ferme ; le focus revient au bouton, anneau visible.
  const noticeButton = `${card}.querySelector('[data-testid="notice-choose-model"]')`
  // Le contrôle qui précède le bouton dans l'ordre du clavier, puis une vraie touche Tab.
  await ui.ev(
    `(() => { const all = [...document.querySelectorAll('button, [href], input, textarea, select, [tabindex]')].filter((e) => e.tabIndex >= 0 && !e.disabled && e.getClientRects().length); const at = all.indexOf(${noticeButton}); all[at - 1].focus() })()`
  )
  await ui.press('Tab')
  const ring = () =>
    ui.ev(
      `(() => { const e = document.activeElement; return { on: e?.dataset.testid ?? e?.tagName, visible: !!e?.matches(':focus-visible'), outline: getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth } })()`
    )
  const reached = await ring()
  console.log(`  focus au clavier : ${JSON.stringify(reached)}`)
  check(
    reached.on === 'notice-choose-model' && reached.visible,
    `Maj+Tab : le bouton de l’avis, anneau visible (${JSON.stringify(reached)})`
  )
  await ui.frames()
  await zoomShot(ui, scheme, '314-20-focus-bouton-zoom', noticeButton)
  await ui.enter()
  await menuOnChip(ui)
  const inMenu = await ui.ev(`${ui.$('model-menu-content')}.contains(document.activeElement)`)
  check(inMenu, `liste ouverte au clavier : le focus dans la liste (${await ui.ev(focused)})`)
  await ui.key('Escape')
  await ui.waitFor(`!${ui.$('model-menu-content')}`)
  await ui.frames()
  const returned = await ring()
  console.log(`  focus après Échap : ${JSON.stringify(returned)}`)
  check(
    returned.on === 'notice-choose-model' && returned.visible,
    `Échap : le focus revient au bouton de l’avis, anneau visible (${JSON.stringify(returned)})`
  )
  await zoomShot(ui, scheme, '314-20-focus-apres-echap-zoom', noticeButton)
  // Liste longue (7 modèles) ouverte en bas de fenêtre (liste I3) : à 12 px au moins des bords.
  await ui.viewport(1100, 470)
  await ui.click(ui.$('notice-choose-model'))
  await menuOnChip(ui)
  await ui.shot('314-19-liste-bas-7-choix')
  const low = await ui.ev(
    `(() => { const m = ${ui.$('model-menu-content')}; const r = m.getBoundingClientRect(); const c = ${ui.$('model-chip')}.getBoundingClientRect(); const list = m.querySelector('.model-list'); return { n: m.querySelectorAll('[data-testid^="control-model-"]').length, above: Math.round(c.top), belowRoom: Math.round(innerHeight - c.bottom), side: r.bottom <= c.top ? 'top' : r.top >= c.bottom ? 'bottom' : 'over', top: Math.round(r.top), bottom: Math.round(innerHeight - r.bottom), left: Math.round(r.left), right: Math.round(innerWidth - r.right), scrolls: list.scrollHeight > list.clientHeight, faded: list.parentElement.hasAttribute('data-fade-bottom') || list.parentElement.hasAttribute('data-fade-top'), half: [...list.querySelectorAll('[role=option]')].some((o) => { const t = o.offsetTop - list.scrollTop; return t < list.clientHeight && t + o.offsetHeight > list.clientHeight + 1 }) } })()`
  )
  console.log(`  liste longue : ${JSON.stringify(low)}`)
  const bigger = low.above >= low.belowRoom ? 'top' : 'bottom'
  check(
    low.n >= 5 && low.side === bigger,
    `liste longue : ouverte du côté où il y a le plus de place (${JSON.stringify(low)})`
  )
  check(
    low.top >= 12 && low.bottom >= 12 && low.left >= 12 && low.right >= 12,
    `liste longue : à 12 px au moins des bords (${JSON.stringify(low)})`
  )
  // Fondu commun de la fiche 323 : fondu au bord, dernière ligne coupée à mi-hauteur.
  check(low.half, `liste longue : une ligne coupée à mi-hauteur (${JSON.stringify(low)})`)
  check(
    !low.scrolls || low.faded,
    `liste longue qui défile : le bord à lire s’estompe (${JSON.stringify(low)})`
  )
  await zoomShot(ui, scheme, '314-19-liste-bas-zoom', ui.$('model-menu-content'), 4)
  await ui.key('Escape')
  await ui.waitFor(`!${ui.$('model-menu-content')}`)
  await ui.viewport(0)
  await ui.click(ui.$('notice-choose-model'))
  await menuOnChip(ui)
  await shots(ui, scheme, '314-11-avis-liste-ouverte')
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(
    `${ui.$('model-chip')}?.innerText.includes(${JSON.stringify(M('Factice précis'))})`
  )
  // Le focus quitte l'avis pour la saisie : le choix est annoncé (revue UI v4).
  const live = await ui.ev(
    `(() => { const l = ${ui.$('model-chosen-live')}; return { text: l.innerText.trim(), polite: l.getAttribute('aria-live'), focus: document.activeElement?.dataset.testid } })()`
  )
  check(
    live.polite === 'polite' &&
      live.text === L('transcript.notice.modelChosen', { name: M('Factice précis') }),
    `choix annoncé aux lecteurs d’écran (${JSON.stringify(live)})`
  )
  // Modèle choisi : l'avis réglé quitte l'accueil (il reste, comme trace, dans le fil).
  await ui.waitFor(`${welcomeNotices} === 0`)
  await ui.frames()
  check((await ui.ev(buttons)) === 0, 'modèle choisi : plus de bouton')
  check(
    await ui.ev(
      `getComputedStyle(document.querySelector('.welcome .greeting')).visibility === 'visible'`
    ),
    'avis réglé : la salutation revient à sa place'
  )
  check((await ui.ev(composerBox)).top === composerTop, 'avis réglé : la saisie ne bouge pas')
  await shots(ui, scheme, '314-16-avis-regle-accueil')
}

/** Deux avis : un seul bouton, lisibles, la saisie en place et à l'écran, en petite hauteur aussi. */
async function twoNotices(ui, scheme, composerTop) {
  await ui.ready()
  const first = noticeWith(M('Factice précis'))
  const last = noticeWith(ABSENT)
  await ui.waitFor(`!!${first} && !!${last}`)
  await ui.frames()
  await shots(ui, scheme, '314-12-deux-avis-accueil')
  check((await ui.ev(buttons)) === 1, 'deux avis : un seul bouton')
  check(
    (await ui.ev(`${last}.querySelector('[data-testid="notice-choose-model"]')?.innerText`)) ===
      L('transcript.notice.chooseModelNone'),
    'le bouton sur l’avis le plus récent : « Choisir un modèle » (aucun modèle en cours)'
  )
  check(
    !(await ui.ev(`!!${first}.querySelector('[data-testid="notice-choose-model"]')`)),
    'avis remplacé : en texte seul'
  )
  // Les deux textes ne se contredisent plus : l'avis remplacé ne dit plus quel modèle est pris.
  check(
    (await ui.ev(`${first}.innerText`)).trim() ===
      L('agentHost.notice.modelNotOfferedNone', { wanted: M('Factice précis'), agent: AGENT() }),
    'avis remplacé : « plus proposé », sans « modèle par défaut »'
  )
  for (const card of [first, last]) {
    const side = await ui.ev(edges(card))
    check(
      side.left === 0 && side.right === 0,
      `avis aux bords de la saisie (${JSON.stringify(side)})`
    )
  }
  await ui.viewport(1100, 470)
  await shots(ui, scheme, '314-13-deux-avis-petite-hauteur')
  const small = await ui.ev(composerBox)
  check(
    small.bottom <= (await ui.ev('innerHeight')),
    `petite hauteur : la saisie reste à l’écran (${small.bottom} px)`
  )
  // Trop hauts pour la place : le dernier avis, entier, au-dessus de la saisie ; le haut estompé ;
  // la barre de défilement à côté des cartes, jamais dessus.
  const zone = ui.$('welcome-notices')
  const fit = await ui.ev(
    `(() => { const z = ${zone}; const r = z.getBoundingClientRect(); const n = ${last}.getBoundingClientRect(); return { whole: n.top >= r.top - 1 && n.bottom <= r.bottom + 1, faded: z.classList.contains('more-above'), clear: n.right <= r.left + z.clientWidth + 0.5 } })()`
  )
  check(fit.whole, 'petite hauteur : le dernier avis se lit en entier')
  check(fit.faded, 'petite hauteur : le haut de la zone s’estompe, il reste à lire')
  check(fit.clear, 'petite hauteur : la barre de défilement ne recouvre pas les cartes')
  await ui.viewport(0)
  check((await ui.ev(welcomeNotices)) === 2, 'deux avis dans l’accueil')
  check(
    (await ui.ev(composerBox)).top === composerTop,
    'deux avis : la saisie à la même place que sans avis'
  )
  // Un modèle choisi depuis l'avis : il reste, clos ; rien ne bouge.
  await ui.click(`${last}.querySelector('[data-testid="notice-choose-model"]')`)
  await menuOnChip(ui)
  await ui.click(ui.$('control-model-interne/qwen3-32b'))
  // Un choix règle les deux avis : ils quittent l'accueil, rien ne bouge.
  await ui.waitFor(`${welcomeNotices} === 0`)
  await ui.frames()
  check((await ui.ev(buttons)) === 0, 'modèle choisi : plus de bouton')
  const closedTop = (await ui.ev(composerBox)).top
  check(
    closedTop === composerTop,
    `avis réglés : la saisie ne bouge pas (${closedTop} px, sans avis ${composerTop} px)`
  )
  // Premier message : le fil, les avis à leur place, avant le message.
  await ui.send('Bonjour')
  await ui.ready()
  await ui.waitFor(inThread(M('Réponse du modèle choisi.')))
  const order = await ui.ev(
    `[...document.querySelectorAll('.scroll .notice, .scroll .msg-user')].map((n) => n.classList.contains('notice') ? 'avis' : 'message')`
  )
  check(
    order.join(',') === 'avis,avis,message',
    `fil : les avis avant le message (${order.join(',')})`
  )
  // Dans le fil, les avis réglés : des traces neutres, au passé ; le nom du modèle, celui de la puce.
  const traces = await ui.ev(
    `[...document.querySelectorAll('.scroll [data-testid="notice-closed"]')].map((n) => n.innerText.trim())`
  )
  check(
    traces.length === 2 &&
      traces[0] === L('transcript.notice.closed.notOfferedOnly', { wanted: M('Factice précis') }) &&
      traces[1] === L('transcript.notice.closed.missing', { model: ABSENT, name: 'Qwen3 32B' }),
    `fil : deux traces au passé, « Qwen3 32B » comme la puce (${JSON.stringify(traces)})`
  )
  check(
    await ui.ev(
      `[...document.querySelectorAll('.scroll [data-testid="notice-closed"]')].every((n) => !n.querySelector('svg') && !n.classList.contains('notice-warning'))`
    ),
    'fil : traces neutres, sans triangle ni teinte d’alerte'
  )
  await shots(ui, scheme, '314-14-fil-avis-a-leur-place')
  // Contraste des traces (liste I1), dans le mode et sa variante Aurore.
  const trace = `document.querySelector('.scroll [data-testid="notice-closed"] span')`
  const ratios = { [scheme]: await ui.ev(contrastOf(trace)) }
  await withPalette(ui, scheme === 'dark' ? 'auroraNight' : 'aurora', async () => {
    await ui.frames()
    ratios[scheme === 'dark' ? 'auroraNight' : 'aurora'] = await ui.ev(contrastOf(trace))
  })
  console.log(`  contraste des traces : ${JSON.stringify(ratios)}`)
  check(
    Object.values(ratios).every((r) => r >= 4.5),
    `traces lisibles, contraste ≥ 4,5:1 (${JSON.stringify(ratios)})`
  )
  // Aller-retour (liste I7) : autre conversation, puis retour ; les traces restent closes.
  await ui.click(ui.$('new-conversation'))
  await ui.waitFor(`!!${ui.$('welcome')}`)
  await ui.click(ui.$('history-item'))
  await ui.waitFor(inThread(M('Réponse du modèle choisi.')))
  await ui.frames()
  check(
    (await ui.ev(`document.querySelectorAll('.scroll [data-testid="notice-closed"]').length`)) ===
      2 && (await ui.ev(buttons)) === 0,
    'aller-retour : les deux traces closes, aucun bouton revenu'
  )
  await ui.shot('314-14-fil-aller-retour')
  // Saisie en bas du fil : la liste s'ouvre vers le haut, à 12 px au moins du bord (liste I3).
  await ui.click(ui.$('model-chip'))
  await ui.waitFor(`!!${ui.$('model-menu-content')}`)
  const up = await ui.ev(
    `(() => { const r = ${ui.$('model-menu-content')}.getBoundingClientRect(); const c = ${ui.$('model-chip')}.getBoundingClientRect(); return { side: r.bottom <= c.top ? 'top' : 'bottom', top: Math.round(r.top) } })()`
  )
  check(
    up.side === 'top' && up.top >= 12,
    `fil : la liste s’ouvre vers le haut (${JSON.stringify(up)})`
  )
  await ui.shot('314-19-liste-fil-vers-le-haut')
  await ui.key('Escape')
  await ui.waitFor(`!${ui.$('model-menu-content')}`)
}

async function missingAfterUpdate(ui, scheme) {
  await ui.ready()
  check(!(await ui.ev(chipToChoose(ui))), 'session ouverte sur un modèle proposé : rien à choisir')
  await ui.send('Premier message')
  // Pendant le tour : l'avis est là, son bouton grisé dit pourquoi (liste I6).
  const grey = `document.querySelector('.scroll [data-testid="notice-choose-model"]')`
  await ui.waitFor(`!!${grey}?.disabled`, 15000)
  // Arrivée de l'avis finie (fondu d'apparition) : opacité pleine jusqu'à la page.
  await ui.waitFor(
    `(() => { let e = ${grey}; let o = 1; while (e) { o *= Number(getComputedStyle(e).opacity); e = e.parentElement } return o === 1 })()`
  )
  // Capturé tout de suite, puis relu : la capture montre bien l'état grisé.
  await zoomShot(ui, scheme, '314-21-bouton-grise-zoom', `${grey}.closest('.notice')`)
  await withPalette(ui, scheme === 'dark' ? 'auroraNight' : 'aurora', async () => {
    await ui.frames()
    await zoomShot(ui, scheme, '314-21-bouton-grise-zoom-aurore', `${grey}.closest('.notice')`)
  })
  await shots(ui, scheme, '314-21-bouton-grise-pendant-le-tour')
  // L'invite de la saisie ne promet pas un envoi à la fin de la réponse (revue UI v5, I8).
  const invite = await ui.ev(`${ui.$('composer-input')}.getAttribute('placeholder')`)
  check(
    invite === L('composer.placeholder.busyModelToChoose'),
    `pendant le tour, modèle à choisir : invite « ${invite} »`
  )
  await zoomShot(ui, scheme, '314-22-saisie-suite-modele-a-choisir', ui.$('composer-input'), 24)
  const state = await ui.ev(
    `(() => { const b = ${grey}; const line = b.closest('.notice').querySelector('[data-testid="notice-choose-model-wait"]'); return { disabled: b.disabled, why: b.getAttribute('aria-description'), tip: b.title, line: line?.innerText ?? null, lineShown: !!line?.getClientRects().length, color: getComputedStyle(b).color } })()`
  )
  check(
    state.disabled &&
      state.why === L('transcript.notice.chooseModelWaitTurn') &&
      state.tip === state.why &&
      state.line === state.why &&
      state.lineShown,
    `bouton grisé pendant le tour, avec sa raison, encore grisé après les captures (${JSON.stringify(state)})`
  )
  await ui.ready()
  await ui.waitFor(chipToChoose(ui))
  // En plein tour, l'avis dit vrai : le prochain message attendra un choix (revue UI v5, I8).
  await ui.waitFor(inThread(midTurnText().slice(0, 40)))
  check(!(await ui.ev(`${grey}.disabled`)), 'tour fini : le bouton redevient actif')
  const active = await ui.ev(`getComputedStyle(${grey}).color`)
  check(active !== state.color, `grisé, il se voit inactif (${state.color} contre ${active} actif)`)
  await tryToSend(ui, 'Deuxième message')
  check((await ui.ev(users)) === 1, 'modèle devenu absent : le deuxième message attend')
  await ui.shot('314-4-absent-apres-maj')
  await ui.key('Escape')
}

/** `modele-indisponible` dans une conversation (fiche 259, demandé par la fiche 314). */
async function refusedAtTurn(ui) {
  await ui.ready()
  await ui.send('Ajoute un test')
  await ui.waitFor(`!!${ui.$('blocker-auth')}`, 30000)
  check(
    (await ui.ev(`${ui.$('blocker-auth')}.innerText`)).includes(
      L('blocker.auth.modelTitle', { model: M('Factice rapide') })
    ),
    'carte « Modèle refusé » qui nomme le modèle'
  )
  await ui.shot('314-5-conversation-modele-refuse')
  await ui.click(ui.$('auth-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!${ui.$('blocker-auth')}`, 30000)
  await ui.ready()
  await ui.waitFor(inThread(M('Ce modèle est disponible, je peux répondre.')))
}

/** Accueil jusqu'à l'essai, dans un projet neuf, puis `run`. */
async function onboardingTrial(scheme, scenario, run) {
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-314-accueil-'))
  const trial = mkdtempSync(join(tmpdir(), 'bob-e2e-314-essai-'))
  const project = mkdtempSync(join(tmpdir(), 'bob-e2e-314-projet-'))
  await withApp(
    scheme,
    async (ui) => {
      await ui.waitFor(`!!${ui.$('onboarding')}`)
      await ui.waitFor(`!!${ui.$('onboarding-agent-mock')}`)
      await ui.click(`${ui.$('onboarding-agent-mock')}.querySelector('input')`)
      await ui.click(ui.$('onboarding-continue'))
      await ui.waitFor(`!!${ui.$('onboarding-ready')}`, 30000)
      await ui.click(ui.$('onboarding-continue'))
      const main = await mainProcess()
      try {
        await main.evaluate(
          `(() => { require('electron').dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [${JSON.stringify(project)}] }); return true })()`
        )
      } finally {
        main.close()
      }
      await ui.click(ui.$('onboarding-choose-folder'))
      await ui.waitFor(`!!${ui.$('onboarding-send')}`)
      check(
        (await ui.ev(`${ui.$('onboarding-trial-outside')}?.innerText`)) ===
          L('onboarding.trial.outside'),
        'essai : il est dit qu’il tourne hors du projet'
      )
      await run(ui)
    },
    userData,
    scenario,
    {
      BOBINE_DEFAULT_WORKSPACE: '',
      BOBINE_ONBOARDING: '1',
      BOBINE_TRIAL_DIR: trial,
      ...NEUTRAL_AGENT_ENV
    },
    [`--inspect=${MAIN_PORT}`]
  )
}

async function trialMissing(ui) {
  await ui.shot('314-6-essai-avant-envoi')
  await ui.click(ui.$('onboarding-send'))
  await ui.waitFor(`!!${ui.$('onboarding-model-missing')}`, 30000)
  check(
    (await ui.ev(`${ui.$('onboarding-model-missing')}.innerText`)).includes(ABSENT),
    'essai : le modèle absent est nommé, rien envoyé'
  )
  // Le modèle se choisit dès que la conversation de l'accueil a ses réglages.
  await ui.waitFor(`!!${ui.$('onboarding-choose-model')}`, 30000)
  await ui.shot('314-7-essai-modele-absent')
  await ui.click(ui.$('onboarding-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-interne/qwen3-32b')}`)
  await ui.click(ui.$('control-model-interne/qwen3-32b'))
  await ui.waitFor(`!!${ui.$('onboarding-replied')}`, 30000)
  check(
    (await ui.ev(`${ui.$('onboarding-replied')}.innerText`)).includes('Réponse du modèle choisi.'),
    'essai : reparti avec le modèle choisi, il répond'
  )
  await ui.shot('314-8-essai-modele-choisi')
}

async function trialRefused(ui) {
  await ui.click(ui.$('onboarding-send'))
  await ui.waitFor(`!!${ui.$('blocker-auth')}`, 30000)
  check(
    (await ui.ev(`${ui.$('blocker-auth')}.innerText`)).includes(
      L('blocker.auth.modelTitle', { model: M('Factice rapide') })
    ),
    'essai : refus du modèle reconnu, carte « Modèle refusé »'
  )
  await ui.waitFor(`!!${ui.$('auth-choose-model')}`, 30000)
  await ui.shot('314-9-essai-modele-refuse')
  await ui.click(ui.$('auth-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!!${ui.$('onboarding-replied')}`, 30000)
}
