import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, MAIN_PORT, NEUTRAL_AGENT_ENV, check, mainProcess, withApp } from '../lib.mjs'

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
  await ui.waitFor(inThread(noticeText().slice(0, 40)))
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
  await ui.waitFor(inThread('Réponse du modèle choisi.'))
  await ui.shot('314-3-modele-choisi-reponse')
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
      L('blocker.auth.modelTitle', { model: 'Factice rapide' })
    ),
    'carte « Modèle refusé » qui nomme le modèle'
  )
  await ui.shot('314-5-conversation-modele-refuse')
  await ui.click(ui.$('auth-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!${ui.$('blocker-auth')}`, 30000)
  await ui.ready()
  await ui.waitFor(inThread('Ce modèle est disponible, je peux répondre.'))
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
      L('blocker.auth.modelTitle', { model: 'Factice rapide' })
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
