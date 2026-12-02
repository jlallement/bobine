/**
 * Revue A v4 de la fiche 316 (`attaque-v4.test.ts`) : une poussée sans refspec explicite prend sa
 * destination, et son `+`, dans `remote.<distant>.push` (posable par l'agent dans `.git/config`, ou
 * par la configuration globale). La poussée de l'app nomme donc toujours `src:dst`, sans `+`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { assertAllowed, CommandRefused, pushBranch } from './command-guard'
import { gitCommand } from './git-queue'

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'v4a-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const temp = (p: string) => realpathSync(mkdtempSync(join(tmpdir(), p)))
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const at = (bare: string, ref: string) => {
  try {
    return git(bare, 'rev-parse', '--verify', '--quiet', ref)
  } catch {
    return ''
  }
}
function world() {
  const bare = temp('v4a-bare-')
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  const root = temp('v4a-root-')
  git(root, 'init', '-q', '-b', 'main')
  for (const f of ['a', 'b']) {
    writeFileSync(join(root, f), f)
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', f)
  }
  git(root, 'remote', 'add', 'origin', bare)
  git(root, 'push', '-q', 'origin', 'main')
  // La branche de Bobine part d'un commit plus ancien : sa poussée sur main serait un recul.
  git(root, 'switch', '-q', '-c', 'bobine/x', 'HEAD~1')
  writeFileSync(join(root, 'c'), 'c')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'c')
  return { bare, root }
}

describe('revue A v4 : la poussée de l’app nomme sa destination', () => {
  it('remote.origin.push hostile dans le dépôt : main du distant intact, bobine/x poussée', async () => {
    const w = world()
    const before = at(w.bare, 'refs/heads/main')
    git(w.root, 'config', 'remote.origin.push', '+refs/heads/bobine/x:refs/heads/main')
    const r = await gitCommand('git', pushBranch('origin', 'bobine/x'), { cwd: w.root })
    expect(r.code, r.stderr).toBe(0)
    expect(at(w.bare, 'refs/heads/main')).toBe(before)
    expect(at(w.bare, 'refs/heads/bobine/x')).toBe(at(w.root, 'refs/heads/bobine/x'))
    // `-u` garde son effet : la branche suit sa jumelle du distant.
    expect(git(w.root, 'config', '--get', 'branch.bobine/x.merge')).toBe('refs/heads/bobine/x')
  })

  it('la même chose par la configuration globale : main du distant intact', async () => {
    const w = world()
    const before = at(w.bare, 'refs/heads/main')
    const g = join(temp('v4a-g-'), 'gc')
    writeFileSync(g, '[remote "origin"]\n\tpush = +refs/heads/bobine/x:refs/heads/main\n')
    const r = await gitCommand('git', pushBranch('origin', 'bobine/x'), {
      cwd: w.root,
      env: { ...process.env, GIT_CONFIG_GLOBAL: g }
    })
    expect(r.code, r.stderr).toBe(0)
    expect(at(w.bare, 'refs/heads/main')).toBe(before)
  })

  it('la barrière n’accepte qu’une poussée à refspec explicite, sans `+`, vers la même branche', () => {
    const b = 'bobine/x'
    expect(pushBranch('origin', b)).toEqual([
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
      `refs/heads/${b}:refs/heads/${b}`
    ])
    for (const args of [
      ['push', '-u', 'origin', b],
      ['push', '-u', 'origin', `+refs/heads/${b}:refs/heads/${b}`],
      ['push', '-u', 'origin', `refs/heads/${b}:refs/heads/main`],
      ['push', '-u', 'origin', `refs/heads/${b}:refs/heads/bobine/y`],
      ['push', '-u', 'origin', `:refs/heads/${b}`],
      ['--git-dir', '/x', 'status'],
      ['--exec-path=/x', 'status'],
      ['--namespace', 'x', 'status'],
      ['-c', 'core.sshCommand=x', 'status'],
      ['-c', 'credential.helper=!x', 'status'],
      ['-c', 'protocol.ext.allow=always', 'status'],
      ['-c', 'url./tmp/x.pushInsteadOf=/y', 'status'],
      ['-c', 'remote.origin.push=+refs/heads/bobine/x:refs/heads/main', 'status']
    ]) {
      expect(() => assertAllowed('git', args), args.join(' ')).toThrow(CommandRefused)
    }
  })
})
