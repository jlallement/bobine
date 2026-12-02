/**
 * Revue finale B 2 de la 316 (F2, F3). F2 : les `GIT_*` de l'environnement qui changent le dépôt ou
 * les références (`GIT_DIR`, `GIT_NAMESPACE`…) ne suivent plus les commandes de l'app — une liste
 * blanche garde le reste (configuration, identité, connexion). F3 : la barrière reconnaît git sous
 * tous ses noms (`git.exe`, `git.cmd`, `GIT.BAT`), pour toutes ses vérifications. Vrai git, distants
 * `--bare` locaux ; l'environnement du processus est remis après chaque essai.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { FolderPush } from '../changes/folder-push'
import { assertAllowed, CommandRefused, guarded } from './command-guard'
import { gitCommand, gitEnv } from './git-queue'
import type { Run } from '../simulator/run'

const dirs: string[] = []
const saved = { ...process.env }
afterEach(() => {
  process.env = { ...saved }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'env-316-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
  Object.assign(saved, process.env)
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...saved }
  }).trim()
const tmp = (prefix: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  dirs.push(dir)
  return dir
}

/** Un dépôt et son distant, avec une branche à publier. */
function world(name: string) {
  const bare = tmp(`env-316-${name}-bare-`)
  git(bare, 'init', '-q', '--bare', '-b', 'main')
  const work = tmp(`env-316-${name}-`)
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, `${name}.txt`), `${name}\n`)
  git(work, 'add', '.')
  git(work, 'commit', '-qm', name)
  git(work, 'remote', 'add', 'origin', bare)
  return { bare, work }
}
const refs = (bare: string) => git(bare, 'for-each-ref', '--format=%(refname)')

describe('F2 : `GIT_*` qui changent le dépôt ou les références, retirées', () => {
  it('« Publier » avec `GIT_DIR` vers un autre dépôt : c’est bien ce dépôt-ci qui part', async () => {
    const mine = world('moi')
    const other = world('autre')
    process.env['GIT_DIR'] = join(other.work, '.git')
    const push = new FolderPush(gitCommand)
    const outcome = await push.publish(mine.work, {
      remote: 'origin',
      branch: 'main',
      confirmed: true
    })
    expect(outcome.ok).toBe(true)
    expect(refs(mine.bare)).toBe('refs/heads/main')
    expect(refs(other.bare)).toBe('')
    expect(git(mine.bare, 'log', '-1', '--format=%s', 'main')).toBe('moi')
  })

  it('« Publier » avec `GIT_NAMESPACE` : la branche arrive sous `refs/heads`, pas ailleurs', async () => {
    const { bare, work } = world('ns')
    process.env['GIT_NAMESPACE'] = 'piege'
    const push = new FolderPush(gitCommand)
    const outcome = await push.publish(work, { remote: 'origin', branch: 'main', confirmed: true })
    expect(outcome.ok).toBe(true)
    expect(refs(bare)).toBe('refs/heads/main')
  })

  it('liste blanche : configuration, identité et connexion gardées ; le reste retiré', () => {
    const env = gitEnv(
      {
        GIT_CONFIG_GLOBAL: '/g',
        GIT_AUTHOR_NAME: 'a',
        GIT_SSH_COMMAND: 'ssh -i k',
        GIT_ASKPASS: '/p',
        GIT_DIR: '/x',
        GIT_WORK_TREE: '/x',
        GIT_COMMON_DIR: '/x',
        GIT_INDEX_FILE: '/x',
        GIT_OBJECT_DIRECTORY: '/x',
        GIT_ALTERNATE_OBJECT_DIRECTORIES: '/x',
        GIT_NAMESPACE: 'n',
        GIT_PREFIX: 'p',
        GIT_EXEC_PATH: '/x',
        GIT_CONFIG_COUNT: '1',
        git_dir: '/x',
        PATH: '/bin'
      },
      'posix'
    )
    for (const kept of ['GIT_CONFIG_GLOBAL', 'GIT_AUTHOR_NAME', 'GIT_SSH_COMMAND', 'GIT_ASKPASS']) {
      expect(env[kept], kept).toBeDefined()
    }
    for (const gone of [
      'GIT_DIR',
      'GIT_WORK_TREE',
      'GIT_COMMON_DIR',
      'GIT_INDEX_FILE',
      'GIT_OBJECT_DIRECTORY',
      'GIT_ALTERNATE_OBJECT_DIRECTORIES',
      'GIT_NAMESPACE',
      'GIT_PREFIX',
      'GIT_EXEC_PATH',
      'GIT_CONFIG_COUNT',
      'git_dir'
    ]) {
      expect(env[gone], gone).toBeUndefined()
    }
    expect(env['PATH']).toBe('/bin')
  })
})

describe('F2 sous Windows : `core.longpaths` ajouté après le filtre (revue B du plan)', () => {
  it('les `GIT_CONFIG_*` de Bobine restent ; ceux de l’environnement, non', () => {
    const env = gitEnv(
      {
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'alias.st',
        GIT_CONFIG_VALUE_0: '!sh',
        PATH: 'C:\\'
      },
      'windows'
    )
    const pairs = Array.from({ length: Number(env['GIT_CONFIG_COUNT']) }, (_, i) => [
      env[`GIT_CONFIG_KEY_${i}`],
      env[`GIT_CONFIG_VALUE_${i}`]
    ])
    expect(pairs).toContainEqual(['core.longpaths', 'true'])
    expect(pairs.flat()).not.toContain('alias.st')
    expect(pairs.flat()).not.toContain('!sh')
  })
})

describe('F3 : git sous tous ses noms, pour toutes les vérifications', () => {
  it('`git.cmd`, `GIT.EXE`, `git.bat` : la barrière les garde comme git', () => {
    for (const file of ['git.cmd', 'C:\\Git\\cmd\\GIT.EXE', '/usr/bin/git.bat']) {
      expect(() => assertAllowed(file, ['worktree', 'prune']), file).toThrow(CommandRefused)
    }
  })

  it('`git.cmd` : le distant d’une poussée doit être configuré, comme pour `git`', async () => {
    const calls: string[][] = []
    const fake: Run = async (_file, args) => {
      calls.push([...args])
      return { code: 1, stdout: Buffer.alloc(0), stderr: '' }
    }
    const push = [
      '-c',
      'push.pushOption=',
      'push',
      '--porcelain',
      '--no-follow-tags',
      '--recurse-submodules=check',
      '--receive-pack=git-receive-pack',
      '--',
      'inconnu',
      'refs/heads/main:refs/heads/main'
    ]
    await expect(guarded(fake)('C:\\Git\\cmd\\git.cmd', push, {})).rejects.toThrow(CommandRefused)
    // Seule la lecture de la configuration est partie, jamais la poussée.
    expect(calls).toEqual([['-c', 'push.pushOption=', 'config', '--get', 'remote.inconnu.url']])
  })
})
