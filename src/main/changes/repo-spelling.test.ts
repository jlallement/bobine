/**
 * Contre-revue v3 de la fiche 312 : un même dépôt, quelle que soit l'écriture de son chemin (lien
 * symbolique, autre casse sous macOS, mère ouverte par un lien contre ses filles), n'a qu'une file ;
 * rien n'est annoncé « committé en plus » à tort ; le commit dit est celui que la vue a fait.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
// Fiche 316 : les commandes de l'essai passent par le lanceur gardé (barrière, réglages imposés).
import { gitCommand as runCommand } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { ignoresCase } from './folder-busy'
import { madeCommit } from './commit-made'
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
const run: Run = (file, args, options) =>
  runCommand(file, args, { ...options, env: { ...ENV, ...options?.env } })
/** Crochets `sh` rendus exécutables : droits Unix (fiche 229). */
const unix = process.platform !== 'win32'
const linked = (dir: string) => {
  const link = join(tmp('bob-lien-'), 'depot')
  symlinkSync(dir, link)
  return link
}
/** Autre casse du même dossier, seulement sur un volume qui ignore la casse. */
const otherCase = (dir: string): string | undefined =>
  ignoresCase(dir) ? dir.toUpperCase() : undefined

function setup(spelling: (work: string) => string | undefined) {
  const origin = tmp('bob-origin-')
  git(origin, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('bob-work-')
  git(work, 'clone', '-q', origin, '.')
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'init')
  git(work, 'push', '-q', '-u', 'origin', 'main')
  const other = spelling(work) ?? work
  const conversations = [
    { id: 'c1', title: 'A', workspace: work, status: 'ready' },
    { id: 'c2', title: 'B', workspace: other, status: 'ready' }
  ]
  const cycle = new WorktreeCycle(run)
  const handlers = worktreeHandlers({
    cycle,
    conversations: {
      worktreeOf: () => null,
      workspaceOf: (id: string) => conversations.find((c) => c.id === id)?.workspace ?? '',
      state: () => ({ activeId: 'c1', conversations })
    },
    worktrees: {},
    recentWorkspaces: () => []
  } as unknown as WorktreeCycleDeps)
  return { origin, work, other, cycle, handlers }
}

describe('une seule file par dépôt, quelle que soit l’écriture du chemin (contre-revue v3, 1)', () => {
  it('une mère ouverte par un lien et sa fille en worktree partagent la file', async () => {
    const { work, cycle } = setup(() => undefined)
    const daughter = join(tmp('bob-fille-'), 'f')
    git(work, 'worktree', 'add', '-q', '-b', 'fille', daughter)
    const order: string[] = []
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    let inQueue = false
    const first = cycle.inRepoQueue(daughter, async () => {
      inQueue = true
      await gate
      order.push('fille')
    })
    await vi.waitFor(() => expect(inQueue).toBe(true))
    const second = cycle.inRepoQueue(linked(work), async () => {
      order.push('mère')
    })
    // Une action qui n'a pas démarré n'émet rien à attendre : on lui laisse le temps de le faire.
    // eslint-disable-next-line no-restricted-syntax -- vérifier qu'elle attend, pas qu'elle arrive
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(order).toEqual([])
    release()
    await Promise.all([first, second])
    expect(order).toEqual(['fille', 'mère'])
  })
})

describe('« committé en plus » et écriture du chemin (contre-revue v3, 2)', () => {
  it('dossier ouvert dans une autre casse : le fichier coché n’est pas « en plus »', async () => {
    const ctx = setup(otherCase)
    if (ctx.other === ctx.work) return // volume sensible à la casse
    writeFileSync(join(ctx.work, 'c.txt'), 'c\n')
    const done = await ctx.handlers['changes:commit']('c2', {
      message: 'feat: c',
      files: ['c.txt']
    })
    expect(done.extra).toBeUndefined()
  })
})

describe('le commit dit est celui de la vue (contre-revue v3, 4)', () => {
  it.skipIf(!unix)('un crochet post-commit committe derrière : le hash est le nôtre', async () => {
    const { work, handlers } = setup(() => undefined)
    const hook = join(work, '.git', 'hooks', 'post-commit')
    const once = join(work, '.git', 'post-commit-done')
    writeFileSync(
      hook,
      `#!/bin/sh\n[ -e '${once}' ] && exit 0\ntouch '${once}'\necho x > x.txt\ngit add x.txt\ngit commit -qm 'chore: from hook'\n`
    )
    chmodSync(hook, 0o755)
    const before = git(work, 'rev-parse', 'HEAD')
    writeFileSync(join(work, 'b.txt'), 'b\n')
    const done = await handlers['changes:commit']('c1', { message: 'feat: b', files: ['b.txt'] })
    expect(git(work, 'rev-parse', `${done.hash}^`)).toBe(before)
    expect(git(work, 'log', '-1', '--format=%s', done.hash)).toBe('feat: b')
  })

  it('la tête d’avant introuvable sur la lignée de HEAD : le commit dit est HEAD (contre-revue v4)', async () => {
    const { work } = setup(() => undefined)
    const head = git(work, 'rev-parse', 'HEAD')
    const gitIn = (args: string[]) => run('git', args, { cwd: work })
    // Une tête d'avant qui n'est le parent d'aucun commit de la lignée : la tête a bougé avant le
    // commit (un autre a committé entre la lecture et le nôtre).
    expect(await madeCommit(gitIn, '0'.repeat(40), [], head)).toMatchObject({ hash: head })
  })
})
