import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { L, Lpart, check, withApp } from '../lib.mjs'

/**
 * « Committer d'abord » avec les fichiers à cocher (fiche 244), sur la carte « Fusion refusée » de
 * la barre d'un worktree, dans un dépôt git jetable. Le dossier principal a 40 fichiers non
 * commités, dont un `.env` non suivi et non ignoré vers la fin : la liste est complète, défile,
 * toutes les cases sont cochées ; tout décoché, le bouton est désactivé avec la raison ; le `.env`
 * décoché ne part pas : il reste non suivi, hors de l'historique, mis de côté le temps de la
 * fusion puis remis. Le lancement d'une fille est joué par `filles-non-commite`.
 */
export async function commitChoisiSuite(scheme) {
  console.log(`\n— « Committer d’abord » : fichiers à cocher (${scheme})`)
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-commit-choisi-')))
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd: workspace,
      encoding: 'utf8'
    }).trim()
  writeFileSync(join(workspace, 'README.md'), '# Démo\n\nVersion 1\n\n## Utilisation\n')
  // `notes/n00.md` suivi : sa modification refuse la fusion (recette 1.4 de la 316 : des fichiers
  // non suivis hors du chemin de la fusion ne la refusent plus) ; les 39 autres sont listés avec lui.
  mkdirSync(join(workspace, 'notes'), { recursive: true })
  writeFileSync(join(workspace, 'notes', 'n00.md'), '# première version\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'premier commit')
  git('config', 'user.name', 'e2e')
  git('config', 'user.email', 'e2e@example.invalid')
  // 40 fichiers de la mère, le `.env` 36e (après le 20e : hors du corps du message proposé).
  const DIRTY = Array.from({ length: 40 }, (_, i) =>
    i === 35 ? '.env' : `notes/n${String(i).padStart(2, '0')}.md`
  )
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
        await ui.send('Fais les modifications')
        await ui.ready()
        await ui.waitFor(`!!${ui.$('changes-toggle')}`)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-view-git')}`)
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`!!${ui.$('worktree-bar')}`)
        await ui.waitFor(`document.querySelectorAll('[data-testid=changes-file]').length === 2`)
        // La case de la section des modifiés, puis des nouveaux (fiche 327, inc. 2 : plus de
        // « cocher les N »).
        await ui.ev(
          `[...document.querySelectorAll('[data-testid=git-section-check]')].forEach((b) => b.click()), true`
        )
        await ui.waitFor(`${ui.$('worktree-commit')}.innerText.includes('(2)')`)
        await ui.click(ui.$('worktree-commit'))
        await ui.waitFor(`!!${ui.$('worktree-commit-form')}`)
        // Fiche 246 : le message est rédigé par l'agent (factice) ; le bouton attend sa réponse.
        await ui.waitFor(`!${ui.$('worktree-commit-confirm')}.disabled`, 15000)
        await ui.click(ui.$('worktree-commit-confirm'))
        await ui.waitFor(
          `${ui.$('worktree-note')}?.innerText.includes(${JSON.stringify(Lpart('worktreeCycle.commit.done'))})`
        )

        // La mère a travaillé dans le dossier principal : 40 fichiers, dont un `.env`.
        for (const path of DIRTY) {
          mkdirSync(dirname(join(workspace, path)), { recursive: true })
          writeFileSync(join(workspace, path), path === '.env' ? 'SECRET=1\n' : `# ${path}\n`)
        }
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        // Grisé avec sa raison : `aria-disabled`, pas `disabled` (fiche 287).
        await ui.waitFor(
          `!${ui.$('worktree-merge')}.disabled && !${ui.$('worktree-merge')}.hasAttribute('aria-disabled')`
        )
        await ui.click(ui.$('worktree-merge'))
        await ui.waitFor(`!!${ui.$('main-dirty')}`, 20000)
        await ui.click(ui.$('main-dirty-commit'))
        await ui.waitFor(`!!${ui.$('main-dirty-commit-chooser')}`)
        // Fiche 312 : rien n'est coché d'office, et « tout cocher » attend la liste dépliée.
        check(
          await ui.ev(
            `${ui.$('main-dirty-commit-confirm')}.disabled && ${ui.$('main-dirty-commit-check-all')}.disabled`
          ),
          '« Committer d’abord » : rien de coché, « tout cocher » grisé tant que la liste défile'
        )
        await ui.shot('312-committer-d-abord-rien-coche')
        await ui.click(ui.$('main-dirty-commit-expand'))
        await ui.click(ui.$('main-dirty-commit-check-all'))
        // Fiche 246 : l'agent factice rédige le message d'après les 40 fichiers cochés.
        await ui.waitFor(`${ui.$('main-dirty-commit-draft')}?.dataset.state === 'agent'`, 15000)
        const rows = `[...document.querySelectorAll('[data-testid=main-dirty-commit-file]')]`
        await ui.ev(
          `${rows}.find((li) => li.dataset.path === '.env').scrollIntoView({ block: 'center' }), true`
        )
        await ui.shot('244-fusion-40-fichiers')

        // Tout décoché : rien ne part, la raison est écrite.
        await ui.click(ui.$('main-dirty-commit-check-all'))
        await ui.waitFor(`${ui.$('main-dirty-commit-confirm')}.disabled`)
        await ui.ev(`${ui.$('main-dirty')}.scrollIntoView({ block: 'end' }), true`)
        await ui.shot('244-fusion-tout-decoche')
        await ui.click(ui.$('main-dirty-commit-check-all'))
        await ui.waitFor(`!${ui.$('main-dirty-commit-confirm')}.disabled`)

        // Le `.env` décoché : la ligne dit ce qu'il devient. Fiche 246 : le message rédigé ne suit
        // plus les cases d'office (chaque rédaction coûte) ; « Rédiger à nouveau » le refait pour
        // les 39 cochés, sans le `.env` (l'agent le recevait sans son contenu, « secret ? »).
        await ui.click(`${rows}.find((li) => li.dataset.path === '.env').querySelector('input')`)
        await ui.waitFor(`!!${ui.$('main-dirty-commit-left')}`)
        await ui.click(ui.$('main-dirty-commit-draft-again'))
        await ui.waitFor(`${ui.$('main-dirty-commit-draft')}?.dataset.state === 'drafting'`, 15000)
        await ui.waitFor(`${ui.$('main-dirty-commit-draft')}?.dataset.state === 'agent'`, 15000)
        await ui.ev(
          `${rows}.find((li) => li.dataset.path === '.env').scrollIntoView({ block: 'center' }), true`
        )
        await ui.shot('244-fusion-env-decoche')
        await ui.click(ui.$('main-dirty-commit-confirm'))
        // Le `.env` décoché, non suivi et hors du chemin de la fusion, n'a pas besoin d'être mis de
        // côté (recette 1.4 de la 316) : la fusion part, il ne bouge pas.
        await ui.waitFor(
          `${ui.$('worktree-note')}?.innerText === ${JSON.stringify(L('worktreeCycle.merge.merge', { base: 'main' }))}`,
          30000
        )
        const after = {
          status: git('status', '--porcelain', '-uall'),
          env: readFileSync(join(workspace, '.env'), 'utf8'),
          history: git('log', '--all', '--name-only', '--format='),
          stash: git('stash', 'list'),
          tracked: git('ls-files', 'notes').split('\n').filter(Boolean).length
        }
        check(
          after.status === '?? .env' &&
            after.env === 'SECRET=1\n' &&
            !after.history.split('\n').includes('.env') &&
            after.stash === '',
          `le .env n’est pas parti : non suivi, intact, hors de l’historique, git stash vide (${JSON.stringify({ status: after.status, stash: after.stash })})`
        )
      },
      undefined,
      'conflits',
      { BOBINE_WORKSPACE: workspace }
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}
