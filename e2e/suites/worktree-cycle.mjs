import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, Lpart, check, withApp } from '../lib.mjs'

/**
 * Cycle d'un worktree (fiches 110, 329) : départ explicite dans le fil, commit des fichiers cochés
 * avec message proposé, « Demander à l'agent de fusionner » (une consigne dans le fil ; Bobine ne
 * fusionne rien), puis, après redémarrage, la fusion faite hors de Bobine relue ; nettoyage et
 * worktree orphelin dans les réglages. Vrai dépôt git local.
 */
export async function worktreeCycleSuite(scheme) {
  console.log(`\n— Cycle d’un worktree (${scheme})`)
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-cycle-')))
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd: workspace,
      encoding: 'utf8'
    }).trim()
  const README_1 = '# Démo\n\nVersion 1\n\n## Utilisation\n'
  writeFileSync(join(workspace, 'README.md'), README_1)
  // Suivi (recette 1.4 de la 316 : un fichier non suivi hors du chemin ne refuse plus la fusion).
  writeFileSync(join(workspace, 'notes.txt'), 'rien\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'premier commit')
  // Les tests committent : identité posée dans le dépôt, partagée par ses worktrees.
  git('config', 'user.name', 'e2e')
  git('config', 'user.email', 'e2e@example.invalid')
  // Une modification non commitée du dossier d'origine : pas dans le worktree, et dit.
  writeFileSync(join(workspace, 'notes.txt'), 'à faire\n')
  /** Profil gardé d'un lancement à l'autre : la conversation en worktree est rouverte. */
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-cycle-data-'))
  /** Verrou de démarrage de l'agent factice (`MOCK_AGENT_START_LOCK`) : son agent « démarre ». */
  const startLock = join(userData, 'verrou-demarrage')
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.click(ui.$('workspace-menu'))
        await ui.waitFor(`!!${ui.$('workspace-worktree')}`)
        await ui.click(ui.$('workspace-worktree'))
        await ui.waitFor(`${ui.$('workspace-menu')}?.innerText.startsWith('bobine/')`)
        await ui.ready()
        // Départ explicite (fiches 110, 117) : une seule carte en tête du fil, plus d'avis.
        await ui.waitFor(`!!${ui.$('worktree-origin')}`)
        const seen = await ui.ev(`({
          codes: [...${ui.$('worktree-origin-from')}.querySelectorAll('code')].map((c) => c.innerText),
          subject: ${ui.$('worktree-origin-subject')}?.innerText,
          dirty: ${ui.$('worktree-origin-dirty')}?.innerText,
          notices: document.querySelectorAll('.notice').length,
          first: document.querySelector('[data-testid=thread]').firstElementChild?.dataset.testid,
          top: Math.round(${ui.$('worktree-origin')}.getBoundingClientRect().top - document.querySelector('.main-header').getBoundingClientRect().bottom)
        })`)
        // Le premier élément du fil commence sous le fondu de l'en-tête (28 px).
        check(
          seen.top >= 28,
          `le haut du fil n’est pas dans le fondu de l’en-tête (${seen.top} px)`
        )
        await ui.shot('110-worktree-depart')
        // « Vue Git » : l'onglet Modifications, vue Git du worktree.
        await ui.click(ui.$('worktree-origin-git'))
        await ui.waitFor(`!!${ui.$('worktree-bar')}`)
        check(true, '« Vue Git » ouvre l’onglet Modifications en vue Git')
        await ui.click(ui.$('panel-toggle'))
        await ui.waitFor(`!${ui.$('changes-tab')}`)

        // Ce tour seul modifie : la consigne de fusion qui suit tombe sur `echo`, qui n'écrit rien.
        await ui.send('/scenario modifications')
        await ui.ready()
        await ui.waitFor(`!!${ui.$('changes-toggle')}`)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-tab')}`)
        // L'onglet « Git » apparaît une fois l'état du dépôt lu.
        await ui.waitFor(`!!${ui.$('changes-view-git')}`)
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('worktree-bar')}`)
        const files = `[...document.querySelectorAll('[data-testid=changes-file]')]`
        await ui.waitFor(`${files}.length === 2`)
        await ui.shot('111-worktree-git')

        // Fiche 312 : rien n'est coché d'office ; on coche README.md seul.
        check(
          await ui.ev(
            `${files}.every((f) => !f.querySelector('[data-testid=changes-check]').checked)`
          ),
          'vue Git du worktree : rien de coché à l’ouverture (fiche 312)'
        )
        const row = (path) => `${files}.find((f) => f.dataset.path === ${JSON.stringify(path)})`
        const appJs = row('src/app.js')
        await ui.click(`${row('README.md')}.querySelector('[data-testid=changes-check]')`)
        await ui.waitFor(`${ui.$('worktree-commit')}.innerText.includes('(1)')`)
        await ui.click(ui.$('worktree-commit'))
        await ui.waitFor(`!!${ui.$('worktree-commit-form')}`)
        // Fiche 246 : rédigé par l'agent (factice) d'après le seul fichier coché, au clic sur
        // « ✦ Rédiger » (décision du 2026-12-06 : jamais de lui-même).
        await ui.waitFor(
          `!${ui.$('worktree-commit-draft')} && !!${ui.$('worktree-commit-draft-write')}`
        )
        await ui.shot('246-worktree-rediger')
        await ui.click(ui.$('worktree-commit-draft-write'))
        await ui.waitFor(`${ui.$('worktree-commit-draft')}?.dataset.state === 'agent'`, 15000)
        await ui.shot('112-worktree-commit')
        await ui.click(ui.$('worktree-commit-confirm'))
        await ui.waitFor(
          `${ui.$('worktree-note')}?.innerText.includes(${JSON.stringify(Lpart('worktreeCycle.commit.done'))})`
        )

        // Puis le reste : on coche le dernier fichier.
        await ui.waitFor(`${files}.length === 1`)
        await ui.click(`${appJs}.querySelector('[data-testid=changes-check]')`)
        await ui.waitFor(`${ui.$('worktree-commit')}.innerText.includes('(1)')`)
        await ui.click(ui.$('worktree-commit'))
        await ui.waitFor(`!!${ui.$('worktree-commit-form')}`)
        await ui.waitFor(`!${ui.$('worktree-commit-confirm')}.disabled`, 15000)
        await ui.click(ui.$('worktree-commit-confirm'))
        await ui.waitFor(
          `${ui.$('worktree-note')}?.innerText.includes(${JSON.stringify(Lpart('worktreeCycle.commit.done'))})`
        )
        await ui.waitFor(`${files}.length === 0`)

        // Fiche 329 : « Demander à l'agent de fusionner » écrit une consigne à l'agent de la
        // conversation (sans mère : elle-même) ; Bobine ne touche pas à main.
        await ui.waitFor(`!${ui.$('ask-merge')}.hasAttribute('aria-disabled')`, 15000)
        await ui.click(ui.$('ask-merge'))
        await ui.waitFor(`${ui.$('ask-merge')}?.dataset.state === 'sent'`, 15000)
        await ui.waitFor(
          `[...document.querySelectorAll('[data-testid=merge-instruction]')].some((m) => m.textContent.includes("Please merge this conversation's branch"))`,
          15000
        )
        await ui.ready()
        await ui.shot('329-demander-fusion')
        check(
          (await ui.ev(`${ui.$('ask-merge')}.innerText`)) === L('askMerge.sent') &&
            git('log', '-1', '--format=%s', 'main') === 'premier commit' &&
            readFileSync(join(workspace, 'notes.txt'), 'utf8') === 'à faire\n' &&
            git('stash', 'list') === '',
          '« Demander à l’agent de fusionner » : consigne dans le fil, main et le dossier principal intacts'
        )
      },
      userData,
      'echo',
      { BOBINE_WORKSPACE: workspace }
    )

    // rc.2, Mac de GitHub : l'agent qui démarre encore (verrou de démarrage de l'agent factice, ce
    // qu'une machine lente fait d'elle-même) n'est pas un tour ; « Demander à l'agent de
    // fusionner » n'est pas grisé.
    await withApp(
      scheme,
      async (ui) => {
        // Posé une fois l'app prête (son premier agent, dans le dossier principal, a démarré) : celui
        // du worktree, lancé à l'ouverture de sa conversation, reste « au démarrage ».
        writeFileSync(startLock, '')
        await ui.waitFor(
          `document.querySelectorAll('[data-testid=history-item]').length > 0`,
          20000
        )
        if (!(await ui.ev(`!!document.querySelector('.history-item.active')`))) {
          const item = `document.querySelector('[data-testid=history-item]')`
          await ui.click(`${item}.querySelector('.history-open') ?? ${item}`)
        }
        await ui.waitFor(`!!${ui.$('changes-toggle')}`, 20000)
        if (!(await ui.ev(`!!${ui.$('changes-tab')}`))) await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-view-git')}`, 20000)
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('ask-merge')}`, 20000)
        const starting = await ui.ev(
          `window.api.conversations.get().then((s) => s.conversations.find((c) => c.id === document.querySelector('.history-item.active')?.dataset.id)?.status)`
        )
        const usable = await ui
          .waitFor(`!${ui.$('ask-merge')}.hasAttribute('aria-disabled')`, 5000)
          .then(
            () => true,
            () => false
          )
        check(
          starting === 'starting' && usable,
          `après redémarrage, l’agent encore au démarrage (${starting}) : « Demander à l’agent de fusionner » n’est pas grisé`
        )
        // L'agent peut finir de démarrer : la suite (nettoyage, réglages) n'a plus besoin du verrou.
        rmSync(startLock, { force: true })

        // La fusion, faite par l'agent (ici à la main) : la vue Git la relit, sans rien faire.
        const branch = git('branch', '--list', 'bobine/*', '--format=%(refname:short)')
        git('merge', '-q', '--no-ff', '-m', `Merge branch '${branch}'`, branch)
        const refresh = `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        await ui.click(refresh)
        await ui.waitFor(
          `${ui.$('worktree-state')}?.innerText === ${JSON.stringify(L('worktreeCycle.state.merged', { base: 'main' }))}`,
          15000
        )
        const nothing = await ui
          .waitFor(`${ui.$('ask-merge')}?.getAttribute('aria-disabled') === 'true'`, 5000)
          .then(
            () => true,
            () => false
          )
        await ui.shot('114-worktree-fusionne')
        check(
          nothing && readFileSync(join(workspace, 'notes.txt'), 'utf8') === 'à faire\n',
          'fusion faite hors de Bobine : « Fusionné dans main », plus rien à demander, notes.txt intact'
        )
        const worktreePath = git('worktree', 'list', '--porcelain')
          .split('\n')
          .filter((line) => line.startsWith('worktree ') && line.includes('.worktrees'))
          .map((line) => line.slice('worktree '.length))[0]
        // Fiche 316 : l'agent change de branche dans son worktree — la vue Git le dit, sans
        // consigne de terminal, avec la branche de Bobine ; il revient ensuite.
        const created = execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], {
          cwd: worktreePath,
          encoding: 'utf8'
        }).trim()
        execFileSync('git', ['switch', '-q', '-c', 'agent/essai-316'], { cwd: worktreePath })
        await ui.click(refresh)
        const moved = await ui.waitFor(`!!${ui.$('worktree-moved')}`, 10000).then(
          () => true,
          () => false
        )
        await ui.ev(`${ui.$('worktree-moved')}?.scrollIntoView({ block: 'center' })`)
        await ui.shot('316-branche-changee')
        const movedText = moved ? await ui.ev(`${ui.$('worktree-moved')}.innerText`) : ''
        check(
          moved &&
            movedText.includes('agent/essai-316') &&
            movedText.includes(created) &&
            !/git switch|terminal/i.test(movedText),
          'branche changée par l’agent : dite dans la vue Git, avec celle de Bobine, sans consigne de terminal'
        )
        execFileSync('git', ['switch', '-q', created], { cwd: worktreePath })
        execFileSync('git', ['branch', '-q', '-D', 'agent/essai-316'], { cwd: worktreePath })
        await ui.click(refresh)
        await ui.waitFor(`!${ui.$('worktree-moved')}`, 10000)

        // Fiche 329 : plus de « Nettoyer » dans la vue Git ; « Ouvrir le terminal » y reste.
        check(
          !(await ui.ev(`!!${ui.$('worktree-cleanup')}`)) &&
            (await ui.ev(`!!${ui.$('worktree-terminal')}`)),
          'vue Git : « Ouvrir le terminal », aucun « Nettoyer »'
        )

        // Orphelins (fiche 329) : un worktree de Bobine sans conversation, et un dont le dossier
        // est parti ; listés en lecture seule, « Ouvrir le terminal » pour le premier seulement.
        const orphan = join(workspace, '.worktrees', '20261001-1200-dead')
        git('worktree', 'add', '-q', '-b', 'bobine/20261001-1200-dead', orphan, 'HEAD')
        writeFileSync(join(orphan, 'brouillon.txt'), 'à garder\n')
        const gone = join(workspace, '.worktrees', '20261001-1300-gone')
        git('worktree', 'add', '-q', '-b', 'bobine/20261001-1300-gone', gone, 'HEAD')
        rmSync(gone, { recursive: true, force: true })
        await ui.click(ui.$('open-settings'))
        await ui.waitFor(`!!${ui.$('settings')}`)
        await ui.click(ui.$('settings-data'))
        await ui.waitFor(`${ui.$('orphans')}?.querySelectorAll('li').length === 2`, 15000)
        await ui.ev(`${ui.$('orphans')}.scrollIntoView({ block: 'center' })`)
        await ui.shot('329-worktrees-orphelins')
        const buttons = await ui.ev(
          `[...${ui.$('orphans')}.querySelectorAll('button')].map((b) => b.dataset.testid)`
        )
        check(
          JSON.stringify(buttons) === JSON.stringify(['orphans-terminal']) &&
            (await ui.ev(`!!${ui.$('orphans-missing')}`)),
          `orphelins en lecture seule : « Ouvrir le terminal » seul, dossier parti dit (${JSON.stringify(buttons)})`
        )
        // Le main ne l'ouvre que pour un orphelin relu à l'instant (pas le dépôt, ni un dossier parti).
        const refusals = await ui.ev(
          `Promise.all(${JSON.stringify([workspace, gone])}.map((p) => window.api.worktree.openTerminal(p).then(() => '', (e) => String(e.message))))`
        )
        check(
          refusals.every((r) => r.includes(L('worktreeCycle.error.noWorktree'))) &&
            existsSync(join(orphan, 'brouillon.txt')),
          'terminal refusé hors des orphelins présents ; rien n’est supprimé'
        )
        await ui.viewport(640, 820)
        await ui.ev(`${ui.$('orphans')}?.scrollIntoView({ block: 'center' }), true`)
        await ui.shot('329-worktrees-orphelins-640')
        await ui.viewport(0)
      },
      userData,
      'echo',
      { BOBINE_WORKSPACE: workspace, MOCK_AGENT_START_LOCK: startLock }
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(userData, { recursive: true, force: true })
  }
}
