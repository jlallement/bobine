/**
 * Recette 1.4 de la 316 : la fusion n'est plus refusée pour des fichiers non suivis du dossier
 * principal qu'elle ne touche pas (`carnet.json`, `docs/brouillon.md`) ; elle l'est toujours pour un
 * fichier non suivi qu'elle écrirait (lui, ou un dossier du même nom). Vrai git, dépôts jetables.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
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
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'untracked-316-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const run = queuedGit(gitCommand)

async function world() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'untracked-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
    root
  )
  writeFileSync(join(worktree.path, 'app.js'), 'app\n')
  mkdirSync(join(worktree.path, 'src'))
  writeFileSync(join(worktree.path, 'src', 'a.js'), 'a\n')
  git(worktree.path, 'add', '.')
  git(worktree.path, 'commit', '-qm', 'travail')
  const target: CycleTarget = { id: 'f', title: 'F', workspace, worktree }
  return { root, target, cycle: new WorktreeCycle(run) }
}

describe('fichiers non suivis du dossier principal (recette 1.4)', () => {
  it('hors du chemin de la fusion : elle part, et ils restent tels quels', async () => {
    const { root, target, cycle } = await world()
    writeFileSync(join(root, 'carnet.json'), '{"à": "garder"}\n')
    mkdirSync(join(root, 'docs'))
    writeFileSync(join(root, 'docs', 'brouillon.md'), 'brouillon\n')
    expect(await cycle.mainDirty(target)).toBeUndefined()
    expect(await cycle.merge(target)).toMatchObject({ status: 'merged' })
    expect(readFileSync(join(root, 'carnet.json'), 'utf8')).toBe('{"à": "garder"}\n')
    expect(readFileSync(join(root, 'docs', 'brouillon.md'), 'utf8')).toBe('brouillon\n')
    expect(readFileSync(join(root, 'app.js'), 'utf8')).toBe('app\n')
  })

  it('sur le chemin (même fichier, ou un fichier là où la fusion crée un dossier) : refusée', async () => {
    const { root, target, cycle } = await world()
    writeFileSync(join(root, 'app.js'), 'à moi\n')
    writeFileSync(join(root, 'src'), 'un fichier, pas un dossier\n')
    writeFileSync(join(root, 'carnet.json'), '{}\n')
    // Refusée : tous les fichiers non suivis sont listés (« Committer d'abord » peut les prendre).
    const dirty = await cycle.mainDirty(target)
    expect(dirty?.files.map((f) => f.path).sort()).toEqual(['app.js', 'carnet.json', 'src'])
    expect(await cycle.merge(target)).toMatchObject({ status: 'main-dirty' })
    expect(readFileSync(join(root, 'app.js'), 'utf8')).toBe('à moi\n')
  })
})
