import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, NEUTRAL_ENV, check, withApp } from '../lib.mjs'

/**
 * Hooks de Bob visibles (fiche 354), contre l'agent factice qui les lit comme Bob, dans un dossier
 * personnel jetable (`BOBINE_CONFIG_HOME`), jamais le vrai `~/.bob` ni la politique de la machine :
 * Réglages › Agents › <agent> › section « Hooks » — imposés (`policy.json` du dossier jetable),
 * globaux (`.bob/settings/settings.json`) et du dossier ouvert (`.bob/settings.json`), en lecture
 * seule, chaque portée dite en toutes lettres ; fichier mal formé dit tel.
 */
export async function bobHooksSuite(scheme) {
  console.log(`\n— Hooks de Bob (${scheme})`)
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-hooks-home-')))
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'bob-e2e-hooks-dossier-')))
  mkdirSync(join(home, '.bob', 'settings'), { recursive: true })
  mkdirSync(join(workspace, '.bob'), { recursive: true })
  const globalFile = join(home, '.bob', 'settings', 'settings.json')
  writeFileSync(
    globalFile,
    JSON.stringify({
      telemetry: { enabled: false },
      hooks: {
        PreToolUse: [
          {
            matcher: '^run_shell_command$',
            hooks: [{ type: 'command', command: 'sh ~/.bob/hooks/garde-fou.sh', timeout: 5 }]
          }
        ],
        SessionEnd: [{ hooks: [{ type: 'command', command: 'say "À bientôt"' }] }]
      }
    })
  )
  writeFileSync(
    join(workspace, '.bob', 'settings.json'),
    JSON.stringify({
      hooks: {
        PostToolUse: [
          {
            matcher: 'write_file',
            hooks: [{ type: 'http', url: 'https://hooks.example.test/bob' }]
          }
        ]
      }
    })
  )
  writeFileSync(
    join(home, 'policy.json'),
    JSON.stringify({
      EnforcedHooks: JSON.stringify({
        UserPromptSubmit: [{ hooks: [{ type: 'command', command: '/opt/acme/audit-prompt' }] }]
      })
    })
  )
  try {
    await withApp(
      scheme,
      async (ui) => {
        await ui.ready()
        await openAgentPage(ui)
        const section = ui.$('agent-hooks')
        const exists = await ui.ev(`!!${section}`)
        if (!exists) {
          // Avant la fiche 354 : la page de l'agent, sans section des hooks.
          await ui.shot('354-avant-page-agent')
          await ui.ev(`${ui.$('agent-specific')}?.scrollIntoView({ block: 'end' })`)
          await ui.shot('354-avant-page-agent-bas')
          return
        }
        await ui.waitFor(`!!${ui.$('agent-hooks-list')}`)
        await ui.ev(`${section}.scrollIntoView({ block: 'start' })`)
        const rows = await ui.ev(
          `JSON.stringify([...${section}.querySelectorAll('[data-testid=agent-hook]')].map((r) => [r.dataset.scope, r.dataset.event]))`
        )
        check(
          rows ===
            JSON.stringify([
              ['enforced', 'UserPromptSubmit'],
              ['global', 'PreToolUse'],
              ['global', 'SessionEnd'],
              ['folder', 'PostToolUse']
            ]),
          `hooks dans l’ordre de Bob : imposés, globaux, dossier (${rows})`
        )
        const text = await ui.ev(`${section}.innerText`)
        check(
          text.includes(L('agentHooks.scope.enforced')) &&
            text.includes(L('agentHooks.scope.global')) &&
            text.includes(L('agentHooks.scope.folder')),
          'chaque portée dite en toutes lettres, pas par la couleur'
        )
        check(
          text.includes('sh ~/.bob/hooks/garde-fou.sh') &&
            text.includes('https://hooks.example.test/bob') &&
            text.includes('^run_shell_command$'),
          'commande, adresse et filtre montrés tels quels'
        )
        check(
          text.includes(L('agentHooks.event.PreToolUse')) &&
            text.includes(L('agentHooks.event.SessionEnd')),
          'événements dits en mots, identifiant ensuite'
        )
        check(
          (await ui.ev(
            `${section}.querySelectorAll('input, textarea, [contenteditable=true]').length`
          )) === 0,
          'lecture seule : rien à modifier dans la section'
        )
        await ui.shot('354-hooks')
        // Fichier du dossier mal formé : dit tel, les autres hooks restent.
        writeFileSync(join(workspace, '.bob', 'settings.json'), '{ "hooks": ')
        await ui.click(ui.$('agent-hooks-reload'))
        await ui.waitFor(
          `!!${section}.querySelector('[data-testid=agent-hooks-source][data-state=invalid]')`
        )
        await ui.ev(`${section}.scrollIntoView({ block: 'start' })`)
        await ui.shot('354-hooks-dossier-mal-forme')
        // Aucun hook nulle part : un état vide qui le dit.
        writeFileSync(join(workspace, '.bob', 'settings.json'), '{}')
        writeFileSync(globalFile, '{}')
        rmSync(join(home, 'policy.json'))
        await ui.click(ui.$('agent-hooks-reload'))
        await ui.waitFor(`!!${ui.$('agent-hooks-empty')}`)
        await ui.ev(`${section}.scrollIntoView({ block: 'start' })`)
        await ui.shot('354-hooks-aucun')
      },
      undefined,
      'demo',
      { ...NEUTRAL_ENV, BOBINE_CONFIG_HOME: home, BOBINE_WORKSPACE: workspace }
    )
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  }
}

async function openAgentPage(ui) {
  await ui.click(ui.$('open-settings'))
  await ui.waitFor(`!!${ui.$('settings')}`)
  await ui.click(ui.$('settings-agents'))
  const row = `document.querySelector('[data-testid=settings-agent][data-agent=mock]')`
  await ui.waitFor(`!!${row}`)
  await ui.click(row)
  await ui.waitFor(`!!${ui.$('settings-agent-page')}`)
}
