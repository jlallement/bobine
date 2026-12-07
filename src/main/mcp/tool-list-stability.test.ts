/**
 * Liste des outils de l'app annoncée aux agents (fiche 334) : les mêmes octets (noms, ordre,
 * descriptions, schémas, indices) d'une conversation à l'autre du même dossier, d'une session à la
 * suivante de la même conversation (agent relancé) et d'un lancement de l'app au suivant. Sinon,
 * le préfixe du contexte de l'agent change et son cache ne sert plus.
 *
 * Contre l'agent factice, avec le vrai gestionnaire, les vraies filles (rôles fournis) et les
 * modules de l'app sur des faux inertes : ce que le serveur MCP répond à `tools/list`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { RoleView } from '@shared/roles'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from '../agent/profiles'
import type { BrowserDriver } from '../browser/browser-tools'
import { browserToolsModule } from '../browser/browser-tools'
import { Worktrees, type HeldWorktree } from '../changes/worktrees'
import { ChildConversations } from '../conversations/children'
import { ConversationManager } from '../conversations/manager'
import { until } from '../conversations/manager-until'
import type { ImageCodec } from '../filmstrip/sheet'
import { queuedGit, gitCommand } from '../git/git-queue'
import type { DevServers } from '../preview/dev-servers'
import { previewToolsModule } from '../preview/preview-tools'
import { builtinRoles } from '../roles/builtin'
import type { TerminalManager } from '../terminal/terminal-manager'
import { terminalToolsModule } from '../terminal/terminal-tools'
import { childrenToolsModule } from './children-tools'
import { withHints } from './tool-hints'
import { AppToolServer, type ToolEndpoint } from './tool-server'
import type { AppTool } from './tools'

const stops: (() => void)[] = []
afterEach(() => {
  for (const stop of stops.splice(0)) stop()
})

const codec: ImageCodec = {
  bitmap: (_jpeg, width, height) => ({ width, height, data: new Uint8Array() }),
  jpeg: () => Buffer.from('')
}

/** Un dépôt git jetable (les outils des filles n'existent que dans un dépôt). */
function repository(): { repo: string; root: string } {
  const root = mkdtempSync(join(tmpdir(), 'outils-stables-'))
  const repo = realpathSync(mkdtempSync(join(tmpdir(), 'outils-stables-depot-')))
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], {
      cwd: repo
    })
  writeFileSync(join(repo, 'README.md'), '# Carnet\n')
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
  return { repo, root }
}

/**
 * Un lancement de l'app : serveur MCP, gestionnaire, filles et modules recréés, sur le même
 * dossier de données. Chaque `register` du serveur garde ce que `tools/list` enverra.
 */
async function launch(repo: string, root: string) {
  const toolServer = new AppToolServer()
  await toolServer.start()
  const listed: string[] = []
  const register = toolServer.register.bind(toolServer)
  toolServer.register = (tools: readonly AppTool[], ...rest): ToolEndpoint | undefined => {
    listed.push(JSON.stringify(tools.map((tool) => withHints(tool.definition))))
    return register(tools, ...rest)
  }
  const mock = (id: string): AgentProfile => ({
    id,
    label: `Factice ${id}`,
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '0', '--store', join(root, 's')],
    env: {},
    childModelChoice: 'ask'
  })
  let children: ChildConversations | undefined = undefined
  const run = queuedGit(gitCommand)
  const manager: ConversationManager = new ConversationManager({
    profiles: [mock('echo'), mock('autre')],
    toolServer,
    toolModules: [
      terminalToolsModule({} as TerminalManager),
      browserToolsModule({ driverFor: () => ({}) as BrowserDriver, imageCodec: codec }),
      previewToolsModule({ servers: {} as DevServers, openInBrowser: async () => {} }),
      childrenToolsModule(() => children)
    ],
    keepLive: (id) => children?.keepLive(id) ?? false,
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: repo,
    neutralFolder: repo,
    pathEnv: () => process.env['PATH'],
    worktrees: new Worktrees(run, 'git', {
      held: (): HeldWorktree[] => manager.heldWorktrees()
    }),
    agentHome: mkdtempSync(join(tmpdir(), 'maison-vide-'))
  })
  const roles: RoleView[] = builtinRoles().map((role) => ({ ...role, enabled: true }))
  children = new ChildConversations(manager, {
    run,
    roles: { active: () => roles, find: (_dir, name) => roles.find((r) => r.name === name) }
  })
  stops.push(() => {
    manager.stopAll()
    toolServer.stop()
  })
  /** Un message, et la réponse de l'agent : sa session a reçu ses outils. */
  const talk = async (id: string, text: string) => {
    await manager.prompt(id, text)
    await until(
      manager,
      () =>
        manager.view(id).summary.status === 'ready' &&
        manager.view(id).transcript.items.some((i) => i.kind === 'agent'),
      'réponse de l’agent',
      10_000
    )
  }
  return { manager, listed, talk, stop: () => stops.pop()?.() }
}

describe('liste des outils de l’app annoncée aux agents (fiche 334)', () => {
  it('les mêmes octets pour deux conversations, une session relancée et un second lancement', async () => {
    const { repo, root } = repository()
    const first = await launch(repo, root)
    const a = first.manager.state().activeId
    await first.manager.startActive()
    await first.talk(a, 'Bonjour')
    const fresh = first.listed.at(-1)
    expect(fresh).toBeDefined()
    // Le contrôle du modèle est connu maintenant ; la session suivante ne doit pas en dépendre.
    await first.manager.restart(a)
    await first.talk(a, 'Encore')
    const restarted = first.listed.at(-1)
    // Une autre conversation du même dossier, du même agent.
    const b = (await first.manager.create()).summary.id
    expect(b).not.toBe(a)
    await first.talk(b, 'Salut')
    const other = first.listed.at(-1)
    // Une liste par session ouverte : A, A relancée, B.
    expect(first.listed).toHaveLength(3)
    first.stop()
    // Second lancement : tout est recréé ; la conversation rouverte reçoit la même liste.
    const second = await launch(repo, root)
    second.manager.open(a)
    await second.talk(a, 'Je reviens')
    const relaunched = second.listed.at(-1)
    expect(second.listed).toHaveLength(1)
    const names = (json: string | undefined) =>
      (JSON.parse(json ?? '[]') as { name: string }[]).map((d) => d.name)
    expect(names(fresh)).toContain('start_child')
    expect({ restarted, other, relaunched }).toEqual({
      restarted: fresh,
      other: fresh,
      relaunched: fresh
    })
  })
})
