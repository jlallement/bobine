/**
 * Fiche 301, côté conversations : « Nettoyer » refusé pendant un tour ne touche à rien ; supprimer
 * une conversation en worktree ne perd jamais plus de commits que ceux annoncés ; une conversation
 * en worktree jamais commencée, quittée avec l'app, garde les commits faits à la main.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import type { AgentProfile } from '../agent/profiles'
import { gitCommand, queuedGit } from '../git/git-queue'
import { Worktrees, type HeldWorktree } from '../changes/worktrees'
import { ConversationManager } from './manager'

const managers: ConversationManager[] = []
afterEach(() => {
  for (const manager of managers.splice(0)) manager.stopAll()
  // Pas d'effacement par essai, comme les autres essais du gestionnaire (`manager.test.ts`) : les
  // dossiers jetables sont dans le dossier temporaire de ce passage de vitest, effacé à la fin
  // (`scripts/vitest-tmp.ts`). Sous Windows, un dossier encore tenu par un processus qui s'arrête
  // (agent factice, git) ne s'efface pas (EPERM), et ce n'est pas ce que ces essais vérifient.
})

const temp = (prefix: string) => {
  return realpathSync(mkdtempSync(join(tmpdir(), prefix)))
}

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

/** Un dépôt jetable, un gestionnaire sur l'agent factice (`echo`, `/scenario lent` pour un tour long). */
function app() {
  const repo = temp('wt-guard-repo-')
  const root = temp('wt-guard-app-')
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], {
      cwd,
      encoding: 'utf8'
    }).trim()
  writeFileSync(join(repo, 'README.md'), 'un\n')
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'init')
  const profile: AgentProfile = {
    id: 'factice',
    label: 'Factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '2', '--store', join(root, 'store')],
    env: {}
  }
  // Comme l'app : le gestionnaire dit quels worktrees servent encore (fiche 316).
  const worktrees = new Worktrees(queuedGit(gitCommand), 'git', {
    held: (): HeldWorktree[] => manager.heldWorktrees()
  })
  const archived: string[] = []
  worktrees.beforeRemove = async (info) => {
    archived.push(info.path)
  }
  const manager: ConversationManager = new ConversationManager({
    profiles: [profile],
    settingsFile: join(root, 'settings.json'),
    conversationsDir: join(root, 'conversations'),
    defaultWorkspace: repo,
    neutralFolder: repo,
    pathEnv: () => process.env['PATH'],
    emit: () => {},
    emitList: () => {},
    worktrees,
    agentHome: temp('wt-guard-home-')
  })
  managers.push(manager)
  const status = (id: string) => manager.view(id).snapshot?.status
  const commit = (cwd: string, file: string) => {
    writeFileSync(join(cwd, file), `${file}\n`)
    git(cwd, 'add', '.')
    git(cwd, 'commit', '-q', '-m', file)
  }
  return {
    repo,
    manager,
    git,
    status,
    commit,
    archived,
    ready: (id: string) => waitFor(() => status(id) === 'ready')
  }
}

describe('supprimer une conversation en worktree (fiche 301)', () => {
  it('commits non annoncés : la conversation part, le worktree et sa branche restent', async () => {
    const { manager, git, commit, ready, repo } = app()
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Bonjour')
    commit(view.summary.workspace, 'travail.txt')
    const branch = view.summary.branch ?? ''
    await manager.delete(id, { removeWorktree: true })
    expect(existsSync(join(view.summary.workspace, 'travail.txt'))).toBe(true)
    expect(git(repo, 'branch', '--list', branch)).not.toBe('')
  })

  it('caractérisation (D6) : sans commit perdu, `archive` lancée et le worktree supprimé', async () => {
    const { manager, ready, archived } = app()
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Bonjour')
    await manager.delete(id, { removeWorktree: true })
    expect(archived).toHaveLength(1)
    expect(existsSync(view.summary.workspace)).toBe(false)
  })

  it('fiche 329 : modification vue et confirmée, jamais forcée : git refuse, le worktree reste', async () => {
    const { manager, ready, git, repo } = app()
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Bonjour')
    const draft = join(view.summary.workspace, 'brouillon.txt')
    writeFileSync(draft, 'x\n')
    const seen = (await manager.worktreeStatus(id))?.print
    const branch = view.summary.branch ?? ''
    await manager.delete(id, { removeWorktree: true, ...(seen ? { worktreeSeen: seen } : {}) })
    expect(existsSync(draft)).toBe(true)
    expect(git(repo, 'branch', '--list', branch)).not.toBe('')
  })

  it('refusé par le garde-fou : `archive` jamais lancée', async () => {
    const { manager, ready, archived, commit } = app()
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Bonjour')
    commit(view.summary.workspace, 'travail.txt')
    await manager.delete(id, { removeWorktree: true })
    expect(archived).toEqual([])
    expect(existsSync(view.summary.workspace)).toBe(true)
  })

  it('commits annoncés et acceptés : dossier supprimé, branche gardée par `branch -d` (fiche 329)', async () => {
    const { manager, git, commit, ready, repo } = app()
    const view = await manager.createInWorktree(manager.state().activeId)
    const id = view.summary.id
    await ready(id)
    await manager.prompt(id, 'Bonjour')
    commit(view.summary.workspace, 'travail.txt')
    expect(await manager.worktreeStatus(id)).toMatchObject({ ahead: 1 })
    const seen = (await manager.worktreeStatus(id))?.print
    await manager.delete(id, { removeWorktree: true, ...(seen ? { worktreeSeen: seen } : {}) })
    expect(existsSync(view.summary.workspace)).toBe(false)
    expect(git(repo, 'branch', '--list', 'bobine/*')).not.toBe('')
  })
})

describe('conversation en worktree jamais commencée (fiche 301)', () => {
  it('commits faits à la main puis fermeture de l’app : branche et dossier gardés', async () => {
    const { manager, git, commit, repo } = app()
    const unused = await manager.createInWorktree(manager.state().activeId)
    commit(unused.summary.workspace, 'fait-main.txt')
    const tip = git(unused.summary.workspace, 'rev-parse', 'HEAD')
    manager.stopAll()
    expect(git(repo, 'branch', '--contains', tip)).not.toBe('')
    expect(existsSync(join(unused.summary.workspace, 'fait-main.txt'))).toBe(true)
  })

  it('caractérisation : intacte, elle part avec l’app', async () => {
    const { manager, git, repo } = app()
    const unused = await manager.createInWorktree(manager.state().activeId)
    expect(existsSync(unused.summary.workspace)).toBe(true)
    manager.stopAll()
    expect(existsSync(unused.summary.workspace)).toBe(false)
    expect(git(repo, 'branch', '--list', 'bobine/*')).toBe('')
  })
})
