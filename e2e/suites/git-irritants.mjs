import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, check, withApp } from '../lib.mjs'

/** Modificateur des raccourcis : ⌘ sur macOS, Ctrl ailleurs (CDP : 4 = Meta, 2 = Ctrl). */
const MOD = process.platform === 'darwin' ? 4 : 2

/** Texte de l'app, ou `undefined` si la clé n'existe pas (captures « avant », fiche 325). */
const maybeL = (key, params) => {
  try {
    return L(key, params)
  } catch {
    return undefined
  }
}

/**
 * Irritants git de la recette 1.4 (fiche 325), sur un vrai dépôt jetable et l'agent factice :
 * pastilles du mode et du modèle grisées pendant un tour (6), message de commit rédigé par l'agent
 * et frappe de l'utilisateur (3), bandeau du dossier d'origine relu (2), refus de fusion qui ne dit
 * « pourrait les écraser » que des fichiers qui bloquent (1), renommage avec son ancien nom (4),
 * fichier en conflit jamais « apparu depuis » (5). Rien n'est écrasé ni poussé : le distant n'existe
 * pas, la fusion s'arrête sur son conflit puis est abandonnée.
 */
export async function gitIrritantsSuite(scheme) {
  console.log(`\n— Irritants git de la 1.4 (${scheme})`)
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-irritants-')))
  const workspace = join(dir, 'carnet')
  mkdirSync(join(workspace, 'docs'), { recursive: true })
  const turnLock = join(dir, 'verrou')
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd: workspace,
      encoding: 'utf8'
    }).trim()
  writeFileSync(join(workspace, 'README.md'), '# Démo\n\nVersion 1\n\n## Utilisation\n')
  writeFileSync(join(workspace, 'notes.txt'), 'rien\n')
  writeFileSync(join(workspace, 'docs', 'feuille-de-route.md'), '# Feuille de route\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'premier commit')
  git('config', 'user.name', 'e2e')
  git('config', 'user.email', 'e2e@example.invalid')
  // Au départ du worktree : une seule modification non commitée du dossier d'origine.
  writeFileSync(join(workspace, 'notes.txt'), 'à faire\n')
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        /** Une touche, avec la commande d'édition que macOS lui associe (CDP ne la déduit pas). */
        const key = async (k, code, vk, modifiers, commands = []) => {
          for (const type of ['keyDown', 'keyUp']) {
            await ui.cdp('Input.dispatchKeyEvent', {
              type,
              key: k,
              code,
              modifiers,
              windowsVirtualKeyCode: vk,
              ...(type === 'keyDown' && process.platform === 'darwin' ? { commands } : {})
            })
          }
        }
        /**
         * Le refus (et « Committer d'abord ») sous les yeux : un changement de taille peut fermer le
         * panneau ou relire la barre du worktree, qui oublie alors le refus.
         */
        const showRefusal = async (commit) => {
          if (!(await ui.ev(`!!${ui.$('worktree-bar')}`))) {
            if (!(await ui.ev(`!!${ui.$('changes-tab')}`))) await ui.click(ui.$('changes-toggle'))
            await ui.waitFor(`!!${ui.$('changes-view-git')}`, 10000)
            await ui.click(ui.$('changes-view-git'))
            await ui.waitFor(`!!${ui.$('worktree-bar')}`, 10000)
          }
          if (!(await ui.ev(`!!${ui.$('main-dirty')}`))) {
            await ui.waitFor(`!${ui.$('worktree-merge')}.hasAttribute('aria-disabled')`, 10000)
            await ui.click(ui.$('worktree-merge'))
            await ui.waitFor(`!!${ui.$('main-dirty')}`, 10000)
          }
          if (commit && !(await ui.ev(`!!${ui.$('main-dirty-commit-message')}`))) {
            await ui.click(ui.$('main-dirty-commit'))
            await ui.waitFor(`!!${ui.$('main-dirty-commit-message')}`, 10000)
          }
          await ui.ev(`${ui.$('main-dirty')}.scrollIntoView({ block: 'center' }), true`)
        }
        /** Largeurs (I2) : fenêtre à 640, 760 et 820 px, puis panneau à 340 px. */
        const widths = async (name, commit = false) => {
          for (const width of [640, 760, 820]) {
            await ui.viewport(width)
            await showRefusal(commit)
            await ui.shot(`${name}-${width}`)
          }
          await ui.viewport()
          await ui.click(ui.$('sidebar-hide'))
          await showRefusal(commit)
          const handle = await ui.ev(
            `(() => { const b = document.querySelector('.side-panel-resize').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 } })()`
          )
          await ui.drag(handle, { x: (await ui.ev('innerWidth')) - 340, y: handle.y })
          await showRefusal(commit)
          await ui.shot(`${name}-p340`)
          await ui.click(`document.querySelector('[aria-label="${L('app.showSidebar')}"]')`)
          await ui.waitFor(`!!${ui.$('sidebar-hide')}`)
          await showRefusal(commit)
        }
        await ui.ev(
          `window.api.settings.setPreferences({ childProposals: 'never', memoryEnabled: false }).then(() => true)`
        )

        // 6. Pendant un tour, les pastilles grisées disent pourquoi (relecture I6).
        writeFileSync(turnLock, '')
        await ui.send('/scenario lent')
        await ui.waitFor(`!!document.querySelector('.working')`, 20000)
        // Mode, modèle et agent : la même raison, courte (revue B, m2).
        const reason = maybeL('composer.busyReason')
        const want = { 'mode-chip': reason, 'model-chip': reason, 'agent-menu': reason }
        const chips = await ui.ev(`['mode-chip', 'model-chip', 'agent-menu'].flatMap((id) =>
          // Saisie et onglet Session (mêmes puces) : toutes disent pourquoi.
          [...document.querySelectorAll('[data-testid="' + id + '"]')].map((el) => ({ id, disabled: el.disabled, aria: el.getAttribute('aria-disabled'), why: el.getAttribute('aria-description'), data: el.dataset.reason }))
        )`)
        check(
          chips.length >= 3 &&
            chips.every(
              (c) =>
                !c.disabled && c.aria === 'true' && c.why === want[c.id] && c.data === want[c.id]
            ),
          `pendant un tour, mode, modèle et agent disent pourquoi ils sont grisés (${JSON.stringify(chips)})`
        )
        // L'infobulle de la puce du modèle, au survol comme une vraie souris.
        const at = await ui.ev(
          `(() => { const r = ${ui.$('model-chip')}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`
        )
        await ui.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y })
        const tip = await ui
          .waitFor(
            `[...document.querySelectorAll('[role=tooltip]')].some((t) => t.innerText.trim() === ${JSON.stringify(reason ?? '')})`,
            3000
          )
          .then(
            () => true,
            () => false
          )
        await ui.shot('325-pastilles-pendant-le-tour')
        check(tip, 'pendant un tour, l’infobulle de la puce du modèle dit la raison')
        // Revue A (M-1) : un vrai clic n'ouvre pas la liste des modèles.
        await ui.click(ui.$('model-chip'))
        await ui.frames()
        const menu = await ui.ev(
          `({ content: !!document.querySelector('[data-testid=model-menu-content]'), expanded: ${ui.$('model-chip')}.getAttribute('aria-expanded') })`
        )
        check(
          !menu.content && menu.expanded !== 'true',
          `pendant un tour, un clic sur la puce du modèle n’ouvre rien (${JSON.stringify(menu)})`
        )
        await ui.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 })
        rmSync(turnLock, { force: true })
        await ui.ready()

        // Conversation dans un worktree, qui y modifie README.md et crée src/app.js.
        await ui.click(ui.$('workspace-menu'))
        await ui.waitFor(`!!${ui.$('workspace-worktree')}`)
        await ui.click(ui.$('workspace-worktree'))
        await ui.waitFor(`${ui.$('workspace-menu')}?.innerText.startsWith('bobine/')`)
        await ui.ready()
        await ui.send('Fais les modifications')
        await ui.ready()
        await ui.waitFor(`!!${ui.$('changes-toggle')}`)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-view-git')}`)
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('worktree-bar')}`)
        const files = `[...document.querySelectorAll('[data-testid=changes-file]')]`
        await ui.waitFor(`${files}.length === 2`)
        for (const path of ['README.md', 'src/app.js']) {
          await ui.click(
            `${files}.find((f) => f.dataset.path === ${JSON.stringify(path)}).querySelector('[data-testid=changes-check]')`
          )
        }
        await ui.waitFor(`${ui.$('worktree-commit')}.innerText.includes('(2)')`)

        // 3. Le brouillon de l'agent arrive sélectionné : ce qu'on tape le remplace, sans s'y coller.
        await ui.click(ui.$('worktree-commit'))
        await ui.waitFor(`${ui.$('worktree-commit-draft')}?.dataset.state === 'agent'`, 15000)
        const field = ui.$('worktree-commit-message')
        await ui.ev(`${field}.focus(), true`)
        const selection = await ui.ev(
          `({ start: ${field}.selectionStart, end: ${field}.selectionEnd, length: ${field}.value.length, focused: document.activeElement === ${field} })`
        )
        await ui.shot('325-brouillon-arrive')
        check(
          selection.focused && selection.start === 0 && selection.end === selection.length,
          `brouillon de l’agent arrivé : tout sélectionné dans le champ (${JSON.stringify(selection)})`
        )
        const draft = await ui.ev(`${field}.value`)
        await ui.cdp('Input.insertText', { text: 'feat: mon message' })
        const typed = await ui.ev(`${field}.value`)
        await ui.shot('325-brouillon-remplace')
        check(
          typed === 'feat: mon message',
          `ce que l’utilisateur tape remplace le brouillon, sans s’y coller (« ${typed} »)`
        )
        // Décision de Jérôme : ⌘Z (Annuler) rend la proposition, par la pile d'annulation native.
        await key('z', 'KeyZ', 90, MOD, ['undo'])
        const undone = await ui.ev(`${field}.value`)
        await ui.shot('325-brouillon-annule')
        check(undone === draft, `⌘Z rend la proposition de l’agent (« ${undone} »)`)
        // → garde le texte : la frappe le complète.
        await ui.ev(`${field}.blur(), ${field}.focus(), true`)
        await key('ArrowRight', 'ArrowRight', 39, 0, ['moveRight'])
        await ui.cdp('Input.insertText', { text: ' x' })
        const completed = await ui.ev(`${field}.value`)
        check(
          completed === `${draft} x`,
          `→ garde la proposition, la frappe la complète (« ${completed} »)`
        )
        // Fin (macOS : ⌘→, Fin y fait défiler) garde aussi le texte : formulaire rouvert, neuf.
        await ui.click(ui.$('worktree-commit-cancel'))
        await ui.click(ui.$('worktree-commit'))
        await ui.waitFor(`${ui.$('worktree-commit-draft')}?.dataset.state === 'agent'`, 15000)
        await ui.ev(`${field}.blur(), ${field}.focus(), true`)
        if (process.platform === 'darwin') {
          await key('ArrowRight', 'ArrowRight', 39, MOD, ['moveToEndOfLine'])
        } else await key('End', 'End', 35, 0)
        await ui.cdp('Input.insertText', { text: ' y' })
        const ended = await ui.ev(`${field}.value`)
        check(
          ended.endsWith(' y') && ended.length > 2,
          `Fin (⌘→ sur macOS) garde le texte, la frappe le complète (« ${ended} »)`
        )
        await ui.ev(
          `(() => { const f = ${field}; const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(f, 'feat: mon message'); f.dispatchEvent(new Event('input', { bubbles: true })); return true })()`
        )
        await ui.click(ui.$('worktree-commit-confirm'))
        await ui.waitFor(`${files}.length === 0`, 20000)
        check(
          git(
            'log',
            '-1',
            '--format=%s',
            git('branch', '--list', 'bobine/*', '--format=%(refname:short)')
          ) === 'feat: mon message',
          'le commit porte le message tapé, et lui seul'
        )

        // Dans le dossier principal : README.md change (conflit), un renommage indexé, un non suivi
        // que la fusion écrit (src/app.js) et un qu'elle ne touche pas (carnet.json).
        writeFileSync(join(workspace, 'README.md'), '# Démo\n\nVersion 3\n\n## Utilisation\n')
        git('commit', '-q', '-m', 'v3', '--', 'README.md')
        // Recette r3 : un fichier que la vue n'a jamais listé (commité dans la branche hors de l'app),
        // ajouté aussi dans main : en conflit après la fusion, il ne doit pas être « apparu depuis ».
        const tree = git('worktree', 'list', '--porcelain')
          .split('\n')
          .filter((l) => l.startsWith('worktree '))
          .map((l) => l.slice('worktree '.length))
          .find((p) => p !== workspace)
        writeFileSync(join(tree, 'LISEZMOI.md'), 'branche\n')
        execFileSync('git', ['add', 'LISEZMOI.md'], { cwd: tree })
        execFileSync('git', ['commit', '-q', '-m', 'lisezmoi'], { cwd: tree })
        writeFileSync(join(workspace, 'LISEZMOI.md'), 'main\n')
        git('add', 'LISEZMOI.md')
        git('commit', '-q', '-m', 'lisezmoi main', '--', 'LISEZMOI.md')
        git('mv', 'docs/feuille-de-route.md', 'docs/plan.md')
        mkdirSync(join(workspace, 'src'), { recursive: true })
        writeFileSync(join(workspace, 'src', 'app.js'), '// le mien\n')
        writeFileSync(join(workspace, 'carnet.json'), '[]\n')
        const before = git('status', '--porcelain=v1', '-uall')
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )

        // 2. Le bandeau compte le dossier d'origine tel qu'il est : 4, comme le refus.
        await ui.waitFor(`!${ui.$('worktree-merge')}.hasAttribute('aria-disabled')`)
        const banner = L('worktreeCycle.start.dirty', { count: 4 })
        const shown = await ui
          .waitFor(
            `${ui.$('worktree-dirty-at-start')}?.innerText === ${JSON.stringify(banner)}`,
            5000
          )
          .then(
            () => true,
            () => false
          )
        await ui.shot('325-bandeau-relu')
        check(
          shown,
          `bandeau de la fille : 4 modifications du dossier d’origine (« ${await ui.ev(`${ui.$('worktree-dirty-at-start')}?.innerText`)} »)`
        )
        // Revue B (M2) : un seul nombre à l'écran, celui du bandeau ; la carte du fil n'en dit plus.
        check(
          !(await ui.ev(`!!${ui.$('worktree-origin-dirty')}`)),
          'la carte de départ du fil ne donne plus de compte du dossier d’origine'
        )

        // 1 et 4. Le refus : trois fichiers bloquent, carnet.json reste en place ; le renommage
        // garde son ancien nom.
        await ui.click(ui.$('worktree-merge'))
        await ui.waitFor(`!!${ui.$('main-dirty')}`)
        await ui.ev(`${ui.$('main-dirty')}.scrollIntoView({ block: 'center' }), true`)
        await ui.shot('325-fusion-refusee')
        const card = await ui.ev(`({
          title: ${ui.$('main-dirty-title')}.innerText,
          files: [...document.querySelectorAll('[data-testid=main-dirty-file]')].map((f) => f.innerText.replace(/\\s+/g, ' ')),
          why: ${ui.$('main-dirty-why')}.innerText,
          lists: ${ui.$('main-dirty')}.querySelectorAll('ul').length,
          renameFull: (() => { const li = document.querySelector('[data-testid=main-dirty-file].rename'); return li ? li.querySelector('.main-dirty-from').dataset.full + ' → ' + li.querySelector('.main-dirty-to').innerText : '' })(),
          renameLines: (() => { const items = [...document.querySelectorAll('[data-testid=main-dirty-file]')]; const li = items.find((x) => x.classList.contains('rename')); const other = items.find((x) => !x.classList.contains('rename')); return li && other ? Math.round(li.getBoundingClientRect().height / other.getBoundingClientRect().height) : 0 })()
        })`)
        const kept = maybeL('worktreeCycle.mainDirty.untouched', { count: 1, files: 'carnet.json' })
        check(
          card.title === L('worktreeCycle.mainDirty.title', { count: 4 }) &&
            card.why ===
              `${L('worktreeCycle.mainDirty.why', { count: 3, base: 'main' })} ${kept}` &&
            card.files.length === 3 &&
            !card.files.includes('carnet.json') &&
            card.lists === 1,
          `refus : « pourrait les écraser » pour les 3 qui bloquent, carnet.json dans la phrase, une seule liste (${JSON.stringify(card)})`
        )
        check(
          card.renameFull === 'docs/feuille-de-route.md → docs/plan.md' && card.renameLines === 1,
          `refus : le renommage avec son ancien nom, sur une ligne (${JSON.stringify(card)})`
        )
        // Revue B (m8, I7) : aller-retour Conversation → Git, le même compte au bandeau et au refus.
        await ui.click(ui.$('changes-view-conversation'))
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('worktree-dirty-at-start')}`, 10000)
        const back = await ui.ev(`${ui.$('worktree-dirty-at-start')}.innerText`)
        await ui.shot('325-aller-retour')
        check(back === banner, `aller-retour : le bandeau dit toujours 4 (« ${back} »)`)
        await ui.click(ui.$('worktree-merge'))
        await ui.waitFor(`!!${ui.$('main-dirty')}`)
        await widths('325-fusion-refusee')
        // Le refus est relu au changement de taille du panneau : rouvert pour la suite.
        if (!(await ui.ev(`!!${ui.$('main-dirty')}`))) await ui.click(ui.$('worktree-merge'))
        await ui.waitFor(`!!${ui.$('main-dirty-commit')}`)
        await ui.click(ui.$('main-dirty-commit'))
        await ui.waitFor(`!!${ui.$('main-dirty-commit-message')}`)
        await ui.ev(`${ui.$('main-dirty')}.scrollIntoView({ block: 'center' }), true`)
        await ui.shot('325-committer-d-abord-renommage')
        const renamed = await ui.ev(
          `document.querySelector('[data-testid=main-dirty-commit-file][data-path="docs/plan.md"]')?.innerText ?? ''`
        )
        check(
          renamed.includes('feuille-de-route.md'),
          `« Committer d’abord » : docs/plan.md montre son ancien nom (« ${renamed} »)`
        )
        await widths('325-committer-d-abord-renommage', true)
        if (await ui.ev(`!!${ui.$('main-dirty-commit-cancel')}`)) {
          await ui.click(ui.$('main-dirty-commit-cancel'))
          await ui.waitFor(`!${ui.$('main-dirty-commit-message')}`)
        }
        check(
          git('status', '--porcelain=v1', '-uall') === before,
          'refus et « Committer d’abord » annulé : le dossier principal n’a pas bougé'
        )

        if (!(await ui.ev(`!!${ui.$('main-dirty-stash')}`))) await ui.click(ui.$('worktree-merge'))
        await ui.waitFor(`!!${ui.$('main-dirty-stash')}`)
        // 5. « Mettre de côté » : la fusion s'arrête sur README.md et LISEZMOI.md dans le worktree ; le fichier en
        // conflit n'est pas « apparu depuis ».
        await ui.click(ui.$('main-dirty-stash'))
        await ui.waitFor(`!!${ui.$('worktree-conflicts')}`, 30000)
        await ui.waitFor(`${files}.some((f) => f.dataset.path === 'LISEZMOI.md')`, 20000)
        await ui.shot('325-conflit')
        const marks = await ui.ev(`({
          appeared: document.querySelectorAll('[data-testid=git-appeared]').length,
          conflict: document.querySelectorAll('[data-testid=git-conflict-lock]').length,
          note: document.body.innerText.includes(${JSON.stringify(L('changes.git.appearedNote', { count: 1 }))})
        })`)
        check(
          marks.conflict === 2 && marks.appeared === 0 && !marks.note,
          `fichier en conflit : jamais « apparu depuis » (${JSON.stringify(marks)})`
        )
        check(
          git('status', '--porcelain=v1', '-uall') === before &&
            readFileSync(join(workspace, 'carnet.json'), 'utf8') === '[]\n' &&
            readFileSync(join(workspace, 'src', 'app.js'), 'utf8') === '// le mien\n' &&
            git('stash', 'list') === '',
          'conflit : le dossier principal revenu tel quel, renommage indexé compris ; pile vide'
        )
        await ui.click(ui.$('worktree-merge-abort'))
        await ui.waitFor(`!${ui.$('worktree-conflicts')}`, 20000)
      },
      undefined,
      'conflits',
      { BOBINE_WORKSPACE: workspace, MOCK_AGENT_TURN_LOCK: turnLock }
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
