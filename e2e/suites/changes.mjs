import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, Lpart, check, withApp } from '../lib.mjs'

/** Récapitulatif des modifications (fiche 021) : vue « Conversation » et vue « Git ». */
export async function changesSuite(scheme) {
  console.log(`\n— Modifications (${scheme})`)
  const workspace = mkdtempSync(join(tmpdir(), 'bob-e2e-changes-'))
  const openLog = join(mkdtempSync(join(tmpdir(), 'bob-e2e-ouvertures-')), 'ouvertures.log')
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', ...args], {
      cwd: workspace
    })
  writeFileSync(join(workspace, 'README.md'), '# Démo\n\nVersion 1\n\n## Utilisation\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  // Modifié par l'utilisateur lui-même : seulement dans la vue « Git ».
  writeFileSync(join(workspace, 'notes.txt'), 'à faire\n')
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.send('Fais les modifications')
        await ui.ready()
        await ui.waitFor(`!!${ui.$('changes-toggle')}`)
        await ui.click(ui.$('changes-toggle'))
        await ui.waitFor(`!!${ui.$('changes-tab')}`)
        const files = `[...document.querySelectorAll('[data-testid=changes-file]')]`
        const names = () =>
          ui.ev(
            `${files}.map((f) => f.querySelector('.changes-toggle').innerText.replace(/\\s+/g, ' ').trim())`
          )
        await ui.click(`${files}[0].querySelector('.changes-toggle')`)
        await ui.waitFor(`!!document.querySelector('[data-testid=changes-diff]')`)
        await ui.shot('70-modifications')

        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`${files}.length === 3`)
        // Vue Git (fiche 327, inc. 2) : plus de chevron, un clic sur la ligne déplie le diff.
        await ui.click(
          `${files}.find((f) => f.dataset.path === 'notes.txt').querySelector('[data-testid=changes-name]')`
        )
        await ui.waitFor(
          `document.querySelector('[data-testid=changes-diff]')?.innerText.includes('à faire')`
        )
        await ui.shot('71-modifications-git')

        // Annuler une modification (fiche 043) : confirmation en place, fichier remis en état.
        await ui.click(ui.$('changes-view-conversation'))
        await ui.waitFor(`${files}.length === 2`)
        await ui.click(`${files}[0].querySelector('[data-testid=changes-revert]')`)
        await ui.waitFor(`!!document.querySelector('[data-testid=changes-revert-confirm]')`)
        await ui.shot('72-annuler-modification')
        await ui.click(`document.querySelector('[data-testid=changes-revert-confirm]')`)
        await ui.waitFor(`!!document.querySelector('[data-testid=changes-reverted]')`)
        await ui.waitFor(
          `document.body.innerText.includes(${JSON.stringify(L('conversations.notice.reverted', { file: 'README.md' }))})`
        )
        check(
          readFileSync(join(workspace, 'README.md'), 'utf8') ===
            '# Démo\n\nVersion 1\n\n## Utilisation\n',
          'annuler une modification : README remis dans son état d’avant la conversation, dit dans le fil'
        )
        await ui.click(ui.$('changes-view-git'))
        await ui.waitFor(`${files}.length === 2`)
        check(
          JSON.stringify(await ui.ev(`${files}.map((f) => f.dataset.path)`)) ===
            JSON.stringify(['notes.txt', 'src/app.js']),
          'vue « Git » à jour : README n’est plus modifié'
        )

        // « Ouvrir » (fiche 071) : un fichier ordinaire s'ouvre dans son app ; un fichier qui peut
        // s'exécuter (ici un .command apparu dans le dossier) n'est que montré dans le Finder.
        writeFileSync(join(workspace, 'lancer.command'), 'echo non\n')
        await ui.click(
          `document.querySelector('.changes-bar [aria-label="${L('changes.refresh')}"]')`
        )
        await ui.waitFor(`${files}.length === 3`)
        const row = (name) => `${files}.find((f) => f.innerText.includes('${name}'))`
        // « Ouvrir » est monté au survol de la ligne (fiche 327, revue de l'inc. 2) : la souris y
        // passe d'abord, comme un utilisateur.
        const hover = async (name) =>
          ui.hover(
            await ui.ev(
              `(() => { const r = ${row(name)}.querySelector('.git-row').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`
            )
          )
        await hover('notes.txt')
        await ui.waitFor(`!!${row('notes.txt')}.querySelector('[data-testid=changes-open]')`)
        await ui.click(`${row('notes.txt')}.querySelector('[data-testid=changes-open]')`)
        // Vue Git (fiche 327, inc. 2) : « Ouvrir » au bout de la ligne, au survol (diff replié).
        await hover('lancer.command')
        await ui.waitFor(`!!${row('lancer.command')}.querySelector('[data-testid=changes-open]')`)
        await ui.click(`${row('lancer.command')}.querySelector('[data-testid=changes-open]')`)
        await ui.waitFor(
          `${ui.$('changes-note')}?.innerText.includes(${JSON.stringify(Lpart('fileLink.executable'))})`
        )
        await ui.shot('73-ouvrir-executable')

        // Remarques sur les lignes (fiche 085) : « + » sur une ligne, Maj-clic pour une plage,
        // gardées pour la conversation, puis envoyées à l'agent en un seul message.
        await ui.click(ui.$('changes-view-conversation'))
        await ui.waitFor(`${files}.length === 2`)
        // Par son chemin : le diff du README, déplié, cite aussi « app.js ».
        const appJs = `${files}.find((f) => f.querySelector('.changes-toggle').title === 'src/app.js')`
        await ui.click(`${appJs}.querySelector('.changes-toggle')`)
        const line = (n) =>
          `${appJs}.querySelector('tr[data-side=new][data-line="${n}"] [data-testid=diff-note-add]')`
        const notes = `document.querySelectorAll('[data-testid=diff-note]')`
        await ui.waitFor(`!!${line(3)}`)
        await ui.click(line(1))
        await ui.waitFor(`!!${ui.$('diff-note-input')}`)
        await ui.type('Nommer la fonction')
        await ui.click(ui.$('diff-note-save'))
        await ui.waitFor(`${notes}.length === 1`)
        await ui.click(line(2))
        await ui.ev(
          `${line(3)}.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`
        )
        await ui.waitFor(`${appJs}.querySelectorAll('tr.diff-selected').length === 2`)
        await ui.type('Ajouter un test')
        await ui.press('Enter', 4)
        await ui.waitFor(`${notes}.length === 2`)
        await ui.shot('74-remarques-diff')
        // Supprimer la première, modifier la seconde.
        await ui.click(`${notes}[0].querySelector('[data-testid=diff-note-delete]')`)
        await ui.waitFor(`${notes}.length === 1`)
        await ui.click(`${notes}[0].querySelector('[data-testid=diff-note-edit]')`)
        await ui.waitFor(`${ui.$('diff-note-input')}?.value === 'Ajouter un test'`)
        await ui.ev(`${ui.$('diff-note-input')}.select()`)
        await ui.type('Ajouter deux tests')
        await ui.click(ui.$('diff-note-save'))
        await ui.waitFor(
          `${notes}.length === 1 && ${notes}[0].innerText.includes('Ajouter deux tests')`
        )

        // Remarque sur un fichier (onglet Fichiers, fiche 271) : comptée dans Modifications, donc
        // listée ici, sous son titre (4e revue, G3) ; un clic ramène au fichier, à la ligne.
        const panelTab = (id) => `document.querySelector('.side-panel-tab[data-tab=${id}]')`
        await ui.click(ui.$('panel-more'))
        await ui.waitFor(`!!${ui.$('panel-more-menu')}`)
        await ui.click(`${ui.$('panel-more-menu')}.querySelector('[data-tab=files]')`)
        // Un fichier de code (un Markdown s'ouvre rendu, sans gouttière).
        const fileRow = (path) =>
          `document.querySelector('[data-testid=file-row][data-path="${path}"]')`
        await ui.waitFor(`!!${fileRow('src')}`)
        await ui.click(fileRow('src'))
        await ui.waitFor(`!!${fileRow('src/app.js')}`)
        await ui.click(fileRow('src/app.js'))
        const fileLine = `document.querySelector('.file-line[data-line="2"] [data-testid=file-note-add]')`
        await ui.waitFor(`!!${fileLine}`)
        await ui.click(fileLine)
        await ui.waitFor(`!!${ui.$('file-note-input')}`)
        await ui.ev(`${ui.$('file-note-input')}.focus()`)
        await ui.type('Dater la version')
        await ui.click(ui.$('file-note-save'))
        await ui.waitFor(`!!${ui.$('file-note')}`)
        await ui.click(panelTab('changes'))
        const fileNotes = ui.$('changes-file-notes')
        await ui.waitFor(`!!${fileNotes}?.querySelector('[data-testid=files-note-elsewhere-open]')`)
        check(
          (await ui.ev(`${fileNotes}.querySelector('.review-notes-title').innerText`)).includes(
            L('files.notesOnFiles')
          ) &&
            (await ui.ev(`${fileNotes}.innerText`)).includes('Dater la version') &&
            (await ui.ev(`${ui.$('diff-notes-bar')}.innerText`)).includes(
              L('diffNotes.count', { count: 2 })
            ),
          'remarque sur un fichier : comptée et listée dans Modifications, sous son titre'
        )
        await ui.shot('75-remarques-fichiers')
        await ui.click(`${fileNotes}.querySelector('[data-testid=files-note-elsewhere-open]')`)
        await ui.waitFor(
          `document.querySelector('[data-testid=file-view]')?.dataset.path === 'src/app.js'`
        )
        check(true, 'un clic sur la remarque ouvre le fichier dans l’onglet Fichiers')
        await ui.click(panelTab('changes'))
        await ui.waitFor(`!!${ui.$('diff-notes-send')}`)
        const lastUser = `[...document.querySelectorAll('.msg-user')].at(-1)?.innerText ?? ''`
        await ui.click(ui.$('diff-notes-send'))
        // Une remarque posée sur un fichier : le message parle du code, pas seulement des modifications.
        await ui.waitFor(`(${lastUser}).includes('Remarques sur le code')`)
        check(
          (await ui.ev(lastUser)).includes('src/app.js, ligne 2 :'),
          'Envoyer : la remarque sur un fichier part avec son fichier et sa ligne'
        )

        // Fiche 320 : « Toute la conversation | Ce tour ». Un tour de plus réécrit README.md et lance
        // une commande ; « Ce tour » ne montre que lui, dit la commande, et « Annuler » y remet le
        // fichier dans son état d'avant ce tour (le travail des tours précédents reste).
        await ui.ready()
        const before = readFileSync(join(workspace, 'README.md'), 'utf8')
        await ui.send('/scenario diff-du-tour')
        await ui.ready()
        await ui.click(panelTab('changes'))
        await ui.waitFor(`!!${ui.$('turn-scope-turn')}`)
        await ui.click(ui.$('turn-scope-turn'))
        await ui.waitFor(`${files}.length === 1`)
        // La ligne de la commande suit la liste d'une image : attendue, pas lue une seule fois.
        const commandsLine = JSON.stringify(
          `${L('changes.turn.commands', { count: 1 })} ${L('changes.turn.seeGit')}`
        )
        await ui.ev(`(async () => {
          for (let i = 0; i < 50 && ${ui.$('turn-commands')}?.innerText !== ${commandsLine}; i++)
            await new Promise((resolve) => setTimeout(resolve, 100))
          return true
        })()`)
        check(
          (await names())[0]?.startsWith('README.md') &&
            (await ui.ev(`${ui.$('turn-commands')}?.innerText`)) === JSON.parse(commandsLine),
          '« Ce tour » : le seul fichier de ce tour, et la ligne de la commande'
        )
        await ui.shot('320-ce-tour')
        await ui.click(`${files}[0].querySelector('[data-testid=changes-revert]')`)
        await ui.waitFor(`!!document.querySelector('[data-testid=changes-revert-confirm]')`)
        await ui.shot('320-annuler-ce-tour')
        await ui.click(`document.querySelector('[data-testid=changes-revert-confirm]')`)
        await ui.waitFor(`!!document.querySelector('[data-testid=changes-reverted]')`)
        check(
          readFileSync(join(workspace, 'README.md'), 'utf8') === before,
          '« Annuler » sous « Ce tour » : README.md revient à son état d’avant ce tour, rien de plus'
        )
        // Le « remis » propre à chaque choix (N2) est couvert par `TurnScope.test.tsx`.
        await ui.click(ui.$('turn-scope-all'))
      },
      undefined,
      'modifications',
      { BOBINE_WORKSPACE: workspace, BOBINE_OPEN_LOG: openLog }
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}
