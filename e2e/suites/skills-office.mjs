import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, MAIN_PORT, check, mainProcess, sleep, withApp } from '../lib.mjs'

/**
 * Skills Office de la Discussion (fiche 296, maquette `docs/maquettes/296-skills-office.html`) :
 * la ligne « Skills Office » de Réglages › Conversations dans ses états (désactivé, outils
 * manquants et commande, commande copiée, prêts sans LibreOffice, même nom, fenêtre étroite,
 * désactivé après usage, Python introuvable), la ligne « une fois » sous la saisie d'une
 * Discussion (un `.docx` joint), puis la carte « skill · xlsx » (agent factice `skills-office`,
 * d'après OpenCode 2.3.0) et les skills posés dans le dossier de la discussion.
 *
 * Outils factices dans un dossier personnel d'essai (`BOBINE_CONFIG_HOME`) : un « python » qui
 * répond ce que dirait le vrai (aucun Python lancé), des `package.json` pour Node. Le Python de la
 * machine et LibreOffice sont imposés (`BOBINE_OFFICE_MACHINE_PYTHON`, `BOBINE_OFFICE_LIBREOFFICE`) :
 * l'état ne dépend jamais de la machine d'essai.
 */
const MODULES = ['openpyxl', 'pandas', 'lxml', 'defusedxml', 'pypdf', 'pdfplumber', 'reportlab']
const READY = JSON.stringify({
  version: [3, 13, 2],
  found: Object.fromEntries([...MODULES, 'pptx', 'PIL'].map((m) => [m, true]))
})

const mainWindow = `require('electron').BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('#quick'))`
const flat = (text) => (text ?? '').replace(/\s+/g, ' ')

/** Pose les outils factices : Python dédié qui répond « prêts », bibliothèques Node. */
function installFakeTools(tools) {
  const bin = join(tools, 'python', 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'python'), `#!/bin/sh\necho '${READY}'\n`)
  chmodSync(join(bin, 'python'), 0o755)
  for (const name of ['docx', 'pptxgenjs']) {
    mkdirSync(join(tools, 'node', 'node_modules', name), { recursive: true })
    writeFileSync(join(tools, 'node', 'node_modules', name, 'package.json'), '{}')
  }
}

async function openConversationSettings(ui) {
  if (!(await ui.ev(`!!${ui.$('settings')}`))) {
    await ui.click(ui.$('open-settings'))
    await ui.waitFor(`!!${ui.$('settings')}`)
  }
  await ui.click(ui.$('settings-conversation'))
  await ui.waitFor(`!!${ui.$('office-skills')}`)
  await ui.ev(`${ui.$('office-skills')}.scrollIntoView({ block: 'center' }), true`)
}

const stateText = (ui, testId) => ui.ev(`${ui.$(testId)}?.innerText ?? ''`)

export async function skillsOfficeSuite(scheme) {
  console.log(`\n— Skills Office de la Discussion (${scheme})`)
  const home = mkdtempSync(join(tmpdir(), 'bob-e2e-maison-'))
  const outside = mkdtempSync(join(tmpdir(), 'bob-e2e-depot-'))
  const tools = join(home, 'Library', 'Application Support', 'Bobine', 'office-tools')
  const note = join(outside, 'Note.docx')
  writeFileSync(note, 'document Word factice')
  const userData = mkdtempSync(join(tmpdir(), 'bob-e2e-'))
  const env = {
    BOBINE_CONFIG_HOME: home,
    BOBINE_OFFICE_MACHINE_PYTHON: 'oui',
    BOBINE_OFFICE_LIBREOFFICE: join(outside, 'pas-de-libreoffice')
  }
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        const main = await mainProcess()
        try {
          // 1. Désactivés : la ligne et sa phrase, aucun outil vérifié.
          await openConversationSettings(ui)
          await ui.waitFor(`!!${ui.$('office-skills-off')}`)
          check(
            flat(await stateText(ui, 'office-skills-off')).includes(
              flat(L('settings.conversation.officeSkills.off'))
            ) && !(await ui.ev(`${ui.$('office-skills-switch')}.checked`)),
            'désactivés : interrupteur éteint, « posés dans chaque discussion ; leurs outils s’installent à part »'
          )
          await ui.shot('296-1-desactive')
          await ui.key('Escape')
          await ui.waitFor(`!${ui.$('settings')}`)

          // 2. Discussion, un .docx joint, skills désactivés : la ligne « une fois ».
          await ui.click(ui.$('space-discussion'))
          await ui.waitFor(`!!${ui.$('discussion-drop-hint')}`)
          await main.evaluate(`(() => {
            require('electron').dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [${JSON.stringify(note)}] })
            return true
          })()`)
          await ui.click(ui.$('attach'))
          await sleep(200)
          if (await ui.ev(`!!${ui.$('attach-files')}`)) await ui.click(ui.$('attach-files'))
          await ui.waitFor(`!!${ui.$('office-tip')}`)
          check(
            flat(await stateText(ui, 'office-tip')).includes(
              flat(L('discussion.officeTip.text'))
            ) &&
              (await ui.ev(`${ui.$('office-tip')}.getAttribute('role') === 'note'`)) &&
              (await ui.ev(`!${ui.$('office-tip')}.contains(document.activeElement)`)),
            'document Office joint, skills désactivés : la ligne sous la saisie, sans prendre le focus'
          )
          await ui.shot('296-2-astuce')
          // « Réglages… » : Réglages › Conversations, sur la ligne.
          await ui.click(ui.$('office-tip-settings'))
          await ui.waitFor(`!!${ui.$('office-skills')}`)
          check(!(await ui.ev(`!!${ui.$('office-tip')}`)), '« Réglages… » : la ligne s’en va')

          // 3. Activés, sans outils (un Python 3.10+ existe) : outils manquants et la commande.
          await ui.click(ui.$('office-skills-switch'))
          await ui.waitFor(`!!${ui.$('office-skills-command')}`)
          const command = await ui.ev(`${ui.$('office-skills-command')}.textContent`)
          check(
            command.startsWith(
              "python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10)"
            ) &&
              command.endsWith('--ignore-scripts --no-audit --no-fund docx pptxgenjs') &&
              (await ui.ev(
                `getComputedStyle(${ui.$('office-skills-command')}).fontFeatureSettings.includes('"liga" 0')`
              )),
            'outils manquants : la commande entière, constante, sans ligatures'
          )
          await ui.shot('296-3-manquants')

          // Fenêtre la plus étroite : la ligne et la commande passent à la ligne, rien ne déborde.
          const bounds = await main.evaluate(`${mainWindow}.getBounds()`)
          await main.evaluate(`(${mainWindow}.setSize(800, ${bounds.height}), true)`)
          await sleep(400)
          check(
            await ui.ev(
              `${ui.$('office-skills')}.scrollWidth <= ${ui.$('office-skills')}.clientWidth + 1`
            ),
            'fenêtre étroite : la ligne ne déborde pas'
          )
          await ui.shot('296-3b-manquants-etroit')
          await main.evaluate(`(${mainWindow}.setBounds(${JSON.stringify(bounds)}), true)`)
          await sleep(300)

          // « Copier » : commande copiée, rien lancé.
          await ui.click(ui.$('office-skills-copy'))
          await ui.waitFor(`!!${ui.$('office-skills-copied')}`)
          // Fiche 307 (T5) : le bouton devient une coche « Copié », comme les autres (1,5 s).
          await ui.waitFor(`!!${ui.$('office-skills-copy')}?.querySelector('.copy-check')`, 1000)
          check(
            (await main.evaluate(`require('electron').clipboard.readText()`)) === command,
            '« Copier » : la commande dans le presse-papiers, octet pour octet'
          )
          await ui.shot('296-4-copiee')

          // 4. Outils posés par l'utilisateur (factices) : « Vérifier » → prêts, sans LibreOffice.
          installFakeTools(tools)
          await ui.click(ui.$('office-skills-check'))
          await ui.waitFor(`!!${ui.$('office-skills-ready')}`)
          check(
            flat(await stateText(ui, 'office-skills-ready')).includes(
              flat(L('settings.conversation.officeSkills.ready', { version: '3.13' }))
            ) &&
              (await ui.ev(`!!${ui.$('office-skills-no-libreoffice')}`)) &&
              !(await ui.ev(`!!${ui.$('office-skills-command')}`)),
            'outils trouvés : « Prêts · Python 3.13 », la ligne « Sans LibreOffice », plus de commande'
          )
          await ui.shot('296-5-prets')

          // 5. Un skill du même nom dans ~/.agents/skills : signalé, jamais lu.
          mkdirSync(join(home, '.agents', 'skills', 'xlsx'), { recursive: true })
          await ui.click(ui.$('office-skills-check'))
          await ui.waitFor(`!!${ui.$('office-skills-same-name')}`)
          await ui.shot('296-6-meme-nom')
          rmSync(join(home, '.agents'), { recursive: true, force: true })

          // 6. Désactivés après usage : la discussion en cours (un brouillon vide : « Nouvelle
          // discussion » rendrait le même, fiche 224) est relancée sans les skills ; les outils
          // restent, jamais supprimés.
          const id = await ui.ev(`window.api.conversations.get().then((s) => s.activeId)`)
          const folder = join(userData, 'discussions', id)
          const skill = join(folder, '.agents', 'skills', 'xlsx', 'SKILL.md')
          check(existsSync(skill), 'activés : skills posés dans la discussion relancée')
          await ui.click(ui.$('office-skills-switch'))
          await ui.waitFor(`!!${ui.$('office-skills-turned-off')}`)
          // État réel : la relance a retiré `.agents` (créé par Bobine) du dossier.
          for (let i = 0; i < 150 && existsSync(join(folder, '.agents')); i++) await sleep(100)
          check(
            !existsSync(join(folder, '.agents')) &&
              existsSync(join(tools, 'python', 'bin', 'python')) &&
              (await ui.ev(`!!${ui.$('office-skills-reveal')}`)),
            'désactivés : skills retirés de la discussion ; « les outils restent dans… » ; outils intacts'
          )
          await ui.shot('296-8-desactive-apres')

          // 7. Réactivés, outils prêts : la discussion est relancée, les skills reposés avant son
          // lancement, la consigne et le PATH nomment les outils ; carte « skill · xlsx ».
          await ui.click(ui.$('office-skills-switch'))
          await ui.waitFor(`!!${ui.$('office-skills-ready')}`)
          for (let i = 0; i < 150 && !existsSync(skill); i++) await sleep(100)
          check(existsSync(skill), 'réactivés : skills reposés dans la discussion relancée')
          await ui.key('Escape')
          await ui.waitFor(`!${ui.$('settings')}`)
          // Pose faite avant le lancement : l'agent relancé démarre, puis il est prêt.
          await ui.ready()
          await ui.send('Fais un classeur de suivi à partir de Budget.xlsx.')
          await ui.waitFor(`!!${ui.$('tool-skill')}`, 20000)
          await ui.ready()
          // Tour fini, la carte du skill est rangée dans le groupe d'outils replié (skill puis
          // écriture du classeur : deux outils de suite, fiche 047) ; elle est elle-même un
          // `<details>` fermé (contenu du skill), et son titre est dans son propre `<summary>`.
          // `closest('details:not([open])')` rendait donc la carte, pas le groupe : son résumé,
          // dans le groupe fermé, n'est pas affiché, et le clic tombait sur le fil (CI macOS,
          // 87da8c4b). On ouvre ce qui la cache vraiment — le `<details>` fermé qui la contient
          // hors de son résumé, le plus extérieur d'abord —, comme l'utilisateur, par son résumé.
          const card = ui.$('tool-skill')
          const hiding = `[...document.querySelectorAll('details:not([open])')].filter((d) => d.contains(${card}) && !d.querySelector(':scope > summary')?.contains(${card}))`
          for (let left = await ui.ev(`${hiding}.length`); left > 0; left--) {
            await ui.click(`${hiding}[0].querySelector(':scope > summary')`)
            await ui.waitFor(`${hiding}.length < ${left}`)
          }
          await ui.waitFor(`${card}.checkVisibility()`)
          const thread = flat(await ui.ev(`${ui.$('thread')}.innerText`))
          check(
            flat(await ui.ev(`${ui.$('tool-skill')}.textContent`)) ===
              flat(L('toolCall.skill', { name: 'xlsx' })),
            'la carte dit quel skill : « skill · xlsx »'
          )
          check(
            thread.includes('Outils Office dans la consigne : oui ; dans le PATH : oui.'),
            'chemin des outils dans la consigne et le PATH de l’agent relancé'
          )
          await ui.shot('296-7-fil')
        } finally {
          main.close()
        }
      },
      userData,
      'skills-office',
      env,
      [`--inspect=${MAIN_PORT}`]
    )

    // 8. Aucun Python 3.10 ou plus sur la machine, ni outils : pas de commande, « python.org ».
    rmSync(tools, { recursive: true, force: true })
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await ui.ev(
          `window.api.settings.setPreferences({ officeSkills: true, officeTipSeen: true }).then(() => true)`
        )
        await openConversationSettings(ui)
        await ui.waitFor(`!!${ui.$('office-skills-no-python')}`)
        check(
          !(await ui.ev(`!!${ui.$('office-skills-command')}`)) &&
            (await ui.ev(`!!${ui.$('office-skills-python-org')}`)),
          'Python introuvable : pas de commande, lien « python.org »'
        )
        await ui.shot('296-9-sans-python')
      },
      undefined,
      'skills-office',
      { ...env, BOBINE_OFFICE_MACHINE_PYTHON: 'non' }
    )
  } finally {
    for (const dir of [home, outside, userData]) rmSync(dir, { recursive: true, force: true })
  }
}
