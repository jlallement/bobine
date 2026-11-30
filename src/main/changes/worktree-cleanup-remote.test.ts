/**
 * « Nettoyer » après une PR fusionnée (fiche 301, revue d'intégration A2), contre un vrai git : dépôt
 * jetable et dépôt distant nu. Même ordre que `worktree:cleanup` : garde-fou, suppression locale,
 * puis branche distante. Avant : la branche distante partait d'abord, et la suppression locale
 * refusait ensuite (tête de la PR inconnue ici : son commit n'était plus gardé par rien).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { gitCommand } from '../git/git-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const temp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}
const identity = (cwd: string, name: string) => {
  git(cwd, 'config', 'user.name', name)
  git(cwd, 'config', 'user.email', `${name}@example.invalid`)
}

/** Dépôt avec un distant nu, et un worktree de conversation dont la branche est poussée. */
async function pushedWorktree() {
  const root = temp('a2-')
  const bare = temp('a2-remote-')
  writeFileSync(join(root, 'README.md'), '# Démo\n')
  git(root, 'init', '-q', '-b', 'main')
  identity(root, 't')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  git(root, 'remote', 'add', 'origin', bare)
  git(root, 'push', '-q', 'origin', 'main')
  const worktrees = new Worktrees(gitCommand)
  const { workspace, ...worktree } = await worktrees.create(root)
  const target: CycleTarget = { id: 'c1', title: 'Essai', workspace, worktree }
  writeFileSync(join(worktree.path, 'a.txt'), 'a\n')
  git(worktree.path, 'add', 'a.txt')
  git(worktree.path, 'commit', '-q', '-m', 'feat: a')
  git(worktree.path, 'push', '-q', '-u', 'origin', worktree.branch)
  return { root, bare, worktrees, worktree, target }
}

/** « Update branch » de GitHub : un commit de plus sur la branche distante, jamais récupéré ici. */
function remoteCommit(bare: string, branch: string): string {
  const other = temp('a2-gh-')
  git(other, 'clone', '-q', bare, '.')
  identity(other, 'gh')
  git(other, 'switch', '-q', branch)
  writeFileSync(join(other, 'gh.txt'), 'gh\n')
  git(other, 'add', 'gh.txt')
  git(other, 'commit', '-q', '-m', 'Merge main into branch (GitHub)')
  git(other, 'push', '-q', 'origin', branch)
  return git(other, 'rev-parse', 'HEAD')
}

/** L'ordre de `worktree:cleanup` (sans la conversation) : garde-fou, local, puis distant. */
async function cleanup(env: Awaited<ReturnType<typeof pushedWorktree>>, head: string) {
  const guard = { kept: [head] }
  await env.worktrees.assertRemovable(env.worktree, guard)
  await env.worktrees.remove(env.worktree, { force: true, ...guard })
  return new WorktreeCycle(gitCommand, {}).deleteRemoteBranch(env.target, head)
}

describe('nettoyage après une PR fusionnée, vrai git (revue d’intégration A2)', () => {
  it('bug : tête de la PR inconnue ici (« Update branch ») : tout est nettoyé, rien ne reste à moitié', async () => {
    const env = await pushedWorktree()
    const head = remoteCommit(env.bare, env.worktree.branch)
    expect(await cleanup(env, head)).toBe('deleted')
    expect(existsSync(env.worktree.path)).toBe(false)
    expect(git(env.root, 'branch', '--list', env.worktree.branch)).toBe('')
    expect(git(env.bare, 'branch', '--list', env.worktree.branch)).toBe('')
  }, 30_000)

  it('tête connue ici (cas courant) : nettoyé, branche distante supprimée', async () => {
    const env = await pushedWorktree()
    const head = git(env.worktree.path, 'rev-parse', 'HEAD')
    expect(await cleanup(env, head)).toBe('deleted')
    expect(existsSync(env.worktree.path)).toBe(false)
    expect(git(env.bare, 'branch', '--list', env.worktree.branch)).toBe('')
  }, 30_000)

  it('branche distante déjà supprimée par GitHub : nettoyé, « gone »', async () => {
    const env = await pushedWorktree()
    const head = git(env.worktree.path, 'rev-parse', 'HEAD')
    git(env.bare, 'branch', '-D', env.worktree.branch)
    expect(await cleanup(env, head)).toBe('gone')
    expect(existsSync(env.worktree.path)).toBe(false)
  }, 30_000)

  it('branche distante qui a bougé depuis la fusion : gardée (« moved »), le local est nettoyé', async () => {
    const env = await pushedWorktree()
    const head = git(env.worktree.path, 'rev-parse', 'HEAD')
    remoteCommit(env.bare, env.worktree.branch)
    expect(await cleanup(env, head)).toBe('moved')
    expect(git(env.bare, 'branch', '--list', env.worktree.branch)).not.toBe('')
  }, 30_000)

  it('commit local jamais poussé : refusé avant tout, rien n’a bougé (ni local, ni distant)', async () => {
    const env = await pushedWorktree()
    const head = git(env.worktree.path, 'rev-parse', 'HEAD')
    writeFileSync(join(env.worktree.path, 'b.txt'), 'b\n')
    git(env.worktree.path, 'add', 'b.txt')
    git(env.worktree.path, 'commit', '-q', '-m', 'feat: b (pas poussé)')
    await expect(cleanup(env, head)).rejects.toThrow()
    expect(existsSync(env.worktree.path)).toBe(true)
    expect(git(env.bare, 'branch', '--list', env.worktree.branch)).not.toBe('')
  }, 30_000)
})
