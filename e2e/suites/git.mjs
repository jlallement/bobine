import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, check, withApp } from '../lib.mjs'

/**
 * Barre de titre et branche git (fiche 049) : titre aligné à gauche avec le menu de la
 * conversation, dégradé quand le fil défile dessous, plus de bouton terminal ; branche du dossier
 * dans la zone de saisie, qui ouvre « Modifications » sur l'état git. Vrai dépôt git local, sur une
 * branche `feat`, scénario `modifications`.
 */
export async function gitSuite(scheme) {
  console.log(`\n— Barre de titre et branche (${scheme})`)
  const dir = mkdtempSync(join(tmpdir(), 'bob-e2e-git-'))
  const workspace = join(dir, 'projet')
  mkdirSync(workspace)
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd: workspace
    })
      .toString()
      .trim()
  writeFileSync(join(workspace, 'README.md'), '# Démo\n\nVersion 1\n\n## Utilisation\n')
  const longue = (k) =>
    Array.from({ length: 30 }, (_, i) => `ligne ${i + 1}${i === 19 ? k : ''}`).join('\n') + '\n'
  writeFileSync(join(workspace, 'longue.txt'), longue(''))
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  git('checkout', '-q', '-b', 'feat')
  // Fiche 312 : un `origin` nu local, jamais un vrai distant, pour « Publier » et « Pousser ».
  const origin = join(dir, 'origin.git')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  git('remote', 'add', 'origin', origin)
  // Verrou de fin de tour de l'agent factice (`docs/mock-agent.md`) : la réponse reste en cours le
  // temps de la mesure, quelle que soit la vitesse de l'agent (fiche 279).
  const turnLock = join(dir, 'verrou')
  const shade = `Number(getComputedStyle(document.querySelector('.main-header'), '::after').opacity)`
  const scroller = `document.querySelector('.main > .scroll')`
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.waitFor(`${ui.$('git-branch')}?.innerText.trim() === 'feat'`)

        await ui.send('Fais les modifications')
        await ui.ready()
        await ui.waitFor(`${ui.$('git-branch')}?.dataset.dirty === 'true'`)

        // Titre à gauche, avec le menu de la conversation.
        await ui.waitFor(`!!${ui.$('title-menu')}`)
        const box = await ui.ev(
          `(() => { const t = ${ui.$('title-menu')}.getBoundingClientRect(); const h = document.querySelector('.main-header').getBoundingClientRect(); return { left: t.left - h.left, width: h.width } })()`
        )
        check(
          (await ui.ev(`${ui.$('title-menu')}.innerText.trim()`)) === 'Fais les modifications' &&
            box.left < 40,
          'titre de la conversation aligné à gauche'
        )
        await ui.click(ui.$('title-menu'))
        await ui.waitFor(`!!${ui.$('title-rename')}`)
        await ui.shot('38-menu-titre')
        await ui.click(ui.$('title-rename'))
        await ui.waitFor(`!!${ui.$('title-input')}`)
        await ui.ev(`${ui.$('title-input')}.focus(); ${ui.$('title-input')}.select(); true`)
        await ui.type('Modifs du README')
        await ui.enter()
        await ui.waitFor(`${ui.$('title-menu')}?.innerText.trim() === 'Modifs du README'`)
        await ui.waitFor(
          `[...document.querySelectorAll('[data-testid=history-item]')].some((i) => i.innerText.includes('Modifs du README'))`
        )
        await ui.click(ui.$('title-menu'))
        await ui.waitFor(`!!${ui.$('title-delete')}`)
        await ui.click(ui.$('title-delete'))
        await ui.waitFor(`!!${ui.$('delete-dialog')}`)
        await ui.click(`${ui.$('delete-dialog')}.querySelector('.btn.ghost')`)
        // Radix bloque les clics sur la page le temps de refermer la boîte.
        await ui.waitFor(
          `!${ui.$('delete-dialog')} && document.body.style.pointerEvents !== 'none'`
        )

        // Branche : « Modifications » sur l'état git du dossier.
        await ui.click(ui.$('git-branch'))
        await ui.waitFor(
          `${ui.$('changes-view-git')}?.getAttribute('aria-selected') === 'true' && document.querySelectorAll('[data-testid=changes-file]').length === 2`
        )
        check(true, 'clic sur la branche : « Modifications » sur l’état git, 2 fichiers')
        await ui.shot('73-branche-modifications')

        // Vue Git (fiche 312, V1) : rien de coché, rangé par état, le pupitre dit une seule phrase ;
        // ni « Ouvrir une PR » ni « Fusionner » hors worktree.
        const files = `[...document.querySelectorAll('[data-testid=changes-file]')]`
        const row = (path) => `${files}.find((r) => r.dataset.path === ${JSON.stringify(path)})`
        const checkOf = (path) => `${row(path)}.querySelector('[data-testid=changes-check]')`
        // L'état de la branche arrive après la liste : « Publier » attendu, pas supposé.
        await ui.waitFor(`!!${ui.$('changes-publish')}`)
        check(
          (await ui.ev(`${files}.every((r) => !r.querySelector('input').checked)`)) &&
            // Pas de phrase d'attente : le pupitre propose déjà « Publier » (un seul distant).
            // Le pupitre : son champ, vide, même rien de coché (fiche 327, inc. 3).
            (await ui.ev(
              `!!${ui.$('changes-publish')} && ${ui.$('changes-commit-message')}?.value === ''`
            )) &&
            (await ui.ev(
              `[...document.querySelectorAll('[data-testid=git-section]')].map((s) => s.dataset.key).join()`
            )) === 'state:modified,state:new' &&
            !(await ui.ev(`!!${ui.$('worktree-pr')} || !!${ui.$('worktree-merge')}`)),
          'vue Git hors worktree : rien de coché, sections par état, sans PR ni fusion'
        )
        await ui.shot('312-git-rien-coche')
        // Largeurs étroites (revue du 316 : « Tout cocher » sortait de 11 px à 760 px) : à 760 et
        // 820 px de fenêtre, puis panneau à sa largeur minimale, rien ne sort de l'onglet.
        const inside = async (when) => {
          const out = await ui.ev(`(() => {
            const tab = document.querySelector('[data-testid=changes-tab]')
            const box = tab.getBoundingClientRect()
            return [...tab.querySelectorAll('*')]
              .filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().right > box.right + 1)
              .slice(0, 5)
              .map((e) => e.dataset.testid || e.getAttribute('class') || e.tagName)
          })()`)
          check(
            out.length === 0,
            `vue Git, ${when} : rien ne sort du panneau (${JSON.stringify(out)})`
          )
        }
        for (const width of [760, 820]) {
          await ui.viewport(width, 900)
          // Le panneau a pu se replier faute de place : rouvert, sur la vue Git.
          if (!(await ui.ev(`!!${ui.$('side-panel')}`))) await ui.click(ui.$('changes-toggle'))
          await ui.waitFor(`!!${ui.$('changes-view-git')}`)
          if (!(await ui.ev(`!!${ui.$('git-view')}`))) await ui.click(ui.$('changes-view-git'))
          await ui.waitFor(`!!${ui.$('git-check-shown')}`)
          await inside(`fenêtre de ${width} px`)
          // F3 : la branche reste lisible, dans l'étiquette du pupitre (fiche 327, inc. 3), plus dans
          // la barre de l'onglet.
          check(
            await ui.ev(
              `(() => { const e = document.querySelector('[data-testid=changes-commit-branch]'); return !!e && e.getClientRects().length > 0 && e.innerText.includes('feat') && !document.querySelector('.changes-bar .changes-branch') })()`
            ),
            `vue Git, fenêtre de ${width} px : la branche lisible`
          )
          // L'étiquette et la branche sur une ligne, à la largeur d'ouverture (fiche 327, inc. 3).
          const head = await ui.ev(
            `(() => { const h = document.querySelector('.git-compose-head'); const r = h.getBoundingClientRect(); const b = h.querySelector('.git-compose-branch')?.getBoundingClientRect(); return { height: Math.round(r.height), inside: !b || b.right <= r.right + 0.5 } })()`
          )
          check(
            head.height <= 20 && head.inside,
            `vue Git, fenêtre de ${width} px : « Message du commit » et la branche sur une ligne (${JSON.stringify(head)})`
          )
          await ui.shot(`312-git-${width}`)
        }
        await ui.viewport()
        if (!(await ui.ev(`!!${ui.$('side-panel')}`))) await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-view-git')}`)
        if (!(await ui.ev(`!!${ui.$('git-view')}`))) await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('git-view')}`)
        const grip = await ui.ev(
          `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
        )
        await ui.drag(grip, { x: grip.x + 900, y: grip.y })
        await ui.waitFor(`${ui.$('side-panel')}.getBoundingClientRect().width < 290`)
        await inside('panneau à sa largeur minimale')
        await ui.shot('312-git-panneau-min')
        const back = await ui.ev(
          `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
        )
        await ui.drag(back, { x: grip.x, y: back.y })
        // « Tout cocher », la case de l'en-tête (fiche 327, inc. 2) : tout, puis plus rien.
        await ui.click(ui.$('git-check-shown'))
        await ui.waitFor(`${files}.every((r) => r.querySelector('input').checked)`)
        await ui.shot('312-git-tout-coche')
        await ui.click(ui.$('git-check-shown'))
        await ui.waitFor(`${files}.every((r) => !r.querySelector('input').checked)`)
        // Un clic sur la ligne déplie le diff (plus de chevron, fiche 327, inc. 2) : plus de ligne du
        // chemin dessous ; la ligne ouverte a un fond léger, le cadre du diff collé dessous, au même
        // bord gauche, et sa case reste alignée sur les autres.
        await ui.click(`${row('src/app.js')}.querySelector('[data-testid=changes-dir]')`)
        await ui.waitFor(`!!${row('src/app.js')}.querySelector('[data-testid=changes-diff] table')`)
        const opened = await ui.ev(`(() => {
          const li = ${row('src/app.js')}
          const r = li.querySelector('.git-row').getBoundingClientRect()
          const d = li.querySelector('[data-testid=changes-diff]').getBoundingClientRect()
          return {
            path: !!li.querySelector('[data-testid=git-diff-path]'),
            gap: Math.round(d.top - r.bottom),
            left: Math.round(d.left - r.left),
            bg: getComputedStyle(li.querySelector('.git-row')).backgroundColor !== getComputedStyle(document.querySelector('.git-list')).backgroundColor,
            boxes: [...document.querySelectorAll('.git-row .changes-check')].map((b) => Math.round(b.getBoundingClientRect().left))
          }
        })()`)
        check(
          !opened.path &&
            opened.gap === 0 &&
            opened.left === 0 &&
            opened.bg &&
            new Set(opened.boxes).size === 1,
          `fiche 327 : ligne ouverte, fond léger, diff collé sans décalage, cases alignées (${JSON.stringify(opened)})`
        )
        await ui.shot('312-git-diff-deplie')
        await ui.click(`${row('src/app.js')}.querySelector('[data-testid=changes-name]')`)
        await ui.waitFor(`!${row('src/app.js')}.querySelector('[data-testid=changes-diff]')`)
        // Un diff qui commence par une ligne repliée « ⋯ » : la colonne des numéros garde la largeur
        // du plus grand numéro (revue du build v3 de la fiche 312, 2 : elle prenait la moitié).
        writeFileSync(join(workspace, 'longue.txt'), longue(' changée'))
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        await ui.waitFor(`!!${row('longue.txt')}`)
        await ui.click(`${row('longue.txt')}.querySelector('[data-testid=changes-name]')`)
        await ui.waitFor(`!!${row('longue.txt')}.querySelector('table.diff-table tr.diff-skip')`)
        // Largeur attendue : les chiffres du plus grand numéro, le signe (2ch, fiche 327, inc. 2) et
        // 14 px, mesurée dans la police de la gouttière.
        const gutter = await ui.ev(
          `(() => { const t = ${row('longue.txt')}.querySelector('table.diff-table'); const first = t.querySelector('tbody tr'); const g = t.querySelector('td.diff-gutter-c').getBoundingClientRect(); const probe = document.createElement('span'); probe.textContent = '0'.repeat(100); probe.style.position = 'absolute'; t.appendChild(probe); const ch = probe.getBoundingClientRect().width / 100; probe.remove(); const digits = Number(getComputedStyle(t.querySelector('col.diff-col-gutter')).getPropertyValue('--diff-no-digits')) || 3; return { skipFirst: first.classList.contains('diff-skip'), gutter: Math.round(g.width), expected: Math.round((digits + 2) * ch + 14), table: Math.round(t.getBoundingClientRect().width) } })()`
        )
        check(
          gutter.skipFirst &&
            Math.abs(gutter.gutter - gutter.expected) <= 1 &&
            gutter.gutter < gutter.table * 0.2,
          `diff qui commence par « ⋯ » : colonne des numéros à la largeur des numéros (${JSON.stringify(gutter)})`
        )
        await ui.click(`${row('longue.txt')}.querySelector('[data-testid=changes-name]')`)
        git('checkout', '--', 'longue.txt')
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        await ui.waitFor(`!${row('longue.txt')}`)
        // Mode Dossier par le menu « Ranger » (fiche 327, inc. 2), puis retour à « État ».
        await ui.click(ui.$('git-arrange'))
        await ui.waitFor(`!!${ui.$('git-mode-folder')}`)
        await ui.shot('327-ranger-menu')
        await ui.click(ui.$('git-mode-folder'))
        await ui.waitFor(`${ui.$('git-section')}?.dataset.key === 'dir:'`)
        await ui.shot('312-git-mode-dossier')
        await ui.click(ui.$('git-arrange'))
        await ui.waitFor(`!!${ui.$('git-mode-state')}`)
        await ui.click(ui.$('git-mode-state'))
        await ui.waitFor(`${ui.$('git-section')}?.dataset.key === 'state:modified'`)

        // Fiche 327 (inc. 1 et sa revue, M3 et M4) : ouverte d'un clic sur l'onglet « Git », la vue
        // donne le clavier à la première ligne, et la ligne courante se voit ; ↓↓ puis Espace coche
        // la troisième, et elle seule.
        writeFileSync(join(workspace, 'clavier.txt'), 'clavier\n')
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        await ui.waitFor(`${files}.length === 3`)
        await ui.click(ui.$('changes-view-conversation'))
        await ui.waitFor(`!${ui.$('git-view')}`)
        await ui.click(ui.$('changes-view-git'))
        const boxes = `[...document.querySelectorAll('.git-row .changes-check')]`
        await ui.waitFor(
          `document.activeElement === ${boxes}[0] && document.querySelector('.git-list').hasAttribute('data-keyboard') && getComputedStyle(${boxes}[0].closest('.git-row')).outlineStyle === 'solid'`
        )
        await ui.shot('327-clavier-ouverture')
        // ↓ passe au titre « Nouveaux » (fiche 327, inc. 2) : l'anneau est sur le titre et sa case.
        const newHead = `document.querySelector('[data-key="state:new"] [data-testid=git-section-check]')`
        await ui.press('ArrowDown')
        await ui.waitFor(
          `document.activeElement === ${newHead} && getComputedStyle(${newHead}.closest('.git-section-title')).outlineStyle === 'solid'`
        )
        await ui.shot('327-clavier-titre')
        await ui.press('ArrowDown')
        await ui.press('ArrowDown')
        await ui.press(' ')
        await ui.waitFor(
          `document.activeElement === ${boxes}[2] && ${boxes}[2].checked && !${boxes}[0].checked && !${boxes}[1].checked`
        )
        await ui.shot('327-clavier-coche')
        await ui.press(' ')
        await ui.waitFor(`${boxes}.every((b) => !b.checked)`)
        check(
          true,
          'fiche 327 : ouverte depuis l’onglet, le clavier sur la première ligne ; ↓ le titre, ↓↓ Espace coche la troisième'
        )
        // Maj+Espace : les fichiers du même état, d'un geste groupé ; pas le modifié, ni clavier.txt,
        // « apparu depuis » (revue B, 4) ; puis plus rien. Ni la case seule (Espace natif) en plus.
        const appearedBox = `${row('clavier.txt')}.querySelector('.changes-check')`
        const appBox = `${row('src/app.js')}.querySelector('.changes-check')`
        await ui.press(' ', 8)
        await ui.waitFor(`${appBox}.checked && !${appearedBox}.checked && !${boxes}[0].checked`)
        await ui.shot('327-maj-espace')
        await ui.press(' ', 8)
        await ui.waitFor(`${boxes}.every((b) => !b.checked)`)
        // Espace sur le titre coche le groupe.
        await ui.press('ArrowUp')
        await ui.press('ArrowUp')
        await ui.waitFor(`document.activeElement === ${newHead}`)
        await ui.press(' ')
        await ui.waitFor(`${appBox}.checked && !${appearedBox}.checked && !${boxes}[0].checked`)
        await ui.press(' ')
        await ui.waitFor(`${boxes}.every((b) => !b.checked)`)
        check(
          true,
          'fiche 327 : Maj+Espace coche le même état ; Espace sur un titre, son groupe ; jamais un apparu'
        )
        // Retour sur une ligne : c'est elle où Tab entrera.
        await ui.press('ArrowDown')
        await ui.waitFor(`document.activeElement === ${boxes}[1]`)
        // Troisième revue (majeur 2) : un geste de souris retire le repère clavier ; entrer ensuite
        // dans la liste au Tab met encore l'anneau sur toute la ligne, pas sur la case.
        await ui.ev(
          `document.querySelector('.git-list').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`
        )
        await ui.waitFor(`!document.querySelector('.git-list').hasAttribute('data-keyboard')`)
        await ui.ev(`(() => {
          const all = [...document.querySelectorAll('button, input, [tabindex]')].filter(
            (e) => e.tabIndex >= 0 && !e.disabled && e.getClientRects().length > 0
          )
          const row = all.find((e) => e.matches('.git-row .changes-check'))
          all[all.indexOf(row) - 1].focus()
        })()`)
        await ui.press('Tab')
        await ui.waitFor(
          `document.activeElement?.matches('.git-row .changes-check') && !document.querySelector('.git-list').hasAttribute('data-keyboard') && getComputedStyle(document.activeElement.closest('.git-row')).outlineStyle === 'solid' && getComputedStyle(document.activeElement).outlineStyle === 'none'`
        )
        await ui.shot('327-clavier-tab')
        check(true, 'fiche 327 : entrée au Tab, l’anneau sur toute la ligne, aucun sur la case')
        rmSync(join(workspace, 'clavier.txt'))
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        await ui.waitFor(`${files}.length === 2`)

        // Fiche 327, inc. 2 : la liste de la maquette A, sur 35 fichiers (30 nouveaux, une image, un
        // binaire, une ligne longue).
        await listOfMockupA(ui, { workspace, git, longue, files, row })

        // README.md coché : le sujet de Bobine tout de suite, puis celui de l'agent (fiche 246).
        await ui.click(checkOf('README.md'))
        await ui.waitFor(`${ui.$('changes-commit-message')}?.value === 'docs: update README.md'`)
        const draft = `${ui.$('changes-commit-form')}?.dataset.draft`
        await ui.waitFor(`${draft} === 'agent'`, 15000)
        const message = `${ui.$('changes-commit-message')}.value`
        // Cocher puis décocher src/app.js : « les fichiers cochés ont changé », dit par l'infobulle
        // de « ✦ Rédiger à nouveau » (fiche 327, inc. 3), puis plus rien.
        const line = `(${ui.$('changes-commit-write')}.title ?? '')`
        await ui.click(checkOf('src/app.js'))
        await ui.waitFor(
          `${line}.startsWith(${JSON.stringify(L('worktreeCycle.commit.draft.changedFollows'))})`
        )
        await ui.click(checkOf('src/app.js'))
        await ui.waitFor(
          `!${line}.startsWith(${JSON.stringify(L('worktreeCycle.commit.draft.changedFollows'))})`
        )
        check(
          (await ui.ev(message)).startsWith('feat: update README.md'),
          'cases changées puis remises : le message rédigé reste, sans relance'
        )
        await ui.shot('123-committer-hors-worktree')
        // F21 (chasse 1.4) : relire « Ce tour », masquer le panneau, puis revenir committer. La case
        // et le message retouché sont toujours là.
        const field = ui.$('changes-commit-message')
        await ui.ev(
          `${field}.focus(); ${field}.setSelectionRange(${field}.value.length, ${field}.value.length); true`
        )
        await ui.type(' (relu)')
        const retouched = await ui.ev(`${field}.value`)
        const kept = `${checkOf('README.md')}?.checked === true && ${ui.$('changes-commit-message')}?.value === ${JSON.stringify(retouched)}`
        await ui.click(ui.$('changes-view-conversation'))
        await ui.waitFor(`!${ui.$('git-view')}`)
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(kept)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!${ui.$('side-panel')}`)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-view-git')}`)
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(kept)
        check(
          retouched.endsWith(' (relu)') &&
            (await ui.ev(`${ui.$('changes-commit-message')}.value`)) === retouched,
          'F21 : Ce tour, panneau masqué puis rouvert : la case et le message retouché restent'
        )
        await ui.shot('312-retour-sur-git')
        await ui.click(ui.$('changes-commit-confirm'))
        await ui.waitFor(`!!${ui.$('changes-commit-undo')}`)
        await ui.waitFor(`${files}.length === 1`)
        // Sans branche suivie et avec un seul distant : « Publier sur origin » (fiche 312, D8).
        await ui.waitFor(`!!${ui.$('changes-publish')}`)
        await ui.shot('123-committe-hors-worktree')
        await ui.click(ui.$('changes-commit-undo'))
        await ui.waitFor(
          `${ui.$('changes-commit-note')}?.innerText === ${JSON.stringify(L('worktreeCycle.commit.undone'))}`
        )
        await ui.waitFor(`${files}.length === 2`)

        // Committer les deux (la case de chaque section, fiche 327, inc. 2), puis publier la branche.
        await ui.ev(
          `[...document.querySelectorAll('[data-testid=git-section-check]')].forEach((b) => b.click()), true`
        )
        await ui.waitFor(`!${ui.$('changes-commit-confirm')}.disabled`, 15000)
        await ui.click(ui.$('changes-commit-confirm'))
        await ui.waitFor(`${files}.length === 0 && !!${ui.$('changes-publish')}`)
        await ui.shot('312-publier')
        await ui.click(ui.$('changes-publish'))
        await ui.waitFor(`!!${ui.$('changes-push-done')}`, 30000)
        check(
          git('rev-parse', 'feat') ===
            execFileSync('git', ['rev-parse', 'feat'], { cwd: origin }).toString().trim() &&
            !(await ui.ev(`!!${ui.$('changes-commit-undo')}`)),
          'branche publiée sur l’origin local, « Défaire » parti'
        )
        await ui.shot('312-publiee')

        // Un collègue pousse entre-temps ; un fichier apparaît pendant la relecture (E3).
        const other = join(dir, 'collegue')
        execFileSync('git', ['clone', '-q', '-b', 'feat', origin, other])
        writeFileSync(join(other, 'COLLEGUE.md'), 'poussé avant nous\n')
        execFileSync(
          'git',
          ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', 'add', '.'],
          { cwd: other }
        )
        execFileSync(
          'git',
          [
            '-c',
            'user.name=e2e',
            '-c',
            'user.email=e2e@example.invalid',
            'commit',
            '-qm',
            'collègue'
          ],
          { cwd: other }
        )
        execFileSync('git', ['push', '-q'], { cwd: other })
        // Écrit pendant la relecture, hors de tout tour (ce qu'un tour écrit est « vu » à sa fin,
        // troisième revue, R2), puis « Actualiser ».
        mkdirSync(join(workspace, 'tmp'), { recursive: true })
        writeFileSync(join(workspace, 'tmp', 'essai-2.txt'), 'brouillon\n')
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        await ui.waitFor(`!!${ui.$('git-appeared')}`)
        // Le badge, et « Tout cocher » qui ne le prend pas (revue B, 4, 14) : seul fichier listé,
        // apparu depuis, rien à cocher d'un geste groupé.
        check(
          (await ui.ev(
            `!!${row('tmp/essai-2.txt')}.querySelector('[data-testid=git-appeared]')`
          )) &&
            (await ui.ev(`${ui.$('git-check-shown')}.disabled`)) &&
            !(await ui.ev(`${checkOf('tmp/essai-2.txt')}.checked`)),
          'E3 : apparu pendant la relecture, marqué, et jamais pris par « Tout cocher »'
        )
        await ui.shot('312-apparu-depuis')
        await ui.click(checkOf('tmp/essai-2.txt'))
        await ui.waitFor(`!${ui.$('changes-commit-confirm')}.disabled`, 15000)
        await ui.click(ui.$('changes-commit-confirm'))
        await ui.waitFor(`!!${ui.$('changes-push-button')}`)
        await ui.shot('312-pousser')
        await ui.click(ui.$('changes-push-button'))
        await ui.waitFor(`${ui.$('changes-push-refused')}?.dataset.refusal === 'behind'`, 30000)
        check(
          (await ui.ev(`${ui.$('changes-push-output')}.textContent`)).includes('[rejected]') &&
            (await ui.ev(`!${ui.$('changes-push-button')}.classList.contains('primary')`)),
          'refus « fetch first » : la sortie de git entière, « Pousser » en contour, rien de forcé'
        )
        await ui.ev(`${ui.$('changes-push-refused')}.scrollIntoView({ block: 'end' }), true`)
        await ui.shot('312-refus-fetch-first')

        // Chasse dev 1.4, F2 : un fichier en conflit (fusion arrêtée) est « En conflit », et le
        // commit refusé ; résolu en gardant les marqueurs, « Committer quand même » les confirme.
        git('switch', '-q', '-c', 'conflit-b')
        writeFileSync(join(workspace, 'CONFLIT.md'), 'version B\n')
        git('add', '.')
        git('commit', '-qm', 'b')
        git('switch', '-q', 'feat')
        writeFileSync(join(workspace, 'CONFLIT.md'), 'version A\n')
        git('add', '.')
        git('commit', '-qm', 'a')
        try {
          git('merge', '-q', 'conflit-b')
        } catch {
          // Conflit attendu.
        }
        // Un autre fichier modifié, cochable, le temps de vérifier le refus (retiré ensuite).
        writeFileSync(join(workspace, 'AUTRE.md'), 'autre\n')
        const refresh = `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        await ui.click(refresh)
        await ui.waitFor(`!!${row('CONFLIT.md')}?.querySelector('[data-testid=git-conflict-lock]')`)
        // Fiche 327 (inc. 1) : un fichier en conflit n'a pas de case, un ⚠ à sa place ; il ne se
        // coche pas. Un autre fichier coché, le commit reste refusé tant que le conflit est là.
        check(
          (await ui.ev(
            `!${row('CONFLIT.md')}.querySelector('[data-testid=changes-check]') && !!${row('CONFLIT.md')}.querySelector('[data-testid=git-conflict-lock]')`
          )) === true,
          'fiche 327 : un fichier en conflit n’a pas de case (⚠ à sa place)'
        )
        // Espace sur le ⚠ : rien de coché (revue de l'inc. 1, B1).
        await ui.ev(
          `${row('CONFLIT.md')}.querySelector('[data-testid=git-conflict-lock]').focus(), true`
        )
        await ui.press(' ')
        check(
          (await ui.ev(
            `${row('CONFLIT.md')}.dataset.checked === undefined && ${ui.$('changes-commit-confirm')}.disabled`
          )) === true,
          'fiche 327 : Espace sur le ⚠ ne coche rien'
        )
        const notConflict = `${files}.find((r) => r.dataset.path !== 'CONFLIT.md' && r.querySelector('[data-testid=changes-check]'))`
        await ui.waitFor(`!!${notConflict}`)
        await ui.click(`${notConflict}.querySelector('[data-testid=changes-check]')`)
        await ui.waitFor(`!!${ui.$('changes-commit-conflict')}`)
        check(
          (await ui.ev(`${ui.$('git-section')}.dataset.key`)) === 'state:conflict' &&
            (await ui.ev(`${ui.$('changes-commit-confirm')}.disabled`)),
          'F2 : « En conflit » en tête, « Committer » refusé avec la raison'
        )
        await ui.shot('312-conflit-refuse')
        rmSync(join(workspace, 'AUTRE.md'))
        // Fusion abandonnée ; une note qui cite des marqueurs (un cas légitime) est cochée.
        git('merge', '--abort')
        writeFileSync(
          join(workspace, 'NOTES.md'),
          '# Exemple\n\n<<<<<<< HEAD\nnous\n=======\neux\n>>>>>>> autre\n'
        )
        await ui.click(refresh)
        await ui.waitFor(`!${ui.$('changes-commit-conflict')} && !!${row('NOTES.md')}`)
        await ui.click(checkOf('NOTES.md'))
        await ui.waitFor(`!${ui.$('changes-commit-confirm')}.disabled`, 15000)
        await ui.click(ui.$('changes-commit-confirm'))
        await ui.waitFor(`!!${ui.$('changes-commit-markers')}`)
        check(
          (await ui.ev(`${ui.$('changes-commit-markers')}.innerText`)).includes('NOTES.md') &&
            git('log', '-1', '--format=%s') === 'a',
          'F2 : marqueurs dits, rien de committé sans confirmation'
        )
        await ui.shot('312-conflit-marqueurs')
        await ui.click(ui.$('changes-commit-anyway'))
        await ui.waitFor(`!!${ui.$('changes-commit-undo')}`, 15000)
        check(
          git('show', 'HEAD:NOTES.md').includes('=======') &&
            git('log', '-1', '--format=%s') !== 'a',
          'F2 : « Committer quand même » committe la note'
        )

        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!${ui.$('side-panel')}`)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(
          `${ui.$('changes-view-conversation')}?.getAttribute('aria-selected') === 'true'`
        )
        check(true, 'pastille des modifications : vue de la conversation')
        await ui.click(
          `${ui.$('side-panel')}.querySelector('[aria-label="${L('sidePanel.close')}"]')`
        )
        await ui.waitFor(`!${ui.$('side-panel')}`)

        // Pendant une réponse : les boutons au survol de la réponse ne touchent pas « Écrit… ».
        writeFileSync(turnLock, '')
        await ui.send('/scenario lent')
        await ui.waitFor(
          `!!document.querySelector('.working') && document.querySelectorAll('.msg-agent-actions').length > 0`
        )
        const gap = await ui.ev(
          `(() => { const a = [...document.querySelectorAll('.msg-agent-actions')].at(-1).getBoundingClientRect(); const w = document.querySelector('.working').getBoundingClientRect(); return Math.round(w.top - a.bottom) })()`
        )
        check(gap >= 2, `boutons de la réponse et indicateur d’activité séparés (${gap} px)`)
        rmSync(turnLock, { force: true })
        await ui.ready()

        // Fondus du fil : en haut quand le fil défile sous la barre, en bas tant qu'il en reste.
        // Ils suivent le défilement par une ligne de temps CSS, relevée au rendu d'une image : on
        // lit après deux images rendues, pas après un délai (fiche 250, runner macOS de GitHub).
        const fades = async () => ({
          top: await ui.ev(shade),
          bottom: await ui.ev(
            `Number(getComputedStyle(document.querySelector('.thread-dock'), '::before').opacity)`
          )
        })
        await ui.ev(`${scroller}.scrollTop = 0; true`)
        await ui.frames()
        const atTop = await fades()
        await ui.ev(`${scroller}.scrollTop = 300; true`)
        await ui.frames()
        const middle = await fades()
        await ui.ev(`${scroller}.scrollTop = ${scroller}.scrollHeight; true`)
        await ui.frames()
        const atEnd = await fades()
        check(
          atTop.top < 0.05 &&
            atTop.bottom > 0.95 &&
            middle.top > 0.95 &&
            middle.bottom > 0.95 &&
            atEnd.top > 0.95 &&
            atEnd.bottom < 0.05,
          `fondus du fil : haut ${atTop.top} → ${middle.top}, bas ${middle.bottom} → ${atEnd.bottom}`
        )
        await ui.ev(`${scroller}.scrollTop = 300; true`)
        await ui.waitFor(`!!${ui.$('scroll-to-bottom')}`)
        await ui.shot('39-degrade-titre')
        await ui.click(ui.$('scroll-to-bottom'))
        await ui.waitFor(
          `${scroller}.scrollHeight - ${scroller}.scrollTop - ${scroller}.clientHeight < 2 && !${ui.$('scroll-to-bottom')}`
        )
        // Fil remonté, puis conversation plus courte que la page : pas de flèche.
        await ui.ev(`${scroller}.scrollTop = 300; true`)
        await ui.waitFor(`!!${ui.$('scroll-to-bottom')}`)
        await ui.click(ui.$('new-conversation'))
        await ui.waitFor(`!!${ui.$('welcome')}`)
        await ui.ready()
        // Dans un dépôt git, la première réponse de l'agent reçoit le contexte des conversations
        // filles (fiche 118) et l'index de la mémoire (fiche 182), que l'écho recopie en entier :
        // coupés ici, pour une réponse courte.
        await ui.ev(
          `window.api.settings.setPreferences({ childProposals: 'never', memoryEnabled: false }).then(() => true)`
        )
        await ui.send('/scenario echo')
        await ui.ready()

        // Barre latérale : libellés de « Nouvelle conversation » et « Mon activité » alignés.
        const labels = await ui.ev(
          `['new-conversation', 'open-activity'].map((id) => Math.round(document.querySelector('[data-testid="' + id + '"] .label').getBoundingClientRect().left))`
        )
        check(labels[0] === labels[1], `libellés du haut de la barre latérale alignés (${labels})`)
      },
      undefined,
      'modifications',
      { BOBINE_WORKSPACE: workspace, MOCK_AGENT_TURN_LOCK: turnLock }
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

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
async function listOfMockupA(ui, { workspace, git, longue, files, row }) {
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
      (await ui.ev(`${row('gen/m00.txt')}.querySelector('.git-row').title.endsWith('+1 −0')`)),
    `fiche 327 : chiffres sur la ligne selon la largeur (${await ui.ev(viewWidth)} px), toujours dans l'infobulle`
  )
  const grip = await ui.ev(
    `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
  )
  const width = await ui.ev(`${ui.$('side-panel')}.getBoundingClientRect().width`)
  await ui.drag(grip, { x: grip.x - (500 - width), y: grip.y })
  await ui.waitFor(`${viewWidth} >= 400 && ${numShown}`)
  await ui.shot('327-liste-480')
  await ui.drag({ x: grip.x - (500 - width), y: grip.y }, grip)
  // Le glisser laisse une sélection de texte : retirée avant les captures.
  await ui.ev(`getSelection().removeAllRanges(), true`)
  await ui.waitFor(`${viewWidth} < 400 || ${numShown}`)

  // « Ouvrir » et « Finder » au bout de la ligne, au survol seulement.
  const actions = (p) =>
    `getComputedStyle(${row(p)}.querySelector('[data-testid=git-row-actions]')).opacity`
  const over = await ui.ev(
    `(() => { const r = ${row('gen/m01.txt')}.querySelector('.git-row').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`
  )
  await ui.hover(over)
  await ui.waitFor(`${actions('gen/m01.txt')} === '1' && ${actions('gen/m02.txt')} === '0'`)
  // Les chiffres de la ligne survolée partent avec la barre (jamais « +N » seul) ; ailleurs, inchangés.
  check(
    await ui.ev(
      `getComputedStyle(${row('gen/m01.txt')}.querySelector('[data-testid=git-num]')).visibility === 'hidden' && getComputedStyle(${row('gen/m02.txt')}.querySelector('[data-testid=git-num]')).visibility === 'visible'`
    ),
    'fiche 327 : au survol, les chiffres de la ligne cachés avec la barre'
  )
  await ui.shot('327-survol-ouvrir')
  check(true, 'fiche 327 : « Ouvrir » et « Finder » au bout de la ligne survolée, pas ailleurs')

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
