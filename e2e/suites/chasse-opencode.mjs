import { L, check, withApp } from '../lib.mjs'

/**
 * Chasse 1.4 du 2026-12-02, défauts liés à OpenCode (fiche 323), avec l'agent factice qui rejoue
 * l'essai réel isolé du même jour :
 * - F1, `sous-agent-deplace` : un sous-agent déplace sa session dans un worktree (`session_move`) ;
 *   relu dans ce dossier, sa ligne finit avec sa réponse, la conversation n'est plus « en cours » ;
 * - F1, `sous-agent-deplace-sans-annonce` : chaque relecture refusée ; bornée, la ligne finit « en
 *   échec » avec la raison et « Voir son travail », plus de « Travaille encore… » ;
 * - F5, `quota-gratuit-apres-outils` : la carte du quota ne pose qu'une question « les relancer ? »,
 *   la puce de modèle reste utilisable et pose la même question.
 * Captures `323-*`.
 */
export async function chasseOpenCodeSuite(scheme) {
  console.log(`\n— Chasse 1.4, OpenCode : sous-agent déplacé, quota épuisé (${scheme})`)
  // Options de session (`loadInOwnCwd`) : scénarios choisis au lancement, pas par `/scenario`.
  const run = (fn) => async (ui) => {
    await narrowPanel(ui)
    await fn(ui, (name) => shots(ui, scheme, name))
  }
  await withApp(scheme, run(movedSubagent), undefined, 'sous-agent-deplace')
  await withApp(scheme, run(notAnnounced), undefined, 'sous-agent-deplace-sans-annonce')
  await withApp(scheme, run(quotaAfterTools), undefined, 'quota-gratuit-apres-outils')
  // Huit modèles (revue UI 323 v2) : la liste ouverte depuis une carte en bas de fenêtre.
  await withApp(scheme, run(unavailable), undefined, 'modele-indisponible-amont', {
    MOCK_MODELS: EXTRA_MODELS
  })
}

const row = `[...document.querySelectorAll('[data-testid=subagent]')].at(-1)`
// « Travaille encore… » : le pied de la réponse (fiche 255), ou l'indicateur du bas.
const working = `!!document.querySelector('[data-testid=turn-working], [data-testid=working]')`

/** Panneau de droite à 340 px (revue UI 323) : tiré à la main, retenu, puis la page rechargée. */
async function narrowPanel(ui) {
  await ui.ready()
  await ui.ev(`(() => {
    const saved = JSON.parse(localStorage.getItem('bobine.panel') ?? '{}') ?? {}
    localStorage.setItem('bobine.panel', JSON.stringify({ ...saved, open: true, customWidth: 340 }))
    location.reload()
    return true
  })()`)
  await ui.waitFor(`!!document.querySelector('[data-testid=side-panel]')`, 20_000)
  await ui.ready()
}

/** Capture dans le thème de l'essai, puis en Aurore (clair) ou Aurore nuit (sombre). */
async function shots(ui, scheme, name) {
  await ui.shot(name)
  const key = scheme === 'dark' ? 'darkTheme' : 'lightTheme'
  const palette = scheme === 'dark' ? 'auroraNight' : 'aurora'
  const set = (value) =>
    ui.ev(`window.api.settings.setPreferences({ ${key}: '${value}' }).then(() => true)`)
  await set(palette)
  await ui.waitFor(`document.documentElement.dataset.palette === '${palette}'`)
  await ui.shot(`${name}-${palette}`)
  await set(scheme)
  await ui.waitFor(`!document.documentElement.dataset.palette`)
}

async function openRow(ui) {
  if (!(await ui.ev(`${row}.open`))) await ui.click(`${row}.querySelector('summary')`)
}

async function movedSubagent(ui, shoot) {
  await ui.ready()
  // F1, cause : relu dans le dossier annoncé, fini avec sa réponse.
  await ui.send('Lance un sous-agent dans un worktree')
  await ui.waitFor(`!!${row}`)
  await ui.waitFor(`${row}?.dataset.status === 'completed'`, 40_000)
  await openRow(ui)
  await ui.waitFor(
    `${row}.querySelector('[data-testid=subagent-answer]')?.textContent.includes('Mission accomplie')`
  )
  await ui.waitFor(`!${working}`, 20_000)
  await ui.waitFor(`!!document.querySelector('[data-testid=turn-summary]')`)
  check(true, 'F1 : sous-agent déplacé relu dans son dossier, fini avec sa réponse, bilan du tour')
  // Le bilan compte le travail du sous-agent (≈ 3 s ici), pas seulement la réponse du tour.
  const summary = await ui.ev(`document.querySelector('[data-testid=turn-summary]').innerText`)
  const seconds = Number(/(\d+)\s*s\b/.exec(summary)?.[1] ?? 0)
  check(
    !summary.includes('< 1') && seconds >= 2,
    `bilan du tour : le temps du sous-agent compté (${summary.replace(/\s+/g, ' ')})`
  )
  await ui.reveal(row)
  await shoot('323-f1-sous-agent-deplace-fini')
}

/** F1, garde-fou : relectures refusées, bornées, puis « en échec ». */
async function notAnnounced(ui, shoot) {
  await ui.ready()
  await ui.send('Lance un sous-agent dans un worktree')
  await ui.waitFor(`!!${row}`)
  // Suivi perdu : statut neutre (revue UI 323), ni « fini » ni « en échec ».
  await ui.waitFor(`${row}?.dataset.status === 'lost'`, 90_000)
  await openRow(ui)
  check(
    (await ui.ev(
      `${row}.querySelector('[data-testid=subagent-follow-failed]')?.textContent ?? ''`
    )) === L('toolCall.subagent.followFailed') &&
      (await ui.ev(`!!${row}.querySelector('[data-testid=subagent-work-show]')`)),
    'F1 : suivi impossible dit, « Voir son travail » proposé'
  )
  await ui.waitFor(`!${working}`, 20_000)
  check(true, 'F1 : la conversation n’est plus « en cours »')
  await ui.reveal(row)
  // Revue UI 323 v2 (3) : la ligne et le pied du tour écrivent la durée de la même façon.
  const [rowTime, footTime] = await ui.ev(
    `[${row}.querySelector('[data-testid=subagent-meta]').textContent, document.querySelector('[data-testid=turn-summary]').innerText]`
  )
  const style = (text) => (/\d s\b/.test(text) ? 'espace' : /\ds\b/.test(text) ? 'collé' : '?')
  check(
    style(rowTime) === style(footTime) && style(rowTime) !== '?',
    `durée : même format dans la ligne (${rowTime}) et le pied (${footTime.replace(/\s+/g, ' ')})`
  )
  await shoot('323-f1-suivi-perdu')
  // Session › En cours : « Suivi perdu : 1 », ni « Finis » ni « En échec ».
  const toggle = `document.querySelector('[data-testid=session-finished-toggle]')`
  await ui.waitFor(`!!${toggle}`)
  check(
    (await ui.ev(`${toggle}.textContent`)) === L('sessionTab.lost', { count: 1 }),
    'Session › En cours : le suivi perdu est dit « Suivi perdu »'
  )
  await ui.click(toggle)
  await ui.reveal(toggle)
  await shoot('323-session-suivi-perdu')
}

async function quotaAfterTools(ui, shoot) {
  await ui.ready()
  await ui.send('Ajoute une section Installation au README')
  await ui.waitFor(`!!${ui.$('blocker-auth')}`, 30000)
  await ui.waitFor(`!!${ui.$('auth-tools-ran')}`)
  const card = ui.$('blocker-auth')
  const asked = `(${card}.innerText.split(${JSON.stringify(L('blocker.auth.confirmToolsRan'))}).length - 1)`
  check(
    !(await ui.ev(`${ui.$('model-chip')}.disabled`)),
    'F5 : la puce de modèle reste utilisable sur la carte du quota'
  )
  // Revue UI 323 : un seul bouton plein, « Choisir un autre modèle ».
  check(
    (await ui.ev(
      `[...${card}.querySelectorAll('button.primary')].map((b) => b.dataset.testid).join()`
    )) === 'auth-choose-model',
    'carte du quota : un seul bouton plein, « Choisir un autre modèle »'
  )
  await ui.reveal(card)
  await shoot('323-quota-carte')
  // Le parcours de la chasse : un autre modèle sur la carte, puis « Réessayer ».
  await ui.click(ui.$('auth-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  // La liste marque le modèle refusé et s'ouvre sous le bouton, sans couvrir le titre de la carte.
  check(
    (await ui.ev(
      `${ui.$('control-model-factice-rapide')}.querySelector('[data-testid=model-unavailable]')?.textContent`
    )) === L('modelMenu.quota') &&
      (await ui.ev(
        `${ui.$('model-menu-content')}.getBoundingClientRect().top >= ${card}.querySelector('.pc-title').getBoundingClientRect().bottom`
      )),
    'liste depuis la carte : modèle refusé marqué « quota épuisé », titre de la carte visible'
  )
  await shoot('323-quota-liste')
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!!${ui.$('model-confirm')}`)
  check(
    (await ui.ev(asked)) === 1 && !(await ui.ev(`!!${ui.$('retry')}`)),
    'F5 : une seule question « les relancer ? », sans « Réessayer » à côté'
  )
  await ui.reveal(card)
  await shoot('323-f5-une-question')
  await ui.click(ui.$('model-cancel'))
  // La puce pose la même question, au même endroit.
  await ui.click(ui.$('model-chip'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!!${ui.$('model-confirm')}`)
  check((await ui.ev(asked)) === 1, 'F5 : la puce pose la question de la carte, une fois')
  await ui.click(ui.$('model-cancel'))
  // La puce de l'onglet Session aussi : utilisable, même question.
  const sessionChip = `document.querySelector('[data-testid=session-environment] [data-testid=model-chip]')`
  check(!(await ui.ev(`${sessionChip}.disabled`)), 'Session : la puce de modèle reste utilisable')
  await ui.click(sessionChip)
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!!${ui.$('model-confirm')}`)
  check((await ui.ev(asked)) === 1, 'Session : la puce pose la question de la carte, une fois')
  await shoot('323-session-puce')
  await ui.click(ui.$('model-rerun'))
  await ui.waitFor(`!${ui.$('blocker-auth')}`, 30000)
  await ui.ready()
  await ui.waitFor(
    `document.querySelector('.scroll')?.innerText.includes('Ce modèle a encore du quota')`
  )
}

const EXTRA_MODELS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot']
  .map((n) => `opencode/${n.toLowerCase()}=opencode/${n}`)
  .join(',')

/** F4 et revue UI 323 (5, 6) : modèle indisponible, icône du modèle, liste qui le marque. */
async function unavailable(ui, shoot) {
  await ui.ready()
  await ui.send('Ajoute un test')
  await ui.waitFor(`!!${ui.$('blocker-auth')}`, 30000)
  const card = ui.$('blocker-auth')
  check(
    (
      await ui.ev(`${card}.querySelector('.pc-head .pc-icon')?.getAttribute('class') ?? ''`)
    ).includes('lucide-cpu'),
    'modèle indisponible : l’icône du modèle, pas la clé'
  )
  await ui.reveal(card)
  await shoot('323-modele-indisponible')
  await ui.click(ui.$('auth-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  check(
    (await ui.ev(
      `${ui.$('control-model-factice-rapide')}.querySelector('[data-testid=model-unavailable]')?.textContent`
    )) === L('modelMenu.unavailable'),
    'liste depuis la carte : modèle marqué « indisponible »'
  )
  // Revue UI 323 v2 (1) : selon la place, entière, dans la fenêtre, à 12 px au moins du bord.
  const placed = await ui.ev(`(() => {
    const menu = ${ui.$('model-menu-content')}
    const r = menu.getBoundingClientRect()
    const list = menu.querySelector('.model-list')
    return {
      options: menu.querySelectorAll('[role=option]').length,
      top: r.top,
      bottom: innerHeight - r.bottom,
      whole: list.scrollHeight <= list.clientHeight + 1,
      cardBottom: innerHeight - ${card}.getBoundingClientRect().bottom
    }
  })()`)
  check(
    placed.options >= 7 && placed.top >= 12 && placed.bottom >= 12 && placed.whole,
    `liste de ${placed.options} modèles depuis la carte en bas (${Math.round(placed.cardBottom)} px du bas) : entière, à ${Math.round(placed.top)} et ${Math.round(placed.bottom)} px des bords`
  )
  // Revue UI 323 v2 (2) : le focus sur le premier modèle disponible ; Entrée le choisit.
  check(
    await ui.ev(
      `${ui.$('control-model-factice-precis')}.hasAttribute('data-highlighted') && !${ui.$('control-model-factice-rapide')}.hasAttribute('data-highlighted')`
    ),
    'liste depuis la carte : surlignage sur le premier modèle disponible, jamais le refusé'
  )
  await shoot('323-modele-indisponible-liste')
  await ui.key('Enter')
  await ui.waitFor(`!${ui.$('blocker-auth')}`, 30000)
}
