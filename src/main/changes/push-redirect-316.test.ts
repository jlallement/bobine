/**
 * Fiche 316, revue finale B du 316 intégré : R3 (« Ouvrir une PR » refuse une poussée que
 * `pushurl` ou `pushInsteadOf` envoient ailleurs), R4 (le nom complet de la branche, jamais
 * `heads/x` quand une étiquette `x` existe) et le risque résiduel (`remote.<r>.receivepack` : la
 * poussée lancerait un programme du dépôt, refusée avec la commande à copier). Vrai git, distants
 * `--bare` locaux, faux `gh` ; aucune poussée vers le réseau.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
import { gitCommand, queuedGit } from '../git/git-queue'
import { checkout } from './branch-checkout'
import { FolderPush } from './folder-push'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'redirect-316-cfg-')))
  writeFileSync(
    join(home, 'gitconfig'),
    '[user]\n\tname = t\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n'
  )
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tmp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}
const run = queuedGit(gitCommand)

function world() {
  const bare = tmp('redirect-316-bare-')
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('redirect-316-work-')
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'a')
  git(work, 'config', 'maintenance.auto', 'false')
  git(work, 'remote', 'add', 'origin', bare)
  git(work, 'push', '-q', '-u', 'origin', 'main')
  return { bare, work }
}
const remoteRefs = (bare: string) => git(bare, 'for-each-ref', '--format=%(refname) %(objectname)')

describe('R4 : le nom complet de la branche', () => {
  it('« Publier » : une étiquette `x` ne change pas la branche publiée en `heads/x`', async () => {
    const { bare, work } = world()
    git(work, 'switch', '-q', '-c', 'x')
    git(work, 'tag', 'x')
    // L'agent a aussi créé une branche `heads/x` (celle que `--short` désignerait).
    git(work, 'update-ref', 'refs/heads/heads/x', 'HEAD')
    const push = new FolderPush(run)
    const state = await push.state(work)
    expect(state?.branch).toBe('x')
    const action = pushAction(state)
    expect(action).toMatchObject({ kind: 'publish', branch: 'x' })
    if (action.kind !== 'publish') return
    const outcome = await push.publish(work, { remote: 'origin', branch: 'x' })
    expect(outcome.ok).toBe(true)
    expect(remoteRefs(bare)).toContain('refs/heads/x ')
    expect(remoteRefs(bare)).not.toContain('refs/heads/heads/x')
  })

  it('worktree : une étiquette du nom de la branche de Bobine ne la fait pas « changée »', async () => {
    const { work } = world()
    const { workspace: _w, ...worktree } = await new Worktrees(run, 'git', {
      held: () => []
    }).create(work)
    git(work, 'tag', worktree.branch)
    const gitIn = {
      cwd: worktree.path,
      run: (args: string[]) => run('git', args, { cwd: worktree.path }),
      exec: async (args: string[]) =>
        (await run('git', args, { cwd: worktree.path })).stdout.toString('utf8').trim()
    }
    const found = await checkout(gitIn, { worktree })
    expect(found.moved).toBeUndefined()
    expect(found.target.worktree.branch).toBe(worktree.branch)
  })
})

describe('`remote.<r>.receivepack` : refusé, avec la commande à copier', () => {
  it('« Pousser » : pas de bouton, la clé nommée ; demandée quand même, rien n’est lancé', async () => {
    const { bare, work } = world()
    git(work, 'commit', '-q', '--allow-empty', '-m', 'b')
    const mark = join(tmp('redirect-316-mark-'), 'lance')
    git(work, 'config', 'remote.origin.receivepack', `touch '${mark}'; git-receive-pack`)
    const push = new FolderPush(run)
    const state = await push.state(work)
    expect(state?.redirected).toBe(true)
    expect(state?.configPush).toMatchObject({ unsafe: true, key: 'remote.origin.receivepack' })
    expect(state?.configPush?.command).toContain('git push')
    const before = remoteRefs(bare)
    const outcome = await push.push(work)
    expect(outcome.ok).toBe(false)
    expect(existsSync(mark)).toBe(false)
    expect(remoteRefs(bare)).toBe(before)
  })
})

describe('R3 : « Ouvrir une PR » vérifie où part la poussée', () => {
  async function prWorld() {
    const { bare, work } = world()
    // L'adresse que la forge reconnaît ; la poussée, relevée, ne part jamais vers le réseau.
    git(work, 'remote', 'set-url', 'origin', 'https://github.com/exemple/depot.git')
    const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
      work
    )
    writeFileSync(join(worktree.path, 'b.txt'), 'b\n')
    git(worktree.path, 'add', '.')
    git(worktree.path, 'commit', '-qm', 'b')
    const target: CycleTarget = { id: 'A', title: 'A', workspace, worktree }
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
    return { bare, work, target, cycle, sent }
  }
  const pushes = (sent: string[]) => sent.filter((line) => line.includes(' push '))

  it('sans redirection : la poussée part (témoin)', async () => {
    const { target, cycle, sent } = await prWorld()
    await cycle.pullRequest(target, { title: 't', body: '' })
    expect(pushes(sent)).toHaveLength(1)
  })

  for (const [name, setup] of [
    ['pushurl', (w: string) => git(w, 'config', 'remote.origin.pushurl', '/tmp/ailleurs.git')],
    [
      'pushInsteadOf',
      (w: string) =>
        git(
          w,
          'config',
          'url./tmp/ailleurs.git.pushInsteadOf',
          'https://github.com/exemple/depot.git'
        )
    ],
    [
      'receivepack',
      (w: string) => git(w, 'config', 'remote.origin.receivepack', 'touch /tmp/x; git-receive-pack')
    ]
  ] as const) {
    it(`${name} : refusé, rien n’est poussé ; une commande seulement si elle est juste`, async () => {
      const { work, target, cycle, sent } = await prWorld()
      setup(work)
      const refused = await cycle.pullRequest(target, { title: 't', body: '' }).then(
        () => '',
        (error: Error) => error.message
      )
      if (name === 'receivepack')
        expect(refused).toMatch(/git push -u -- origin refs\/heads\/bobine\//)
      // Recette 1.4 (3) : `git push` suivrait encore une autre adresse ; aucune commande.
      else expect(refused).toMatch(/autre adresse/)
      if (name !== 'receivepack') expect(refused).not.toContain('git push -u')
      expect(pushes(sent)).toEqual([])
    })
  }
})
