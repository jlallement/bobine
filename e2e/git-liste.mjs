import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, check, withApp } from './lib.mjs'
import { cpuBudget, noSyncBlock, wallBudget, watchTasks } from './app-tasks.mjs'

/**
 * Étapes de l'e2e `git` propres à la liste de la maquette A (fiche 327, inc. 2 et sa revue), hors
 * de `suites/git.mjs` pour qu'il reste sous 800 lignes (revue de l'inc. 2, m9).
 */

/** Une image PNG d'un pixel (en-tête valide) : git la dit binaire. */
const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
    '1f15c4890000000d4944415478da6364f8ffbf1e000502027fdf4d2a0000000049454e44ae426082',
  'hex'
)

/**
 * Fiche 327, inc. 2 (maquette A, scènes 1 à 3) : cases alignées au pixel et titres centrés, titres
 * collés et opaques au défilement, rien au bout d'une image, « binaire » pour un autre binaire,
 * chiffres à partir de 400 px, « Ouvrir » et « Finder » au survol, « ↪ » et le signe dans le diff.
 */
export async function listOfMockupA(ui, { workspace, git, longue, files, row }) {
  const refresh = `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
  mkdirSync(join(workspace, 'gen'), { recursive: true })
  for (let i = 0; i < 30; i++) {
    writeFileSync(join(workspace, 'gen', `m${String(i).padStart(2, '0')}.txt`), `ligne ${i}\n`)
  }
  writeFileSync(join(workspace, 'logo.png'), PNG)
  writeFileSync(join(workspace, 'outil.wasm'), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 0, 1]))
  writeFileSync(join(workspace, 'longue.txt'), longue(` ${'appel.suivant(valeur), '.repeat(9)}`))
  await ui.click(refresh)
  await ui.waitFor(`${files}.length === 35`)
  await ui.ev(`document.querySelector('[data-testid=changes-tab]').scrollTop = 0, true`)

  // Alignement (scène 1) : la case maîtresse, celles des titres et des lignes sur le même axe ; case
  // et libellé centrés sur la même ligne ; 30 px partout. Écart mesuré : 0 px.
  const aligned = await ui.ev(`(() => {
    const mid = (r) => r.left + r.width / 2
    const midY = (r) => r.top + r.height / 2
    const boxes = [...document.querySelectorAll('.git-check-all .changes-check, .git-section-title .changes-check, .git-row .changes-check')]
    const xs = boxes.map((b) => mid(b.getBoundingClientRect()))
    const labels = [...document.querySelectorAll('.git-check-all, .git-section-title')].filter((l) => l.querySelector('input')).map((l) => {
      const box = l.querySelector('input').getBoundingClientRect()
      const text = l.querySelector('span').getBoundingClientRect()
      return Math.abs(midY(box) - midY(text))
    })
    const heights = [document.querySelector('.git-toolbar'), ...document.querySelectorAll('.git-section-head, .git-row')].map((e) => Math.round(e.getBoundingClientRect().height))
    return { x: Math.round((Math.max(...xs) - Math.min(...xs)) * 10) / 10, y: Math.round(Math.max(...labels) * 10) / 10, heights: [...new Set(heights)] }
  })()`)
  check(
    aligned.x === 0 && aligned.y <= 0.5 && aligned.heights.join() === '30',
    `fiche 327 : cases alignées (écart ${aligned.x} px), case et libellé centrés (écart ${aligned.y} px), 30 px partout (${aligned.heights})`
  )
  await ui.shot('327-liste-scene-1')

  // Le bout de ligne : rien pour une image, « binaire » pour un autre binaire, sinon la barre.
  const ends = await ui.ev(`(() => {
    const end = (p) => { const r = ${files}.find((f) => f.dataset.path === p); return { bar: !!r.querySelector('.git-bar'), num: !!r.querySelector('[data-testid=git-num]'), bin: r.querySelector('[data-testid=git-binary]')?.innerText ?? '' } }
    return { png: end('logo.png'), wasm: end('outil.wasm'), txt: end('gen/m00.txt') }
  })()`)
  check(
    !ends.png.bar &&
      !ends.png.num &&
      ends.png.bin === '' &&
      !ends.wasm.bar &&
      ends.wasm.bin === L('changes.binaryBadge') &&
      ends.txt.bar &&
      ends.txt.num,
    `fiche 327 : rien au bout d'une image, « binaire » pour un autre binaire, la barre ailleurs (${JSON.stringify(ends)})`
  )

  // Les chiffres : seulement à partir de 400 px de panneau ; plus étroit, dans l'infobulle.
  const numShown = `getComputedStyle(${row('gen/m00.txt')}.querySelector('[data-testid=git-num]')).display !== 'none'`
  const viewWidth = `document.querySelector('.git-view').getBoundingClientRect().width`
  check(
    (await ui.ev(`${viewWidth} >= 400`)) === (await ui.ev(numShown)) &&
      (await ui.ev(`${row('gen/m00.txt')}.querySelector('.git-row').title.endsWith(' · +1')`)),
    `fiche 327 : chiffres sur la ligne selon la largeur (${await ui.ev(viewWidth)} px), toujours dans l'infobulle`
  )
  const grip = await ui.ev(
    `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
  )
  const width = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  await ui.drag(grip, { x: grip.x - (500 - width), y: grip.y })
  await ui.waitFor(`${viewWidth} >= 400 && ${numShown}`)
  await ui.shot('327-liste-480')
  // La poignée relue où elle est (le panneau a pu s'arrêter avant 500 px), puis ramenée.
  const moved = await ui.ev(
    `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
  )
  await ui.drag(moved, { x: grip.x, y: moved.y })
  // Le glisser laisse une sélection de texte : retirée avant les captures.
  await ui.ev(`getSelection().removeAllRanges(), true`)
  // Revenu sous 400 px : les chiffres repartent dans l'infobulle (revue de l'inc. 2, m7).
  await ui.waitFor(`${viewWidth} < 400`)
  check(
    !(await ui.ev(numShown)),
    `fiche 327 : revenu sous 400 px (${await ui.ev(viewWidth)} px), plus de chiffres sur la ligne`
  )

  // « Ouvrir » et « Finder » au bout de la ligne, au survol seulement.
  // Montés au survol seulement (revue de l'inc. 2, m5) : ailleurs, pas même dans le DOM.
  const actions = (p) =>
    `(${row(p)}.querySelector('[data-testid=git-row-actions]') ? getComputedStyle(${row(p)}.querySelector('[data-testid=git-row-actions]')).opacity : 'absent')`
  const over = await ui.ev(
    `(() => { const r = ${row('gen/m01.txt')}.querySelector('.git-row').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`
  )
  await ui.hover(over)
  await ui.waitFor(`${actions('gen/m01.txt')} === '1' && ${actions('gen/m02.txt')} === 'absent'`)
  // Les chiffres de la ligne survolée partent avec la barre (jamais « +N » seul) ; ailleurs, inchangés.
  check(
    await ui.ev(
      `getComputedStyle(${row('gen/m01.txt')}.querySelector('[data-testid=git-num]')).visibility === 'hidden' && getComputedStyle(${row('gen/m02.txt')}.querySelector('[data-testid=git-num]')).visibility === 'visible'`
    ),
    'fiche 327 : au survol, les chiffres de la ligne cachés avec la barre'
  )
  await ui.shot('327-survol-ouvrir')
  check(
    (await ui.ev(actions('gen/m01.txt'))) === '1' &&
      (await ui.ev(`document.querySelectorAll('[data-testid=git-row-actions]').length`)) === 1,
    'fiche 327 : « Ouvrir » et « Finder » au bout de la ligne survolée, montés pour elle seule'
  )

  // Titres collés (scène 3) : défilé jusqu'au milieu des nouveaux, le titre « Nouveaux » est collé
  // sous la barre, opaque sur toute sa largeur, avec son filet.
  await ui.ev(`${row('gen/m15.txt')}.scrollIntoView({ block: 'start' }), true`)
  // L'état « collé » (`scroll-state`) se met à jour à une image suivante du défilement : attendu, pas
  // supposé (sans cette attente, la mesure dépendait du moment, rouge en sombre sous charge).
  await ui.waitFor(
    `getComputedStyle(document.querySelector('[data-key="state:new"] .git-section-title'), '::after').borderBottomStyle === 'solid'`,
    5000
  )
  const stuck = await ui.ev(`(() => {
    const head = document.querySelector('[data-key="state:new"] .git-section-head')
    const r = head.getBoundingClientRect()
    const bar = document.querySelector('.changes-bar').getBoundingClientRect()
    const y = r.top + r.height / 2
    const tab = document.querySelector('[data-testid=changes-tab]')
    // Sur toute la largeur, aucune ligne de fichier n'est au premier plan sous le titre (au bord
    // droit, la barre de défilement de l'onglet peut l'être : ce n'est pas une ligne).
    const right = Math.min(r.right, tab.getBoundingClientRect().left + tab.clientWidth) - 2
    const hits = [r.left + 2, r.left + r.width / 2, right].map((x) => document.elementFromPoint(x, y))
    const covered = hits.every((e) => !!e && !e.closest('.git-file')) && head.contains(hits[1])
    const missed = hits.filter((e) => !head.contains(e)).map((e) => e?.className || e?.tagName)
    const tools = document.querySelector('.git-toolbar').getBoundingClientRect()
    const after = getComputedStyle(head.querySelector('.git-section-title'), '::after')
    // La poignée du panneau reste au-dessus des rangées collées, à leur hauteur.
    const grip = document.querySelector('.side-panel-resize').getBoundingClientRect()
    const handle = [tools.top + 15, y].every((at) => document.elementFromPoint(grip.left + grip.width / 2, at)?.classList.contains('side-panel-resize'))
    // Le pupitre, collé en bas, reste au-dessus de tout titre collé ou qui défile.
    const dock = document.querySelector('[data-testid=changes-tab] .git-dock')?.getBoundingClientRect()
    const dockOnTop = !dock || [dock.top + 4, dock.top + dock.height / 2].every((at) => document.elementFromPoint(dock.left + dock.width / 2, at)?.closest('.git-dock'))
    return { handle, dockOnTop, tools: Math.round(tools.top - bar.bottom), top: Math.round(r.top - tools.bottom), covered, missed, line: after.borderBottomStyle, bg: getComputedStyle(head).backgroundColor }
  })()`)
  check(
    stuck.handle &&
      stuck.dockOnTop &&
      stuck.tools === 0 &&
      stuck.top === 0 &&
      stuck.covered &&
      stuck.line === 'solid' &&
      !/rgba\(.*, 0\)/.test(stuck.bg),
    `fiche 327 : « Tout cocher » collé sous la barre, le titre collé dessous, opaque, avec son filet (${JSON.stringify(stuck)})`
  )
  await ui.shot('327-titres-colles')
  await ui.ev(`document.querySelector('[data-testid=changes-tab]').scrollTop = 0, true`)

  // Le diff (scène 2) : une ligne coupée a « ↪ » et son signe devant chaque ligne de suite.
  await ui.click(`${row('longue.txt')}.querySelector('[data-testid=changes-name]')`)
  await ui.waitFor(`!!${row('longue.txt')}.querySelector('.diff-wrap')`)
  const wraps = await ui.ev(`(() => {
    const t = ${row('longue.txt')}.querySelector('table.diff-table')
    const add = t.querySelector('tr.diff-add')
    return {
      sign: add.querySelector('[data-testid=diff-sign]').textContent,
      wraps: [...add.querySelectorAll('.diff-wrap')].map((w) => w.textContent),
      lines: Math.round(add.querySelector('td.diff-code').getBoundingClientRect().height / 19),
      del: t.querySelector('tr.diff-del [data-testid=diff-sign]').textContent
    }
  })()`)
  check(
    wraps.sign === '+' &&
      wraps.del === '−' &&
      wraps.wraps.length === wraps.lines - 1 &&
      wraps.wraps.length > 0 &&
      wraps.wraps.every((w) => w === '↪+'),
    `fiche 327 : « ↪ » et le signe sur chaque ligne de suite (${JSON.stringify(wraps)})`
  )
  await ui.ev(
    `${row('longue.txt')}.querySelector('table.diff-table').scrollIntoView({ block: 'center' }), true`
  )
  await ui.shot('327-diff-suite')
  await ui.click(`${row('longue.txt')}.querySelector('[data-testid=changes-name]')`)
  await ui.waitFor(`!${row('longue.txt')}.querySelector('[data-testid=changes-diff]')`)

  rmSync(join(workspace, 'gen'), { recursive: true })
  rmSync(join(workspace, 'logo.png'))
  rmSync(join(workspace, 'outil.wasm'))
  git('checkout', '--', 'longue.txt')
  await ui.click(refresh)
  await ui.waitFor(`${files}.length === 2`)
}

/**
 * 497 fichiers, la limite de la liste (500) moins de quoi rester en deçà (revue de l'inc. 2, m5) :
 * plus rien n'est replié d'office. Les fichiers sont là avant l'ouverture de la vue (sinon ils
 * seraient « apparus depuis », que « Tout cocher » laisse de côté). Le premier rendu, « Tout cocher »
 * puis 20 × ↓ sont comptés en images (`requestAnimationFrame`, attente de `git status` dans le
 * main comprise ; la suite `git` tourne seule, et une machine surchargée donne un rouge « non
 * mesuré », fiche 345) et en temps processeur de l'app (fil de la page et main, `app-tasks.mjs`),
 * aux mêmes bornes converties à 60 images par seconde (120 images : 2 000 ms, 30 : 500, 60 :
 * 1 000) ; plus le garde-fou de blocage synchrone du main.
 */
export async function fiveHundred(scheme) {
  const dir = mkdtempSync(join(tmpdir(), 'bob-e2e-git-500-'))
  const workspace = join(dir, 'projet')
  mkdirSync(join(workspace, 'big'), { recursive: true })
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd: workspace
    })
  writeFileSync(join(workspace, 'README.md'), '# Démo\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  for (let i = 0; i < 497; i++) writeFileSync(join(workspace, 'big', `f${i}.txt`), `ligne ${i}\n`)
  const files = `[...document.querySelectorAll('[data-testid=changes-file]')]`
  const count = `(() => { window.__frames = 0; window.__counting = true; const tick = () => { if (!window.__counting) return; window.__frames++; requestAnimationFrame(tick) }; requestAnimationFrame(tick); return true })()`
  const stop = `(() => { window.__counting = false; return window.__frames })()`
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        const renderTasks = await watchTasks(ui)
        await ui.ev(count)
        await ui.click(ui.$('git-branch'))
        await ui.waitFor(`${files}.length === 497`, 60000)
        const render = await ui.ev(stop)
        const renderCpu = await renderTasks()
        const allTasks = await watchTasks(ui)
        await ui.ev(count)
        await ui.click(ui.$('git-check-shown'))
        await ui.waitFor(`${files}.every((r) => r.querySelector('input').checked)`, 30000)
        const all = await ui.ev(stop)
        const allCpu = await allTasks()
        await ui.click(ui.$('git-check-shown'))
        await ui.waitFor(`${files}.every((r) => !r.querySelector('input').checked)`, 30000)
        const first = `${files}[0].querySelector('.changes-check')`
        await ui.ev(`${first}.focus(), true`)
        const downTasks = await watchTasks(ui)
        await ui.ev(count)
        // Une seule section (« Nouveaux ») : 20 × ↓ amènent la 21e ligne.
        for (let i = 0; i < 20; i++) await ui.press('ArrowDown')
        await ui.waitFor(`document.activeElement === ${files}[20].querySelector('.changes-check')`)
        const down = await ui.ev(stop)
        const downCpu = await downTasks()
        const tips = await ui.ev(
          `document.querySelectorAll('[data-testid=git-row-actions]').length`
        )
        const said = `rendu en ${render} images (${renderCpu.spent} ms de processeur), « Tout cocher » en ${all} (${allCpu.spent} ms), 20 × ↓ en ${down} (${downCpu.spent} ms)`
        check(tips <= 1, `fiche 327 : 497 fichiers, ${tips} groupe de boutons monté`)
        // La machine surchargée pendant l'une des trois mesures : celle-là compte.
        const steps = [renderCpu, allCpu, downCpu]
        const measured = steps.find((t) => t.machine.busy) ?? renderCpu
        wallBudget(
          render <= 120 && all <= 30 && down <= 60,
          `fiche 327 : 497 fichiers en images (≤ 120, 30, 60) : ${said}`,
          measured
        )
        cpuBudget(
          renderCpu.spent <= 2000 && allCpu.spent <= 500 && downCpu.spent <= 1000,
          `fiche 327 : 497 fichiers en processeur (≤ 2 000, 500, 1 000 ms) : ${said}`,
          measured
        )
        noSyncBlock(renderCpu, 2000, 'fiche 327 : rendu des 497 fichiers')
        noSyncBlock(allCpu, 500, 'fiche 327 : « Tout cocher »')
        noSyncBlock(downCpu, 1000, 'fiche 327 : 20 × ↓')
        await ui.shot('327-cinq-cents')
        // Défilé jusqu'au bout : la dernière ligne entière au-dessus du pupitre (lot de la fiche 327).
        await ui.ev(
          `(() => { const t = document.querySelector('.changes-tab'); t.scrollTop = t.scrollHeight; return true })()`
        )
        await ui.frames()
        const end = await ui.ev(`(() => {
          const rows = document.querySelectorAll('[data-testid=changes-file]')
          const last = rows[rows.length - 1].querySelector('.git-row').getBoundingClientRect()
          const dock = document.querySelector('.git-dock').getBoundingClientRect()
          return { last: Math.round(last.bottom), dock: Math.round(dock.top) }
        })()`)
        check(
          end.last <= end.dock - 23,
          `fiche 327 : au bout de la liste, la dernière ligne finit à ${end.last}, au-dessus du fondu du pupitre (${end.dock} − 23)`
        )
      },
      undefined,
      'demo',
      { BOBINE_WORKSPACE: workspace }
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
