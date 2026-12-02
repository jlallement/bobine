/**
 * Fiche 316, revue finale B du 316 intégré (R1 à R5, risque résiduel) : toute poussée de l'app a la
 * même forme, exigée par la barrière — options de poussée du dépôt vidées, la branche seule (ni
 * étiquettes, ni sous-modules poussés), distant configuré nommé après `--`, refspec explicite sans
 * `+`. En vrai git, distants `--bare` locaux, configuration globale isolée.
 */
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { assertAllowed, CommandRefused, pushBranch, pushCurrentBranch } from './command-guard'
import { gitCommand } from './git-queue'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'push-316-cfg-')))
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

/** Un dépôt de travail et son distant `--bare`, une étiquette annotée locale jamais poussée. */
function world() {
  const bare = tmp('push-316-bare-')
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp('push-316-work-')
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-qm', 'a')
  git(work, 'remote', 'add', 'origin', bare)
  git(work, 'push', '-q', 'origin', 'main')
  git(work, 'tag', '-a', 'v-secret', '-m', 'étiquette locale')
  return { bare, work }
}
const launch = (cwd: string, args: string[]) => gitCommand('git', args, { cwd, timeoutMs: 30_000 })
const remoteHas = (bare: string, ref: string) => {
  try {
    git(bare, 'rev-parse', '--verify', '--quiet', ref)
    return true
  } catch {
    return false
  }
}

describe('une seule forme de poussée, exigée par la barrière (revue finale B)', () => {
  it('R1 : « Ouvrir une PR » ne transmet pas les `push.pushOption` du dépôt (GitLab)', async () => {
    const { bare, work } = world()
    git(bare, 'config', 'receive.advertisePushOptions', 'true')
    mkdirSync(join(bare, 'hooks'), { recursive: true })
    const hook = join(bare, 'hooks', 'pre-receive')
    const log = join(bare, 'options.log')
    writeFileSync(
      hook,
      `#!/bin/sh\ni=0\nwhile [ $i -lt "\${GIT_PUSH_OPTION_COUNT:-0}" ]; do eval echo "\\$GIT_PUSH_OPTION_$i" >> '${log}'; i=$((i+1)); done\nexit 0\n`
    )
    chmodSync(hook, 0o755)
    for (const option of [
      'merge_request.create',
      'merge_request.remove_source_branch',
      'merge_request.merge_when_pipeline_succeeds'
    ]) {
      git(work, 'config', '--add', 'push.pushOption', option)
    }
    git(work, 'switch', '-q', '-c', 'bobine/z')
    const pushed = await launch(work, pushBranch('origin', 'bobine/z'))
    expect(pushed.code).toBe(0)
    expect(remoteHas(bare, 'refs/heads/bobine/z')).toBe(true)
    expect(existsSync(log) ? readFileSync(log, 'utf8') : '').toBe('')
  })

  it('R1 : sans `-c push.pushOption=` vide, la barrière refuse toute poussée', () => {
    const own = 'refs/heads/bobine/z:refs/heads/bobine/z'
    const only = [
      '--porcelain',
      '--no-follow-tags',
      '--recurse-submodules=check',
      '--receive-pack=git-receive-pack'
    ]
    expect(() => assertAllowed('git', ['push', ...only, '-u', '--', 'origin', own])).toThrow(
      CommandRefused
    )
    // L'ancienne forme de « Ouvrir une PR » : refusée, même avec les options vidées.
    expect(() =>
      assertAllowed('git', ['-c', 'push.pushOption=', 'push', '-u', 'origin', own])
    ).toThrow(CommandRefused)
    expect(() =>
      assertAllowed('git', ['-c', 'push.pushOption=', 'push', ...only, '-u', '--', 'origin', own])
    ).not.toThrow()
    expect(pushBranch('origin', 'bobine/z')).toEqual(pushCurrentBranch('origin', 'bobine/z', true))
  })

  it('R2 : avec `push.followTags`, l’étiquette annotée ne part pas avec la branche', async () => {
    const { bare, work } = world()
    git(work, 'config', 'push.followTags', 'true')
    git(work, 'switch', '-q', '-c', 'bobine/y')
    expect((await launch(work, pushBranch('origin', 'bobine/y'))).code).toBe(0)
    expect(remoteHas(bare, 'refs/heads/bobine/y')).toBe(true)
    expect(git(bare, 'tag')).toBe('')
  })

  it('R5 : après `--`, ni chemin ni URL ; un nom qui n’est pas un distant configuré est refusé', async () => {
    const own = 'refs/heads/main:refs/heads/main'
    const form = (remote: string) => [
      '-c',
      'push.pushOption=',
      'push',
      '--porcelain',
      '--no-follow-tags',
      '--recurse-submodules=check',
      '--receive-pack=git-receive-pack',
      '--',
      remote,
      own
    ]
    for (const remote of ['/tmp/autre.git', './autre', '../autre', 'a..b', 'C:\\autre', '.']) {
      expect(() => assertAllowed('git', form(remote)), remote).toThrow(CommandRefused)
    }
    // Un nom que la barrière seule ne peut pas juger : le lanceur vérifie qu'il est configuré.
    const { bare, work } = world()
    const other = tmp('push-316-autre-')
    git(other, 'init', '-q', '--bare', '-b', 'main')
    git(work, 'commit', '-q', '--allow-empty', '-m', 'b')
    await expect(launch(work, form('inconnu'))).rejects.toThrow(CommandRefused)
    expect(git(bare, 'rev-parse', 'main')).not.toBe(git(work, 'rev-parse', 'main'))
    expect((await launch(work, form('origin'))).code).toBe(0)
    expect(git(bare, 'rev-parse', 'main')).toBe(git(work, 'rev-parse', 'main'))
  })
})
