/**
 * Canaux « Pousser » et « Publier » (fiche 312) et E1 côté main, sur un vrai dépôt jetable et un
 * `origin` nu local.
 */
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from 'i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import { FolderPush } from './folder-push'
import { busyIn, folderPushHandlers, ignoresCase } from './folder-push-ipc'
import { WorktreeCycle } from './worktree-cycle'
import { worktreeHandlers, type WorktreeCycleDeps } from './worktree-ipc'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Essai',
  GIT_AUTHOR_EMAIL: 'essai@example.invalid',
  GIT_COMMITTER_NAME: 'Essai',
  GIT_COMMITTER_EMAIL: 'essai@example.invalid',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null'
}
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim()
const tmp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}

/** Un clone qui suit `origin/main`, avec un commit à pousser. */
function repo() {
  const origin = tmp('bob-origin-')
  git(origin, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('bob-work-')
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'init')
  git(work, 'remote', 'add', 'origin', origin)
  git(work, 'push', '-q', '-u', 'origin', 'main')
  writeFileSync(join(work, 'b.txt'), 'b\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'b')
  return { origin, work }
}

type Status = 'ready' | 'busy'
const conversation = (id: string, workspace: string, status: Status = 'ready') => ({
  id,
  title: `« ${id} »`,
  workspace,
  status
})

function handlers(work: string, others: ReturnType<typeof conversation>[] = []) {
  const list = [conversation('c1', work), conversation('w1', '/ailleurs'), ...others]
  return folderPushHandlers(() => ({
    push: new FolderPush(runCommand, { env: ENV }),
    folderOf: (id) => (id === 'w1' ? undefined : list.find((c) => c.id === id)?.workspace),
    conversations: () => list as never
  }))
}

describe('folderPushHandlers (fiche 312)', () => {
  it('état de la branche, puis « Pousser » vers origin/main', async () => {
    const { work, origin } = repo()
    const h = handlers(work)
    expect(await h['changes:pushState']('c1')).toMatchObject({
      branch: 'main',
      upstream: 'origin/main',
      ahead: 1
    })
    expect(await h['changes:push']('c1')).toMatchObject({ ok: true, upstream: 'origin/main' })
    expect(git(origin, 'rev-parse', 'main')).toBe(git(work, 'rev-parse', 'HEAD'))
  })

  it('worktree : pas de « Pousser » ici (Q8)', async () => {
    const { work } = repo()
    const h = handlers(work)
    expect(await h['changes:pushState']('w1')).toBeNull()
    await expect(h['changes:push']('w1')).rejects.toThrow(t('changes.push.error.worktree'))
  })

  it('E1 : un tour dans le dépôt est dit, et la poussée refusée, rien d’envoyé', async () => {
    const { work, origin } = repo()
    const before = git(origin, 'rev-parse', 'main')
    const h = handlers(work, [conversation('b', join(work, 'sous'), 'busy')])
    expect(await h['changes:pushState']('c1')).toMatchObject({ turn: '« b »' })
    await expect(h['changes:push']('c1')).rejects.toThrow(
      t('worktreeCycle.error.turnRunning', { title: '« b »' })
    )
    await expect(
      h['changes:publish']('c1', { remote: 'origin', branch: 'main', confirmed: true })
    ).rejects.toThrow(t('worktreeCycle.error.turnRunning', { title: '« b »' }))
    expect(git(origin, 'rev-parse', 'main')).toBe(before)
  })

  it('arguments vérifiés', async () => {
    const { work } = repo()
    const h = handlers(work)
    await expect(h['changes:push']('')).rejects.toThrow('id')
    await expect(
      h['changes:publish']('c1', { remote: '', branch: 'x' } as { remote: string; branch: string })
    ).rejects.toThrow('remote')
  })
})

describe('busyIn (E1)', () => {
  const list = [
    conversation('c1', '/repo'),
    conversation('fille', '/repo/.worktrees/f', 'busy'),
    { ...conversation('d', '/repo/app', 'busy'), status: 'starting' }
  ]
  it('la conversation elle-même, ou une autre dans le dossier ; un worktree dessous ou un agent qui démarre, non', () => {
    expect(busyIn(list as never, '/repo', 'c1')).toBeUndefined()
    expect(busyIn([{ ...list[0], status: 'busy' }] as never, '/repo', 'c1')?.id).toBe('c1')
    expect(busyIn([...list, conversation('x', '/repo/x', 'busy')] as never, '/repo')?.id).toBe('x')
  })
})

describe('ignoresCase (seconde revue A, 3d)', () => {
  const stat = (files: Record<string, number>) =>
    ((path: string) => {
      const ino = files[path]
      if (ino === undefined) throw new Error('ENOENT')
      return { dev: 1, ino }
    }) as never
  it('même fichier dans l’autre casse : volume insensible ; deux fichiers, ou absent : sensible', () => {
    expect(ignoresCase('/Depot', stat({ '/Depot': 7, '/dEPOT': 7 }))).toBe(true)
    expect(ignoresCase('/Depot', stat({ '/Depot': 7, '/dEPOT': 8 }))).toBe(false)
    expect(ignoresCase('/Depot', stat({ '/Depot': 7 }))).toBe(false)
    expect(ignoresCase('/123', stat({ '/123': 7 }))).toBe(false)
  })
  it('E1 : sur un volume sensible à la casse, `Repo` et `repo` sont deux dossiers', () => {
    const dir = tmp('bob-casse-')
    const upper = join(dir, 'Repo')
    mkdirSync(upper)
    // Sensible à la casse : « repo » est un autre dossier (ou n'existe pas) ; sinon, le même.
    const sensitive = !ignoresCase(upper)
    const list = [conversation('b', join(dir, 'repo'), 'busy')]
    expect(busyIn(list as never, upper)?.id).toBe(sensitive ? undefined : 'b')
  })
})

describe('« Défaire » pendant une poussée (revue B, constat 2)', () => {
  // Crochet `pre-push` lent : script `sh` rendu exécutable (droits Unix, fiche 229).
  it.skipIf(process.platform === 'win32')(
    'attend la fin de la poussée dans la file du dépôt, puis refuse : le commit est publié',
    async () => {
      const { work, origin } = repo()
      const hook = join(work, '.git', 'hooks', 'pre-push')
      const started = join(work, '.git', 'pre-push-started')
      writeFileSync(hook, `#!/bin/sh\ntouch '${started}'\nsleep 2\nexit 0\n`)
      chmodSync(hook, 0o755)
      const head = git(work, 'rev-parse', 'HEAD')
      const cycle = new WorktreeCycle(runCommand)
      const conversations = [conversation('c1', work)]
      const handlers = worktreeHandlers({
        cycle,
        push: new FolderPush(runCommand, {
          env: ENV,
          queue: (cwd, action) => cycle.inRepoQueue(cwd, action)
        }),
        conversations: {
          worktreeOf: () => null,
          workspaceOf: () => work,
          state: () => ({ activeId: 'c1', conversations })
        },
        worktrees: {},
        recentWorkspaces: () => []
      } as unknown as WorktreeCycleDeps)
      const pushing = handlers['changes:push']('c1')
      // La poussée est partie (crochet en cours) : « Défaire » du commit qu'elle publie.
      await vi.waitFor(() => expect(existsSync(started)).toBe(true), { timeout: 10_000 })
      const undo = handlers['changes:undoCommit']('c1', head)
      expect(await pushing).toMatchObject({ ok: true })
      await expect(undo).rejects.toThrow()
      expect(git(work, 'rev-parse', 'HEAD')).toBe(head)
      expect(git(origin, 'rev-parse', 'main')).toBe(head)
    },
    20_000
  )
})
