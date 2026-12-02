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
  renameSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { pushAction } from '@shared/git-push'
import { gitCommand, queuedGit } from '../git/git-queue'
import { FolderPush } from './folder-push'
import { pushRedirection } from './push-redirect'
import { leftovers, purge, purgeLeftovers, PURGE_PREFIX } from './worktree-purge'
import { Worktrees } from './worktrees'
import type { Run } from '../simulator/run'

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

describe('revues A et C de l’incrément 3 (I1, H1)', () => {
  /** Un worktree verrouillé, un fichier indexé dedans. */
  function locked(root: string) {
    const path = join(root, '.worktrees', 'w1')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/w1', path)
    writeFileSync(join(path, 'travail.txt'), 'non commité, unique\n')
    git(path, 'add', 'travail.txt')
    git(root, 'worktree', 'lock', path)
    return path
  }

  it('I1 : un worktree verrouillé resté de côté (renommage retour raté) n’est jamais effacé', async () => {
    const root = repo()
    const path = locked(root)
    const aside = join(root, '.worktrees', `${PURGE_PREFIX}w1-abcd`)
    renameSync(path, aside)
    mkdirSync(path) // le chemin d'origine recréé : le renommage retour a échoué
    expect(await purge(gitAt, root, aside, erase)).toBe(false)
    expect(existsSync(join(aside, 'travail.txt'))).toBe(true)
    expect(git(root, 'worktree', 'list', '--porcelain')).toContain('locked')
  })

  it('H1 : « Nettoyer » d’un worktree verrouillé et reprises simultanées : rien d’effacé', async () => {
    const root = repo()
    const path = locked(root)
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    const info = { root, path, branch: 'bobine/w1', base: git(root, 'rev-parse', 'HEAD') }
    const done = await Promise.allSettled([
      worktrees.remove(info, { by: 'c1', seen: (await worktrees.status(info)).print ?? '' }),
      worktrees.purgeLeftovers(root),
      worktrees.purgeLeftovers(root)
    ])
    expect(done[0]?.status).toBe('rejected')
    expect(existsSync(join(path, 'travail.txt'))).toBe(true)
    expect(git(path, 'status', '--porcelain')).toBe('A  travail.txt')
  })

  it('C : un renommage retour raté est dit, jamais avalé ; le dossier reste visible et refusé', async () => {
    const root = repo()
    const path = locked(root)
    // Le chemin d'origine se remplit pendant la fenêtre de mise de côté : le retour échoue.
    const blocking: Run = (file, args, options) => {
      if (args.includes('remove') && args.includes(path)) {
        mkdirSync(path, { recursive: true })
        writeFileSync(join(path, 'occupe.txt'), 'x\n')
      }
      return gitCommand(file, args, options)
    }
    const worktrees = new Worktrees(queuedGit(blocking), 'git', { held: () => [] })
    const info = { root, path, branch: 'bobine/w1', base: git(root, 'rev-parse', 'HEAD') }
    await expect(
      worktrees.remove(info, { by: 'c1', seen: (await worktrees.status(info)).print ?? '' })
    ).rejects.toThrow(/verrouillé et n’a pas pu revenir/)
    const [left] = await worktrees.leftoverPurges(root)
    expect(left?.block).toBe('registered')
    expect(existsSync(join(left?.path ?? '', 'travail.txt'))).toBe(true)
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
