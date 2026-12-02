import { check, L, M, withApp } from '../lib.mjs'

/**
 * Fil regroupé sur 50 commandes (fiche 313, troisième passe de revue) : le bas suivi jusqu'au
 * bout, y compris après une carte répondue ; pas d'écran vide après avoir déplié puis replié un
 * groupe pendant le tour ; ligne stable avec des appels en parallèle ; un tour fini sur des
 * commandes garde son groupe entier, son bilan après lui.
 */
export async function filRegroupe50Suite(scheme) {
  console.log(`\n— Fil regroupé, 50 commandes (${scheme})`)
  await withApp(
    scheme,
    async (ui) => {
      await ui.ready()
      await followed(ui)
      await fresh(ui)
      await folded(ui)
      await fresh(ui)
      await parallel(ui)
    },
    undefined,
    'demo',
    { MOCK_AGENT_DELAY_MS: '10' }
  )
}

const SCROLL = `document.querySelector('.scroll.page-scroll')`
const GAP = `(() => { const s = ${SCROLL}; return s.scrollHeight - s.scrollTop - s.clientHeight })()`
const GROUPS = `document.querySelectorAll('[data-testid=tool-group]')`

async function fresh(ui) {
  await ui.click(ui.$('new-conversation'))
  await ui.waitFor(`document.querySelectorAll('.msg-agent').length === 0`)
  await ui.ready()
}

/** Relève, toutes les 100 ms, l'écart au bas du fil ; aucun geste de l'utilisateur entre-temps. */
const watch = (ui) =>
  ui.ev(
    `(() => { window.__gaps = []; clearInterval(window.__gapTimer); window.__gapTimer = setInterval(() => window.__gaps.push(${GAP}), 100); return true })()`
  )
const far = (ui) =>
  ui.ev(
    `(() => { clearInterval(window.__gapTimer); return window.__gaps.filter((g) => g > 80).length })()`
  )

async function followed(ui) {
  await watch(ui)
  await ui.send('/scenario fil-g-50-melange')
  await ui.ready()
  const away = await far(ui)
  check(
    away <= 2 && (await ui.ev(GAP)) < 80,
    `50 commandes : le bas suivi jusqu'au bout (${away} relevés loin du bas)`
  )
  check(
    (await ui.ev(`[...${GROUPS}].reduce((n, g) => n + Number(g.dataset.count), 0)`)) === 50,
    '50 commandes : toutes dans des groupes'
  )
  await ui.shot('fil-regroupe-50-fin')
  // Le même fil, déjà haut : une carte répondue, puis la suite du tour, toujours suivie.
  const card = `document.querySelector('[data-testid=permission]')`
  await watch(ui)
  await ui.send('/scenario fil-e-autorisation')
  await ui.waitFor(`!!${card}`)
  await ui.click(`${card}.querySelector('button[data-kind=allow_once]')`)
  await ui.ready()
  const after = await far(ui)
  check(
    after <= 2 && (await ui.ev(GAP)) < 80,
    `après la carte répondue : le bas suivi jusqu'au Bilan (${after} relevés loin du bas)`
  )
  await ui.shot('fil-regroupe-50-apres-carte')
  // La même chose, carte répondue au clavier, pointeur hors du fil (⇧⇥ puis Entrée depuis la
  // saisie) : la hauteur gardée sous le pointeur (fiche 250) ne joue pas.
  await ui.hover({ x: 5, y: 5 })
  await watch(ui)
  await ui.send('/scenario fil-e-autorisation')
  await ui.waitFor(`!!${card}?.querySelector('button[data-kind=allow_once]')`)
  await ui.ev(`${ui.$('composer-input')}.focus()`)
  // ⇧⇥ jusqu'au bouton « Autoriser une fois » de la carte (un pli « Détails » peut venir avant).
  const allow = `document.activeElement?.dataset.kind === 'allow_once' && !!document.activeElement.closest('[data-testid=permission]')`
  for (let i = 0; i < 8 && !(await ui.ev(allow)); i++) await ui.press('Tab', 8)
  check(await ui.ev(allow), 'carte au clavier : ⇧⇥ amène le focus sur « Autoriser une fois »')
  // Entrée avec son caractère (`ui.enter`) : c'est lui qui active le bouton.
  await ui.enter()
  await ui.waitFor(
    `!document.querySelector('[data-testid=permission] button[data-kind=allow_once]')`
  )
  await ui.ready()
  const keyboard = await far(ui)
  check(
    keyboard <= 2 && (await ui.ev(GAP)) < 80,
    `carte répondue au clavier, pointeur hors du fil : le bas suivi jusqu'au Bilan (${keyboard} relevés loin du bas)`
  )
  await ui.shot('fil-regroupe-50-apres-carte-clavier')
}

async function folded(ui) {
  await ui.send('/scenario fil-h-50-fin-sur-commandes')
  await ui.waitFor(`Number(${GROUPS}[0]?.dataset.count ?? 0) >= 10`)
  await ui.ev(`(() => { ${GROUPS}[0].querySelector('details').open = true; return true })()`)
  await ui.waitFor(`Number(${GROUPS}[0]?.dataset.count ?? 0) >= 20`)
  await ui.ev(`(() => { ${GROUPS}[0].querySelector('details').open = false; return true })()`)
  await ui.ready()
  // Plancher du tour (fiche 313) : lâché, ou au plus deux lignes au-dessus du contenu.
  const floor = await ui.ev(`(() => {
    const column = ${SCROLL}.firstElementChild, last = column.lastElementChild
    // Hauteur naturelle : le bas du dernier élément, sa marge, la marge basse de la colonne (place
    // de la saisie qui flotte).
    const content =
      last.getBoundingClientRect().bottom -
      column.getBoundingClientRect().top +
      parseFloat(getComputedStyle(last).marginBottom) +
      parseFloat(getComputedStyle(column).paddingBottom) +
      parseFloat(getComputedStyle(column).borderBottomWidth)
    const min = parseFloat(column.style.minHeight) || 0
    return { min: Math.round(min), content: Math.round(content) }
  })()`)
  check(
    floor.min === 0 || floor.min <= floor.content + 90,
    `déplié puis replié pendant le tour : pas d'écran vide (plancher ${floor.min} px, contenu ${floor.content} px)`
  )
  check(
    (await ui.ev(`${GROUPS}.length === 1 && ${GROUPS}[0].dataset.count === '50'`)) &&
      (await ui.ev(
        `(() => { const f = document.querySelector('[data-testid=turn-summary]'); return !!f && !f.closest('[data-testid=tool-group]') })()`
      )),
    'fini sur des commandes : un groupe de 50, entier, le bilan après lui'
  )
  check((await ui.ev(GAP)) < 80, 'fini sur des commandes : le bas du fil à l’écran')
  await ui.shot('fil-regroupe-50-replie')
}

async function parallel(ui) {
  await ui.ev(`(() => {
    window.__lines = []
    const seen = () => {
      const line = document.querySelector('[data-testid=tool-group-summary]')?.innerText ?? ''
      if (line && window.__lines.at(-1) !== line) window.__lines.push(line)
    }
    window.__lineObserver = new MutationObserver(seen)
    window.__lineObserver.observe(document.body, { subtree: true, childList: true, characterData: true })
    return true
  })()`)
  await ui.send('/scenario fil-i-paralleles')
  await ui.ready()
  const lines = await ui.ev(
    `(() => { window.__lineObserver.disconnect(); return window.__lines })()`
  )
  // Pendant le tour, une phrase quittée ne revient pas sur la ligne ; la dernière ligne, celle de
  // la fin du tour, remet la dernière phrase, une fois.
  const phrase = (line) => line.split(' · ')[1] ?? ''
  let back = 0
  const left = new Set()
  const during = lines.slice(0, -1)
  for (const [i, line] of during.entries()) {
    const said = phrase(line)
    if (said && left.has(said)) back++
    const previous = phrase(during[i - 1] ?? '')
    if (previous && previous !== said) left.add(previous)
  }
  check(back === 0, `appels en parallèle : aucune phrase ne revient sur la ligne (${back} retours)`)
  // Le tour fini, la dernière phrase revient sur la ligne (règle 2, contre-revue de la 313).
  const final = await ui.ev(
    `document.querySelector('[data-testid=tool-group-summary]')?.innerText ?? ''`
  )
  const expected = `${L('toolGroup.summary.kind.read', { count: 16 })} · ${M('Je lis les deux fichiers du module 8.')}`
  check(final === expected, `appels en parallèle : la ligne finale garde sa phrase (« ${final} »)`)
  await ui.shot('fil-regroupe-50-paralleles')
}
