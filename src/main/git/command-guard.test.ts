/**
 * Barrière à l'exécution (fiche 316, ADR-0084, revue A D7) : chaque contournement trouvé par la
 * revue est refusé avant de rien lancer ; les commandes de l'app passent.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Run } from '../simulator/run'
import { assertAllowed, CommandRefused, guarded } from './command-guard'
import { gitCommand } from './git-queue'

const refused = (file: string, args: string[]) => () => assertAllowed(file, args)
const PUSH = 'push'
const branch = 'bobine/20261201-1200-abcd'

describe('barrière à l’exécution : rien n’est supprimé ni forcé sur un distant', () => {
  it('les contournements de la revue A sont tous refusés', () => {
    const spec = ':' + branch
    const args = ['push', '-u', 'origin', branch]
    for (const [file, list] of [
      ['git', ['push', '-uf', 'origin', branch]],
      ['git', ['push', '--del', 'origin', branch]],
      ['git', ['push', '--delete', 'origin', branch]],
      ['git', ['push', '--force', 'origin', branch]],
      ['git', ['push', '--force-with-lease', 'origin', branch]],
      ['git', ['push', '--mirror', 'origin']],
      ['git', ['push', '--prune', 'origin']],
      ['git', ['-c', 'alias.publish=push --force', 'publish', 'origin', branch]],
      ['git', ['-c', 'alias.publish=push --del', 'publish', 'origin', branch]],
      ['git', ['-calias.p=push -f', 'p', 'origin', branch]],
      ['git', [PUSH, '--force', 'origin', branch]],
      ['git', ['push', 'origin', spec]],
      ['git', ['push', '-u', 'origin', `+${branch}`]],
      ['git', ['push', '-u', 'origin', 'main']],
      ['git', ['push', '-u', 'origin', `${branch}:main`]],
      ['git', [...args, '--force']],
      ['git', ['send-pack', 'origin', branch]],
      ['git', ['-C', '/x', 'push', '--force', 'origin', branch]],
      ['git', ['remote', 'prune', 'origin']],
      ['gh', ['api', '-X', 'DELETE', `repos/{owner}/{repo}/git/refs/heads/${branch}`]],
      ['gh', ['api', '-XDELETE', 'repos/o/r/git/refs/heads/x']],
      ['gh', ['api', '--method=DELETE', 'repos/o/r/git/refs/heads/x']],
      ['gh', ['api', 'repos/o/r/git/refs', '-f', 'sha=0']],
      ['gh', ['repo', 'sync', '--force']],
      ['gh', ['pr', 'merge', '1', '--squash', '--delete-branch']],
      ['gh', ['pr', 'merge', '1', '--squash', '-d']],
      ['gh', ['pr', 'close', '1', '--delete-branch']],
      ['glab', ['mr', 'create', '--remove-source-branch']],
      ['glab', ['mr', 'merge', '1']],
      // Git light (ADR-0085) : même les anciennes formes en lecture sont refusées.
      ['gh', ['auth', 'status']],
      ['gh', ['pr', 'view', branch, '--json', 'url']],
      ['glab', ['auth', 'status', '--hostname', 'gitlab.com']],
      ['/opt/homebrew/bin/gh', ['--version']],
      // Git light (ADR-0085) : plus aucune poussée ni lecture du distant, même sous l'ancienne forme.
      [
        'git',
        [
          '-c',
          'push.pushOption=',
          'push',
          '--porcelain',
          '--no-follow-tags',
          '--recurse-submodules=check',
          '--receive-pack=git-receive-pack',
          '-u',
          '--',
          'origin',
          `refs/heads/${branch}:refs/heads/${branch}`
        ]
      ],
      ['git', ['fetch', '--quiet', '--no-tags', 'origin', 'a'.repeat(40)]],
      ['git', ['fetch', 'origin']]
    ] as const) {
      expect(refused(file, [...list]), `${file} ${list.join(' ')}`).toThrow(CommandRefused)
    }
  })

  it('les commandes de l’app passent', () => {
    for (const [file, list] of [
      ['git', ['status', '--porcelain']],
      ['git', ['-c', 'user.name=t', 'commit', '-m', 'x']],
      ['git', ['add', '-A', '--', 'a.txt']],
      ['git', ['worktree', 'add', '-b', branch, '/r/.worktrees/w', 'abc']],
      ['git', ['worktree', 'list', '--porcelain']],
      ['git', ['worktree', 'remove', '/r/.worktrees/w']],
      ['git', ['branch', '-d', branch]],
      ['git', ['branch', '--list', 'bobine/*', '--format=%(refname:short)']],
      ['git', ['branch', '--contains', 'abc']],
      ['git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]],
      ['git', ['symbolic-ref', '--quiet', '--short', 'HEAD']],
      ['node', ['-e', 'push --force']]
    ] as const) {
      expect(refused(file, [...list]), `${file} ${list.join(' ')}`).not.toThrow()
    }
  })

  it('le lanceur gardé ne lance jamais une commande refusée', async () => {
    const spawn = vi.fn<Run>(async () => ({ code: 0, stdout: Buffer.alloc(0), stderr: '' }))
    const run = guarded(spawn)
    await expect(
      Promise.resolve().then(() => run('git', ['push', '--del', 'o', 'b'], {}))
    ).rejects.toThrow(CommandRefused)
    expect(spawn).not.toHaveBeenCalled()
    await run('git', ['status'], {})
    expect(spawn).toHaveBeenCalledTimes(1)
  })

  it('le lanceur de git de l’app est gardé', async () => {
    await expect(
      Promise.resolve().then(() => gitCommand('git', ['push', '--force', 'origin', branch], {}))
    ).rejects.toThrow(CommandRefused)
  })
})

describe('git light : ce que Bobine ne fait plus est refusé (fiche 329, ADR-0085)', () => {
  it('fusion, mise de côté, retours en arrière, forçages et effacements de branche : refusés', () => {
    for (const list of [
      ['merge', '--no-ff', branch],
      ['stash', 'push', '-u'],
      ['stash', 'list'],
      ['reset', '--hard', 'HEAD~1'],
      ['checkout', 'main'],
      ['update-ref', 'refs/heads/main', 'a'.repeat(40)],
      ['commit', '--amend', '-m', 'x'],
      ['branch', '-D', branch],
      ['branch', '-d', '-f', branch],
      ['branch', '--delete', '--force', branch],
      ['branch', '-m', branch, 'autre'],
      ['branch', '-f', 'main', 'abc'],
      ['branch', 'nouvelle'],
      ['worktree', 'remove', '--force', '/r/.worktrees/w'],
      ['worktree', 'remove', '-f', '/r/.worktrees/w'],
      ['worktree', 'prune'],
      ['worktree', 'move', '/a', '/b'],
      ['worktree', 'add', '--force', '-b', branch, '/r/w', 'abc'],
      ['symbolic-ref', '--delete', 'HEAD'],
      ['symbolic-ref', 'HEAD', 'refs/heads/main'],
      ['symbolic-ref', '-m', 'x', 'HEAD', 'refs/heads/main'],
      ['remote', '-v'],
      ['remote', 'get-url', 'origin']
    ]) {
      expect(() => assertAllowed('git', list), list.join(' ')).toThrow(CommandRefused)
    }
  })
})
