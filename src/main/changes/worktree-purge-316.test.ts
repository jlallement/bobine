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
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { pushAction } from '@shared/git-push'
import { gitCommand, queuedGit } from '../git/git-queue'
import { FolderPush } from './folder-push'
import { pushRedirection } from './push-redirect'
import { leftovers, purge, purgeBlock, purgeLeftovers, PURGE_PREFIX } from './worktree-purge'
import { configureProcessLaunch } from '../process-launch'
import { nativeGitPath, samePath } from '../git/git-platform'
import { repoQueue } from './repo-queue'
import { oneRowPerWorktree, purgesIn, refuseSetAside } from './worktree-aside-ipc'
import { WorktreeCycle } from './worktree-cycle'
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

  it('I6 (revue A de 3 bis) : le `.git` du dossier mis de côté a disparu : git garde `w1`, rien d’effacé', async () => {
    const root = repo()
    const path = locked(root)
    const aside = join(root, '.worktrees', `${PURGE_PREFIX}w1-abcd`)
    renameSync(path, aside)
    mkdirSync(path)
    rmSync(join(aside, '.git'))
    expect(await purge(gitAt, root, aside, erase)).toBe(false)
    expect(existsSync(join(aside, 'travail.txt'))).toBe(true)
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    expect((await worktrees.leftoverPurges(root))[0]?.block).toBe('registered')
  })

  it('I6 : sans `.git` et sans nom qui se relie à rien : refusé (illisible)', async () => {
    const root = repo()
    const odd = join(root, '.worktrees', `${PURGE_PREFIX}sanstirage`)
    mkdirSync(odd)
    writeFileSync(join(odd, 'garde.txt'), 'garde\n')
    expect(await purge(gitAt, root, odd, erase)).toBe(false)
    expect(existsSync(join(odd, 'garde.txt'))).toBe(true)
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    expect((await worktrees.leftoverPurges(root))[0]?.block).toBe('unreadable')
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
    // Recette 1.4 finale (w1) : un worktree déjà verrouillé est refusé d'avance ; ici le verrou
    // arrive après cette lecture (un autre outil), pendant la fenêtre de mise de côté.
    git(root, 'worktree', 'unlock', path)
    const record = join(root, '.git', 'worktrees', 'w1', 'locked')
    // Le chemin d'origine se remplit pendant la fenêtre de mise de côté : le retour échoue.
    const blocking: Run = (file, args, options) => {
      if (args.includes('remove') && args.includes(path)) {
        writeFileSync(record, 'un autre outil\n')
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

describe('« Nettoyer » un worktree verrouillé (recette 1.4 finale, w1)', () => {
  it('refusé d’avance en une ligne traduite ; rien ne bouge, git l’enregistre toujours', async () => {
    const root = repo()
    const path = join(root, '.worktrees', 'w1')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/w1', path)
    writeFileSync(join(path, 'travail.txt'), 'unique\n')
    git(root, 'worktree', 'lock', '--reason', 'recette', path)
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    const info = { root, path, branch: 'bobine/w1', base: git(root, 'rev-parse', 'HEAD') }
    const refused = worktrees.remove(info, {
      by: 'c1',
      seen: (await worktrees.status(info)).print ?? ''
    })
    await expect(refused).rejects.toThrow(
      /^Worktree verrouillé \(git worktree lock\)\s:\srien n’est effacé\.$/
    )
    expect(existsSync(join(path, 'travail.txt'))).toBe(true)
    expect(await leftovers(root)).toEqual([])
    expect(git(root, 'worktree', 'list', '--porcelain')).toContain('locked recette')
  })
})

describe('« Remettre à sa place » (revue C de 3 bis, J2)', () => {
  function lockedAside(root: string) {
    const path = join(root, '.worktrees', 'w1')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/w1', path)
    writeFileSync(join(path, 'travail.txt'), 'non commité, unique\n')
    git(path, 'add', 'travail.txt')
    git(root, 'worktree', 'lock', path)
    const left = join(root, '.worktrees', `${PURGE_PREFIX}w1-abcd`)
    renameSync(path, left)
    return { path, left }
  }

  it('verrouillé, place libre : remis, git le retrouve, index intact', async () => {
    const root = repo()
    const { path, left } = lockedAside(root)
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    expect(await worktrees.leftoverPurges(root)).toEqual([
      { path: left, block: 'registered', home: path, homeTaken: false }
    ])
    expect(await worktrees.restoreAside(root, left)).toBe('restored')
    expect(existsSync(left)).toBe(false)
    const list = git(root, 'worktree', 'list', '--porcelain')
    // CI Windows : git écrit `C:/…` ; comparé sans casse ni séparateur.
    const listedPaths = list
      .split('\n')
      .filter((line) => line.startsWith('worktree '))
      .map((line) => nativeGitPath(line.slice('worktree '.length)))
    expect(listedPaths.some((p) => samePath(p, path))).toBe(true)
    expect(list).toContain('locked')
    expect(list).not.toContain('prunable')
    expect(git(path, 'status', '--porcelain')).toBe('A  travail.txt')
    expect(git(path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('bobine/w1')
    expect(await worktrees.leftoverPurges(root)).toEqual([])
  })

  it('place prise : rien de déplacé ni d’effacé, la place nommée', async () => {
    const root = repo()
    const { path, left } = lockedAside(root)
    mkdirSync(path)
    writeFileSync(join(path, 'autre.txt'), 'autre\n')
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    expect(await worktrees.leftoverPurges(root)).toEqual([
      { path: left, block: 'registered', home: path, homeTaken: true }
    ])
    expect(await worktrees.restoreAside(root, left)).toBe('taken')
    expect(existsSync(join(left, 'travail.txt'))).toBe(true)
    expect(existsSync(join(path, 'autre.txt'))).toBe(true)
  })

  it('un dossier que git n’enregistre pas : refusé, jamais renommé', async () => {
    const root = repo()
    const left = aside(root, 'libre-ab12')
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', { held: () => [] })
    expect(await worktrees.restoreAside(root, left)).toBe('refused')
    expect(existsSync(left)).toBe(true)
  })
})

describe('une ligne par worktree (revue C de 9017cfab, K2)', () => {
  it('l’enregistrement d’un worktree mis de côté : masqué, « Nettoyer » refusé, rien d’effacé', async () => {
    const root = repo()
    const path = join(root, '.worktrees', '20261001-1400-lock')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/20261001-1400-lock', path)
    writeFileSync(join(path, 'travail.txt'), 'unique\n')
    git(path, 'add', 'travail.txt')
    git(root, 'worktree', 'lock', path)
    const left = join(root, '.worktrees', `${PURGE_PREFIX}20261001-1400-lock-0002`)
    renameSync(path, left)
    const run = queuedGit(gitCommand)
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    const cycle = new WorktreeCycle(run)
    const found = await cycle.orphans([root], new Set())
    expect(found.map((o) => o.path)).toContain(path)
    const asides = await purgesIn(worktrees, [root])
    const rows = oneRowPerWorktree(found, asides)
    expect(rows.map((o) => o.path)).toEqual([left])
    await expect(
      refuseSetAside(worktrees, { root, path, branch: 'bobine/20261001-1400-lock' })
    ).rejects.toThrow(/mis de côté/)
    expect(existsSync(join(left, 'travail.txt'))).toBe(true)
    expect(await worktrees.restoreAside(root, left)).toBe('restored')
    expect(git(path, 'status', '--porcelain')).toBe('A  travail.txt')
  })
})

describe('« Nettoyer » un gros orphelin (revue C, G5)', () => {
  it('mis de côté dans la file, effacé après : la file libre, l’effacement dit « en cours »', async () => {
    const root = repo()
    const path = join(root, '.worktrees', '20261001-1500-gros')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/20261001-1500-gros', path)
    mkdirSync(join(path, 'node_modules', 'x'), { recursive: true })
    writeFileSync(join(path, 'node_modules', 'x', 'i.js'), 'x\n')
    let release: () => void = () => {}
    const held = new Promise<void>((done) => (release = done))
    const slow = async (dir: string) => {
      await held
      rmSync(dir, { recursive: true, force: true })
    }
    const run = queuedGit(gitCommand)
    const worktrees = new Worktrees(run, 'git', { held: () => [], removeDir: slow })
    const cycle = new WorktreeCycle(run)
    const [orphan] = await cycle.orphans([root], new Set())
    if (!orphan) throw new Error('orphelin attendu')
    await cycle.removeOrphan(
      orphan,
      () => ({ holding: new Set(), starts: new Set() }),
      (r, p) => worktrees.setAside(r, p)
    )
    // Rendu sans attendre l'effacement ; git a oublié le worktree, la branche de Bobine est partie.
    expect(existsSync(path)).toBe(false)
    expect(git(root, 'worktree', 'list', '--porcelain')).not.toContain('20261001-1500-gros')
    expect(git(root, 'branch', '--list', 'bobine/20261001-1500-gros')).toBe('')
    const [left] = await worktrees.leftoverPurges(root)
    expect(left?.erasing).toBe(true)
    // Retenue derrière l'effacement (avant G5), elle n'arriverait jamais : délai de l'essai.
    expect(
      await repoQueue.inRepo(
        (args) => gitAt(root, args),
        root,
        async () => 'servie'
      )
    ).toBe('servie')
    release()
    await vi.waitFor(async () => expect(await leftovers(root)).toEqual([]))
  })
})

describe('effacement hors de la file (revue C de 3 bis, J1)', () => {
  it('une action du même dépôt n’attend pas l’effacement ; deux reprises n’effacent qu’une fois', async () => {
    const root = repo()
    const left = aside(root, 'gros-ab12')
    let release: () => void = () => {}
    const held = new Promise<void>((done) => (release = done))
    let calls = 0
    const slow = async (path: string) => {
      calls++
      await held
      rmSync(path, { recursive: true, force: true })
    }
    const worktrees = new Worktrees(queuedGit(gitCommand), 'git', {
      held: () => [],
      removeDir: slow
    })
    const first = worktrees.resumePurge(root, left)
    const second = worktrees.resumePurge(root, left)
    const leftoversToo = worktrees.purgeLeftovers(root)
    // Pendant l'effacement, la file du dépôt sert une autre action tout de suite.
    const other = repoQueue.inRepo(
      (args) => gitAt(root, args),
      root,
      async () => 'servie'
    )
    // Retenue derrière l'effacement (ancien code), elle n'arriverait jamais : délai de l'essai.
    expect(await other).toBe('servie')
    expect(existsSync(left)).toBe(true)
    release()
    expect(await Promise.all([first, second])).toEqual([true, true])
    expect(await leftoversToo).toEqual([])
    expect(calls).toBe(1)
    expect(existsSync(left)).toBe(false)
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

describe('chemins à la Windows (CI Windows de la 1.4)', () => {
  it('I6 : l’enregistrement que git écrit autrement (casse, séparateurs) bloque toujours l’effacement', async () => {
    const root = repo()
    const left = aside(root, 'w1-abcd')
    rmSync(join(left, '.git'), { force: true })
    const was = join(root, '.worktrees', 'w1')
    // Ce que rendrait git sous Windows : la même place, en majuscules et séparateurs `/` ou `\`.
    const listed = `worktree ${root}\nHEAD ${'a'.repeat(40)}\n\nworktree ${was.toUpperCase()}\nHEAD ${'b'.repeat(40)}\nlocked\n`
    const fakeGit = async (cwd: string, args: string[]) => {
      const real = await gitAt(cwd, args)
      return args[0] === 'worktree' && args[1] === 'list'
        ? { ...real, code: 0, stdout: Buffer.from(listed) }
        : real
    }
    configureProcessLaunch('windows')
    try {
      expect(await purgeBlock(fakeGit, root, left)).toBe('registered')
    } finally {
      configureProcessLaunch('posix')
    }
    expect(existsSync(join(left, 'node_modules', 'x', 'i.js'))).toBe(true)
  })
})
