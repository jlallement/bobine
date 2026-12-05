import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { t } from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'
import { gitCommand } from '../git/git-queue'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'
import { ON_WINDOWS } from '../test-platform'

/** Worktrees tenus, relus au moment de supprimer (fiche 316). */
const heldNow = (holding: ReadonlySet<string>) => () => ({ holding, starts: new Set<string>() })

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

/** Dépôt jetable sur `main`, avec son identité git (les tests committent), et un worktree. */
async function setup(): Promise<{
  root: string
  target: CycleTarget
  cycle: WorktreeCycle
  logged: string[]
}> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bob-cycle-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), '# Démo\n\nVersion 1\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'user.name', 't')
  git(root, 'config', 'user.email', 't@example.invalid')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  const { workspace, ...worktree } = await new Worktrees(gitCommand, 'git', {
    held: () => []
  }).create(root)
  const logged: string[] = []
  const cycle = new WorktreeCycle(gitCommand, { log: (_id, line) => logged.push(line) })
  return { root, target: { id: 'c1', title: 'Essai', workspace, worktree }, cycle, logged }
}

const write = (target: CycleTarget, file: string, content: string) =>
  writeFileSync(join(target.worktree.path, file), content)

describe('cycle d’un worktree (fiche 110)', () => {
  it('départ relevé à la création : branche, date, sujet, modifications non commitées', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bob-cycle-'))
    dirs.push(root)
    writeFileSync(join(root, 'a.txt'), 'a\n')
    git(root, 'init', '-q', '-b', 'trunk')
    git(root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'add', '.')
    git(
      root,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.invalid',
      'commit',
      '-q',
      '-m',
      'premier'
    )
    writeFileSync(join(root, 'a.txt'), 'b\n')
    writeFileSync(join(root, 'nouveau.txt'), 'x\n')
    const info = await new Worktrees(gitCommand, 'git', { held: () => [] }).create(root)
    expect(info).toMatchObject({ baseBranch: 'trunk', baseSubject: 'premier', dirtyAtStart: 2 })
    expect(info.baseDate).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    // Les modifications du dossier d'origine ne sont pas dans le worktree.
    expect(readFileSync(join(info.path, 'a.txt'), 'utf8')).toBe('a\n')
  })

  it('état, commit des fichiers cochés seulement, journal', async () => {
    const { target, cycle, logged } = await setup()
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    write(target, 'nouveau.txt', 'x\n')
    let info = await cycle.info(target)
    expect(info).toMatchObject({
      baseBranch: 'main',
      baseSubject: 'init',
      dirtyAtStart: 0,
      dirty: 2,
      ahead: 0,
      behind: 0,
      merged: false,
      commits: []
    })
    expect(info.baseShort).toHaveLength(7)
    expect(logged.some((l) => l.startsWith('git --no-optional-locks status --porcelain'))).toBe(
      true
    )

    await expect(cycle.commit(target, { message: ' ', files: ['README.md'] })).rejects.toThrow()
    await expect(cycle.commit(target, { message: 'feat: x', files: [] })).rejects.toThrow()
    await expect(
      cycle.commit(target, { message: 'feat: x', files: ['../README.md'] })
    ).rejects.toThrow('hors du dossier')

    const done = await cycle.commit(target, { message: 'feat: version 2', files: ['README.md'] })
    expect(done.short).toBe(done.hash.slice(0, 7))
    expect(git(target.worktree.path, 'show', '--stat', '--format=%s', 'HEAD')).toContain(
      'feat: version 2'
    )
    expect(git(target.worktree.path, 'show', '--name-only', '--format=', 'HEAD')).toBe('README.md')
    info = await cycle.info(target)
    expect(info).toMatchObject({ dirty: 1, ahead: 1, commits: ['feat: version 2'] })
  })

  it('bandeau du dossier d’origine relu, sans écrire l’index (fiche 325)', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    expect(await cycle.info(target)).toMatchObject({ dirtyAtStart: 0, originDirty: 0 })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nbrouillon\n')
    writeFileSync(join(root, 'carnet.json'), '[]\n')
    writeFileSync(join(root, 'a.txt'), 'le mien\n')
    const index = readFileSync(join(root, '.git', 'index'))
    const info = await cycle.info(target)
    // L'instantané de la création reste (le fil) ; le bandeau dit ce qui est là maintenant.
    expect(info).toMatchObject({ dirtyAtStart: 0, originDirty: 3 })
    expect(readFileSync(join(root, '.git', 'index')).equals(index)).toBe(true)
    // Revue A (m5) : le worktree aussi est lu sans réécrire son index. Un fichier suivi dont seule
    // la date change : un `git status` ordinaire rafraîchirait l'index (essai seulement).
    const later = new Date(Date.now() + 60_000)
    utimesSync(join(target.worktree.path, 'README.md'), later, later)
    const own = git(target.worktree.path, 'rev-parse', '--git-path', 'index')
    const ownIndex = resolve(target.worktree.path, own)
    const ownBytes = readFileSync(ownIndex)
    await cycle.info(target)
    expect(readFileSync(ownIndex).equals(ownBytes)).toBe(true)
  })

  it('« Committer » prend les chemins tels quels, jamais comme motifs (relecture 0.9.1)', async () => {
    const { target, cycle } = await setup()
    const wt = target.worktree.path
    // Un nom qui est aussi un motif : `*` sous Unix ; Windows refuse `*` dans un nom, `[ab]` y est
    // permis (et désignerait `b.txt` comme motif).
    const star = ON_WINDOWS ? '[ab].txt' : '*.txt'
    for (const name of ['a[1].txt', 'a1.txt', star, 'b.txt']) write(target, name, `${name}\n`)
    await cycle.commit(target, { message: 'feat: crochets', files: ['a[1].txt'] })
    expect(git(wt, 'show', '--name-only', '--format=', 'HEAD')).toBe('a[1].txt')
    await cycle.commit(target, { message: 'feat: étoile', files: [star] })
    expect(git(wt, 'show', '--name-only', '--format=', 'HEAD')).toBe(star)
    expect(git(wt, 'status', '--porcelain', '-uall').split('\n').sort()).toEqual([
      '?? a1.txt',
      '?? b.txt'
    ])
  })

  it('« Committer » un renommage (git mv) : l’ancien chemin part avec le nouveau', async () => {
    const { target, cycle } = await setup()
    const wt = target.worktree.path
    mkdirSync(join(wt, 'docs'))
    write(target, 'docs/old.md', 'texte\n')
    git(wt, 'add', '.')
    git(wt, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'old')
    git(wt, 'mv', 'docs/old.md', 'docs/new.md')
    // Le renderer n'envoie que le nouveau chemin.
    await cycle.commit(target, { message: 'docs: rename', files: ['docs/new.md'] })
    expect(git(wt, 'show', '-M', '--name-status', '--format=', 'HEAD')).toBe(
      'R100\tdocs/old.md\tdocs/new.md'
    )
    expect(git(wt, 'status', '--porcelain')).toBe('')
  })

  it('orphelins : worktrees de Bobine sans conversation, nettoyés avec leur branche', async () => {
    const { root, target, cycle } = await setup()
    const orphan = join(root, '.worktrees', '20261001-1200-dead')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/20261001-1200-dead', orphan, 'HEAD')
    writeFileSync(join(orphan, 'x.txt'), 'x\n')
    git(orphan, 'add', '.')
    git(orphan, 'commit', '-q', '-m', 'orphelin')
    writeFileSync(join(orphan, 'y.txt'), 'y\n')
    // Un worktree hors de `.worktrees/` n'est pas à Bobine.
    git(root, 'worktree', 'add', '-q', join(root, '..', 'ailleurs-' + Date.now()), '-b', 'perso')
    const found = await cycle.orphans(
      [root, join(root, 'sous'), '/nulle/part'],
      new Set([target.worktree.path])
    )
    expect(found).toEqual([
      {
        root,
        path: orphan,
        branch: 'bobine/20261001-1200-dead',
        dirty: 1,
        ahead: 1,
        ignored: 0,
        print: expect.stringMatching(/^[0-9a-f]{8,64}$/)
      }
    ])
    // Tenu entre-temps (conversation restaurée de la corbeille, fiche 228) : refusé, rien ne part,
    // même désigné par une liste périmée — chemin écrit autrement compris.
    const stale = { root, path: orphan, branch: 'bobine/20261001-1200-dead' }
    await expect(cycle.removeOrphan(stale, heldNow(new Set([join(orphan, '.')])))).rejects.toThrow(
      t('worktrees.orphanHeld', { path: orphan })
    )
    expect(existsSync(join(orphan, 'y.txt'))).toBe(true)
    expect(git(root, 'branch', '--list', 'bobine/20261001-1200-dead')).not.toBe('')
    // Fiche 316 : recompté au moment de supprimer ; sans les comptes vus, refusé, rien ne part.
    await expect(
      cycle.removeOrphan(stale, heldNow(new Set([target.worktree.path])))
    ).rejects.toThrow()
    expect(existsSync(join(orphan, 'y.txt'))).toBe(true)
    const [listed] = await cycle.orphans([root], new Set([target.worktree.path]))
    await cycle.removeOrphan(
      { ...stale, print: listed?.print ?? '' },
      heldNow(new Set([target.worktree.path]))
    )
    expect(existsSync(orphan)).toBe(false)
    expect(git(root, 'branch', '--list', 'bobine/20261001-1200-dead')).toBe('')
    expect(await cycle.orphans([root], new Set([target.worktree.path]))).toEqual([])
    await expect(
      cycle.removeOrphan({ root, path: root, branch: '' }, heldNow(new Set()))
    ).rejects.toThrow()
    for (const line of git(root, 'worktree', 'list', '--porcelain').split('\n')) {
      if (line.startsWith('worktree ') && line.includes('ailleurs-')) {
        rmSync(line.slice('worktree '.length), { recursive: true, force: true })
      }
    }
  })
})

describe('orphelins : commits perdus (D1 recette 1.0.0, fiche 280)', () => {
  it('branche fusionnée dans `main`, dépôt sur une autre branche : 0 ; non fusionnée : son compte', async () => {
    const { root, target, cycle } = await setup()
    const commit = (cwd: string, file: string) => {
      writeFileSync(join(cwd, file), `${file}\n`)
      git(cwd, 'add', '.')
      git(
        cwd,
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.invalid',
        'commit',
        '-q',
        '-m',
        file
      )
    }
    const add = (name: string) => {
      const path = join(root, '.worktrees', name)
      git(root, 'worktree', 'add', '-q', '-b', `bobine/${name}`, path, 'HEAD')
      return path
    }
    const merged = add('20261001-1200-aaaa')
    const pending = add('20261001-1200-bbbb')
    for (const file of ['a.txt', 'b.txt', 'c.txt']) commit(merged, file)
    for (const file of ['d.txt', 'e.txt']) commit(pending, file)
    git(
      root,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.invalid',
      'merge',
      '-q',
      '--no-ff',
      '--no-edit',
      'bobine/20261001-1200-aaaa'
    )
    // Le dépôt principal passe sur une branche d'avant la fusion : `HEAD..branche` comptait 3.
    git(root, 'checkout', '-q', '-b', 'ailleurs', 'HEAD~1')
    const found = await cycle.orphans([root], new Set([target.worktree.path]))
    expect(found.map(({ branch, ahead }) => ({ branch, ahead }))).toEqual([
      { branch: 'bobine/20261001-1200-aaaa', ahead: 0 },
      { branch: 'bobine/20261001-1200-bbbb', ahead: 2 }
    ])
  })
})

describe('« Committer » hors worktree (fiche 123)', () => {
  /** Dépôt ordinaire, sans worktree : le dossier de la conversation en est un sous-dossier. */
  function plain(): { root: string; place: { id: string; workspace: string; cwd: string } } {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'bob-commit-')))
    dirs.push(root)
    writeFileSync(join(root, 'README.md'), '# Démo\n')
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'config', 'user.name', 't')
    git(root, 'config', 'user.email', 't@example.invalid')
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'init')
    return { root, place: { id: 'c1', workspace: root, cwd: root } }
  }

  it('fichiers cochés seulement', async () => {
    const { root, place } = plain()
    const cycle = new WorktreeCycle(gitCommand)
    writeFileSync(join(root, 'README.md'), '# Démo\n\nVersion 2\n')
    writeFileSync(join(root, 'nouveau.txt'), 'x\n')
    const done = await cycle.commitIn(place, { message: 'feat: v2', files: ['README.md'] })
    expect(git(root, 'show', '--name-only', '--format=%s', 'HEAD')).toBe('feat: v2\n\nREADME.md')
    expect(git(root, 'status', '--porcelain')).toBe('?? nouveau.txt')
    expect(done.hash).toBe(git(root, 'rev-parse', 'HEAD'))
  })

  it('dossier dans un sous-dossier du dépôt : chemins relatifs au dossier', async () => {
    const { root } = plain()
    const sub = join(root, 'app')
    mkdirSync(sub)
    writeFileSync(join(sub, 'a.txt'), 'a\n')
    const cycle = new WorktreeCycle(gitCommand)
    await cycle.commitIn(
      { id: 'c1', workspace: sub, cwd: sub },
      { message: 'feat: a', files: ['a.txt'] }
    )
    expect(git(root, 'show', '--name-only', '--format=', 'HEAD')).toBe('app/a.txt')
  })
})
