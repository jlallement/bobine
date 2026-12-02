/**
 * Recette 1.4 de la 316 (j3-reessayer, j3-nettoyer-2) : la fusion d'un worktree dans sa base ne
 * fabrique plus de commit jetable. Avant, Bobine committait « Merge branch 'main' into bobine/… »
 * dans le worktree, puis le récrivait base d'abord : le premier ne restait qu'au journal du
 * worktree, et « Nettoyer » le rendait inatteignable sans le dire. Maintenant, un seul commit de
 * fusion, base en premier parent, et le journal du worktree n'en garde aucun autre. Vrai git.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'basefirst-316-cfg-')))
  writeFileSync(
    join(home, 'gitconfig'),
    '[user]\n\tname = t\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n'
  )
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const run = queuedGit(gitCommand)

async function world() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'basefirst-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  writeFileSync(join(root, 'CONTRIBUTING.md'), 'contribuer\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
    root
  )
  const target: CycleTarget = { id: 'f', title: 'F', workspace, worktree }
  return { root, target, cycle: new WorktreeCycle(run) }
}

/** Commits du journal du worktree qui ne sont plus atteignables par aucune référence. */
function orphanedInWorktreeLog(path: string): string[] {
  const logged = git(path, 'reflog', 'show', '--format=%H', 'HEAD').split('\n').filter(Boolean)
  const reachable = new Set(git(path, 'rev-list', '--all').split('\n'))
  return [...new Set(logged)].filter((c) => !reachable.has(c))
}

describe('fusion base d’abord, sans commit jetable (recette 1.4, j3)', () => {
  it('conflit résolu (côté de main gardé, fichier résolu à la main) puis « Réessayer »', async () => {
    const { root, target, cycle } = await world()
    const wt = target.worktree.path
    git(wt, 'rm', '-q', 'CONTRIBUTING.md')
    writeFileSync(join(wt, 'README.md'), 'fille\n')
    git(wt, 'commit', '-qam', 'fille')
    writeFileSync(join(root, 'CONTRIBUTING.md'), 'contribuer, revu\n')
    writeFileSync(join(root, 'README.md'), 'main\n')
    git(root, 'commit', '-qam', 'main')
    const baseTip = git(root, 'rev-parse', 'main')
    const branchTip = git(wt, 'rev-parse', 'HEAD')
    expect(await cycle.merge(target)).toMatchObject({ status: 'conflicts' })
    await cycle.pickSide(target, 'CONTRIBUTING.md', 'base')
    writeFileSync(join(wt, 'README.md'), 'main et fille\n')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged', kind: 'merge' })
    const head = git(root, 'rev-parse', 'main')
    expect(git(wt, 'rev-parse', 'HEAD')).toBe(head)
    expect(git(root, 'rev-parse', `${head}^1`, `${head}^2`)).toBe(`${baseTip}\n${branchTip}`)
    expect(git(root, 'log', '-1', '--format=%s', head)).toBe(
      `Merge branch '${target.worktree.branch}' into main`
    )
    expect(git(root, 'show', `${head}:README.md`)).toBe('main et fille')
    expect(git(wt, 'status', '--porcelain')).toBe('')
    expect(orphanedInWorktreeLog(wt)).toEqual([])
  })

  it('fusion sans conflit : un seul commit, base d’abord, rien d’orphelin au journal', async () => {
    const { root, target, cycle } = await world()
    const wt = target.worktree.path
    writeFileSync(join(wt, 'a.txt'), 'a\n')
    git(wt, 'add', '.')
    git(wt, 'commit', '-qm', 'a')
    writeFileSync(join(root, 'b.txt'), 'b\n')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'b')
    const baseTip = git(root, 'rev-parse', 'main')
    expect(await cycle.merge(target)).toMatchObject({ status: 'merged', kind: 'merge' })
    const head = git(root, 'rev-parse', 'main')
    expect(git(root, 'rev-parse', `${head}^1`)).toBe(baseTip)
    expect(git(wt, 'status', '--porcelain')).toBe('')
    expect(orphanedInWorktreeLog(wt)).toEqual([])
  })
})
