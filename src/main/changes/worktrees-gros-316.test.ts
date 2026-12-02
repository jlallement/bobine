/**
 * Revue finale C de la 316 (F1) : « Nettoyer » un worktree avec un gros `node_modules`. Avant, le
 * délai de `git worktree remove` (30 s) l'arrêtait en route : worktree à moitié effacé, message
 * brut. Maintenant le dossier vérifié est mis de côté d'un coup et effacé ensuite ; si git le garde
 * (worktree verrouillé) et que `worktree remove` dépasse son délai, le dossier n'a pas bougé et
 * c'est dit en clair. Délai court simulé ; dépôts jetables.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { nativeGitPath, samePath } from '../git/git-platform'
import type { Run } from '../simulator/run'
import { Worktrees } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'gros-316-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
/**
 * `path` est-il un worktree enregistré ? CI Windows : git écrit `C:/…`, comparé sans casse ni
 * séparateur (`samePath`), jamais en texte brut (un `not.toContain` y passait toujours).
 */
const registered = (root: string, path: string) =>
  git(root, 'worktree', 'list', '--porcelain')
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .some((line) => samePath(nativeGitPath(line.slice('worktree '.length)), path))

/**
 * `git worktree remove` « trop long » sur un dossier encore plein : arrêté par son délai, sans rien
 * effacer (simulé). Sur un dossier déjà parti, il est instantané (ce seul enregistrement oublié).
 */
const slowRemove: Run = (file, args, options) =>
  args.includes('worktree') && args.includes('remove') && existsSync(args.at(-1) ?? '')
    ? Promise.resolve({ code: 1, stdout: Buffer.alloc(0), stderr: '', timedOut: true as const })
    : gitCommand(file, args, options)

async function bigWorktree(files: number) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'gros-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  writeFileSync(join(root, '.gitignore'), 'node_modules/\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  const worktrees = new Worktrees(queuedGit(slowRemove), 'git', { held: () => [] })
  const { workspace: _w, ...info } = await worktrees.create(root)
  for (let d = 0; d < files / 100; d++) {
    const dir = join(info.path, 'node_modules', `p${d}`)
    mkdirSync(dir, { recursive: true })
    for (let f = 0; f < 100; f++) writeFileSync(join(dir, `${f}.js`), 'x\n')
  }
  const print = (await worktrees.status(info)).print
  return { root, worktrees, info, print }
}

describe('« Nettoyer » un gros worktree (revue finale C, F1)', () => {
  it('mis de côté d’un coup, oublié de git, effacé ensuite ; la branche part, rien d’autre', async () => {
    const { root, worktrees, info, print } = await bigWorktree(20_000)
    await worktrees.remove(info, { ...(print ? { seen: print } : {}), by: 'c1' })
    expect(existsSync(info.path)).toBe(false)
    expect(registered(root, info.path)).toBe(false)
    expect(git(root, 'branch', '--list', info.branch)).toBe('')
    await vi.waitFor(
      () =>
        expect(
          readdirSync(join(root, '.worktrees')).filter((n) => n.startsWith('.bobine'))
        ).toEqual([]),
      { timeout: 60_000 }
    )
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('un\n')
  }, 120_000)

  it('verrouillé : refusé d’avance (recette 1.4 finale, w1) ; rien n’a bougé, et c’est dit en clair', async () => {
    const { root, worktrees, info, print } = await bigWorktree(1_000)
    git(root, 'worktree', 'lock', info.path)
    const before = readdirSync(join(info.path, 'node_modules')).length
    await expect(
      worktrees.remove(info, { ...(print ? { seen: print } : {}), by: 'c1' })
    ).rejects.toThrow(/Worktree verrouillé/)
    expect(readdirSync(join(info.path, 'node_modules')).length).toBe(before)
    expect(registered(root, info.path)).toBe(true)
    expect(git(root, 'branch', '--list', info.branch)).not.toBe('')
  }, 120_000)
})
