/**
 * Fiche 316, intégration de la fiche 312 (revue B v4) : une suppression passe dans la file du dépôt
 * (`repoQueue`), après la fusion, le commit ou la poussée en cours ; le relevé des tours (`idle`) et
 * les worktrees tenus (`held`) y sont relus juste avant de supprimer. Dépôts jetables.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { RepoQueue, repoQueue } from './repo-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees, type HeldWorktree, type WorktreeInfo } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], {
    cwd,
    encoding: 'utf8'
  }).trim()

function repo(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'wt-queue-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}

/**
 * Tient la file du dépôt jusqu'à `release()` : une fusion ou une poussée en cours. Rendu une fois
 * la file vraiment prise (l'action a commencé), sans quoi une suppression pourrait passer avant.
 */
async function holdQueue(root: string): Promise<{ release: () => void }> {
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  let started = () => {}
  const taken = new Promise<void>((resolve) => (started = resolve))
  const run = (args: string[]) => gitCommand('git', args, { cwd: root })
  void repoQueue.inRepo(run, root, () => {
    started()
    return gate
  })
  await taken
  return { release }
}

/**
 * Le lanceur de l'essai : compte les entrées dans la file du dépôt (la clé se lit par
 * `rev-parse --git-common-dir`), pour attendre qu'une suppression y soit, sans pause fixe.
 */
function counted(): { run: Run; armed: () => (count: number) => Promise<void> } {
  let entered = 0
  const run: Run = (file, args, options) => {
    if (args.includes('--git-common-dir')) entered++
    return gitCommand(file, args, options)
  }
  // Compté depuis l'appel d'`armed` : la création du worktree lit aussi ce dossier commun.
  const armed = () => {
    const start = entered
    return (count: number) =>
      vi.waitFor(() => expect(entered - start).toBeGreaterThanOrEqual(count), {
        timeout: 15_000
      })
  }
  return { run: queuedGit(run), armed }
}

async function setup(held: () => readonly HeldWorktree[] = () => []) {
  const root = repo()
  const { run, armed } = counted()
  const worktrees = new Worktrees(run, 'git', { held })
  const { workspace: _w, ...info } = await worktrees.create(root)
  return { root, worktrees, info: info as WorktreeInfo, queued: armed() }
}

describe('suppression dans la file du dépôt (fiche 316, intégration 312)', () => {
  it('attend l’action en cours ; un tour commencé entre-temps la refuse, rien ne part', async () => {
    const { root, worktrees, info, queued } = await setup()
    const queue = await holdQueue(root)
    let turn = false
    const removing = worktrees.remove(info, {
      by: 'c1',
      idle: () => {
        if (turn) throw new Error('un tour travaille dans ce worktree')
      }
    })
    // Pendant l'attente, l'agent commence un tour : relu au moment même, il garde le worktree.
    await queued(1)
    expect(existsSync(info.path)).toBe(true)
    turn = true
    queue.release()
    await expect(removing).rejects.toThrow('un tour travaille')
    expect(existsSync(info.path)).toBe(true)
    expect(git(root, 'branch', '--list', info.branch)).not.toBe('')
  })

  it('tenu par une autre conversation entre-temps (restauration) : relu dans la file, refusé', async () => {
    let holders: HeldWorktree[] = []
    const { root, worktrees, info, queued } = await setup(() => holders)
    const queue = await holdQueue(root)
    const removing = worktrees.remove(info, { by: 'c1' })
    await queued(1)
    holders = [{ id: 'c2', worktree: info }]
    queue.release()
    await expect(removing).rejects.toThrow()
    expect(existsSync(info.path)).toBe(true)
  })

  it('sans tour ni tenue : supprimé après l’action en cours, pas avant', async () => {
    const { root, worktrees, info, queued } = await setup()
    const queue = await holdQueue(root)
    const removing = worktrees.remove(info, { by: 'c1', idle: () => {} })
    await queued(1)
    expect(existsSync(info.path)).toBe(true)
    queue.release()
    await removing
    expect(existsSync(info.path)).toBe(false)
    expect(git(root, 'branch', '--list', info.branch)).toBe('')
  })
  it('« Abandonner », côté choisi, orphelin : relus dans la file, après l’action en cours', async () => {
    const { root, info } = await setup()
    const { run, armed } = counted()
    const cycle = new WorktreeCycle(run)
    const queued = armed()
    const target = { id: 'c1', title: 'T', workspace: info.path, worktree: info } as CycleTarget
    const busy = () => {
      throw new Error('un tour travaille dans ce worktree')
    }
    const queue = await holdQueue(root)
    const order: string[] = []
    const abort = cycle.mergeAbort(target, { confirmed: true }, () => {
      order.push('abandon')
      busy()
    })
    const side = cycle.pickSide(target, 'README.md', 'base', () => {
      order.push('côté')
      busy()
    })
    const orphan = cycle.removeOrphan(info, () => {
      order.push('orphelin')
      return { holding: new Set([info.path]), starts: new Set<string>() }
    })
    await queued(3)
    // Rien n'est relu ni lancé tant que l'action en cours tient la file.
    expect(order).toEqual([])
    // Les trois issues suivies dès maintenant : aucun refus laissé sans réponse.
    const outcomes = Promise.allSettled([abort, side, orphan])
    queue.release()
    const [aborted, sided, removed] = await outcomes
    expect(aborted).toMatchObject({
      status: 'rejected',
      reason: { message: 'un tour travaille dans ce worktree' }
    })
    expect(sided).toMatchObject({
      status: 'rejected',
      reason: { message: 'un tour travaille dans ce worktree' }
    })
    expect(removed.status).toBe('rejected')
    // Chacune relue une fois, la file libérée (l'ordre d'arrivée dans la file n'est pas fixé).
    expect([...order].sort()).toEqual(['abandon', 'côté', 'orphelin'])
    expect(existsSync(info.path)).toBe(true)
  })
})

describe('poussée lente : une action qui attend sa place le dit (revue finale C)', () => {
  it('au-delà du délai, ce qui tient la file est dit ; sans attente, rien', async () => {
    const said: string[] = []
    const queue = new RepoQueue((ahead) => said.push(ahead ?? 'autre'), 20)
    let release = () => {}
    const push = queue.run('dépôt', () => new Promise<void>((r) => (release = r)), 'push')
    await queue.run('ailleurs', async () => {})
    expect(said).toEqual([])
    const merge = queue.run('dépôt', async () => 'fusion')
    await vi.waitFor(() => expect(said).toEqual(['push']))
    release()
    await push
    expect(await merge).toBe('fusion')
    expect(said).toEqual(['push'])
  })
})
