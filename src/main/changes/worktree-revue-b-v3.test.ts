/**
 * Fiche 316, revue B v3 (`revue-316-v3-B.md`) : D1 (le contenu dans l'empreinte), D4 (mesure
 * bornée, sous-module au chemin avec espace), D5 (quitter le worktree vérifié avant toute
 * suppression), D7 (agent qui ne s'arrête pas), D10 (le message dit si quelque chose a été vu).
 * Dépôts jetables, configuration globale vide.
 */
import { execFileSync, spawn } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { exitedWithin } from '../agent/stop-watch'
import type { Conversation } from '../conversations/conversation'
import { removeDeletedWorktree } from '../conversations/worktree-holding'
import { gitCommand, queuedGit } from '../git/git-queue'
import { WorktreeCycle } from './worktree-cycle'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'
import { measureLoss } from './worktree-loss'
import { Worktrees, type WorktreeInfo } from './worktrees'

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'b-v3-cfg-')))
  writeFileSync(
    join(home, 'gitconfig'),
    '[user]\n\tname = t\n\temail = t@example.invalid\n[protocol "file"]\n\tallow = always\n'
  )
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const temp = (p: string) => realpathSync(mkdtempSync(join(tmpdir(), p)))
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
function repo(): string {
  const root = temp('b-v3-repo-')
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}
const run = queuedGit(gitCommand)
const worktreesOf = () => new Worktrees(run, 'git', { held: () => [] })
const gitAt = (cwd: string, args: string[]) => run('git', args, { cwd, timeoutMs: 30_000 })

describe('revue B v3, D1 : le contenu compte', () => {
  it('fichier vu, puis allongé par l’agent : refusé, le contenu reste', async () => {
    const root = repo()
    const w = worktreesOf()
    const { workspace: _w, ...info } = await w.create(root)
    writeFileSync(join(info.path, 'note.txt'), 'une ligne\n')
    const seen = (await w.status(info)).print
    appendFileSync(join(info.path, 'note.txt'), 'encore une ligne\n'.repeat(100))
    await expect(w.remove(info, { seen })).rejects.toThrow()
    expect(readFileSync(join(info.path, 'note.txt'), 'utf8').split('\n')).toHaveLength(102)
  })

  it('fichier ignoré déjà compté, qui grossit : refusé', async () => {
    const root = repo()
    writeFileSync(join(root, '.gitignore'), '*.sqlite\n')
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'ignore')
    const w = worktreesOf()
    const { workspace: _w, ...info } = await w.create(root)
    writeFileSync(join(info.path, 'x.sqlite'), 'a')
    const seen = (await w.status(info)).print
    appendFileSync(join(info.path, 'x.sqlite'), 'b'.repeat(1000))
    await expect(w.remove(info, { seen })).rejects.toThrow()
    expect(existsSync(join(info.path, 'x.sqlite'))).toBe(true)
  })
})

describe('revue B v3, D4 : une mesure bornée', () => {
  it('150 commits abandonnés : un nombre fixe de commandes git, moins d’une seconde', async () => {
    const root = repo()
    const w = worktreesOf()
    const { workspace: _w, ...info } = await w.create(root)
    for (let i = 0; i < 150; i++) {
      git(info.path, 'commit', '-q', '--allow-empty', '-m', `c${i}`)
    }
    git(info.path, 'reset', '-q', '--hard', 'HEAD~150')
    const calls: string[][] = []
    const counted = (cwd: string, args: string[]) => {
      calls.push(args)
      return gitAt(cwd, args)
    }
    // Temps processeur de ce fil (`threadCpuUsage`, méthode des essais de durée de la chasse 1.4),
    // pas l'horloge : sous Windows, lancer git coûte cher en temps écoulé (1 408 ms sur le runner)
    // sans que la mesure de Bobine y soit pour rien. Le nombre de commandes git, lui, borne la part
    // de git ; le temps du fil borne celle de Bobine (lecture des sorties).
    const started = process.threadCpuUsage()
    const loss = await measureLoss(counted, info)
    const used = process.threadCpuUsage(started)
    const cpuMs = (used.user + used.system) / 1000
    expect(loss.abandoned).toHaveLength(150)
    expect(calls.length).toBeLessThanOrEqual(30)
    expect(cpuMs).toBeLessThan(1000)
  }, 60_000)

  it('sous-module au chemin avec une espace : mesuré, pas d’erreur', async () => {
    const sub = temp('b-v3-sub-')
    writeFileSync(join(sub, 's.txt'), 's\n')
    git(sub, 'init', '-q', '-b', 'main')
    git(sub, 'add', '.')
    git(sub, 'commit', '-q', '-m', 's')
    const root = repo()
    git(root, 'submodule', 'add', '-q', sub, 'mon module')
    git(root, 'commit', '-q', '-m', 'sous-module')
    const w = worktreesOf()
    const { workspace: _w, ...info } = await w.create(root)
    git(info.path, 'submodule', 'update', '--init', '-q')
    git(join(info.path, 'mon module'), 'commit', '-q', '--allow-empty', '-m', 'dans le sous-module')
    const loss = await measureLoss(gitAt, info)
    expect(loss.submodules.map((m) => [m.path, m.commits.length])).toEqual([['mon module', 1]])
  })
})

describe('revue B v3, D5 : quitter le worktree, vérifié avant toute suppression', () => {
  it('une fille qui répond ailleurs refuse l’archivage : « Nettoyer » refusé, rien de supprimé', async () => {
    const root = repo()
    const w = worktreesOf()
    const { workspace, ...worktree } = await w.create(root)
    const remove = vi.spyOn(w, 'remove')
    const conversations = {
      worktreeOf: () => ({ id: 'f', title: 'F', workspace, worktree }),
      worktreePaths: () => [worktree],
      canLeaveWorktree: () => {
        throw new Error('« Petite-fille » répond encore')
      },
      leaveWorktree: vi.fn(() => worktree),
      prompt: async () => {},
      state: () => ({ activeId: 'f', conversations: [] }),
      workspaceOf: () => workspace,
      view: () => ({ transcript: { items: [], nextId: 0 } }),
      post: () => false
    }
    const handlers = worktreeHandlers({
      cycle: new WorktreeCycle(run),
      prs: { mergedHead: () => undefined, forget: () => {} },
      conversations,
      worktrees: w,
      recentWorkspaces: () => []
    } as unknown as WorktreeCycleDeps)
    await expect(handlers['worktree:cleanup']('f', {})).rejects.toThrow(/répond encore/)
    expect(remove).not.toHaveBeenCalled()
    expect(conversations.leaveWorktree).not.toHaveBeenCalled()
    expect(existsSync(worktree.path)).toBe(true)
    const view = (await handlers['worktree:info']('f', {})) as WorktreeCycleView
    expect(view.branch).toBe(worktree.branch)
  })
})

describe('revue B v3, D7 : un agent qui ne s’arrête pas', () => {
  it('exitedWithin : déjà sorti, sorti avant le délai, pas sorti', async () => {
    expect(await exitedWithin(undefined, 10)).toBe(true)
    const quick = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 50)'])
    expect(await exitedWithin(quick as never, 5000)).toBe(true)
    expect(await exitedWithin(quick as never, 10)).toBe(true)
    const slow = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'])
    expect(await exitedWithin(slow as never, 50)).toBe(false)
    slow.kill()
  })

  it('délai passé : le worktree n’est pas supprimé, et c’est dit', async () => {
    const root = repo()
    const w = worktreesOf()
    const { workspace: _w, ...worktree } = await w.create(root)
    const remove = vi.spyOn(w, 'remove')
    const conversation = {
      record: { id: 'c', title: 'Prépare la doc', worktree: worktree as WorktreeInfo },
      draft: false,
      host: { stopAndWait: async () => false }
    } as unknown as Conversation
    const kept = await removeDeletedWorktree(conversation, {
      all: [conversation],
      worktrees: w,
      options: { removeWorktree: true }
    })
    expect(kept).toMatchObject({ key: 'conversations.notice.worktreeKeptRunning' })
    expect(remove).not.toHaveBeenCalled()
    expect(existsSync(worktree.path)).toBe(true)
  })

  it('arrêté à temps : supprimé comme avant', async () => {
    const root = repo()
    const w = worktreesOf()
    const { workspace: _w, ...worktree } = await w.create(root)
    const stopAndWait = vi.fn(async () => true)
    const conversation = {
      record: { id: 'c', title: 'Prépare la doc', worktree },
      draft: false,
      host: { stopAndWait }
    } as unknown as Conversation
    const kept = await removeDeletedWorktree(conversation, {
      all: [conversation],
      worktrees: w,
      options: { removeWorktree: true }
    })
    expect(kept).toBeUndefined()
    expect(stopAndWait).toHaveBeenCalledOnce()
    expect(existsSync(worktree.path)).toBe(false)
  })
})

describe('revue B v3, D10 : le message dit si quelque chose a été montré', () => {
  it('rien de montré (« Tout nettoyer », suppression sans confirmation) : « sans vous avoir été montré »', async () => {
    const root = repo()
    const w = worktreesOf()
    const { workspace: _w, ...info } = await w.create(root)
    writeFileSync(join(info.path, 'brouillon.txt'), 'x\n')
    await expect(w.remove(info, {})).rejects.toThrow(/sans vous avoir été montré/)
    const seen = (await w.status(info)).print
    writeFileSync(join(info.path, 'autre.txt'), 'y\n')
    await expect(w.remove(info, { seen })).rejects.toThrow(/a changé depuis/)
  })
})

describe('revue B v4, N4 : quitter le worktree après sa suppression ne peut plus échouer', () => {
  it('une fille qui commence un tour entre-temps : le worktree est quitté, l’archivage reporté et dit', async () => {
    const { leaveWorktreeOf } = await import('../conversations/worktree-holding')
    const worktree = { root: '/repo', path: '/repo/.worktrees/x', branch: 'bobine/x', base: 'a' }
    const mother = {
      record: { id: 'm', title: 'Mère', workspace: worktree.path, worktree, archived: false },
      draft: false,
      snapshot: { status: 'ready' }
    }
    const child = {
      record: {
        id: 'f',
        title: 'Fille',
        workspace: '/autre',
        startedFrom: { id: 'm', title: 'Mère' }
      },
      draft: false,
      snapshot: { status: 'busy' }
    }
    const archive = vi.fn()
    const notArchived = vi.fn()
    const left = leaveWorktreeOf(
      mother as unknown as Conversation,
      [mother, child] as unknown as Conversation[],
      archive,
      notArchived
    )
    expect(left).toBe(worktree)
    expect(mother.record.worktree).toBeUndefined()
    // Chemin du système (`\\repo` sous Windows) : le dossier principal est joint par `node:path`.
    expect(mother.record.workspace).toBe(join('/repo'))
    expect(archive).not.toHaveBeenCalled()
    expect(notArchived).toHaveBeenCalledWith(expect.stringMatching(/Fille/))
  })
})

describe('revue B v4, N5 : un fichier qu’un programme écrit encore', () => {
  it('refusé, et le message nomme le fichier qui change', async () => {
    const root = repo()
    writeFileSync(join(root, '.gitignore'), '*.log\n')
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'ignore')
    const w = worktreesOf()
    const { workspace: _w, ...info } = await w.create(root)
    writeFileSync(join(info.path, 'app.log'), 'démarrage\n')
    const seen = (await w.status(info)).print
    appendFileSync(join(info.path, 'app.log'), 'requête\n')
    await expect(w.remove(info, { seen })).rejects.toThrow(/app\.log[\s\S]*|écrit/)
    const error = await w.remove(info, { seen }).catch((e: Error) => e.message)
    expect(error).toMatch(/programme/)
    expect(error).toMatch(/app\.log/)
    expect(existsSync(join(info.path, 'app.log'))).toBe(true)
  })
})
