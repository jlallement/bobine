/**
 * Revue finale A 2 de la 316 (G1, bloquant) : « Nettoyer » un worktree propre lançait
 * `git worktree prune`, qui oubliait aussi un **autre** worktree absent à ce moment (rangé ailleurs,
 * disque débranché) : son index et sa tête détachée étaient perdus. Seul l'enregistrement du
 * worktree nettoyé part désormais. Vrai git, dépôts jetables ; rouge sur `577fe7d4`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { nativeGitPath, samePath } from '../git/git-platform'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { assertAllowed, CommandRefused } from '../git/command-guard'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle } from './worktree-cycle'
import { removeOrphan } from './worktree-orphans'
import { Worktrees } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'absent-316-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const temp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}
const run = queuedGit(gitCommand)

/** Un dépôt, et le worktree de l'utilisateur en tête détachée (un commit, un fichier indexé), rangé ailleurs. */
function world() {
  const root = temp('absent-316-')
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  const hotfix = join(temp('absent-316-user-'), 'hotfix')
  git(root, 'worktree', 'add', '-q', '--detach', hotfix)
  writeFileSync(join(hotfix, 'correctif.txt'), 'correctif\n')
  git(hotfix, 'add', '.')
  git(hotfix, 'commit', '-qm', 'correctif en tête détachée')
  const commit = git(hotfix, 'rev-parse', 'HEAD')
  writeFileSync(join(hotfix, 'indexe.txt'), 'travail indexé\n')
  git(hotfix, 'add', 'indexe.txt')
  const moved = `${hotfix}-range`
  renameSync(hotfix, moved)
  /** L'utilisateur remet son dossier : git le connaît encore, avec son index et sa tête. */
  const back = () => {
    renameSync(moved, hotfix)
    return {
      status: git(hotfix, 'status', '--porcelain'),
      head: git(hotfix, 'rev-parse', 'HEAD')
    }
  }
  return { root, commit, back }
}

describe('un autre worktree absent survit (revue finale A 2, G1)', () => {
  it('« Nettoyer » un worktree propre : le worktree rangé ailleurs garde index et tête', async () => {
    const { root, commit, back } = world()
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    const { workspace: _w, ...info } = await worktrees.create(root)
    await worktrees.remove(info, { by: 'c1' })
    expect(back()).toEqual({ status: 'A  indexe.txt', head: commit })
  })

  it('le dossier du worktree nettoyé déjà disparu : seul son enregistrement part', async () => {
    const { root, commit, back } = world()
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    const { workspace: _w, ...info } = await worktrees.create(root)
    rmSync(info.path, { recursive: true, force: true })
    await worktrees.remove(info, { by: 'c1' })
    // CI Windows : git écrit `C:/…` ; comparé sans casse ni séparateur, jamais en texte brut.
    expect(
      git(root, 'worktree', 'list', '--porcelain')
        .split('\n')
        .filter((line) => line.startsWith('worktree '))
        .some((line) => samePath(nativeGitPath(line.slice('worktree '.length)), info.path))
    ).toBe(false)
    expect(back()).toEqual({ status: 'A  indexe.txt', head: commit })
  })

  it('orphelin nettoyé depuis les Réglages : l’autre worktree absent reste', async () => {
    const { root, commit, back } = world()
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    const { workspace: _w, ...info } = await worktrees.create(root)
    const cycle = new WorktreeCycle(run)
    const [orphan] = await cycle.orphans([root], new Set())
    expect(orphan?.path).toBe(info.path)
    await removeOrphan((cwd, args) => run('git', args, { cwd }), orphan ?? info, new Set())
    expect(back()).toEqual({ status: 'A  indexe.txt', head: commit })
  })

  it('la barrière refuse `git worktree prune`', () => {
    expect(() => assertAllowed('git', ['worktree', 'prune'])).toThrow(CommandRefused)
    expect(() => assertAllowed('git', ['worktree', 'prune', '--expire', 'now'])).toThrow(
      CommandRefused
    )
    expect(() => assertAllowed('git', ['worktree', 'remove', '--force', '/x'])).not.toThrow()
  })
})
