import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, M, MAIN_PORT, NEUTRAL_AGENT_ENV, check, mainProcess, withApp } from '../lib.mjs'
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
  await withApp(scheme, missingAfterUpdate, undefined, 'modele-courant-absent-apres-maj')
  await withApp(scheme, refusedAtTurn, undefined, 'modele-indisponible')
  await notOfferedAfterRelaunch(scheme)
  await onboardingTrial(scheme, 'modele-courant-absent', trialMissing)
  await onboardingTrial(scheme, 'modele-indisponible', trialRefused)
}

const ABSENT = 'openai/gpt-5.6'
const AGENT = () => L('profiles.mock.label')
const noticeText = () => L('agentHost.modelMissing', { agent: AGENT(), model: ABSENT })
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
  await withApp(scheme, (ui) => oneNotice(ui, scheme, composerTop), userData)
  await withApp(
    scheme,
    (ui) => twoNotices(ui, scheme, composerTop),
    userData,
    'modele-courant-absent'
  )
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
  const narrow = await ui.ev(buttonBelow(card))
  check(
    narrow.width > 600 || (narrow.below && narrow.aligned),
    `avis étroit : le bouton sous le texte, aligné (${JSON.stringify(narrow)})`
  )
  if (opened) {
    await ui.click(ui.$('panel-toggle'))
    await ui.waitFor(`!${ui.$('side-panel')}`)
  }
  await ui.frames()
  await ui.click(ui.$('notice-choose-model'))
  await menuOnChip(ui)
  await shots(ui, scheme, '314-11-avis-liste-ouverte')
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(
    `${ui.$('model-chip')}?.innerText.includes(${JSON.stringify(M('Factice précis'))})`
  )
  // Modèle choisi : l'avis reste, sans bouton, clos par « Modèle choisi : … ».
  await ui.waitFor(`!!${card}?.querySelector('[data-testid="notice-resolved"]')`)
  check((await ui.ev(buttons)) === 0, 'modèle choisi : plus de bouton')
  check(
    (await ui.ev(`${card}.querySelector('[data-testid="notice-resolved"]').innerText`)) ===
      L('transcript.notice.modelChosen', { name: M('Factice précis') }),
    'avis clos : « Modèle choisi : Factice précis »'
  )
  await shots(ui, scheme, '314-16-avis-clos')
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
  await ui.waitFor(`!!${last}?.querySelector('[data-testid="notice-resolved"]')`)
  await ui.frames()
  check((await ui.ev(buttons)) === 0, 'modèle choisi : plus de bouton')
  const closedTop = (await ui.ev(composerBox)).top
  check(
    closedTop === composerTop,
    `avis clos : la saisie ne bouge pas (${closedTop} px, sans avis ${composerTop} px)`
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
  await shots(ui, scheme, '314-14-fil-avis-a-leur-place')
}

async function missingAfterUpdate(ui) {
  await ui.ready()
  check(!(await ui.ev(chipToChoose(ui))), 'session ouverte sur un modèle proposé : rien à choisir')
  await ui.send('Premier message')
  await ui.ready()
  await ui.waitFor(chipToChoose(ui))
  await ui.waitFor(inThread(noticeText().slice(0, 40)))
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
