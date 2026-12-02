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
  await withApp(scheme, movedSubagent, undefined, 'sous-agent-deplace')
  await withApp(scheme, notAnnounced, undefined, 'sous-agent-deplace-sans-annonce')
  await withApp(scheme, quotaAfterTools, undefined, 'quota-gratuit-apres-outils')
}

const row = `[...document.querySelectorAll('[data-testid=subagent]')].at(-1)`
// « Travaille encore… » : le pied de la réponse (fiche 255), ou l'indicateur du bas.
const working = `!!document.querySelector('[data-testid=turn-working], [data-testid=working]')`

async function openRow(ui) {
  if (!(await ui.ev(`${row}.open`))) await ui.click(`${row}.querySelector('summary')`)
}

async function movedSubagent(ui) {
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
  await ui.shot('323-f1-sous-agent-deplace-fini')
}

/** F1, garde-fou : relectures refusées, bornées, puis « en échec ». */
async function notAnnounced(ui) {
  await ui.ready()
  await ui.send('Lance un sous-agent dans un worktree')
  await ui.waitFor(`!!${row}`)
  await ui.waitFor(`${row}?.dataset.status === 'failed'`, 90_000)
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
  await ui.shot('323-f1-suivi-en-echec')
  // Session › En cours : « En échec : 1 », jamais « Finis : 1 ».
  const toggle = `document.querySelector('[data-testid=session-finished-toggle]')`
  await ui.waitFor(`!!${toggle}`)
  check(
    (await ui.ev(`${toggle}.textContent`)) === L('sessionTab.failed', { count: 1 }),
    'Session › En cours : le suivi en échec est dit « en échec »'
  )
  await ui.click(toggle)
  await ui.reveal(toggle)
  await ui.shot('323-session-en-echec')
}

async function quotaAfterTools(ui) {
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
  // Le parcours de la chasse : un autre modèle sur la carte, puis « Réessayer ».
  await ui.click(ui.$('auth-choose-model'))
  await ui.waitFor(`!!${ui.$('control-model-factice-precis')}`)
  await ui.click(ui.$('control-model-factice-precis'))
  await ui.waitFor(`!!${ui.$('model-confirm')}`)
  check(
    (await ui.ev(asked)) === 1 && !(await ui.ev(`!!${ui.$('retry')}`)),
    'F5 : une seule question « les relancer ? », sans « Réessayer » à côté'
  )
  await ui.reveal(card)
  await ui.shot('323-f5-une-question')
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
  await ui.shot('323-session-puce')
  await ui.click(ui.$('model-rerun'))
  await ui.waitFor(`!${ui.$('blocker-auth')}`, 30000)
  await ui.ready()
  await ui.waitFor(
    `document.querySelector('.scroll')?.innerText.includes('Ce modèle a encore du quota')`
  )
}
