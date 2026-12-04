/**
 * Fiche 316, revue finale A du 316 intégré (F1 à F3), sur le vrai code (canaux IPC, cycle) : la
 * revue prouvait chaque perte (`attaque-finale.test.ts`, verte sur `5904e633`) ; ici, l'issue
 * attendue. « Abandonner » une fusion ne perd jamais un fichier indexé hors de la fusion, quelle que
 * soit sa date ; « Garder un côté » n'écrase pas un fichier refait sur le disque depuis l'affichage.
 * Dépôts jetables, configuration globale isolée.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle } from './worktree-cycle'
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
    leaveWorktree: (id: string) => {
      const c = byId(id)
      const w = c?.worktree
      if (!c || !w) throw new Error('pas de worktree')
      delete c.worktree
      return w
    },
    canLeaveWorktree: () => {},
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
/** Un worktree en conflit sur `f.txt` (le worktree et la base l'ont changé). */
async function conflict(ignore = '*.local\n') {
  const root = repo(ignore)
  writeFileSync(join(root, 'f.txt'), 'départ\n')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'f')
  const convs: Conv[] = []
  const h = host(convs)
  const { workspace, ...worktree } = await h.worktrees.create(root)
  convs.push({ id: 'f', title: 'F', workspace, worktree })
  return { root, h, worktree }
}
async function stop(c: Awaited<ReturnType<typeof conflict>>) {
  const { root, h, worktree } = c
  writeFileSync(join(worktree.path, 'f.txt'), 'branche\n')
  git(worktree.path, 'commit', '-q', '-am', 'branche')
  writeFileSync(join(root, 'f.txt'), 'base\n')
  git(root, 'commit', '-q', '-am', 'base')
  const out = await h.handlers['worktree:merge']('f', {})
  expect(out).toMatchObject({ status: 'conflicts' })
}

describe('revue finale A : « Abandonner » une fusion', () => {
  it('F1 : un fichier ignoré ancien que l’agent a indexé (`add -f`) reste sur le disque', async () => {
    const c = await conflict()
    const secret = join(c.worktree.path, 'cle.local')
    writeFileSync(secret, 'CLÉ, UNIQUE\n')
    execFileSync('touch', ['-t', '202001010000', secret])
    await stop(c)
    git(c.worktree.path, 'add', '-f', 'cle.local')
    await c.h.handlers['worktree:mergeAbort']('f', {})
    expect(readFileSync(secret, 'utf8')).toBe('CLÉ, UNIQUE\n')
    // La fusion est bien abandonnée (sans confirmation : rien de la résolution n'était commencé).
    expect(git(c.worktree.path, 'status', '--porcelain')).toBe('')
  })

  it('F2 : un fichier neuf indexé pendant le conflit reste sur le disque, même confirmé', async () => {
    const c = await conflict()
    await stop(c)
    const neuf = join(c.worktree.path, 'travail.txt')
    writeFileSync(neuf, 'travail écrit pendant le conflit\n')
    git(c.worktree.path, 'add', 'travail.txt')
    await c.h.handlers['worktree:mergeAbort']('f', { confirmed: true })
    expect(readFileSync(neuf, 'utf8')).toBe('travail écrit pendant le conflit\n')
  })

  it('F2b : le même fichier neuf non indexé survit aussi (témoin)', async () => {
    const c = await conflict()
    await stop(c)
    const neuf = join(c.worktree.path, 'travail.txt')
    writeFileSync(neuf, 'travail\n')
    await c.h.handlers['worktree:mergeAbort']('f', { confirmed: true })
    expect(existsSync(neuf)).toBe(true)
  })
})

describe('revue finale A : « Garder un côté »', () => {
  async function binaryConflict() {
    const root = repo()
    writeFileSync(join(root, 'img.bin'), Buffer.from([0, 1, 2]))
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'bin')
    const convs: Conv[] = []
    const h = host(convs)
    const { workspace, ...worktree } = await h.worktrees.create(root)
    convs.push({ id: 'f', title: 'F', workspace, worktree })
    writeFileSync(join(worktree.path, 'img.bin'), Buffer.from([0, 9, 9]))
    git(worktree.path, 'commit', '-q', '-am', 'branche')
    writeFileSync(join(root, 'img.bin'), Buffer.from([0, 7, 7]))
    git(root, 'commit', '-q', '-am', 'base')
    const out = await h.handlers['worktree:merge']('f', {})
    expect(out).toMatchObject({ status: 'conflicts' })
    return { h, worktree }
  }

  it('F3 : refait à la main après l’affichage, rien n’est écrasé et c’est dit', async () => {
    const { h, worktree } = await binaryConflict()
    writeFileSync(join(worktree.path, 'img.bin'), Buffer.from([0, 5, 5, 5]))
    await expect(h.handlers['worktree:pickSide']('f', 'img.bin', 'base')).rejects.toThrow(
      /a changé sur le disque/
    )
    expect([...readFileSync(join(worktree.path, 'img.bin'))]).toEqual([0, 5, 5, 5])
  })

  it('F3 : le disque vaut encore un des côtés : le côté choisi est gardé (témoin)', async () => {
    const { h, worktree } = await binaryConflict()
    await h.handlers['worktree:pickSide']('f', 'img.bin', 'base')
    expect([...readFileSync(join(worktree.path, 'img.bin'))]).toEqual([0, 7, 7])
  })
})
