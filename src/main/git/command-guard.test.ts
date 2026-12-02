/**
 * Barrière à l'exécution (fiche 316, ADR-0084, revue A D7) : chaque contournement trouvé par la
 * revue est refusé avant de rien lancer ; les commandes de l'app passent.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Run } from '../simulator/run'
import { assertAllowed, CommandRefused, guarded, pushBranch } from './command-guard'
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
      ['glab', ['mr', 'merge', '1']]
    ] as const) {
      expect(refused(file, [...list]), `${file} ${list.join(' ')}`).toThrow(CommandRefused)
    }
  })

  it('les commandes de l’app passent', () => {
    for (const [file, list] of [
      ['git', pushBranch('origin', branch)],
      ['git', ['status', '--porcelain']],
      ['git', ['-c', 'user.name=t', 'commit', '-m', 'x']],
      ['git', ['stash', 'push', '--include-untracked', '-m', 'bobine']],
      ['git', ['fetch', '--quiet', '--no-tags', 'origin', 'a'.repeat(40)]],
      ['gh', ['auth', 'status']],
      ['gh', ['pr', 'view', branch, '--json', 'url']],
      ['gh', ['pr', 'create', '--base', 'main', '--head', branch, '--title', 't', '--body', 'b']],
      ['gh', ['pr', 'merge', '1', '--squash', '--match-head-commit', 'a'.repeat(40)]],
      ['gh', ['api', 'repos/{owner}/{repo}/branches/main']],
      ['gh', ['run', 'view', '--job', '1', '--log-failed']],
      ['gh', ['repo', 'view', '--json', 'squashMergeAllowed']],
      ['glab', ['auth', 'status', '--hostname', 'gitlab.com']],
      ['glab', ['mr', 'list', `--source-branch=${branch}`, '--output', 'json']],
      ['node', ['-e', 'push --force']]
    ] as const) {
      expect(refused(file, [...list]), `${file} ${list.join(' ')}`).not.toThrow()
    }
    // Revue finale B (R1, R2) : la seule forme de poussée, options du dépôt vidées.
    expect(pushBranch('origin', branch)).toEqual([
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
    ])
    // Un distant nommé `-f` reste un nom, après `--` (jamais une option) ; le lanceur gardé exige
    // en plus qu'il soit configuré (revue finale B, R5).
    const named = pushBranch('-f', branch)
    expect(named[named.indexOf('--') + 1]).toBe('-f')
    expect(() => pushBranch('/tmp/autre.git', branch)).toThrow(CommandRefused)
    expect(() => pushBranch('origin', 'feature')).toThrow(CommandRefused)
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

describe('`git stash` borné (fiche 316, revue B, P4)', () => {
  const hash = 'a'.repeat(40)
  it('les formes de l’app passent', () => {
    for (const list of [
      ['stash', 'push', '--include-untracked', '-m', 'bobine: before merging bobine/x'],
      [
        'stash',
        'push',
        '--include-untracked',
        '-m',
        'm',
        '--',
        ':(top)',
        ':(exclude,top,literal)a b'
      ],
      ['stash', 'apply', '--index', hash],
      ['stash', 'apply', hash],
      ['stash', 'list', '--format=%H'],
      ['stash', 'drop', '-q', 'stash@{2}'],
      ['--literal-pathspecs', 'stash', 'show', '--name-only', hash]
    ]) {
      expect(() => assertAllowed('git', list), list.join(' ')).not.toThrow()
    }
  })

  it('jamais `clear`, `pop`, ni un `drop` ou un `apply` d’une autre forme', () => {
    for (const list of [
      ['stash', 'clear'],
      ['stash', 'pop'],
      ['stash', 'pop', '--index', hash],
      ['stash'],
      ['stash', 'save', 'x'],
      ['stash', 'branch', 'b'],
      ['stash', 'store', hash],
      ['stash', 'drop'],
      ['stash', 'drop', 'stash@{0}', 'stash@{1}'],
      ['stash', 'drop', hash],
      ['stash', 'apply', 'stash@{0}'],
      ['stash', 'apply', '--quiet', hash],
      ['stash', 'push', '--all', '-m', 'x'],
      ['stash', 'push', '--keep-index'],
      ['-c', 'alias.s=stash clear', 'stash', 'clear']
    ]) {
      expect(() => assertAllowed('git', list), list.join(' ')).toThrow(CommandRefused)
    }
  })
})
