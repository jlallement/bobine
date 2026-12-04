/**
 * Fiche 316, côté conversations (gestionnaire réel, agent factice, dépôts jetables) : une fille de
 * fille rangée sous le dépôt principal (F1), « Repartir » dans une conversation en worktree (F3),
 * « Nouvelle conversation » depuis une fille, « Nouveau worktree » d'un sous-dossier pas encore
 * commité. Jamais de travail perdu ; ce qui se passe est dit.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from '../agent/profiles'
import { gitCommand, queuedGit } from '../git/git-queue'
import { Worktrees, WORKTREES_DIR, type HeldWorktree } from '../changes/worktrees'
import { ConversationManager } from './manager'

const managers: ConversationManager[] = []
afterEach(() => {
  // Dossiers jetables effacés à la fin du passage de vitest (`scripts/vitest-tmp.ts`).
  for (const manager of managers.splice(0)) manager.stopAll()
})

// Jamais la configuration git de l'utilisateur : une configuration globale vide, ni système.
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'conv-316-config-')))
  writeFileSync(join(home, 'gitconfig'), '')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const temp = (prefix: string) => realpathSync(mkdtempSync(join(tmpdir(), prefix)))

function waitFor(predicate: () => boolean, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const check = () => {
      if (predicate()) return resolve()
      if (Date.now() - started > timeoutMs) return reject(new Error('waitFor : délai dépassé'))
      setTimeout(check, 10)
    }
    check()
  })
}

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], {
    cwd,
    encoding: 'utf8'
  }).trim()

/** Un dépôt jetable et un gestionnaire sur l'agent factice (`echo`), partant de `start`. */
function app(start?: (repo: string) => string) {
  const repo = temp('conv-316-repo-')
  const root = temp('conv-316-app-')
  writeFileSync(join(repo, 'README.md'), 'un\n')
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'config', 'maintenance.auto', 'false')
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'init')
  const profile: AgentProfile = {
    id: 'factice',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '0', '--store', join(root, 'store')],
    env: {}
  }
  // Comme l'app : le gestionnaire dit quels worktrees servent encore (fiche 316).
  const worktrees = new Worktrees(queuedGit(gitCommand), 'git', {
    held: (): HeldWorktree[] => manager.heldWorktrees()
  })
  const notices: { message: unknown; link?: string }[] = []
  const manager: ConversationManager = new ConversationManager({
    profiles: [profile],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: start ? start(repo) : repo,
    neutralFolder: repo,
    pathEnv: () => process.env['PATH'],
    emit: () => {},
    emitList: () => {},
    worktrees,
    agentHome: temp('conv-316-home-'),
    // Comme l'app : les retours sans conversation où se poser vont en haut de la fenêtre.
    appNotice: (message, link) => notices.push({ message, ...(link ? { link } : {}) })
  })
  managers.push(manager)
  const status = (id: string) => manager.view(id).snapshot?.status
  return {
    repo,
    manager,
    worktrees,
    notices,
    ready: (id: string) => waitFor(() => status(id) === 'ready')
  }
}

describe('F1 — fille d’une fille', () => {
  it('son worktree est rangé sous le dépôt principal, et part de la branche de sa mère', async () => {
    const { repo, manager, ready } = app()
    const mother = (await manager.createInWorktree(manager.state().activeId)).summary
    await ready(mother.id)
    await manager.prompt(mother.id, 'Bonjour')
    const child = await manager.createChild(mother.id, 'Sous-tâche')
    const target = manager.worktreeOf(child.id)
    expect(target?.worktree.path.startsWith(join(repo, WORKTREES_DIR))).toBe(true)
    expect(target?.worktree.baseBranch).toBe(mother.branch)
    const motherPath = manager.worktreeOf(mother.id)?.worktree.path ?? ''
    expect(existsSync(join(motherPath, WORKTREES_DIR))).toBe(false)
  })
})

describe('F3 — « Repartir » dans une conversation en worktree', () => {
  async function branched() {
    const env = app()
    const { manager, ready } = env
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Premier')
    const first = manager.view(id).transcript.items.find((i) => i.kind === 'user')
    const branch = (await manager.branch(id, first?.id ?? 0, 'Autrement')).summary.id
    await ready(branch)
    return { ...env, id, branch, view }
  }

  it('l’originale et la branche gardent leur vue Git (commit, fusion, PR)', async () => {
    const { manager, id, branch } = await branched()
    expect(manager.worktreeOf(id)).not.toBeNull()
    expect(manager.worktreeOf(branch)).not.toBeNull()
    expect(manager.worktreeOf(branch)?.worktree.path).toBe(manager.worktreeOf(id)?.worktree.path)
  })

  it('« Nettoyer » tant que le worktree est partagé : la conversation le quitte, il reste à l’autre', async () => {
    const { manager, worktrees, id, branch, view } = await branched()
    const worktree = manager.leaveWorktree(id)
    expect(manager.view(id).summary.archived).toBe(true)
    expect(manager.worktreeOf(id)).toBeNull()
    expect(manager.worktreeOf(branch)?.sharedWith).toBeUndefined()
    // Le garde-fou de toute suppression le refuse : il sert encore à l'autre conversation.
    await expect(
      worktrees.remove(worktree, { seen: (await worktrees.status(worktree)).print })
    ).rejects.toThrow(/sert encore/)
    expect(existsSync(view.summary.workspace)).toBe(true)
  })

  it('la vue dit avec quelle conversation le worktree est partagé', async () => {
    const { manager, id } = await branched()
    expect(manager.worktreeOf(id)?.sharedWith).toMatch(/Premier|Autrement/)
  })
})

describe('revue P1 et audit : rien de perdu sans le dire', () => {
  it('la mère dont part une fille en worktree n’est pas supprimée (garde-fou tenu par le gestionnaire)', async () => {
    const { manager, worktrees, ready } = app()
    const mother = (await manager.createInWorktree(manager.state().activeId)).summary
    await ready(mother.id)
    await manager.prompt(mother.id, 'Bonjour')
    const motherTree = manager.worktreeOf(mother.id)?.worktree
    if (!motherTree) throw new Error('pas de worktree')
    writeFileSync(join(motherTree.path, 'c1.txt'), 'c1\n')
    git(motherTree.path, 'add', '.')
    git(motherTree.path, 'commit', '-q', '-m', 'c1')
    await manager.createChild(mother.id, 'Sous-tâche')
    await expect(worktrees.remove(motherTree, { by: mother.id })).rejects.toThrow(/sert de départ/)
    expect(existsSync(motherTree.path)).toBe(true)
  })

  it('supprimer une conversation dont le worktree a changé depuis la boîte : gardé, et c’est dit', async () => {
    const { manager, ready, notices } = app()
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Bonjour')
    // La boîte a lu son état ; l'agent écrit encore avant le clic.
    const seen = (await manager.worktreeStatus(id))?.print
    writeFileSync(join(view.summary.workspace, 'en-cours.ts'), 'travail\n')
    await manager.delete(id, { removeWorktree: true, ...(seen ? { worktreeSeen: seen } : {}) })
    expect(existsSync(join(view.summary.workspace, 'en-cours.ts'))).toBe(true)
    // Revue C v3 D5 : dit en haut de la fenêtre, avec le lien vers la corbeille, jamais dans une
    // conversation sans rapport.
    expect(notices).toEqual([
      expect.objectContaining({
        message: expect.objectContaining({ key: 'conversations.notice.worktreeKept' }),
        link: 'data'
      })
    ])
    const active = manager.view(manager.state().activeId).transcript.items
    expect(JSON.stringify(active)).not.toMatch(/worktreeKept/)
  })
})

describe('« Nouvelle conversation » depuis une conversation en worktree', () => {
  it('part du dossier principal du dépôt, jamais du worktree de la fille', async () => {
    const { repo, manager } = app()
    const mother = manager.state().activeId
    await manager.prompt(mother, 'Bonjour')
    const child = await manager.createChild(mother, 'Sous-tâche')
    manager.select(child.id)
    const fresh = (await manager.create()).summary
    expect(fresh.workspace).toBe(repo)
    expect(manager.newConversationTarget().workspace).toBe(repo)
  })

  it('même sous-dossier dans le dépôt principal quand il existe', async () => {
    const { repo, manager, ready } = app((r) => {
      mkdirSync(join(r, 'app'))
      writeFileSync(join(r, 'app', 'index.js'), 'x\n')
      git(r, 'add', '.')
      git(r, 'commit', '-q', '-m', 'app')
      return join(r, 'app')
    })
    const view = await manager.createInWorktree(manager.state().activeId)
    await ready(view.summary.id)
    await manager.prompt(view.summary.id, 'Bonjour')
    const fresh = (await manager.create()).summary
    expect(fresh.workspace).toBe(join(repo, 'app'))
  })
})

describe('« Nouveau worktree » d’un sous-dossier pas encore commité', () => {
  it('refusé et dit : aucune conversation ne se dit en worktree en travaillant ailleurs', async () => {
    const { repo, manager } = app((r) => {
      mkdirSync(join(r, 'nouvelle-app'))
      writeFileSync(join(r, 'nouvelle-app', 'index.js'), 'x\n')
      return join(r, 'nouvelle-app')
    })
    const first = manager.state().activeId
    await expect(manager.createInWorktree(first)).rejects.toThrow(/nouvelle-app/)
    expect(manager.state().conversations.every((c) => !c.branch)).toBe(true)
    expect(git(repo, 'branch', '--list', 'bobine/*')).toBe('')
  })
})
