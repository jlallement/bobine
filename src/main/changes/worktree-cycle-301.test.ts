/**
 * Fiche 301 : état d'une fille, côté cycle (en avance, en retard, fusionnée, base introuvable), et
 * ses worktrees orphelins. Fiche 329 : Bobine ne fusionne plus ; une fusion faite à côté (par
 * l'agent, dans le dossier principal) est seulement lue.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'

/** Worktrees tenus, relus au moment de supprimer (fiche 316). */
const heldNow = (holding: ReadonlySet<string>) => () => ({ holding, starts: new Set<string>() })

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

function repo(files: Record<string, string | Buffer> = {}): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'cycle-301-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  for (const [file, content] of Object.entries(files)) writeFileSync(join(root, file), content)
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'user.name', 't')
  git(root, 'config', 'user.email', 't@example.invalid')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}

const run = queuedGit(gitCommand)

async function child(root: string, id = 'A'): Promise<CycleTarget> {
  const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
    root
  )
  return { id, title: id, workspace, worktree }
}

function commitIn(cwd: string, file: string, content: string | Buffer, message = file): void {
  writeFileSync(join(cwd, file), content)
  git(cwd, 'add', '--', file)
  git(cwd, 'commit', '-q', '-m', message)
}

describe('état d’une fille (fiche 301)', () => {
  it('base présente : état ordinaire (en avance, en retard, pas fusionnée), puis fusionnée à côté', async () => {
    const root = repo()
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    commitIn(root, 'b.txt', 'b\n')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.info(target)).toMatchObject({ ahead: 1, behind: 1, merged: false })
    // Fusionnée à côté (l'agent, dans le dossier principal) : seulement lue.
    git(root, 'merge', '-q', '--no-edit', target.worktree.branch)
    expect(await cycle.info(target)).toMatchObject({ ahead: 0, merged: true })
  })
})

describe('base introuvable (fiche 301)', () => {
  it('base renommée après le départ : pas « fusionnée » ; dit, rien touché', async () => {
    const root = repo()
    git(root, 'switch', '-q', '-c', 'feature-x')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    git(root, 'branch', '-m', 'feature-x', 'feature-y')
    const cycle = new WorktreeCycle(run)
    const info = await cycle.info(target)
    expect(info).toMatchObject({ merged: false, baseMissing: true, ahead: 1, behind: 0, lost: 1 })
    expect(info.commits).toEqual(['a.txt'])
    // Rien de recréé.
    expect(git(root, 'branch', '--list', 'feature-x')).toBe('')
  })

  it('base supprimée : même chose', async () => {
    const root = repo()
    git(root, 'switch', '-q', '-c', 'feature-x')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    git(root, 'switch', '-q', 'main')
    git(root, 'branch', '-D', 'feature-x')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.info(target)).toMatchObject({ merged: false, baseMissing: true })
  })

  it('départ en HEAD détachée dans un dépôt sur master (pas de main) : pas de base, dit', async () => {
    const root = repo()
    git(root, 'branch', '-m', 'main', 'master')
    git(root, 'switch', '-q', '--detach', 'HEAD')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    const cycle = new WorktreeCycle(run)
    // Fiche 316 : plus de `main` par défaut ; parti d'une HEAD détachée, c'est dit tel quel.
    expect(await cycle.info(target)).toMatchObject({
      merged: false,
      detachedStart: true,
      baseBranch: ''
    })
    expect(git(root, 'branch', '--list', 'main')).toBe('')
  })

  it('base présente, rien de commité : pas fusionnée, rien à perdre (lost : 0)', async () => {
    const root = repo()
    const target = await child(root)
    expect(await new WorktreeCycle(run).info(target)).toMatchObject({
      merged: false,
      lost: 0,
      ahead: 0
    })
  })
})

describe('worktrees orphelins (fiche 301)', () => {
  it('orphelin qui contient le worktree d’une fille encore tenue : refusé, rien de touché', async () => {
    const root = repo()
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    const { workspace: _m, ...mother } = await worktrees.create(root)
    // Rangé dans le worktree de sa mère, comme avant la fiche 316 (enregistrements déjà là).
    const grandchild = { path: join(mother.path, '.worktrees', 'avant-316') }
    git(mother.path, 'worktree', 'add', '-q', '-b', 'bobine/avant-316', grandchild.path, 'HEAD')
    writeFileSync(join(grandchild.path, 'precieux.txt'), 'x\n')
    const cycle = new WorktreeCycle(run)
    const orphan = { root, path: mother.path, branch: mother.branch }
    await expect(cycle.removeOrphan(orphan, heldNow(new Set([grandchild.path])))).rejects.toThrow(
      /travail lancé depuis ici/
    )
    expect(existsSync(join(grandchild.path, 'precieux.txt'))).toBe(true)
  })

  it('caractérisation : orphelin simple supprimé avec sa branche, liste relue', async () => {
    const root = repo()
    const target = await child(root)
    const cycle = new WorktreeCycle(run)
    const [found] = await cycle.orphans([root], new Set())
    expect(found).toMatchObject({
      path: target.worktree.path,
      branch: target.worktree.branch,
      dirty: 0,
      ahead: 0
    })
    if (!found) throw new Error('aucun orphelin')
    await cycle.removeOrphan(found, heldNow(new Set()))
    expect(existsSync(target.worktree.path)).toBe(false)
    expect(await cycle.orphans([root], new Set())).toEqual([])
  })
})
