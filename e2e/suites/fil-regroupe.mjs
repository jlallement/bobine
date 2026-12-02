import { check, L, M, MAIN_PORT, mainProcess, withApp } from '../lib.mjs'

/**
 * Fil regroupé pendant un tour (fiche 313) : 40 commandes narrées tiennent sur une ligne, la
 * dernière phrase et l'échec y restent lisibles ; la réponse, les questions, les textes longs, la
 * phrase d'avant une carte et la commande autorisée restent dans le fil ; ⌘F ouvre le groupe.
 */
export async function filRegroupeSuite(scheme) {
  console.log(`\n— Fil regroupé (${scheme})`)
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await narrated(ui)
      await search(ui)
      await ui.click(ui.$('new-conversation'))
      await ui.waitFor(`document.querySelectorAll('.msg-agent').length === 0`)
      await ui.ready()
      await authorized(ui)
    },
    undefined,
    'demo',
    // Une commande ≈ 0,3 s : le tour reste lisible à l'écran sans durer une minute.
    { MOCK_AGENT_DELAY_MS: '10' },
    // Recherche dans le fil ouverte par la commande de menu, comme ⌘F.
    [`--inspect=${MAIN_PORT}`]
  )
}

const GROUP = `document.querySelector('[data-testid=tool-group]')`
const summary = (group = GROUP) =>
  `(${group}?.querySelector('[data-testid=tool-group-summary]')?.innerText ?? '')`
/** Le texte est-il affiché hors de tout groupe (message du fil) ? */
const outside = (text) =>
  `[...document.querySelectorAll('.msg-agent')].some((m) => m.innerText.includes(${JSON.stringify(text)}) && !m.closest('[data-testid=tool-group]'))`

async function narrated(ui) {
  await ui.send('/scenario fil-b-commandes-texte')
  // Pendant le tour : une seule ligne, qui grimpe sur place avec la phrase du moment.
  await ui.waitFor(`${summary()}.includes(${JSON.stringify(M('Je regarde le module 12.'))})`)
  check(
    await ui.ev(`document.querySelectorAll('[data-testid=tool-group]').length === 1`),
    'pendant le tour : une ligne pour les commandes narrées'
  )
  await ui.shot('fil-regroupe-pendant')
  await ui.ready()
  await ui.waitFor(`${GROUP}?.dataset.count === '40'`)
  const line = await ui.ev(summary())
  check(
    line.includes(
      `${L('toolGroup.summary.kind.execute', { count: 40 })} · ${M('Je regarde le module 40.')}`
    ),
    `ligne du groupe : compte et dernière phrase (« ${line} »)`
  )
  check(
    (await ui.ev(`${GROUP}.innerText`)).includes(L('toolGroup.failed', { count: 1 })),
    'l’échec de la commande 23 reste dit sur la ligne'
  )
  check(
    await ui.ev(
      `[...document.querySelectorAll('.msg-agent h2')].some((h) => !h.closest('[data-testid=tool-group]'))`
    ),
    'la réponse du tour (« Bilan ») reste dans le fil'
  )
  // Introduction et phrase d'avant la première commande dans le groupe (chasse UX, F22) : seule la
  // réponse reste dans le fil, pas 42 messages.
  const messages = await ui.ev(`document.querySelectorAll('.msg-agent').length`)
  check(messages === 1, `messages hors du groupe : ${messages} (attendu 1)`)
  await ui.shot('fil-regroupe-fin')
  await ui.ev(`(() => { ${GROUP}.querySelector('details').open = true; return true })()`)
  check(
    (await ui.ev(`${GROUP}.querySelectorAll('[data-testid=tool-group-narration]').length`)) === 41,
    'au dépliage : les 41 phrases à leur place, introduction comprise (F22)'
  )
  await ui.shot('fil-regroupe-deplie')
  await ui.ev(`(() => { ${GROUP}.querySelector('details').open = false; return true })()`)
}

/** ⌘F trouve une phrase repliée : le groupe s'ouvre, le résultat est surligné (règle 6). */
async function search(ui) {
  const main = await mainProcess()
  try {
    await main.evaluate(
      `require('electron').BrowserWindow.getAllWindows()[0].webContents.send('app:command', 'find'); true`
    )
  } finally {
    main.close()
  }
  await ui.waitFor(`document.activeElement === ${ui.$('find-input')}`)
  await ui.type(M('Je regarde le module 17.'))
  await ui.waitFor(`${GROUP}.querySelector('details').open`)
  await ui.waitFor(`(${ui.$('find-count')}?.innerText ?? '') === '1 / 1'`)
  check(
    await ui.ev(`CSS.highlights.get('thread-find-current')?.size === 1`),
    'recherche : le groupe s’ouvre sur la phrase trouvée, surlignée'
  )
  await ui.shot('fil-regroupe-recherche')
  await ui.press('Escape')
  await ui.waitFor(`!${ui.$('find-bar')}`)
  // Chasse UX : ⌘F dans un groupe replié, sur la phrase qui ouvre la série (entrée par F22).
  await ui.ev(`(() => { ${GROUP}.querySelector('details').open = false; return true })()`)
  const main2 = await mainProcess()
  try {
    await main2.evaluate(
      `require('electron').BrowserWindow.getAllWindows()[0].webContents.send('app:command', 'find'); true`
    )
  } finally {
    main2.close()
  }
  await ui.waitFor(`document.activeElement === ${ui.$('find-input')}`)
  // La barre peut garder la recherche précédente : sélectionnée, elle est remplacée.
  await ui.ev(`${ui.$('find-input')}.select()`)
  await ui.type(M('Je fais le tour des modules'))
  await ui.waitFor(`${GROUP}.querySelector('details').open`)
  await ui.waitFor(`(${ui.$('find-count')}?.innerText ?? '') === '1 / 1'`)
  check(
    await ui.ev(
      `(() => { const r = CSS.highlights.get('thread-find-current'); const range = r && [...r][0]; return !!range && !!range.startContainer.parentElement.closest('[data-testid=tool-group-narration]') })()`
    ),
    'recherche dans un groupe replié : la phrase d’ouverture trouvée, dans le groupe, surlignée'
  )
  await ui.shot('fil-regroupe-recherche-ouverture')
  await ui.press('Escape')
  await ui.waitFor(`!${ui.$('find-bar')}`)
}

/** Carte d'autorisation, question, texte long : dehors ; la commande autorisée reste seule. */
async function authorized(ui) {
  const card = `document.querySelector('[data-testid=permission]')`
  await ui.send('/scenario fil-e-autorisation')
  await ui.waitFor(`!!${card}`)
  check(
    await ui.ev(outside(M('Le module 9 garde un cache périmé : je le supprime.'))),
    'la phrase d’avant la carte reste lisible au-dessus d’elle'
  )
  check(
    await ui.ev(outside(M('Les modules 1 à 4 appellent tous'))),
    'le texte long reste dans le fil et ferme le groupe'
  )
  await ui.shot('fil-regroupe-autorisation')
  await ui.click(`${card}.querySelector('button[data-kind=allow_once]')`)
  await ui.ready()
  check(
    await ui.ev(
      `[...document.querySelectorAll('[data-testid=permission-answer]')].some((a) => a.classList.contains('allowed') && !a.closest('[data-testid=tool-group]'))`
    ),
    'la commande autorisée reste seule, avec sa réponse'
  )
  check(
    await ui.ev(outside(M('Faut-il aussi parcourir les modules de test ?'))),
    'la question en texte reste dans le fil'
  )
  const groups = await ui.ev(`document.querySelectorAll('[data-testid=tool-group]').length`)
  check(groups === 5, `groupes : ${groups} (attendu 5)`)
  await ui.shot('fil-regroupe-autorisation-fin')
  // Constat de 150 caractères : plus de 100, il reste lisible dans le fil (seuil, fiche 313).
  check(
    await ui.ev(
      outside(
        M(
          'Le module 11 importe `useThread` depuis l’ancien chemin puis le réexporte sous un autre nom, ce qui explique les appels en double relevés dans le profil.'
        )
          .replaceAll('`', '')
          .slice(0, 60)
      )
    ),
    'le constat de 150 caractères reste dans le fil'
  )
  // Phrase de 95 caractères sur la ligne d'un groupe : tronquée à 760 px, entière en infobulle.
  const mid = M(
    'Je regarde le module 13, qui réexporte `useThread` sous un autre nom depuis le dossier partagé.'
  ).replaceAll('`', '')
  await ui.viewport(760, 760)
  const said = `[...document.querySelectorAll('[data-testid=tool-group-said]')].find((s) => s.title === ${JSON.stringify(mid)})`
  await ui.waitFor(`!!${said}`)
  await ui.ev(`${said}.scrollIntoView({ block: 'center' })`)
  check(
    await ui.ev(
      `(() => { const t = ${said}.closest('.tool-title'); return t.scrollWidth > t.clientWidth })()`
    ),
    'phrase de 95 caractères : tronquée sur la ligne du groupe, entière en infobulle'
  )
  await ui.shot('fil-regroupe-phrase-tronquee')
  await ui.viewport()
}
