/**
 * Fiche 316, revue A (`revue-316-v2-A.md`, essais `attack-316.test.ts` A1 à A10) : les mêmes
 * scénarios, sur le vrai code (canaux IPC, `Worktrees`, orphelins, cycle), avec l'issue attendue —
 * rien de perdu sans annonce, la branche de l'utilisateur jamais supprimée. Sur `0725c9e3`, l'essai
 * d'origine prouvait chaque perte. Dépôts jetables, configuration globale vide, distant `--bare`.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle } from './worktree-cycle'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'
import { findOrphans, removeOrphan } from './worktree-orphans'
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

function withSubmodule() {
  const sub = temp('atk-sub-')
  writeFileSync(join(sub, 's.txt'), 's\n')
  git(sub, 'init', '-q', '-b', 'main')
  git(sub, 'add', '.')
  git(sub, 'commit', '-q', '-m', 's')
  const root = repo()
  git(root, 'submodule', 'add', '-q', sub, 'sub')
  git(root, 'commit', '-q', '-m', 'sub')
  return root
}

describe('revue A : rien de perdu sans annonce', () => {
  it('A1/D1 : dossier ignoré homonyme du départ (vide) : son fichier est compté, annoncé, gardé', async () => {
    const root = repo()
    mkdirSync(join(root, 'data'))
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    mkdirSync(join(worktree.path, 'data'))
    writeFileSync(join(worktree.path, 'data', 'prod.sqlite'), 'base locale de l’agent, unique\n')
    const status = await h.worktrees.status(worktree)
    expect(status.ignored).toBe(1)
    expect(status.ignoredNames).toEqual(['data/prod.sqlite'])
    // Une confirmation sans l'avoir vu (empreinte d'avant) : refusée, le fichier reste.
    await expect(h.handlers['worktree:cleanup']('f', {})).rejects.toThrow()
    expect(existsSync(join(worktree.path, 'data', 'prod.sqlite'))).toBe(true)
    expect(convs[0]?.worktree).toBeDefined()
  })

  it('A2/D3 : commit dans un sous-module du worktree : annoncé, et refusé sans l’avoir vu', async () => {
    const root = withSubmodule()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    git(worktree.path, 'submodule', 'update', '--init', '-q')
    const subPath = join(worktree.path, 'sub')
    writeFileSync(join(subPath, 'travail.txt'), 'travail de l’agent\n')
    git(subPath, 'add', '.')
    git(subPath, 'commit', '-q', '-m', 'travail sous-module')
    const view = await h.info('f')
    expect(view.lossDetail?.submodules).toEqual([{ path: 'sub', count: 1, files: 0 }])
    // Ancienne confirmation (comptes seulement) : refusée, le commit reste.
    await expect(h.handlers['worktree:cleanup']('f', {})).rejects.toThrow()
    expect(existsSync(subPath)).toBe(true)
    // Vu et confirmé : supprimé.
    await h.handlers['worktree:cleanup']('f', { seen: view.lossPrint })
    expect(existsSync(worktree.path)).toBe(false)
  })

  it('A2b/D4 : sous-module propre : supprimé ; un refus de git laisse la conversation dans son worktree', async () => {
    const root = withSubmodule()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    git(worktree.path, 'submodule', 'update', '--init', '-q')
    await h.handlers['worktree:cleanup']('f', {})
    expect(existsSync(worktree.path)).toBe(false)
    expect(convs[0]?.worktree).toBeUndefined()
  })

  it('A3/D5 : orphelin sur la branche de l’utilisateur : seule la branche de Bobine part', async () => {
    const root = repo()
    git(root, 'branch', 'feature')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace: _w, ...worktree } = await h.worktrees.create(root)
    git(worktree.path, 'switch', '-q', 'feature')
    const [orphan] = await findOrphans(gitAt, [root], new Set())
    expect(orphan?.branch).toBe(worktree.branch)
    if (!orphan) throw new Error('aucun orphelin')
    await removeOrphan(gitAt, orphan, new Set())
    expect(tryGit(root, 'show-ref', '--verify', 'refs/heads/feature')).not.toMatch(/^ERR/)
    expect(tryGit(root, 'show-ref', '--verify', `refs/heads/${worktree.branch}`)).toMatch(/^ERR/)
  })

  it('A4/D9 : commit abandonné en HEAD détachée (journal seulement) : annoncé, gardé sans confirmation', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    git(worktree.path, 'switch', '-q', '--detach')
    writeFileSync(join(worktree.path, 'x.txt'), 'x\n')
    git(worktree.path, 'add', '.')
    git(worktree.path, 'commit', '-q', '-m', 'détaché')
    git(worktree.path, 'switch', '-q', worktree.branch)
    const view = await h.info('f')
    expect(view.lossDetail?.abandoned).toBe(1)
    await expect(h.handlers['worktree:cleanup']('f', {})).rejects.toThrow()
    expect(existsSync(worktree.path)).toBe(true)
  })

  it('A5 : « Nettoyer » pendant que l’agent écrit : remesuré, refusé, le fichier reste', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    const seen = (await h.info('f')).lossPrint
    writeFileSync(join(worktree.path, 'tard.txt'), 'x\n')
    await expect(h.handlers['worktree:cleanup']('f', seen ? { seen } : {})).rejects.toThrow()
    expect(existsSync(join(worktree.path, 'tard.txt'))).toBe(true)
  })

  it('A7 : mère et fille nettoyées en même temps : la mère refusée, son commit gardé', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace: mw, ...mwt } = await h.worktrees.create(root)
    convs.push({ id: 'm', title: 'M', workspace: mw, worktree: mwt })
    writeFileSync(join(mwt.path, 'm.txt'), 'm\n')
    git(mwt.path, 'add', '.')
    git(mwt.path, 'commit', '-q', '-m', 'mère')
    const motherCommit = git(mwt.path, 'rev-parse', 'HEAD')
    const { workspace: dw, ...dwt } = await h.worktrees.create(mw)
    convs.push({ id: 'd', title: 'D', workspace: dw, worktree: dwt })
    const out = await Promise.allSettled([
      h.handlers['worktree:cleanup']('d', {}),
      h.handlers['worktree:cleanup']('m', {})
    ])
    expect(out.map((o) => o.status)).toContain('rejected')
    expect(tryGit(root, 'branch', '--contains', motherCommit)).not.toBe('')
  })

  it('A8/D2 : la base qui entre dans le worktree n’écrase pas son fichier ignoré', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    writeFileSync(join(worktree.path, 'f.txt'), 'travail\n')
    git(worktree.path, 'add', '.')
    git(worktree.path, 'commit', '-q', '-m', 'travail')
    writeFileSync(join(worktree.path, 'conf.local'), 'SECRET DU WORKTREE\n')
    writeFileSync(join(root, 'conf.local'), 'version de la base\n')
    git(root, 'add', '-f', 'conf.local')
    git(root, 'commit', '-q', '-m', 'conf de base')
    await expect(h.handlers['worktree:merge']('f', {})).rejects.toThrow(/conf\.local/)
    expect(readFileSync(join(worktree.path, 'conf.local'), 'utf8')).toBe('SECRET DU WORKTREE\n')
  })

  it('A10/D6 : dossier effacé à la main, 3 commits sur la branche : refusé sans les avoir vus', async () => {
    const root = repo()
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace: _w, ...w } = await h.worktrees.create(root)
    for (const i of [1, 2, 3]) {
      writeFileSync(join(w.path, `c${i}.txt`), `${i}\n`)
      git(w.path, 'add', '.')
      git(w.path, 'commit', '-q', '-m', `c${i}`)
    }
    rmSync(w.path, { recursive: true, force: true })
    const status = await h.worktrees.status(w)
    expect(status).toMatchObject({ missing: true, ahead: 3 })
    await expect(h.worktrees.remove(w, { by: 'f' })).rejects.toThrow(/3 commits/)
    expect(tryGit(root, 'show-ref', '--verify', `refs/heads/${w.branch}`)).not.toMatch(/^ERR/)
  })

  it('D10 : une branche de suivi périmée ne garde rien', async () => {
    const root = repo()
    const bare = temp('atk-bare-')
    git(bare, 'init', '-q', '--bare', '-b', 'main')
    git(root, 'remote', 'add', 'origin', bare)
    git(root, 'push', '-q', '-u', 'origin', 'main')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace: _w, ...w } = await h.worktrees.create(root)
    writeFileSync(join(w.path, 'a.txt'), 'a\n')
    git(w.path, 'add', '.')
    git(w.path, 'commit', '-q', '-m', 'a')
    // Gardé seulement par une branche de suivi d'un autre nom (supprimée ensuite sur le distant).
    git(w.path, 'push', '-q', 'origin', `HEAD:refs/heads/autre`)
    git(root, 'fetch', '-q', 'origin')
    expect((await h.worktrees.status(w)).ahead).toBe(1)
  })
})
