/**
 * Fiche 316, revue B (`revue-316-v2-B.md`) : chaque point rejoué en vrai git (dépôts jetables,
 * configuration globale vide, distant `--bare` local) avant sa correction, puis vert.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Run } from '../simulator/run'
import { gitCommand, queuedGit } from '../git/git-queue'
import { findOrphans } from './worktree-orphans'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { ignoredEntries } from './worktree-loss'
import { Worktrees, type WorktreeInfo } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'revue-b-config-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
function repo(ignore = ''): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'revue-b-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  if (ignore) writeFileSync(join(root, '.gitignore'), ignore)
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}
const run = queuedGit(gitCommand)
/** Les worktrees de l'essai, sans autre conversation qui en tienne. */
const worktreesOf = (gitRun: Run = run) =>
  new Worktrees(gitRun, 'git', { held: () => [] } as ConstructorParameters<typeof Worktrees>[2])
const made = async (w: Worktrees, root: string): Promise<WorktreeInfo & { workspace: string }> =>
  w.create(root)
const target = (info: WorktreeInfo & { workspace: string }): CycleTarget => {
  const { workspace, ...worktree } = info
  return { id: 'c', title: 't', workspace, worktree }
}
type Printed = { print?: string }

describe('revue B, P1-1 : une empreinte, pas des nombres', () => {
  it('même nombre de modifications, mais un fichier jamais vu : refusé, le fichier reste', async () => {
    const root = repo()
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'vu.txt'), 'vu\n')
    const seen = (await w.status(info)) as Printed
    expect(seen.print).toBeTruthy()
    rmSync(join(info.path, 'vu.txt'))
    writeFileSync(join(info.path, 'jamais-vu.txt'), 'jamais vu\n')
    await expect(
      w.remove(info, { dirty: 1, seen: seen.print } as Parameters<Worktrees['remove']>[1])
    ).rejects.toThrow(/changé/)
    expect(existsSync(join(info.path, 'jamais-vu.txt'))).toBe(true)
  })

  it('ce qui a été vu, et rien d’autre : supprimé', async () => {
    const root = repo()
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'vu.txt'), 'vu\n')
    const seen = (await w.status(info)) as Printed
    await w.remove(info, { seen: seen.print } as Parameters<Worktrees['remove']>[1])
    expect(existsSync(info.path)).toBe(false)
  })

  it('même nombre de commits perdus, autres commits : refusé', async () => {
    const root = repo()
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'a.txt'), 'a\n')
    git(info.path, 'add', '.')
    git(info.path, 'commit', '-q', '-m', 'a')
    const seen = (await w.status(info)) as Printed
    git(info.path, 'reset', '-q', '--hard', 'HEAD~1')
    writeFileSync(join(info.path, 'b.txt'), 'b\n')
    git(info.path, 'add', '.')
    git(info.path, 'commit', '-q', '-m', 'b')
    await expect(
      w.remove(info, { lost: 1, seen: seen.print } as Parameters<Worktrees['remove']>[1])
    ).rejects.toThrow(/changé/)
    expect(existsSync(join(info.path, 'b.txt'))).toBe(true)
  })
})

describe('revue B, P2-1 : `ignoredInTheWay` refuse quand git échoue', () => {
  it('git en échec sur la liste des fichiers : la fusion est refusée, la base ne bouge pas', async () => {
    const root = repo('*.local\n')
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'a.txt'), 'a\n')
    git(info.path, 'add', '.')
    git(info.path, 'commit', '-q', '-m', 'a')
    const failing: Run = (file, args, options) =>
      args[0] === 'diff' && args.includes('--no-renames')
        ? Promise.resolve({ code: 128, stdout: Buffer.alloc(0), stderr: 'fatal: boom' })
        : run(file, args, options)
    const before = git(root, 'rev-parse', 'main')
    await expect(new WorktreeCycle(failing).merge(target(info))).rejects.toThrow()
    expect(git(root, 'rev-parse', 'main')).toBe(before)
  })
})

describe('revue B, P2-2 : dossier ignoré homonyme', () => {
  it('`data/` produit par l’agent, le départ en a un du même nom : compté', async () => {
    const root = repo('data/\nnode_modules/\n')
    mkdirSync(join(root, 'data'))
    mkdirSync(join(root, 'node_modules'))
    const w = worktreesOf()
    const info = await made(w, root)
    mkdirSync(join(info.path, 'data'))
    writeFileSync(join(info.path, 'data', 'base.sqlite'), 'vraie base\n')
    mkdirSync(join(info.path, 'node_modules'))
    writeFileSync(join(info.path, 'node_modules', 'x.js'), 'x\n')
    const entries = await ignoredEntries(
      (cwd, args) => run('git', args, { cwd, timeoutMs: 30_000 }),
      info
    )
    // Fichier par fichier (revue A D1) : le fichier de l'agent compte.
    expect(entries.ignored).toContain('data/base.sqlite')
    // Régénérable de la liste écrite : mis à part, nommé, jamais compté en silence.
    expect(entries.ignored).not.toContain('node_modules/x.js')
    expect(entries.regenerable).toEqual(['node_modules/'])
  })
})

describe('revue B, P2-4 : gros fichier ignoré, le main n’est jamais figé', () => {
  it('copie de 64 Mo : comparée sans bloquer la boucle, et reconnue', async () => {
    const root = repo('*.bin\n')
    const big = Buffer.alloc(64 * 1024 * 1024, 7)
    writeFileSync(join(root, 'modele.bin'), big)
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'modele.bin'), big)
    let ticks = 0
    const timer = setInterval(() => ticks++, 1)
    const at = (cwd: string, args: string[]) => run('git', args, { cwd, timeoutMs: 30_000 })
    const entries = await ignoredEntries(at, info)
    clearInterval(timer)
    expect(entries.ignored).toEqual([])
    // La boucle a tourné pendant la comparaison (lecture par flux, pas de `readFileSync`).
    expect(ticks).toBeGreaterThan(2)
  })
})

describe('revue B, P3', () => {
  it('P3-2 fermeture : un `node_modules` préparé ne retient pas un brouillon intact', async () => {
    const root = repo('node_modules/\n')
    const w = worktreesOf()
    const info = await made(w, root)
    const deps = join(info.path, 'node_modules')
    mkdirSync(deps)
    // Plus d'1 Mo de noms : `ls-files` sans `--directory` dépasserait le tampon par défaut.
    for (let i = 0; i < 12000; i++)
      writeFileSync(join(deps, `paquet-${'x'.repeat(80)}-${i}.js`), '')
    w.removeIfUntouchedSync(info)
    expect(existsSync(info.path)).toBe(false)
  }, 60_000)

  it('P3-2 fermeture : jamais un worktree d’où part une autre conversation (sa branche)', async () => {
    const root = repo()
    const mother = await made(worktreesOf(), root)
    const { workspace: _w, ...child } = await worktreesOf().create(mother.workspace)
    const w = new Worktrees(run, 'git', {
      held: () => [{ id: 'G', worktree: { ...child, root: '/ailleurs' } }]
    } as ConstructorParameters<typeof Worktrees>[2])
    w.removeIfUntouchedSync(mother, 'M')
    expect(existsSync(mother.path)).toBe(true)
  })

  it('P3-3 orphelin dont le dossier a disparu : toujours proposé, ses commits comptés', async () => {
    const root = repo()
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'a.txt'), 'a\n')
    git(info.path, 'add', '.')
    git(info.path, 'commit', '-q', '-m', 'a')
    rmSync(info.path, { recursive: true, force: true })
    const at = (cwd: string, args: string[]) => run('git', args, { cwd, timeoutMs: 30_000 })
    const found = await findOrphans(at, [root], new Set())
    expect(found).toEqual([
      expect.objectContaining({
        path: info.path,
        branch: info.branch,
        dirty: 0,
        ahead: 1,
        ignored: 0
      })
    ])
  })

  it('P3-4 `held` absent : toute suppression échoue bruyamment', async () => {
    const root = repo()
    const info = await made(worktreesOf(), root)
    // Sans la liste des worktrees tenus : jamais « personne ne le tient » par défaut.
    const w = new Worktrees(run)
    await expect(w.remove(info)).rejects.toThrow(/held/)
    expect(existsSync(info.path)).toBe(true)
  })

  it('P3-5 PR fusionnée après « Update branch » : sa tête récupérée en lecture seule, rien de perdu', async () => {
    const root = repo()
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'revue-b-bare-')))
    dirs.push(bare)
    git(bare, 'init', '-q', '--bare', '-b', 'main')
    git(root, 'remote', 'add', 'origin', bare)
    git(root, 'push', '-q', '-u', 'origin', 'main')
    const w = worktreesOf()
    const info = await made(w, root)
    writeFileSync(join(info.path, 'pr.txt'), 'pr\n')
    git(info.path, 'add', '.')
    git(info.path, 'commit', '-q', '-m', 'pr')
    git(info.path, 'push', '-q', '-u', 'origin', info.branch)
    // « Update branch » sur la forge : un commit de fusion que la copie locale n'a jamais vu.
    const other = realpathSync(mkdtempSync(join(tmpdir(), 'revue-b-forge-')))
    dirs.push(other)
    git(other, 'clone', '-q', bare, '.')
    git(other, 'switch', '-q', info.branch)
    writeFileSync(join(other, 'maj.txt'), 'maj\n')
    git(other, 'add', '.')
    git(other, 'commit', '-q', '-m', 'Update branch')
    git(other, 'push', '-q', 'origin', info.branch)
    const prHead = git(other, 'rev-parse', 'HEAD')
    const before = git(bare, 'for-each-ref')
    const cycle = new WorktreeCycle(run)
    const view = await cycle.info(target(info), { kept: [prHead] })
    expect(view.lost).toBe(0)
    // Lecture seule : le distant n'a pas bougé.
    expect(git(bare, 'for-each-ref')).toBe(before)
  })
})
