/**
 * Revue finale C 2 de la 316 (G1) et revue A du plan : un effacement interrompu (`.worktrees/
 * .bobine-purge-*`) est repris, et rien d'autre ne part. Refusés : un lien, un dossier que git
 * enregistre comme worktree (ou qui en contient un), un dossier hors du vrai `.worktrees`, un
 * voisin au nom proche. Revue B de l'incrément 2 (P4) : `remote.<r>.vcs` refuse la poussée.
 * Vrai git, dépôts jetables.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
import { gitCommand } from '../git/git-queue'
import { FolderPush } from './folder-push'
import { pushRedirection } from './push-redirect'
import { leftovers, purgeLeftovers, PURGE_PREFIX } from './worktree-purge'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'purge-316-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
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
const gitAt = (cwd: string, args: string[]) => gitCommand('git', args, { cwd })
const erase = (path: string) => Promise.resolve(rmSync(path, { recursive: true, force: true }))

function repo() {
  const root = tmp('purge-316-')
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  mkdirSync(join(root, '.worktrees'))
  return root
}
const aside = (root: string, name: string) => {
  const path = join(root, '.worktrees', `${PURGE_PREFIX}${name}`)
  mkdirSync(join(path, 'node_modules', 'x'), { recursive: true })
  writeFileSync(join(path, 'node_modules', 'x', 'i.js'), 'x\n')
  return path
}

describe('effacements interrompus (revue finale C 2, G1)', () => {
  it('un dossier mis de côté est effacé ; le voisin au nom proche ne bouge pas', async () => {
    const root = repo()
    const left = aside(root, '20261202-1000-ab12-cd34')
    const neighbour = join(root, '.worktrees', 'bobine-purge-20261202-1000-ab12')
    mkdirSync(neighbour)
    const near = join(root, '.worktrees', '.bobine-purgeX')
    mkdirSync(near)
    expect(await leftovers(root)).toEqual([left])
    expect(await purgeLeftovers(gitAt, root, erase)).toEqual([])
    expect(existsSync(left)).toBe(false)
    expect(existsSync(neighbour) && existsSync(near)).toBe(true)
  })

  it('un lien au nom d’un dossier mis de côté : jamais suivi, rien d’effacé', async () => {
    const root = repo()
    const precious = tmp('purge-316-precieux-')
    writeFileSync(join(precious, 'garde.txt'), 'garde\n')
    const link = join(root, '.worktrees', `${PURGE_PREFIX}lien`)
    symlinkSync(precious, link)
    expect(await purgeLeftovers(gitAt, root, erase)).toEqual([link])
    expect(existsSync(join(precious, 'garde.txt'))).toBe(true)
  })

  it('un worktree enregistré sous ce nom, ou à l’intérieur : rien d’effacé', async () => {
    const root = repo()
    const registered = join(root, '.worktrees', `${PURGE_PREFIX}verrouille`)
    git(root, 'worktree', 'add', '-q', '--detach', registered)
    const parent = aside(root, 'parent')
    git(root, 'worktree', 'add', '-q', '--detach', join(parent, 'dedans'))
    const left = await purgeLeftovers(gitAt, root, erase)
    expect(left.sort()).toEqual([parent, registered].sort())
    expect(existsSync(join(registered, 'README.md'))).toBe(true)
    expect(existsSync(join(parent, 'dedans', 'README.md'))).toBe(true)
  })

  it('`.worktrees` est un lien vers ailleurs : rien d’effacé', async () => {
    const root = tmp('purge-316-lien-')
    writeFileSync(join(root, 'README.md'), 'un\n')
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'init')
    const elsewhere = tmp('purge-316-ailleurs-')
    symlinkSync(elsewhere, join(root, '.worktrees'))
    const target = join(elsewhere, `${PURGE_PREFIX}x`)
    mkdirSync(target)
    writeFileSync(join(target, 'garde.txt'), 'garde\n')
    await purgeLeftovers(gitAt, root, erase)
    expect(existsSync(join(target, 'garde.txt'))).toBe(true)
  })
})

describe('`remote.<r>.vcs` (revue B de l’incrément 2, P4)', () => {
  it('la poussée est refusée, la clé nommée', async () => {
    const root = repo()
    const bare = tmp('purge-316-bare-')
    git(bare, 'init', '-q', '--bare', '-b', 'main')
    git(root, 'remote', 'add', 'origin', bare)
    git(root, 'config', 'remote.origin.vcs', 'piege')
    expect(await pushRedirection((args) => gitAt(root, args), 'origin')).toBe('remote.origin.vcs')
    const state = await new FolderPush(gitCommand).state(root)
    expect(pushAction(state)).toMatchObject({ kind: 'manual', key: 'remote.origin.vcs' })
    const outcome = await new FolderPush(gitCommand).publish(root, {
      remote: 'origin',
      branch: 'main',
      confirmed: true
    })
    expect(outcome.ok).toBe(false)
    expect(git(bare, 'for-each-ref')).toBe('')
  })
})
