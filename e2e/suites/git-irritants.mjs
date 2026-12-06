import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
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
 * et frappe de l'utilisateur (3), bandeau du dossier d'origine relu (2). Les refus de fusion (1, 4)
 * et le conflit (5) sont partis avec la fusion (fiche 329) : Bobine ne fusionne plus.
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
        // La rédaction ne part qu'au clic sur « ✦ Rédiger » (fiche 246, décision du 2026-12-06).
        await ui.click(ui.$('worktree-commit-draft-write'))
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
        await ui.click(ui.$('worktree-commit-draft-write'))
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

        // Dans le dossier principal : un renommage indexé et deux non suivis, avec notes.txt : 4.
        git('mv', 'docs/feuille-de-route.md', 'docs/plan.md')
        mkdirSync(join(workspace, 'src'), { recursive: true })
        writeFileSync(join(workspace, 'src', 'app.js'), '// le mien\n')
        writeFileSync(join(workspace, 'carnet.json'), '[]\n')
        const before = git('status', '--porcelain=v1', '-uall')
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )

        // 2. Le bandeau compte le dossier d'origine tel qu'il est : 4.
        const banner = L('worktreeCycle.start.dirty', { count: 4 })
        const shown = await ui
          .waitFor(
            `${ui.$('worktree-dirty-at-start')}?.innerText === ${JSON.stringify(banner)}`,
            10000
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

        // Revue B (m8, I7) : aller-retour Conversation → Git, le même compte au bandeau.
        await ui.click(ui.$('changes-view-conversation'))
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('worktree-dirty-at-start')}`, 10000)
        const back = await ui.ev(`${ui.$('worktree-dirty-at-start')}.innerText`)
        await ui.shot('325-aller-retour')
        check(back === banner, `aller-retour : le bandeau dit toujours 4 (« ${back} »)`)
        check(
          git('status', '--porcelain=v1', '-uall') === before,
          'le dossier principal n’a pas bougé'
        )
      },
      undefined,
      'modifications',
      { BOBINE_WORKSPACE: workspace, MOCK_AGENT_TURN_LOCK: turnLock }
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
