/**
 * Fiche 316 : chemins qui faisaient perdre du travail, relevés par l'audit de la 1.3.0 publiée
 * (`audit-perte-1-3-0.md`) et par la revue de la fiche. Chaque essai rejoue le scénario et vérifie
 * que rien n'est perdu sans être annoncé et confirmé — sinon, refusé et dit. Dépôts jetables,
 * configuration git globale vide, distant `--bare` local.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { findOrphans, removeOrphan } from './worktree-orphans'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees, type WorktreeInfo } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'perte-316-config-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

function repo(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'perte-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}
const commit = (cwd: string, file: string, body = `${file}\n`) => {
  writeFileSync(join(cwd, file), body)
  git(cwd, 'add', '-f', file)
  git(cwd, 'commit', '-q', '-m', file)
  return git(cwd, 'rev-parse', 'HEAD')
}
/** Le commit est-il atteint par une référence (branches, étiquettes, distants) ? */
const kept = (root: string, sha: string) => git(root, 'for-each-ref', '--contains', sha) !== ''
const run = queuedGit(gitCommand)
async function made(w: Worktrees, root: string): Promise<WorktreeInfo & { workspace: string }> {
  return w.create(root)
}
const target = (info: WorktreeInfo & { workspace: string }): CycleTarget => {
  const { workspace, ...worktree } = info
  return { id: 'c', title: 't', workspace, worktree }
}

describe('audit 1.3.0 : rien de perdu sans annonce', () => {
  it('A. commit sur HEAD détachée : compté, et la suppression sans confirmation est refusée', async () => {
    const root = repo()
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    git(info.path, 'checkout', '-q', '--detach')
    const sha = commit(info.path, 'travail.txt')
    expect(await w.status(info)).toMatchObject({ ahead: 0, offBranch: 1 })
    await expect(w.remove(info, {})).rejects.toThrow(/perdu/)
    expect(existsSync(info.path)).toBe(true)
    expect(git(info.path, 'rev-parse', 'HEAD')).toBe(sha)
  })

  it('B. orphelin en HEAD détachée : son commit est compté ; une liste périmée (0) est refusée', async () => {
    const root = repo()
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    git(info.path, 'checkout', '-q', '--detach')
    const sha = commit(info.path, 'orphelin.txt')
    const at = (cwd: string, args: string[]) => gitCommand('git', args, { cwd, timeoutMs: 30_000 })
    const [orphan] = await findOrphans(at, [root], new Set())
    // Revue A D5 : la branche que Bobine a créée pour ce dossier, pas la tête détachée.
    expect(orphan).toMatchObject({ branch: info.branch, ahead: 1 })
    if (!orphan) throw new Error('aucun orphelin')
    await expect(removeOrphan(at, { ...orphan, print: 'f'.repeat(32) }, new Set())).rejects.toThrow(
      /perdu/
    )
    expect(git(info.path, 'rev-parse', 'HEAD')).toBe(sha)
  })

  it('C. branche supprimée sur la forge, suivi local périmé : pas un gardien de la même branche', async () => {
    const root = repo()
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'perte-316-bare-')))
    dirs.push(bare)
    git(bare, 'init', '-q', '--bare')
    git(root, 'remote', 'add', 'origin', bare)
    git(root, 'push', '-q', '-u', 'origin', 'main')
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    const sha = commit(info.path, 'pr.txt')
    git(info.path, 'push', '-q', '-u', 'origin', info.branch)
    git(bare, 'branch', '-D', info.branch)
    expect((await w.status(info)).ahead).toBe(1)
    await expect(w.remove(info, {})).rejects.toThrow(/perdu/)
    expect(kept(root, sha)).toBe(true)
  })

  it('D. modifications apparues après la lecture du compte : recomptées, suppression refusée', async () => {
    const root = repo()
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    const seen = await w.status(info)
    expect(seen).toMatchObject({ dirty: 0, ahead: 0 })
    writeFileSync(join(info.path, 'agent-en-cours.ts'), 'travail non commité\n')
    await expect(w.remove(info, { seen: seen.print })).rejects.toThrow(/non commit/)
    expect(existsSync(join(info.path, 'agent-en-cours.ts'))).toBe(true)
    // Annoncées et confirmées : supprimées.
    await w.remove(info, { seen: (await w.status(info)).print })
    expect(existsSync(info.path)).toBe(false)
  })

  it('E. fichiers ignorés du worktree : comptés et annoncés, refusés sans confirmation', async () => {
    const root = repo()
    writeFileSync(join(root, '.gitignore'), '*.local\n')
    git(root, 'add', '.gitignore')
    git(root, 'commit', '-q', '-m', 'ignore')
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    writeFileSync(join(info.path, 'secrets.local'), 'TOKEN=…\n')
    expect(await w.status(info)).toMatchObject({ dirty: 0, ahead: 0, ignored: 1 })
    await expect(w.remove(info)).rejects.toThrow(/ignoré/)
    expect(existsSync(join(info.path, 'secrets.local'))).toBe(true)
    await w.remove(info, { seen: (await w.status(info)).print })
    expect(existsSync(info.path)).toBe(false)
  })

  it('E bis. copie identique d’un fichier ignoré du dossier d’origine (préparation) : pas comptée', async () => {
    const root = repo()
    writeFileSync(join(root, '.gitignore'), '*.local\n')
    git(root, 'add', '.gitignore')
    git(root, 'commit', '-q', '-m', 'ignore')
    writeFileSync(join(root, 'env.local'), 'A=1\n')
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    writeFileSync(join(info.path, 'env.local'), 'A=1\n')
    expect((await w.status(info)).ignored).toBe(0)
    await w.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })

  it('F. fusion : un fichier ignoré du dossier principal n’est jamais écrasé, refus dit', async () => {
    const root = repo()
    writeFileSync(join(root, '.gitignore'), 'config.local\n')
    git(root, 'add', '.gitignore')
    git(root, 'commit', '-q', '-m', 'ignore')
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    writeFileSync(join(root, 'config.local'), 'réglages de l’utilisateur\n')
    commit(info.path, 'config.local', 'version de l’agent\n')
    const before = git(root, 'rev-parse', 'main')
    await expect(new WorktreeCycle(run).merge(target(info))).rejects.toThrow(/config\.local/)
    expect(readFileSync(join(root, 'config.local'), 'utf8')).toBe('réglages de l’utilisateur\n')
    expect(git(root, 'rev-parse', 'main')).toBe(before)
  })

  it('H. « Abandonner » une fusion dont la résolution a commencé : confirmation demandée', async () => {
    const root = repo()
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    commit(info.path, 'README.md', 'branche\n')
    commit(root, 'README.md', 'base\n')
    const cycle = new WorktreeCycle(run)
    expect((await cycle.merge(target(info))).status).toBe('conflicts')
    // L'arrêt de la fusion daté d'avant (pas de pause) : la résolution est écrite après lui.
    const marker = git(info.path, 'rev-parse', '--git-path', 'MERGE_HEAD')
    const before = new Date(Date.now() - 60_000)
    utimesSync(isAbsolute(marker) ? marker : join(info.path, marker), before, before)
    writeFileSync(join(info.path, 'README.md'), 'résolution soignée\n')
    await expect(cycle.mergeAbort(target(info))).rejects.toThrow(/résolution/)
    expect(readFileSync(join(info.path, 'README.md'), 'utf8')).toBe('résolution soignée\n')
    await cycle.mergeAbort(target(info), { confirmed: true })
    expect(readFileSync(join(info.path, 'README.md'), 'utf8')).toBe('branche\n')
  })

  it('caractérisation : « Abandonner » sans rien de résolu part sans confirmation', async () => {
    const root = repo()
    const w = new Worktrees(run, 'git', { held: () => [] })
    const info = await made(w, root)
    commit(info.path, 'README.md', 'branche\n')
    commit(root, 'README.md', 'base\n')
    const cycle = new WorktreeCycle(run)
    expect((await cycle.merge(target(info))).status).toBe('conflicts')
    await cycle.mergeAbort(target(info))
    expect(readFileSync(join(info.path, 'README.md'), 'utf8')).toBe('branche\n')
  })
})
