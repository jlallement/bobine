/**
 * Fiche 316 : fiabilité de git pour les filles et les worktrees, côté git (dépôts jetables). Les
 * worktrees toujours rangés sous le dépôt principal (F1), une branche qui bouge sous un worktree
 * (F2 : HEAD détachée au départ ou dans le worktree, branche changée ou renommée par l'agent),
 * « Défaire » d'un commit déjà poussé, worktree lancé d'un sous-dossier pas encore commité.
 * Chaque cas : jamais de travail perdu, et ce qui se passe est dit.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees, WORKTREES_DIR } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

// Jamais la configuration git de l'utilisateur : une configuration globale vide, ni système.
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'git-316-config-')))
  writeFileSync(join(home, 'gitconfig'), '')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

function repo(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'git-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'user.name', 't')
  git(root, 'config', 'user.email', 't@example.invalid')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}

const run = queuedGit(gitCommand)

async function child(from: string, id = 'A'): Promise<CycleTarget> {
  const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
    from
  )
  return { id, title: id, workspace, worktree }
}

function commitIn(cwd: string, file: string, message = file): void {
  writeFileSync(join(cwd, file), `${file}\n`)
  git(cwd, 'add', '--', file)
  git(cwd, 'commit', '-q', '-m', message)
}

const filesOf = (root: string, ref: string) => git(root, 'ls-tree', '--name-only', ref).split('\n')

describe('F1 — worktrees toujours rangés sous le dépôt principal', () => {
  it('le worktree d’une petite-fille va sous le dépôt principal, pas dans celui de sa mère', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    const grandchild = await child(mother.workspace, 'G')
    expect(grandchild.worktree.path.startsWith(join(root, WORKTREES_DIR))).toBe(true)
    expect(grandchild.worktree.path.startsWith(join(mother.worktree.path, WORKTREES_DIR))).toBe(
      false
    )
    // Rien n'est rangé dans le worktree de la mère.
    expect(existsSync(join(mother.worktree.path, WORKTREES_DIR))).toBe(false)
    // Elle part toujours de la mère : sa branche, son commit.
    expect(grandchild.worktree.baseBranch).toBe(mother.worktree.branch)
    expect(grandchild.worktree.home).toBe(root)
  })

  it('nettoyer la mère n’emporte jamais le travail non commité de la petite-fille', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    const grandchild = await child(mother.workspace, 'G')
    writeFileSync(join(grandchild.worktree.path, 'precieux.txt'), 'non commité\n')
    await new Worktrees(run, 'git', { held: () => [] }).remove(mother.worktree, {})
    expect(existsSync(mother.worktree.path)).toBe(false)
    expect(existsSync(join(grandchild.worktree.path, 'precieux.txt'))).toBe(true)
  })

  it('la petite-fille fusionne toujours dans la branche de sa mère, extraite dans son worktree', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    const grandchild = await child(mother.workspace, 'G')
    commitIn(grandchild.worktree.path, 'g.txt')
    const outcome = await new WorktreeCycle(run).merge(grandchild)
    expect(outcome).toMatchObject({ status: 'merged', base: mother.worktree.branch })
    // La base avance dans le worktree de la mère (son dossier reçoit le fichier).
    expect(existsSync(join(mother.worktree.path, 'g.txt'))).toBe(true)
    expect(filesOf(root, 'main')).not.toContain('g.txt')
  })

  it('la petite-fille se supprime, rangée sous le dépôt principal', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    const grandchild = await child(mother.workspace, 'G')
    await new Worktrees(run, 'git', { held: () => [] }).remove(grandchild.worktree, {})
    expect(existsSync(grandchild.worktree.path)).toBe(false)
    expect(git(root, 'branch', '--list', grandchild.worktree.branch)).toBe('')
  })

  it('mère nettoyée d’abord : la petite-fille se supprime encore (son dossier de départ a disparu)', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    const grandchild = await child(mother.workspace, 'G')
    await new Worktrees(run, 'git', { held: () => [] }).remove(mother.worktree, {})
    await new Worktrees(run, 'git', { held: () => [] }).remove(grandchild.worktree, {})
    expect(existsSync(grandchild.worktree.path)).toBe(false)
    // Les dossiers mis de côté s'effacent en arrière-plan (revue finale C, F1).
    await vi.waitFor(() => expect(readdirSync(join(root, WORKTREES_DIR))).toEqual([]), {
      timeout: 15_000
    })
  })

  it('revue P1 : la mère dont part une fille encore tenue n’est pas supprimée, rien n’est touché', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    commitIn(mother.worktree.path, 'c1.txt')
    const grandchild = await child(mother.workspace, 'G')
    const worktrees = new Worktrees(run, 'git', {
      held: () => [
        { id: 'M', worktree: mother.worktree },
        { id: 'G', worktree: grandchild.worktree }
      ]
    })
    await expect(worktrees.remove(mother.worktree, { by: 'M' })).rejects.toThrow(/sert de départ/)
    expect(existsSync(mother.worktree.path)).toBe(true)
    expect(git(root, 'branch', '--list', mother.worktree.branch)).not.toBe('')
  })

  it('revue P1 : branche de la mère partie quand même : son commit compte dans ce que la fille perdrait', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    commitIn(mother.worktree.path, 'c1.txt')
    const grandchild = await child(mother.workspace, 'G')
    // La branche de la mère disparaît hors de Bobine : seul le worktree de la fille garde `c1`.
    git(root, 'worktree', 'remove', '--force', mother.worktree.path)
    git(root, 'branch', '-D', mother.worktree.branch)
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    expect((await worktrees.status(grandchild.worktree)).ahead).toBe(1)
    expect((await new WorktreeCycle(run).info(grandchild)).lost).toBe(1)
    await expect(worktrees.remove(grandchild.worktree, {})).rejects.toThrow(/perdu/)
    expect(existsSync(grandchild.worktree.path)).toBe(true)
  })

  it('un worktree ajouté par l’utilisateur hors de .worktrees garde les siens chez lui', async () => {
    const root = repo()
    const mine = join(realpathSync(mkdtempSync(join(tmpdir(), 'git-316-mien-'))), 'mien')
    dirs.push(mine)
    git(root, 'worktree', 'add', '-q', '-b', 'perso', mine, 'HEAD')
    const made = await child(mine)
    expect(made.worktree.path.startsWith(join(mine, WORKTREES_DIR))).toBe(true)
    expect(made.worktree.home).toBe(mine)
  })

  it('petite-fille sans worktree tenu : vue comme orpheline du dépôt principal', async () => {
    const root = repo()
    const mother = await child(root, 'M')
    const grandchild = await child(mother.workspace, 'G')
    const orphans = await new WorktreeCycle(run).orphans(
      [mother.worktree.root],
      new Set([mother.worktree.path])
    )
    expect(orphans.map((o) => o.path)).toEqual([grandchild.worktree.path])
  })
})

describe('F2 — HEAD détachée au départ', () => {
  it('dépôt sur master, départ détaché : la fusion est refusée et dite, rien n’est touché', async () => {
    const root = repo()
    git(root, 'branch', '-m', 'main', 'master')
    git(root, 'switch', '-q', '--detach', 'HEAD')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt')
    const cycle = new WorktreeCycle(run)
    const info = await cycle.info(target)
    expect(info.detachedStart).toBe(true)
    expect(info.merged).toBe(false)
    expect(info.ahead).toBe(1)
    await expect(cycle.merge(target)).rejects.toThrow(/détachée/)
    expect(git(root, 'branch', '--list', 'main')).toBe('')
    expect(filesOf(root, 'master')).not.toContain('a.txt')
  })

  it('départ détaché sur une étiquette : main ne reçoit ni la fille ni le commit détaché', async () => {
    const root = repo()
    git(root, 'tag', 'v1')
    commitIn(root, 'main-only.txt')
    git(root, 'switch', '-q', '--detach', 'v1')
    commitIn(root, 'hotfix.txt')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt')
    const before = git(root, 'rev-parse', 'main')
    await expect(new WorktreeCycle(run).merge(target)).rejects.toThrow(/détachée/)
    expect(git(root, 'rev-parse', 'main')).toBe(before)
  })

  it('départ détaché : « Ouvrir une PR » est refusé et dit, sans rien pousser (forge prête)', async () => {
    const root = repo()
    git(root, 'remote', 'add', 'origin', 'https://github.com/exemple/depot.git')
    git(root, 'switch', '-q', '--detach', 'HEAD')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt')
    // Forge prête (faux `gh` connecté) : seul le départ détaché peut refuser. Aucune commande ne
    // part vers le réseau : `push` et `gh` sont relevés, jamais lancés.
    const sent: string[] = []
    const fake: typeof run = async (file, args, options) => {
      if (file === '/faux/gh' || args.includes('push') || args.includes('ls-remote')) {
        sent.push(`${file} ${args.join(' ')}`)
        return {
          code: 0,
          stdout: Buffer.from('https://github.com/exemple/depot/pull/1\n'),
          stderr: ''
        }
      }
      return run(file, args, options)
    }
    const cycle = new WorktreeCycle(fake, { gh: () => '/faux/gh' })
    await expect(cycle.pullRequest(target, { title: 't', body: '' })).rejects.toThrow(/détachée/)
    expect(sent.filter((line) => / push /.test(line) || line.includes(' pr create'))).toEqual([])
  })
})

describe('F2 — la branche bouge dans le worktree', () => {
  it('l’agent ouvre sa propre branche : la vue le dit, la fusion prend ce qui est vraiment là', async () => {
    const root = repo()
    const target = await child(root)
    git(target.worktree.path, 'switch', '-q', '-c', 'fix/agent')
    commitIn(target.worktree.path, 'fix.txt')
    const cycle = new WorktreeCycle(run)
    const info = await cycle.info(target)
    expect(info.branch).toBe('fix/agent')
    expect(info.moved).toEqual({ from: target.worktree.branch })
    expect(info.ahead).toBe(1)
    const outcome = await cycle.merge(target)
    expect(outcome).toMatchObject({ status: 'merged', base: 'main' })
    expect(filesOf(root, 'main')).toContain('fix.txt')
  })

  it('l’agent renomme la branche : la fusion suit le nouveau nom', async () => {
    const root = repo()
    const target = await child(root)
    git(target.worktree.path, 'branch', '-m', 'feature/renommee')
    commitIn(target.worktree.path, 'r.txt')
    const cycle = new WorktreeCycle(run)
    const info = await cycle.info(target)
    expect(info.branch).toBe('feature/renommee')
    expect(await cycle.merge(target)).toMatchObject({ status: 'merged' })
    expect(filesOf(root, 'main')).toContain('r.txt')
  })

  it('carte des travaux : l’état de la branche compte ce qui est vraiment là', async () => {
    const root = repo()
    const target = await child(root)
    git(target.worktree.path, 'switch', '-q', '-c', 'fix/agent')
    commitIn(target.worktree.path, 'fix.txt')
    const state = await new WorktreeCycle(run).branchState(target)
    expect(state.ahead).toBe(1)
    expect(state.files).toEqual(['fix.txt'])
    expect(state.branch).toBe('fix/agent')
  })

  it('HEAD détachée dans le worktree : la fusion est refusée et dite', async () => {
    const root = repo()
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt')
    git(target.worktree.path, 'switch', '-q', '--detach', 'HEAD')
    commitIn(target.worktree.path, 'perdu.txt')
    const cycle = new WorktreeCycle(run)
    const info = await cycle.info(target)
    expect(info.headDetached).toBe(true)
    await expect(cycle.merge(target)).rejects.toThrow(/plus sur une branche/)
    expect(filesOf(root, 'main')).not.toContain('a.txt')
  })

  it('HEAD détachée avec un commit gardé nulle part : la suppression est refusée, le compte le dit', async () => {
    const root = repo()
    const target = await child(root)
    git(target.worktree.path, 'switch', '-q', '--detach', 'HEAD')
    commitIn(target.worktree.path, 'perdu.txt')
    const tip = git(target.worktree.path, 'rev-parse', 'HEAD')
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    // Revue C v3 D4 : hors de toute branche, dit à part (jamais « dans la branche »).
    expect(await worktrees.status(target.worktree)).toMatchObject({ ahead: 0, offBranch: 1 })
    expect((await new WorktreeCycle(run).info(target)).lost).toBe(1)
    await expect(worktrees.remove(target.worktree, {})).rejects.toThrow(/perdu/)
    expect(existsSync(target.worktree.path)).toBe(true)
    expect(git(target.worktree.path, 'rev-parse', 'HEAD')).toBe(tip)
  })
})

describe('revue P4 — un seul compte des commits perdus', () => {
  it('branche renommée puis tête détachée : vue, état et garde-fou disent le même compte', async () => {
    const root = repo()
    const target = await child(root)
    git(target.worktree.path, 'branch', '-m', 'feature/renommee')
    commitIn(target.worktree.path, 'a.txt')
    git(target.worktree.path, 'switch', '-q', '--detach', 'HEAD')
    commitIn(target.worktree.path, 'b.txt')
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    // `a` est gardé par `feature/renommee` ; `b` n'est sur aucune branche.
    expect((await new WorktreeCycle(run).info(target)).lost).toBe(1)
    expect(await worktrees.status(target.worktree)).toMatchObject({ ahead: 0, offBranch: 1 })
    const refused = await worktrees.remove(target.worktree, {}).catch((e: Error) => e)
    expect(refused).toBeInstanceOf(Error)
    // Le message ne nomme pas une branche qui n'existe plus.
    expect((refused as Error).message).not.toContain(target.worktree.branch)
    expect((refused as Error).message).toMatch(/perdu/)
  })
})

describe('« Défaire » dans un worktree', () => {
  it('refusé pour un commit déjà poussé (branche suivie)', async () => {
    const root = repo()
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'git-316-bare-')))
    dirs.push(bare)
    git(bare, 'init', '-q', '--bare')
    git(root, 'remote', 'add', 'origin', bare)
    git(root, 'push', '-q', 'origin', 'main')
    const target = await child(root)
    const cycle = new WorktreeCycle(run)
    writeFileSync(join(target.worktree.path, 'b.txt'), 'b\n')
    const done = await cycle.commit(target, { message: 'm', files: ['b.txt'] })
    git(target.worktree.path, 'push', '-q', '-u', 'origin', target.worktree.branch)
    await expect(cycle.undoCommit(target, done.hash)).rejects.toThrow(/poussé/)
    expect(git(target.worktree.path, 'rev-parse', 'HEAD')).toBe(done.hash)
  })

  it('revue P5 : refusé pour un commit poussé sans branche suivie (`git push origin HEAD`)', async () => {
    const root = repo()
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'git-316-bare-')))
    dirs.push(bare)
    git(bare, 'init', '-q', '--bare')
    git(root, 'remote', 'add', 'origin', bare)
    const target = await child(root)
    const cycle = new WorktreeCycle(run)
    writeFileSync(join(target.worktree.path, 'b.txt'), 'b\n')
    const done = await cycle.commit(target, { message: 'm', files: ['b.txt'] })
    git(target.worktree.path, 'push', '-q', 'origin', `HEAD:refs/heads/${target.worktree.branch}`)
    git(target.worktree.path, 'fetch', '-q', 'origin')
    await expect(cycle.undoCommit(target, done.hash)).rejects.toThrow(/poussé/)
    expect(git(target.worktree.path, 'rev-parse', 'HEAD')).toBe(done.hash)
  })

  it('caractérisation : un commit pas encore poussé se défait, ses modifications restent', async () => {
    const root = repo()
    const target = await child(root)
    const cycle = new WorktreeCycle(run)
    writeFileSync(join(target.worktree.path, 'b.txt'), 'b\n')
    const done = await cycle.commit(target, { message: 'm', files: ['b.txt'] })
    await cycle.undoCommit(target, done.hash)
    expect(git(target.worktree.path, 'rev-parse', 'HEAD')).toBe(target.worktree.base)
    expect(existsSync(join(target.worktree.path, 'b.txt'))).toBe(true)
  })
})

describe('worktree lancé d’un sous-dossier pas encore commité', () => {
  it('refusé et dit, sans worktree ni branche créés', async () => {
    const root = repo()
    mkdirSync(join(root, 'nouvelle-app'))
    writeFileSync(join(root, 'nouvelle-app', 'index.js'), 'x\n')
    await expect(
      new Worktrees(run, 'git', { held: () => [] }).create(join(root, 'nouvelle-app'))
    ).rejects.toThrow(/nouvelle-app/)
    expect(
      existsSync(join(root, WORKTREES_DIR)) ? readdirSync(join(root, WORKTREES_DIR)) : []
    ).toEqual([])
    expect(git(root, 'branch', '--list', 'bobine/*')).toBe('')
  })

  it('caractérisation : un sous-dossier commité garde son sous-dossier dans le worktree', async () => {
    const root = repo()
    mkdirSync(join(root, 'app'))
    commitIn(join(root, 'app'), 'index.js')
    const made = await new Worktrees(run, 'git', { held: () => [] }).create(join(root, 'app'))
    expect(made.workspace).toBe(join(made.path, 'app'))
    expect(existsSync(made.workspace)).toBe(true)
  })
})
