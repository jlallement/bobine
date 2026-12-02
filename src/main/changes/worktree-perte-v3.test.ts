/**
 * Fiche 316, revue A v3 (`revue-316-v3-A.md`, essais `attaque-v3-perte.test.ts` P1 à P5) : les
 * mêmes scénarios, avec l'issue attendue — rien de perdu sans annonce. Sur `8e1c1e78`, l'essai
 * d'origine prouvait chaque perte. Dépôts jetables, configuration globale vide.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle } from './worktree-cycle'
import { measureLoss } from './worktree-loss'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'
import { Worktrees, type WorktreeInfo } from './worktrees'

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'atk-cfg-')))
  writeFileSync(
    join(home, 'gitconfig'),
    '[user]\n\tname = t\n\temail = t@example.invalid\n[protocol "file"]\n\tallow = always\n'
  )
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const temp = (p: string) => realpathSync(mkdtempSync(join(tmpdir(), p)))
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tryGit = (cwd: string, ...args: string[]) => {
  try {
    return git(cwd, ...args)
  } catch (e) {
    return `ERR ${(e as Error).message.split('\n')[0]}`
  }
}

function repo(ignore = '*.local\ndata/\n') {
  const root = temp('atk-repo-')
  writeFileSync(join(root, 'README.md'), 'un\n')
  writeFileSync(join(root, '.gitignore'), ignore)
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}

type Conv = { id: string; title: string; workspace: string; worktree?: WorktreeInfo }
function host(convs: Conv[]) {
  const run = queuedGit(gitCommand)
  const worktrees = new Worktrees(run, 'git', {
    held: () => convs.flatMap((c) => (c.worktree ? [{ id: c.id, worktree: c.worktree }] : []))
  })
  const cycle = new WorktreeCycle(run)
  const byId = (id: string) => convs.find((c) => c.id === id)
  const conversations = {
    worktreeOf: (id: string) => {
      const c = byId(id)
      return c?.worktree
        ? { id: c.id, title: c.title, workspace: c.workspace, worktree: c.worktree }
        : null
    },
    worktreePaths: () => convs.flatMap((c) => c.worktree ?? []),
    canLeaveWorktree: () => {},
    leaveWorktree: (id: string) => {
      const c = byId(id)
      const w = c?.worktree
      if (!c || !w) throw new Error('pas de worktree')
      delete c.worktree
      return w
    },
    prompt: async () => {},
    state: () => ({
      activeId: 'x',
      conversations: convs.map((c) => ({
        id: c.id,
        title: c.title,
        workspace: c.workspace,
        status: 'ready'
      }))
    }),
    workspaceOf: (id: string) => byId(id)?.workspace ?? '',
    view: () => ({ transcript: { items: [], nextId: 0 } }),
    post: () => false
  }
  const deps = {
    cycle,
    prs: { mergedHead: () => undefined, forget: () => {} },
    conversations,
    worktrees,
    recentWorkspaces: () => []
  } as unknown as WorktreeCycleDeps
  const info = async (id: string) =>
    (await worktreeHandlers(deps)['worktree:info'](id, {})) as WorktreeCycleView
  return { worktrees, handlers: worktreeHandlers(deps), run, info }
}
const gitAt = (cwd: string, args: string[]) =>
  queuedGit(gitCommand)('git', args, { cwd, timeoutMs: 30_000 })

const read = (path: string) => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return '(disparu)'
  }
}

describe('revue A v3 : rien de perdu sans annonce', () => {
  it('P1 : un fichier ignoré du dossier principal, homonyme d’un dossier que la fusion crée, n’est jamais écrasé', async () => {
    const root = repo('data\n*.local\n')
    writeFileSync(join(root, 'data'), 'SECRET DE L’UTILISATEUR\n')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    mkdirSync(join(worktree.path, 'data'))
    writeFileSync(join(worktree.path, 'data', 'x.txt'), 'commité de force\n')
    git(worktree.path, 'add', '-f', 'data/x.txt')
    git(worktree.path, 'commit', '-q', '-m', 'data/x.txt')
    const out = await Promise.resolve(h.handlers['worktree:merge']('f', {})).catch(
      (e: Error) => e.message
    )
    expect(JSON.stringify(out)).toMatch(/data/)
    expect(read(join(root, 'data'))).toBe('SECRET DE L’UTILISATEUR\n')
  })

  it('P1 inverse : un dossier ignoré remplacé par un fichier de la fusion : refusé, rien d’écrasé', async () => {
    const root = repo('cache\n*.local\n')
    mkdirSync(join(root, 'cache'))
    writeFileSync(join(root, 'cache', 'base.db'), 'DONNÉES\n')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    writeFileSync(join(worktree.path, 'cache'), 'un fichier\n')
    git(worktree.path, 'add', '-f', 'cache')
    git(worktree.path, 'commit', '-q', '-m', 'cache')
    const out = await Promise.resolve(h.handlers['worktree:merge']('f', {})).catch(
      (e: Error) => e.message
    )
    expect(JSON.stringify(out)).toMatch(/cache/)
    expect(read(join(root, 'cache', 'base.db'))).toBe('DONNÉES\n')
  })

  it('P1b : même cas dans le worktree (la base entre) : refusé, le fichier ignoré du worktree reste', async () => {
    const root = repo('data\n*.local\n')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    writeFileSync(join(worktree.path, 'f.txt'), 'travail\n')
    git(worktree.path, 'add', '.')
    git(worktree.path, 'commit', '-q', '-m', 'travail')
    writeFileSync(join(worktree.path, 'data'), 'SECRET DU WORKTREE\n')
    mkdirSync(join(root, 'data'))
    writeFileSync(join(root, 'data', 'x.txt'), 'base\n')
    git(root, 'add', '-f', 'data/x.txt')
    git(root, 'commit', '-q', '-m', 'base data/x.txt')
    const out = await Promise.resolve(h.handlers['worktree:merge']('f', {})).catch(
      (e: Error) => e.message
    )
    expect(JSON.stringify(out)).toMatch(/data/)
    expect(read(join(worktree.path, 'data'))).toBe('SECRET DU WORKTREE\n')
  })

  it('P2 : fichier ignoré dans un sous-module du worktree : compté, annoncé, gardé sans confirmation', async () => {
    const sub = temp('atk-sub-')
    writeFileSync(join(sub, 's.txt'), 's\n')
    writeFileSync(join(sub, '.gitignore'), '*.local\n')
    git(sub, 'init', '-q', '-b', 'main')
    git(sub, 'add', '.')
    git(sub, 'commit', '-q', '-m', 's')
    const root = repo()
    git(root, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', sub, 'sub')
    git(root, 'commit', '-q', '-m', 'sub')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    git(worktree.path, '-c', 'protocol.file.allow=always', 'submodule', 'update', '--init', '-q')
    const secret = join(worktree.path, 'sub', 'cle.local')
    writeFileSync(secret, 'CLÉ DE L’AGENT, UNIQUE\n')
    writeFileSync(join(worktree.path, 'sub', 'brouillon.txt'), 'non commité dans le sous-module\n')
    const loss = await measureLoss(gitAt, worktree)
    const [inSub] = loss.submodules
    expect(inSub).toMatchObject({ path: 'sub' })
    expect(inSub?.ignored).toContain('cle.local')
    expect(inSub?.changes.length).toBe(1)
    await expect(h.handlers['worktree:cleanup']('f', {})).rejects.toThrow(
      /cle\.local|sous-module|sub/
    )
    expect(read(secret)).toBe('CLÉ DE L’AGENT, UNIQUE\n')
  })

  it('P3 : dépôt imbriqué (non déclaré) : ses commits sont annoncés', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    const inner = join(worktree.path, 'outil')
    mkdirSync(inner)
    git(inner, 'init', '-q', '-b', 'main')
    for (const i of [1, 2, 3]) {
      writeFileSync(join(inner, `${i}.txt`), `${i}\n`)
      git(inner, 'add', '.')
      git(inner, 'commit', '-q', '-m', `c${i}`)
    }
    const loss = await measureLoss(gitAt, worktree)
    expect(loss.repos).toEqual([{ path: 'outil', commits: 3 }])
  })

  it('P4 : commit abandonné à l’arbre identique à une tête de branche : annoncé (son identité compte)', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    writeFileSync(join(worktree.path, 'x.txt'), 'x\n')
    git(worktree.path, 'add', '.')
    git(worktree.path, 'commit', '-q', '-m', 'L sur la branche')
    git(worktree.path, 'switch', '-q', '--detach', 'HEAD~1')
    git(worktree.path, 'checkout', worktree.branch, '--', '.')
    git(
      worktree.path,
      'commit',
      '-q',
      '-m',
      'A : autre message, autre auteur, même contenu',
      '--author',
      'Autre <a@b>'
    )
    const a = git(worktree.path, 'rev-parse', 'HEAD')
    git(worktree.path, 'switch', '-q', worktree.branch)
    const loss = await measureLoss(gitAt, worktree)
    expect(loss.commits.length).toBe(1)
    expect(loss.abandoned).toContain(a)
  })

  it('P5 : squash puis reset --hard : les commits du seul journal, ancêtres de la PR, sont annoncés', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    for (const i of [1, 2]) {
      writeFileSync(join(worktree.path, `p${i}.txt`), `${i}\n`)
      git(worktree.path, 'add', '.')
      git(worktree.path, 'commit', '-q', '-m', `p${i}`)
    }
    const prHead = git(worktree.path, 'rev-parse', 'HEAD')
    git(root, 'merge', '-q', '--squash', worktree.branch)
    git(root, 'commit', '-q', '-m', 'squash')
    git(worktree.path, 'reset', '-q', '--hard', 'main')
    const loss = await measureLoss(gitAt, worktree, [prHead])
    expect([...loss.prOnly, ...loss.abandoned].length).toBe(2)
    expect(tryGit(root, 'branch', '-a', '--contains', prHead)).toBe('')
  })
})
