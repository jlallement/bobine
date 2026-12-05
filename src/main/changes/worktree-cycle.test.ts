import { execFileSync } from 'node:child_process'
import {
  chmodSync,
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
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Run } from '../simulator/run'
import { gitCommand } from '../git/git-queue'
import { commitThenMerge } from './commit-then-merge'
import { lineCounts } from './git-text'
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

  it('état, commit des fichiers cochés seulement, annulation, journal', async () => {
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
      commits: [],
      pr: { ok: false, reason: 'no-gh' }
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

    // Annuler le commit : les modifications reviennent à committer ; une seconde fois, refus.
    await cycle.undoCommit(target, done.hash)
    expect(await cycle.info(target)).toMatchObject({ dirty: 2 })
    await expect(cycle.undoCommit(target, done.hash)).rejects.toThrow()
  })

  it('fusion fast-forward : la base avance dans le dépôt principal', async () => {
    const { root, target, cycle } = await setup()
    expect(await cycle.merge(target)).toEqual({ status: 'nothing', base: 'main' })
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    expect(await cycle.merge(target)).toEqual({ status: 'dirty', count: 1 })
    await cycle.commit(target, { message: 'feat: v2', files: ['README.md'] })
    expect(await cycle.merge(target)).toEqual({
      status: 'merged',
      kind: 'fast-forward',
      base: 'main'
    })
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('# Démo\n\nVersion 2\n')
    expect(await cycle.info(target)).toMatchObject({ merged: true, ahead: 0 })
    expect(await cycle.merge(target)).toEqual({ status: 'nothing', base: 'main' })
  })

  it('fusion avec un commit sur la base, sans conflit : commit de fusion', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(root, 'b.txt'), 'b\n')
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'b')
    expect(await cycle.info(target)).toMatchObject({ ahead: 1, behind: 1 })
    const [base, branch] = [
      git(root, 'rev-parse', 'main'),
      git(root, 'rev-parse', target.worktree.branch)
    ]
    expect(await cycle.merge(target)).toEqual({ status: 'merged', kind: 'merge', base: 'main' })
    expect(existsSync(join(root, 'a.txt')) && existsSync(join(root, 'b.txt'))).toBe(true)
    // La fille entre dans la branche de travail (évaluation du 2026-11-25, E3) : titre et premier
    // parent de la base, comme une fusion faite à la main sur `main`.
    expect(git(root, 'log', '--format=%s', '-1')).toBe(
      `Merge branch '${target.worktree.branch}' into main`
    )
    expect(git(root, 'log', '--format=%P', '-1').split(' ')).toEqual([base, branch])
    expect(git(root, 'rev-parse', target.worktree.branch)).toBe(git(root, 'rev-parse', 'main'))
  })

  /** Branche de la fille et `main` qui ont chacune un commit : la fusion fait un commit. */
  async function diverged() {
    const env = await setup()
    write(env.target, 'a.txt', 'a\n')
    await env.cycle.commit(env.target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(env.root, 'b.txt'), 'b\n')
    git(env.root, 'add', '.')
    git(env.root, 'commit', '-q', '-m', 'b')
    return env
  }

  it('récriture du commit de fusion en échec : la fusion se fait quand même, commit d’origine gardé (E3)', async () => {
    const { root, target } = await diverged()
    // `commit-tree` refusé (dépôt inattendu, signature impossible…) : seule la récriture échoue.
    const refusing: Run = (file, args, options) =>
      args.includes('commit-tree')
        ? Promise.resolve({ code: 128, stdout: Buffer.from(''), stderr: 'fatal: refusé' })
        : gitCommand(file, args, options)
    const cycle = new WorktreeCycle(refusing)
    const [base, branch] = [
      git(root, 'rev-parse', 'main'),
      git(root, 'rev-parse', target.worktree.branch)
    ]
    expect(await cycle.merge(target)).toEqual({ status: 'merged', kind: 'merge', base: 'main' })
    // L'ancien commit, tel quel : arbre complet, base au bout de la branche, rien en cours.
    expect(git(root, 'log', '--format=%s', '-1')).toBe(
      `Merge branch 'main' into ${target.worktree.branch}`
    )
    expect(git(root, 'log', '--format=%P', '-1').split(' ')).toEqual([branch, base])
    expect(git(root, 'rev-parse', 'main')).toBe(git(root, 'rev-parse', target.worktree.branch))
    expect(existsSync(join(root, 'a.txt')) && existsSync(join(root, 'b.txt'))).toBe(true)
    expect(git(root, 'status', '--porcelain')).toBe('')
    expect(git(target.worktree.path, 'status', '--porcelain')).toBe('')
  })

  it.skipIf(ON_WINDOWS)(
    'signature exigée et impossible : refus net, base ni branche avancées (E3)',
    async () => {
      const { root, target, cycle } = await diverged()
      // Programme de signature factice en échec, pour ce dépôt seulement.
      const gpg = join(root, '..', `faux-gpg-${Date.now()}.sh`)
      writeFileSync(gpg, '#!/bin/sh\necho "signature impossible" >&2\nexit 1\n')
      chmodSync(gpg, 0o755)
      dirs.push(gpg)
      git(root, 'config', 'commit.gpgSign', 'true')
      git(root, 'config', 'gpg.program', gpg)
      const [base, branch] = [
        git(root, 'rev-parse', 'main'),
        git(root, 'rev-parse', target.worktree.branch)
      ]
      // git signe aussi le commit de fusion lui-même : la fusion échoue avant toute récriture.
      await expect(cycle.merge(target)).rejects.toThrow()
      expect(git(root, 'rev-parse', 'main')).toBe(base)
      expect(git(root, 'rev-parse', target.worktree.branch)).toBe(branch)
      expect(existsSync(join(root, 'a.txt'))).toBe(false)
    }
  )

  it('conflit : listé, abandon, puis résolution et reprise', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    await cycle.commit(target, { message: 'feat: v2', files: ['README.md'] })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nVersion 3\n')
    git(root, 'commit', '-q', '-am', 'v3')

    expect(await cycle.merge(target)).toEqual({ status: 'conflicts', files: ['README.md'] })
    expect((await cycle.info(target)).merging).toEqual({ files: ['README.md'] })
    // Marqueurs encore là : la reprise redit le conflit.
    expect(await cycle.mergeContinue(target)).toEqual({ status: 'conflicts', files: ['README.md'] })
    await cycle.mergeAbort(target)
    expect((await cycle.info(target)).merging).toBeUndefined()
    expect(readFileSync(join(target.worktree.path, 'README.md'), 'utf8')).toBe(
      '# Démo\n\nVersion 2\n'
    )

    // Pendant une fusion arrêtée, « Fusionner » reprend plutôt que de recommencer.
    expect(await cycle.merge(target)).toEqual({ status: 'conflicts', files: ['README.md'] })
    write(target, 'README.md', '# Démo\n\nVersion 2 et 3\n')
    const [base, branch] = [
      git(root, 'rev-parse', 'main'),
      git(root, 'rev-parse', target.worktree.branch)
    ]
    expect(await cycle.merge(target)).toEqual({ status: 'merged', kind: 'merge', base: 'main' })
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('# Démo\n\nVersion 2 et 3\n')
    expect(git(root, 'status', '--porcelain')).toBe('')
    // Résolue dans le worktree, la fusion reste celle de la fille dans `main` (E3).
    expect(git(root, 'log', '--format=%s', '-1')).toBe(
      `Merge branch '${target.worktree.branch}' into main`
    )
    expect(git(root, 'log', '--format=%P', '-1').split(' ')).toEqual([base, branch])
    expect(git(target.worktree.path, 'status', '--porcelain')).toBe('')
  })

  it('base non extraite : la référence avance ; extraite dans un autre worktree : refus', async () => {
    const { root, target, cycle } = await setup()
    git(root, 'switch', '-q', '-c', 'autre')
    writeFileSync(join(root, 'autre.txt'), 'x\n')
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    expect(await cycle.merge(target)).toEqual({
      status: 'merged',
      kind: 'fast-forward',
      base: 'main'
    })
    expect(git(root, 'rev-parse', 'main')).toBe(git(root, 'rev-parse', target.worktree.branch))
    // Le dossier principal, sur `autre`, n'a pas bougé.
    expect(existsSync(join(root, 'a.txt'))).toBe(false)
    expect(existsSync(join(root, 'autre.txt'))).toBe(true)

    const other = join(root, '.worktrees', 'ailleurs')
    git(root, 'worktree', 'add', '-q', other, 'main')
    write(target, 'b.txt', 'b\n')
    await cycle.commit(target, { message: 'feat: b', files: ['b.txt'] })
    await expect(cycle.merge(target)).rejects.toThrow('autre worktree')
  })

  it('base extraite avec des modifications : refusée d’avance, fichiers listés (fiche 123)', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    await cycle.commit(target, { message: 'feat: v2', files: ['README.md'] })
    // La base avance entre-temps : sans le refus d'avance, elle entrerait dans le worktree.
    writeFileSync(join(root, 'base.txt'), 'b\n')
    git(root, 'add', 'base.txt')
    git(root, 'commit', '-q', '-m', 'base')
    writeFileSync(join(root, 'README.md'), '# Démo\n\nbrouillon\n')
    writeFileSync(join(root, 'brouillon.txt'), 'x\n')
    const main = git(root, 'rev-parse', 'main')
    const branch = git(root, 'rev-parse', target.worktree.branch)
    expect(await cycle.merge(target)).toEqual({
      status: 'main-dirty',
      root,
      base: 'main',
      // Refusée pour README.md ; `brouillon.txt` (non suivi, hors du chemin) est listé avec lui.
      files: [
        { path: 'README.md', status: 'modified' },
        { path: 'brouillon.txt', status: 'untracked' }
      ],
      untouched: ['brouillon.txt']
    })
    expect(git(root, 'rev-parse', 'main')).toBe(main)
    expect(git(root, 'rev-parse', target.worktree.branch)).toBe(branch)
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('# Démo\n\nbrouillon\n')
    expect(await cycle.mainDirty(target)).toMatchObject({ root, base: 'main' })
  })

  it('bandeau du dossier d’origine relu, même compte que le refus, sans écrire l’index (fiche 325)', async () => {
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
    expect((await cycle.mainDirty(target))?.files).toHaveLength(3)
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

  it('renommage indexé du dossier principal : refusé, listé avec son ancien nom, rien ne bouge (fiche 325)', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    git(root, 'mv', 'README.md', 'LISEZMOI.md')
    const status = git(root, 'status', '--porcelain=v1', '-uall')
    const main = git(root, 'rev-parse', 'main')
    expect(await cycle.merge(target)).toEqual({
      status: 'main-dirty',
      root,
      base: 'main',
      files: [{ path: 'LISEZMOI.md', status: 'renamed', from: 'README.md' }]
    })
    // Aussi protecteur qu'avant : rien de fusionné, le renommage toujours indexé.
    expect(git(root, 'rev-parse', 'main')).toBe(main)
    expect(git(root, 'status', '--porcelain=v1', '-uall')).toBe(status)
  })

  it('base pas extraite dans le dépôt principal : son arbre ne compte pas (fiche 123)', async () => {
    const { root, target, cycle } = await setup()
    git(root, 'switch', '-q', '-c', 'autre')
    writeFileSync(join(root, 'README.md'), '# Démo\n\nbrouillon\n')
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    expect(await cycle.mainDirty(target)).toBeUndefined()
    expect(await cycle.merge(target)).toMatchObject({ status: 'merged' })
  })

  it('« Mettre de côté » : stash, fusion, remise, entrée retirée (fiche 123)', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nbrouillon\n')
    writeFileSync(join(root, 'brouillon.txt'), 'x\n')
    expect(await cycle.merge(target, { stash: true })).toEqual({
      status: 'merged',
      kind: 'fast-forward',
      base: 'main',
      // G2 de la revue A : `brouillon.txt` (hors du chemin) n'est pas mis de côté.
      stash: { restored: true, count: 1 }
    })
    expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('a\n')
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('# Démo\n\nbrouillon\n')
    expect(readFileSync(join(root, 'brouillon.txt'), 'utf8')).toBe('x\n')
    expect(git(root, 'stash', 'list')).toBe('')
  })

  it('remise en conflit : l’entrée reste, et c’est dit (fiche 123)', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    await cycle.commit(target, { message: 'feat: v2', files: ['README.md'] })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nbrouillon\n')
    const outcome = await cycle.merge(target, { stash: true })
    expect(outcome).toMatchObject({
      status: 'merged',
      stash: { restored: false, count: 1, conflicts: ['README.md'] }
    })
    const stash = outcome.status === 'merged' ? outcome.stash : undefined
    expect(stash && !stash.restored && stash.ref).toMatch(/^[0-9a-f]{7}$/)
    expect(git(root, 'stash', 'list').split('\n')).toHaveLength(1)
    expect(git(root, 'rev-parse', 'main')).toBe(git(root, 'rev-parse', target.worktree.branch))
  })

  it('erreur de git : les lignes error: en entier, jamais le seul « Aborting » (fiche 123)', async () => {
    const { root, target } = await setup()
    // Le dossier principal devient sale juste après la vérification : git refuse lui-même.
    const run: Run = async (command, args, options) => {
      if (args.includes('--ff-only')) writeFileSync(join(root, 'README.md'), 'brouillon\n')
      return gitCommand(command, args, options)
    }
    const cycle = new WorktreeCycle(run)
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    await cycle.commit(target, { message: 'feat: v2', files: ['README.md'] })
    const error = await cycle.merge(target).then(
      () => new Error('fusion acceptée'),
      (e: Error) => e
    )
    expect(error.message).toContain('dépôt principal')
    expect(error.message).toContain('error: Your local changes to the following files')
    expect(error.message).toContain('README.md')
    expect(error.message).not.toMatch(/Aborting\s*$/)
  })

  it('« Committer d’abord » : commit dans le dossier principal (fiche 123)', async () => {
    const { root, target, cycle } = await setup()
    writeFileSync(join(root, 'README.md'), '# Démo\n\nmère\n')
    writeFileSync(join(root, 'autre.txt'), 'x\n')
    const done = await cycle.commitMain(target, { message: 'feat: mère', files: ['README.md'] })
    expect(git(root, 'log', '--format=%s', '-1')).toBe('feat: mère')
    expect(git(root, 'rev-parse', 'HEAD')).toBe(done.hash)
    expect(git(root, 'status', '--porcelain')).toBe('?? autre.txt')
    await expect(cycle.commitMain(target, { message: 'x', files: ['../x'] })).rejects.toThrow()
  })

  it('seconde revue B, 3 : « Committer d’abord » attend une fusion qui a mis de côté, puis committe', async () => {
    const { root, target } = await setup()
    // La fusion s'arrête juste après sa mise de côté, le temps que « Committer d'abord » parte.
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    let stashed = false
    let ranDuringStash = false
    const run: Run = async (command, args, options) => {
      if (stashed && !released && (args.includes('commit') || args.includes('add'))) {
        ranDuringStash = true
      }
      const result = await gitCommand(command, args, options)
      if (args[0] === 'stash' && args[1] === 'push') {
        stashed = true
        await gate
      }
      return result
    }
    let released = false
    const cycle = new WorktreeCycle(run)
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nmère\n')
    writeFileSync(join(root, 'notes.txt'), 'à garder\n')
    const merging = cycle.merge(target, { stash: true })
    // Sous charge (`verify` complet), la fusion met plus d'une seconde à mettre de côté.
    await vi.waitFor(() => expect(stashed).toBe(true), { timeout: 15_000 })
    const committing = cycle.commitMain(target, { message: 'feat: mère', files: ['README.md'] })
    // Laisse à un commit hors de la file le temps de partir (il trouverait README.md mis de côté).
    await new Promise((resolve) => setTimeout(resolve, 50))
    released = true
    release()
    expect(await merging).toMatchObject({ status: 'merged', stash: { restored: true } })
    const done = await committing
    expect(ranDuringStash).toBe(false)
    expect(git(root, 'show', '--name-only', '--format=', done.hash)).toBe('README.md')
    expect(readFileSync(join(root, 'notes.txt'), 'utf8')).toBe('à garder\n')
  }, 30_000)

  it('seconde revue B, 3 : E1 revérifié dans la file : un tour parti pendant l’attente refuse le commit', async () => {
    const { root, target, cycle } = await setup()
    writeFileSync(join(root, 'README.md'), '# Démo\n\nmère\n')
    const head = git(root, 'rev-parse', 'HEAD')
    let busy = false
    let inQueue = false
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    // La file est tenue avant que « Committer d'abord » n'y entre : il attend derrière.
    const held = cycle.inRepoQueue(root, async () => {
      inQueue = true
      await gate
      busy = true
    })
    await vi.waitFor(() => expect(inQueue).toBe(true))
    const committing = cycle.commitMain(
      target,
      { message: 'feat: mère', files: ['README.md'] },
      () => {
        if (busy) throw new Error('tour en cours')
      }
    )
    release()
    await expect(committing).rejects.toThrow('tour en cours')
    await held
    expect(git(root, 'rev-parse', 'HEAD')).toBe(head)
  })

  it('fiche 287 : « Committer puis fusionner » — commit puis fusion, d’un seul geste', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nmère\n')
    expect(
      await commitThenMerge(cycle, target, { message: 'feat: mère', files: ['README.md'] })
    ).toMatchObject({ status: 'merged' })
    expect(git(root, 'log', '--format=%s', 'main').split('\n')).toContain('feat: mère')
    expect(existsSync(join(root, 'a.txt'))).toBe(true)
    expect(git(root, 'status', '--porcelain')).toBe('')
  })

  it('fiche 287 : ce qui refuserait la fusion la refuse avant le commit du dossier principal', async () => {
    const { root, target, cycle } = await setup()
    // Un fichier suivi de plus : modifié ensuite, il compte toujours (recette 1.4 de la 316 : un
    // fichier non suivi hors du chemin de la fusion, lui, ne la refuse plus).
    writeFileSync(join(root, 'niveaux.ts'), 'export {}\n')
    git(root, 'add', 'niveaux.ts')
    git(root, 'commit', '-q', '-m', 'niveaux')
    writeFileSync(join(root, 'README.md'), '# Démo\n\nmère\n')
    const head = git(root, 'rev-parse', 'HEAD')
    const request = { message: 'feat: mère', files: ['README.md'] }
    // Rien à fusionner.
    expect(await commitThenMerge(cycle, target, request)).toEqual({
      status: 'nothing',
      base: 'main'
    })
    // Le worktree a du non commité (l'agent de la fille écrit encore).
    write(target, 'a.txt', 'a\n')
    expect(await commitThenMerge(cycle, target, request)).toEqual({ status: 'dirty', count: 1 })
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    // Un fichier écrit depuis le choix, hors des cochés, sans « mettre de côté ».
    writeFileSync(join(root, 'niveaux.ts'), 'export const n = 1\n')
    await expect(commitThenMerge(cycle, target, request)).rejects.toThrow('niveaux.ts')
    expect(git(root, 'rev-parse', 'HEAD')).toBe(head)
    expect(git(root, 'status', '--porcelain', '--', 'README.md', 'niveaux.ts')).toContain(
      ' M niveaux.ts'
    )
    expect(git(root, 'diff', '--name-only')).toBe('README.md\nniveaux.ts')
    // Mis de côté demandé : les décochés passent (fiche 244).
    expect(await commitThenMerge(cycle, target, request, { stash: true })).toMatchObject({
      status: 'merged',
      stash: { restored: true, count: 1 }
    })
    expect(git(root, 'status', '--porcelain')).toBe('M niveaux.ts')
  })

  it('fiche 244 : « Committer d’abord » des cochés ; le .env décoché ne part pas, et revient après la fusion', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(root, 'README.md'), '# Démo\n\nmère\n')
    writeFileSync(join(root, 'plan.md'), 'plan\n')
    writeFileSync(join(root, '.env'), 'SECRET=1\n')
    await cycle.commitMain(target, { message: 'feat: mère', files: ['README.md', 'plan.md'] })
    expect(git(root, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual([
      'README.md',
      'plan.md'
    ])
    expect(git(root, 'status', '--porcelain')).toBe('?? .env')
    // Le décoché reste : non suivi et hors du chemin de la fusion, il n'est même pas mis de côté
    // (recette 1.4 de la 316).
    const merged = await cycle.merge(target, { stash: true })
    expect(merged).toMatchObject({ status: 'merged' })
    expect('stash' in merged).toBe(false)
    expect(readFileSync(join(root, '.env'), 'utf8')).toBe('SECRET=1\n')
    expect(git(root, 'status', '--porcelain')).toBe('?? .env')
    expect(git(root, 'log', '--all', '--name-only', '--format=')).not.toContain('.env')
    expect(git(root, 'stash', 'list')).toBe('')
  })

  it('fiche 244 : la fusion échoue après la mise de côté ; le .env décoché revient quand même', async () => {
    const { root, target } = await setup()
    // Le fast-forward du dépôt principal échoue (git refuse) : la fusion lève une erreur.
    const run: Run = async (command, args, options) => {
      if (args.includes('--ff-only')) {
        return { code: 1, stdout: Buffer.from(''), stderr: 'fatal: refusé (essai)' }
      }
      return gitCommand(command, args, options)
    }
    const cycle = new WorktreeCycle(run)
    write(target, 'a.txt', 'a\n')
    await cycle.commit(target, { message: 'feat: a', files: ['a.txt'] })
    writeFileSync(join(root, '.env'), 'SECRET=1\n')
    const error = await cycle.merge(target, { stash: true }).then(
      () => new Error('fusion acceptée'),
      (e: Error) => e
    )
    expect(error.message).toContain('refusé (essai)')
    expect(readFileSync(join(root, '.env'), 'utf8')).toBe('SECRET=1\n')
    expect(git(root, 'status', '--porcelain')).toBe('?? .env')
    expect(git(root, 'stash', 'list')).toBe('')
  })

  it('fiche 244 : remise en conflit après la fusion ; rien n’est perdu, l’entrée reste et c’est dit', async () => {
    const { root, target, cycle } = await setup()
    write(target, 'notes.md', 'de la fille\n')
    await cycle.commit(target, { message: 'feat: notes', files: ['notes.md'] })
    writeFileSync(join(root, 'plan.md'), 'plan\n')
    // Décoché, et la fille apporte le même chemin : la remise entre en conflit.
    writeFileSync(join(root, 'notes.md'), 'de la mère\n')
    await cycle.commitMain(target, { message: 'feat: plan', files: ['plan.md'] })
    const outcome = await cycle.merge(target, { stash: true })
    expect(outcome).toMatchObject({ status: 'merged', stash: { restored: false, count: 1 } })
    const stash = outcome.status === 'merged' ? outcome.stash : undefined
    const ref = stash && !stash.restored ? stash.ref : ''
    expect(ref).toMatch(/^[0-9a-f]{7}$/)
    expect(git(root, 'stash', 'list').split('\n')).toHaveLength(1)
    // La version de la mère est intacte dans l'entrée gardée.
    expect(git(root, 'show', `${ref}^3:notes.md`)).toBe('de la mère')
  })

  // 30 s, processus lents à lancer sous Windows (fiche 229) : 138 git ;
  // 9,1 s sur x64, 12,9 s au pire (arm64).
  it('PR par gh simulé : poussée, création, PR déjà là, et ce qui manque', async () => {
    const { root, target } = await setup()
    const bare = mkdtempSync(join(tmpdir(), 'bob-cycle-remote-'))
    dirs.push(bare)
    git(bare, 'init', '-q', '--bare', '-b', 'main')
    git(root, 'remote', 'add', 'origin', bare)
    const calls: string[][] = []
    let created = 0
    const run: Run = (file, args, options) => {
      if (file !== '/fake/gh') return gitCommand(file, args, options)
      calls.push(args)
      if (args[0] === 'auth')
        return Promise.resolve({ code: 0, stdout: Buffer.from(''), stderr: '' })
      if (args[1] === 'create') {
        created++
        return Promise.resolve(
          created === 1
            ? {
                code: 0,
                stdout: Buffer.from('Creating…\nhttps://github.com/o/r/pull/7\n'),
                stderr: ''
              }
            : { code: 1, stdout: Buffer.alloc(0), stderr: 'a pull request already exists' }
        )
      }
      return Promise.resolve({
        code: 0,
        stdout: Buffer.from('https://github.com/o/r/pull/7\n'),
        stderr: ''
      })
    }
    const withGh = new WorktreeCycle(run, { gh: () => '/fake/gh', ghCacheMs: 0 })
    expect((await withGh.info(target)).pr).toEqual({ ok: true, remote: 'origin' })
    // Branche suivie nulle part : rien à dire de ce qui n'est pas poussé.
    expect((await withGh.info(target)).unpushed).toBeUndefined()
    // Fiche 176 : le suivi de la PR a son `gh`.
    expect(await withGh.ghFor(target)).toBe('/fake/gh')
    write(target, 'a.txt', 'a\n')
    await withGh.commit(target, { message: 'feat: a', files: ['a.txt'] })
    expect(await withGh.pullRequest(target, { title: 'Page', body: 'corps' })).toEqual({
      url: 'https://github.com/o/r/pull/7',
      existed: false
    })
    expect(calls.at(-1)).toEqual([
      'pr',
      'create',
      '--base',
      'main',
      '--head',
      target.worktree.branch,
      '--title',
      'Page',
      '--body',
      'corps'
    ])
    expect(git(bare, 'branch', '--list', target.worktree.branch)).toContain(target.worktree.branch)
    // Fiche 176 : poussée, rien en attente ; un nouveau commit l'est.
    expect((await withGh.info(target)).unpushed).toBe(0)
    write(target, 'b.txt', 'b\n')
    await withGh.commit(target, { message: 'feat: b', files: ['b.txt'] })
    expect((await withGh.info(target)).unpushed).toBe(1)
    expect(await withGh.pullRequest(target, { title: 'Page', body: '' })).toEqual({
      url: 'https://github.com/o/r/pull/7',
      existed: true
    })
    await expect(withGh.pullRequest(target, { title: ' ', body: '' })).rejects.toThrow()
    // 0.9.1, D15 : un commit fait hors de la barre (agent, terminal) est vu à la relecture.
    write(target, 'c.txt', 'c\n')
    git(target.worktree.path, 'add', 'c.txt')
    git(target.worktree.path, 'commit', '-q', '-m', 'feat: c (terminal)')
    const outside = await withGh.info(target)
    expect(outside.unpushed).toBe(1)
    expect(outside.commits[0]).toBe('feat: c (terminal)')
    // ADR-0083 : Bobine ne supprime jamais de branche distante ; la branche poussée reste.
    expect(Object.keys(WorktreeCycle.prototype)).not.toContain('deleteRemoteBranch')
    expect(git(bare, 'branch', '--list', target.worktree.branch)).toContain(target.worktree.branch)

    // gh pas connecté ; gh absent ; pas de dépôt distant.
    const notLogged = new WorktreeCycle(
      (file, args, options) =>
        file === '/fake/gh'
          ? Promise.resolve({ code: 1, stdout: Buffer.alloc(0), stderr: 'not logged in' })
          : gitCommand(file, args, options),
      { gh: () => '/fake/gh' }
    )
    expect((await notLogged.info(target)).pr).toEqual({ ok: false, reason: 'not-logged' })
    await expect(notLogged.pullRequest(target, { title: 'x', body: '' })).rejects.toThrow('gh')
    expect(await notLogged.ghFor(target)).toBeUndefined()
    git(root, 'remote', 'remove', 'origin')
    expect((await withGh.info(target)).pr).toEqual({ ok: false, reason: 'no-remote' })
    expect(await withGh.ghFor(target)).toBeUndefined()
    await expect(withGh.pullRequest(target, { title: 'x', body: '' })).rejects.toThrow('distant')
  }, 30_000)

  it('gh non connecté : gardé quelques secondes seulement, oublié par « Actualiser » (0.9.1, D7)', async () => {
    const { target } = await setup()
    let logged = false
    let auths = 0
    const cycle = new WorktreeCycle(
      (file, args, options) => {
        if (file !== '/fake/gh') return gitCommand(file, args, options)
        auths++
        return Promise.resolve(
          logged
            ? { code: 0, stdout: Buffer.alloc(0), stderr: '' }
            : { code: 1, stdout: Buffer.alloc(0), stderr: 'not logged in' }
        )
      },
      { gh: () => '/fake/gh', ghMissCacheMs: 60_000 }
    )
    expect((await cycle.info(target)).pr).toEqual({ ok: false, reason: 'not-logged' })
    logged = true
    // Encore gardé…
    expect((await cycle.info(target)).pr).toEqual({ ok: false, reason: 'not-logged' })
    expect(auths).toBe(1)
    // … jusqu'à « Actualiser ».
    cycle.forgetGh()
    expect((await cycle.info(target)).pr).toMatchObject({ reason: 'no-remote' })
    expect(auths).toBe(2)
    // Connecté : gardé longtemps (5 min par défaut).
    await cycle.info(target)
    expect(auths).toBe(2)
    // Le délai par défaut d'un échec est court (15 s).
    let calls = 0
    const short = new WorktreeCycle(
      (file, args, options) => {
        if (file !== '/fake/gh') return gitCommand(file, args, options)
        calls++
        return Promise.resolve({ code: 1, stdout: Buffer.alloc(0), stderr: 'not logged in' })
      },
      { gh: () => '/fake/gh' }
    )
    const realNow = Date.now
    try {
      await short.info(target)
      const at = realNow()
      Date.now = () => at + 14_000
      await short.info(target)
      expect(calls).toBe(1)
      Date.now = () => at + 16_000
      await short.info(target)
      expect(calls).toBe(2)
    } finally {
      Date.now = realNow
    }
  })

  it('date d’un commit : par le git configuré du cycle (suivi de la PR)', async () => {
    const { target } = await setup()
    const files: string[] = []
    const cycle = new WorktreeCycle(
      (file, args, options) => {
        files.push(file)
        return gitCommand('git', args, options)
      },
      { git: '/opt/custom/git' }
    )
    const head = git(target.worktree.path, 'rev-parse', 'HEAD')
    const seconds = Number(git(target.worktree.path, 'show', '-s', '--format=%ct', 'HEAD'))
    expect(await cycle.commitDate(target, head)).toBe(seconds * 1000)
    expect(await cycle.commitDate(target, 'a'.repeat(40))).toBeUndefined()
    expect(await cycle.commitDate(target, '--help')).toBeUndefined()
    expect(files).toEqual(['/opt/custom/git', '/opt/custom/git'])
  })

  it('« Committer » avec une suppression déjà indexée par git rm (0.9.1, D22)', async () => {
    const { target, cycle } = await setup()
    const wt = target.worktree.path
    mkdirSync(join(wt, '.github'))
    write(target, '.github/ci.yml', 'on: push\n')
    write(target, 'gone.txt', 'x\n')
    git(wt, 'add', '.')
    git(wt, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'ci')
    // Supprimé par `git rm` (indexé), supprimé à la main (pas indexé), et un fichier modifié.
    git(wt, 'rm', '-q', '.github/ci.yml')
    rmSync(join(wt, 'gone.txt'))
    write(target, 'README.md', '# Démo\n\nVersion 2\n')
    await cycle.commit(target, {
      message: 'chore: drop CI',
      files: ['.github/ci.yml', 'gone.txt', 'README.md']
    })
    expect(git(wt, 'show', '--name-status', '--format=', 'HEAD').split('\n').sort()).toEqual([
      'D\t.github/ci.yml',
      'D\tgone.txt',
      'M\tREADME.md'
    ])
    expect(git(wt, 'status', '--porcelain')).toBe('')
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

  it('fichiers cochés seulement, puis « Défaire » tant que c’est le dernier', async () => {
    const { root, place } = plain()
    const cycle = new WorktreeCycle(gitCommand)
    writeFileSync(join(root, 'README.md'), '# Démo\n\nVersion 2\n')
    writeFileSync(join(root, 'nouveau.txt'), 'x\n')
    const done = await cycle.commitIn(place, { message: 'feat: v2', files: ['README.md'] })
    expect(git(root, 'show', '--name-only', '--format=%s', 'HEAD')).toBe('feat: v2\n\nREADME.md')
    expect(git(root, 'status', '--porcelain')).toBe('?? nouveau.txt')
    await cycle.undoCommitIn(place, done.hash)
    expect(git(root, 'log', '--format=%s')).toBe('init')
    expect(git(root, 'status', '--porcelain')).toBe('M  README.md\n?? nouveau.txt')
    await expect(cycle.undoCommitIn(place, done.hash)).rejects.toThrow()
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

  it('« Défaire » refusé une fois le commit poussé', async () => {
    const { root, place } = plain()
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'bob-commit-bare-')))
    dirs.push(bare)
    git(bare, 'init', '-q', '--bare', '-b', 'main')
    git(root, 'remote', 'add', 'origin', bare)
    git(root, 'push', '-q', '-u', 'origin', 'main')
    const cycle = new WorktreeCycle(gitCommand)
    writeFileSync(join(root, 'a.txt'), 'a\n')
    const done = await cycle.commitIn(place, { message: 'feat: a', files: ['a.txt'] })
    git(root, 'push', '-q')
    await expect(cycle.undoCommitIn(place, done.hash)).rejects.toThrow(
      t('worktreeCycle.error.pushed')
    )
    expect(git(root, 'rev-parse', 'HEAD')).toBe(done.hash)
  })
})

describe('lineCounts (fiche 264)', () => {
  it('totaux de git diff --numstat, un binaire compté à zéro', () => {
    expect(lineCounts('12\t3\tsrc/a.ts\n-\t-\timage.png\n4\t0\tb.md\n')).toEqual({
      added: 16,
      removed: 3
    })
    expect(lineCounts('')).toEqual({ added: 0, removed: 0 })
  })
})
