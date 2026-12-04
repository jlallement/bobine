/**
 * Fiche 301 : fusion d'une fille, côté cycle. D'abord ce qui marchait (caractérisation), puis les
 * défauts de la chasse 1.3 : noms accentués, base introuvable, fusions simultanées, conflits sans
 * marqueurs, « Mettre de côté » quand git n'a rien mis de côté.
 */
import { execFileSync } from 'node:child_process'
import {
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
import { afterEach, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { ON_WINDOWS } from '../test-platform'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'

/** Worktrees tenus, relus au moment de supprimer (fiche 316). */
const heldNow = (holding: ReadonlySet<string>) => () => ({ holding, starts: new Set<string>() })

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

function repo(files: Record<string, string | Buffer> = {}): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'cycle-301-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  for (const [file, content] of Object.entries(files)) writeFileSync(join(root, file), content)
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'user.name', 't')
  git(root, 'config', 'user.email', 't@example.invalid')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}

const run = queuedGit(gitCommand)

async function child(root: string, id = 'A'): Promise<CycleTarget> {
  const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
    root
  )
  return { id, title: id, workspace, worktree }
}

function commitIn(cwd: string, file: string, content: string | Buffer, message = file): void {
  writeFileSync(join(cwd, file), content)
  git(cwd, 'add', '--', file)
  git(cwd, 'commit', '-q', '-m', message)
}

/** Une fille et la base qui modifient toutes deux `file` : la fusion s'arrête sur un conflit. */
async function conflicted(
  file: string,
  base: string | Buffer,
  mine: string | Buffer,
  theirs: string | Buffer
) {
  const root = repo({ [file]: base })
  const target = await child(root)
  commitIn(target.worktree.path, file, mine, 'fille')
  commitIn(root, file, theirs, 'base')
  const cycle = new WorktreeCycle(run)
  const first = await cycle.merge(target)
  return { root, target, cycle, first }
}

describe('ce qui marchait (caractérisation)', () => {
  it('conflit texte : marqueurs restants → toujours en conflit ; retirés → fusionné', async () => {
    const { root, target, cycle, first } = await conflicted(
      'notes.txt',
      'v1\n',
      'fille\n',
      'base\n'
    )
    expect(first).toEqual({ status: 'conflicts', files: ['notes.txt'] })
    expect(await cycle.mergeContinue(target)).toEqual({ status: 'conflicts', files: ['notes.txt'] })
    writeFileSync(join(target.worktree.path, 'notes.txt'), 'fille et base\n')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged', base: 'main' })
    expect(readFileSync(join(root, 'notes.txt'), 'utf8')).toBe('fille et base\n')
  })

  it('conflit texte résolu en gardant exactement la version de la fille : fusionné, sans question', async () => {
    const { root, target, cycle } = await conflicted('notes.txt', 'v1\n', 'fille\n', 'base\n')
    writeFileSync(join(target.worktree.path, 'notes.txt'), 'fille\n')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect(readFileSync(join(root, 'notes.txt'), 'utf8')).toBe('fille\n')
  })

  it('nom de fichier avec espace : listé tel quel, la reprise aboutit', async () => {
    const { target, cycle, first } = await conflicted(
      'mon fichier.txt',
      'v1\n',
      'fille\n',
      'base\n'
    )
    expect(first).toEqual({ status: 'conflicts', files: ['mon fichier.txt'] })
    writeFileSync(join(target.worktree.path, 'mon fichier.txt'), 'les deux\n')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
  })

  it('conflit binaire remplacé par une troisième version choisie : fusionné avec elle', async () => {
    const { root, target, cycle } = await conflicted(
      'image.bin',
      Buffer.from([0, 1, 2, 3]),
      Buffer.from([0, 9, 9, 9]),
      Buffer.from([0, 7, 7, 7])
    )
    writeFileSync(join(target.worktree.path, 'image.bin'), Buffer.from([0, 5, 5, 5]))
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect([...readFileSync(join(root, 'image.bin'))]).toEqual([0, 5, 5, 5])
  })

  it('fusions de deux filles l’une après l’autre, base non extraite : les deux dans main', async () => {
    const root = repo()
    const a = await child(root, 'A')
    const b = await child(root, 'B')
    commitIn(a.worktree.path, 'a.txt', 'a\n')
    commitIn(b.worktree.path, 'b.txt', 'b\n')
    git(root, 'switch', '-q', '-c', 'autre')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.merge(a)).toMatchObject({ status: 'merged', kind: 'fast-forward' })
    expect(await cycle.merge(b)).toMatchObject({ status: 'merged', kind: 'merge' })
    const files = git(root, 'ls-tree', '--name-only', 'main').split('\n')
    expect(files).toEqual(expect.arrayContaining(['a.txt', 'b.txt']))
  })

  it('base présente : état ordinaire (en avance, en retard, pas fusionnée), puis fusionnée', async () => {
    const root = repo()
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    commitIn(root, 'b.txt', 'b\n')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.info(target)).toMatchObject({ ahead: 1, behind: 1, merged: false })
    await cycle.merge(target)
    expect(await cycle.info(target)).toMatchObject({ ahead: 0, behind: 0, merged: true })
  })

  it('« Mettre de côté » avec un vieux stash de l’utilisateur : le sien reste, le dossier revient', async () => {
    const root = repo()
    writeFileSync(join(root, 'README.md'), 'brouillon perso\n')
    git(root, 'stash', 'push', '-q', '-m', 'mon vieux brouillon')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    writeFileSync(join(root, 'en-cours.txt'), 'x\n')
    const cycle = new WorktreeCycle(run)
    // Recette 1.4 de la 316 : `en-cours.txt`, non suivi, hors du chemin de la fusion : rien à
    // mettre de côté ; surtout pas le vieux stash de l'utilisateur.
    const outcome = await cycle.merge(target, { stash: true })
    expect(outcome).toMatchObject({ status: 'merged' })
    expect('stash' in outcome).toBe(false)
    expect(git(root, 'stash', 'list')).toMatch(/^stash@\{0\}: On main: mon vieux brouillon$/)
    expect(readFileSync(join(root, 'en-cours.txt'), 'utf8')).toBe('x\n')
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('un\n')
  })

  it('rien à fusionner : dit, sans rien toucher', async () => {
    const root = repo()
    const target = await child(root)
    const cycle = new WorktreeCycle(run)
    expect(await cycle.merge(target)).toEqual({ status: 'nothing', base: 'main' })
    expect(existsSync(target.worktree.path)).toBe(true)
  })
})

describe('noms de fichiers accentués (fiche 301, -z)', () => {
  it('conflit sur café.txt : listé tel quel, résolu à la main, la reprise aboutit', async () => {
    const { root, target, cycle, first } = await conflicted('café.txt', 'v1\n', 'fille\n', 'base\n')
    expect(first).toEqual({ status: 'conflicts', files: ['café.txt'] })
    expect((await cycle.info(target)).merging).toEqual({ files: ['café.txt'] })
    writeFileSync(join(target.worktree.path, 'café.txt'), 'fille et base\n')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect(readFileSync(join(root, 'café.txt'), 'utf8')).toBe('fille et base\n')
  })

  it('table de noms (accents, espaces, guillemets, emoji, sous-dossier) : listés tels quels', async () => {
    // Accents, espaces, emoji, apostrophe, crochets : partout. Guillemets et tabulation : interdits
    // dans un nom de fichier sous Windows, essayés seulement là où le système les permet.
    const names = [
      'été/rapport final.md',
      'Ωmega.txt',
      'données 🧪.csv',
      'l’avis [1] (copie) #2.txt',
      ...(ON_WINDOWS ? [] : ['naïve "copie".txt', 'a\tb.txt'])
    ]
    const root = repo()
    const target = await child(root)
    for (const name of names) {
      mkdirSync(join(target.worktree.path, name, '..'), { recursive: true })
      commitIn(target.worktree.path, name, `${name}\n`)
    }
    const cycle = new WorktreeCycle(run)
    const state = await cycle.branchState(target)
    expect([...state.files].sort()).toEqual([...names].sort())
  })

  it('stash remis en conflit sur un fichier accentué : nom lisible dans l’issue', async () => {
    const root = repo({ 'éditorial.md': 'v1\n' })
    const target = await child(root)
    commitIn(target.worktree.path, 'éditorial.md', 'fille\n')
    writeFileSync(join(root, 'éditorial.md'), 'brouillon\n')
    const outcome = await new WorktreeCycle(run).merge(target, { stash: true })
    expect(outcome).toMatchObject({
      status: 'merged',
      stash: { restored: false, conflicts: ['éditorial.md'] }
    })
  })
})

describe('base introuvable (fiche 301)', () => {
  it('base renommée après le départ : ni « fusionnée » ni fusion ; dit, rien touché', async () => {
    const root = repo()
    git(root, 'switch', '-q', '-c', 'feature-x')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    git(root, 'branch', '-m', 'feature-x', 'feature-y')
    const cycle = new WorktreeCycle(run)
    const info = await cycle.info(target)
    expect(info).toMatchObject({ merged: false, baseMissing: true, ahead: 1, behind: 0, lost: 1 })
    expect(info.commits).toEqual(['a.txt'])
    const tip = git(root, 'rev-parse', target.worktree.branch)
    await expect(cycle.merge(target)).rejects.toThrow('feature-x')
    await expect(cycle.mergeContinue(target)).rejects.toThrow('feature-x')
    // Rien de recréé ni de déplacé.
    expect(git(root, 'branch', '--list', 'feature-x')).toBe('')
    expect(git(root, 'rev-parse', target.worktree.branch)).toBe(tip)
  })

  it('base supprimée : même chose', async () => {
    const root = repo()
    git(root, 'switch', '-q', '-c', 'feature-x')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    git(root, 'switch', '-q', 'main')
    git(root, 'branch', '-D', 'feature-x')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.info(target)).toMatchObject({ merged: false, baseMissing: true })
    await expect(cycle.merge(target)).rejects.toThrow('feature-x')
    await expect(cycle.branchState(target)).rejects.toThrow('feature-x')
  })

  it('départ en HEAD détachée dans un dépôt sur master (pas de main) : pas de base, dit', async () => {
    const root = repo()
    git(root, 'branch', '-m', 'main', 'master')
    git(root, 'switch', '-q', '--detach', 'HEAD')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    const cycle = new WorktreeCycle(run)
    // Fiche 316 : plus de `main` par défaut ; parti d'une HEAD détachée, c'est dit tel quel.
    expect(await cycle.info(target)).toMatchObject({
      merged: false,
      detachedStart: true,
      baseBranch: ''
    })
    await expect(cycle.merge(target)).rejects.toThrow(/détachée/)
    expect(git(root, 'branch', '--list', 'main')).toBe('')
  })

  it('base présente, rien de commité : pas fusionnée, rien à perdre (lost : 0)', async () => {
    const root = repo()
    const target = await child(root)
    expect(await new WorktreeCycle(run).info(target)).toMatchObject({
      merged: false,
      lost: 0,
      ahead: 0
    })
  })
})

describe('PR fusionnée par squash : rien de perdu à nettoyer (fiche 301)', () => {
  it('tête de la PR gardée : `lost` 0 ; sans elle : les 2 commits', async () => {
    const root = repo()
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    commitIn(target.worktree.path, 'b.txt', 'b\n')
    const head = git(target.worktree.path, 'rev-parse', 'HEAD')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.info(target)).toMatchObject({ lost: 2 })
    expect(await cycle.info(target, { kept: [head] })).toMatchObject({ lost: 0 })
    commitIn(target.worktree.path, 'c.txt', 'c\n')
    expect(await cycle.info(target, { kept: [head] })).toMatchObject({ lost: 1 })
  })
})

describe('fusions simultanées (fiche 301)', () => {
  it('deux fusions en même temps dans une base non extraite : aucune ne perd l’autre', async () => {
    const root = repo()
    const a = await child(root, 'A')
    const b = await child(root, 'B')
    commitIn(a.worktree.path, 'a.txt', 'a\n')
    commitIn(b.worktree.path, 'b.txt', 'b\n')
    git(root, 'switch', '-q', '-c', 'autre')
    const cycle = new WorktreeCycle(run)
    const [ra, rb] = await Promise.all([cycle.merge(a), cycle.merge(b)])
    expect(ra.status).toBe('merged')
    expect(rb.status).toBe('merged')
    expect(git(root, 'ls-tree', '--name-only', 'main').split('\n')).toEqual(
      expect.arrayContaining(['a.txt', 'b.txt'])
    )
  })

  it('trois fusions en même temps, deux instances du cycle : les trois dans main', async () => {
    const root = repo()
    const targets = [await child(root, 'A'), await child(root, 'B'), await child(root, 'C')]
    for (const [i, target] of targets.entries())
      commitIn(target.worktree.path, `${i}.txt`, `${i}\n`)
    git(root, 'switch', '-q', '-c', 'autre')
    const one = new WorktreeCycle(run)
    const two = new WorktreeCycle(run)
    const outcomes = await Promise.allSettled([
      one.merge(targets[0] as CycleTarget),
      two.merge(targets[1] as CycleTarget),
      one.merge(targets[2] as CycleTarget)
    ])
    // Deux instances ne partagent pas leur file : la seconde peut être refusée (base bougée),
    // jamais écraser l'autre.
    const files = git(root, 'ls-tree', '--name-only', 'main').split('\n')
    for (const [i, outcome] of outcomes.entries()) {
      if (outcome.status === 'fulfilled' && outcome.value.status === 'merged')
        expect(files).toContain(`${i}.txt`)
      else
        expect(String(outcome.status === 'rejected' ? outcome.reason : '')).toMatch(
          /autres commits/
        )
    }
  })

  it('une fusion qui échoue n’arrête pas la suivante du même dépôt', async () => {
    const root = repo()
    const a = await child(root, 'A')
    const b = await child(root, 'B')
    writeFileSync(join(a.worktree.path, 'sale.txt'), 'x\n')
    commitIn(b.worktree.path, 'b.txt', 'b\n')
    const cycle = new WorktreeCycle(run)
    const [ra, rb] = await Promise.all([cycle.merge(a), cycle.merge(b)])
    expect(ra).toEqual({ status: 'dirty', count: 1 })
    expect(rb.status).toBe('merged')
  })
})

describe('conflits sans marqueurs (fiche 301)', () => {
  const bin = (...bytes: number[]) => Buffer.from([0, ...bytes])

  it('binaire, « Réessayer » sans rien faire : toujours en conflit, la base garde sa version', async () => {
    const { root, target, cycle, first } = await conflicted('image.bin', bin(1), bin(9), bin(7))
    expect(first).toEqual({ status: 'conflicts', files: ['image.bin'], undecided: ['image.bin'] })
    expect(await cycle.mergeContinue(target)).toEqual({
      status: 'conflicts',
      files: ['image.bin'],
      undecided: ['image.bin']
    })
    expect((await cycle.info(target)).merging).toEqual({
      files: ['image.bin'],
      undecided: ['image.bin']
    })
    expect([...readFileSync(join(root, 'image.bin'))]).toEqual([0, 7])
  })

  it('binaire : garder la version de la base, puis reprendre → fusionné avec elle', async () => {
    const { root, target, cycle } = await conflicted('image.bin', bin(1), bin(9), bin(7))
    await cycle.pickSide(target, 'image.bin', 'base')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect([...readFileSync(join(root, 'image.bin'))]).toEqual([0, 7])
  })

  it('binaire : garder la version de la branche → fusionné avec elle (choix dit)', async () => {
    const { root, target, cycle } = await conflicted('image.bin', bin(1), bin(9), bin(7))
    await cycle.pickSide(target, 'image.bin', 'branch')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect([...readFileSync(join(root, 'image.bin'))]).toEqual([0, 9])
  })

  it('binaire indexé par l’utilisateur lui-même (`git add`) : son choix, fusionné', async () => {
    const { root, target, cycle } = await conflicted('image.bin', bin(1), bin(9), bin(7))
    git(target.worktree.path, 'add', 'image.bin')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect([...readFileSync(join(root, 'image.bin'))]).toEqual([0, 9])
  })

  async function modifyDelete() {
    const root = repo({ 'vieux.txt': 'v1\n' })
    const target = await child(root)
    git(target.worktree.path, 'rm', '-q', 'vieux.txt')
    git(target.worktree.path, 'commit', '-q', '-m', 'supprime vieux')
    commitIn(root, 'vieux.txt', 'v2\n', 'modifie vieux')
    const cycle = new WorktreeCycle(run)
    const first = await cycle.merge(target)
    return { root, target, cycle, first }
  }

  it('modifié/supprimé : « Réessayer » sans rien faire ne défait pas la suppression en silence', async () => {
    const { target, cycle, first } = await modifyDelete()
    expect(first).toEqual({ status: 'conflicts', files: ['vieux.txt'], undecided: ['vieux.txt'] })
    expect(await cycle.mergeContinue(target)).toMatchObject({
      status: 'conflicts',
      undecided: ['vieux.txt']
    })
  })

  it('modifié/supprimé, fichier effacé à la main : indécis (plus bloqué « marqueurs restants »), puis garder la suppression', async () => {
    const { root, target, cycle } = await modifyDelete()
    rmSync(join(target.worktree.path, 'vieux.txt'))
    expect(await cycle.mergeContinue(target)).toMatchObject({
      status: 'conflicts',
      undecided: ['vieux.txt']
    })
    await cycle.pickSide(target, 'vieux.txt', 'branch')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect(existsSync(join(root, 'vieux.txt'))).toBe(false)
  })

  it('modifié/supprimé : garder la modification de la base', async () => {
    const { root, target, cycle } = await modifyDelete()
    await cycle.pickSide(target, 'vieux.txt', 'base')
    expect(await cycle.mergeContinue(target)).toMatchObject({ status: 'merged' })
    expect(readFileSync(join(root, 'vieux.txt'), 'utf8')).toBe('v2\n')
  })

  it('choisir un côté pour un fichier qui n’est pas en conflit : refusé, rien de changé', async () => {
    const { target, cycle } = await conflicted('image.bin', bin(1), bin(9), bin(7))
    writeFileSync(join(target.worktree.path, 'autre.txt'), 'x\n')
    await expect(cycle.pickSide(target, 'autre.txt', 'base')).rejects.toThrow('autre.txt')
    await expect(cycle.pickSide(target, '../README.md', 'base')).rejects.toThrow()
    expect(readFileSync(join(target.worktree.path, 'autre.txt'), 'utf8')).toBe('x\n')
  })

  it('deux fois le même choix : le second est refusé proprement (plus en conflit)', async () => {
    const { target, cycle } = await conflicted('image.bin', bin(1), bin(9), bin(7))
    await cycle.pickSide(target, 'image.bin', 'base')
    await expect(cycle.pickSide(target, 'image.bin', 'branch')).rejects.toThrow('image.bin')
  })

  it('mélange texte + binaire : le texte avec marqueurs reste listé, le binaire indécis', async () => {
    const root = repo({ 'notes.txt': 'v1\n', 'image.bin': bin(1) })
    const target = await child(root)
    writeFileSync(join(target.worktree.path, 'notes.txt'), 'fille\n')
    writeFileSync(join(target.worktree.path, 'image.bin'), bin(9))
    git(target.worktree.path, 'commit', '-q', '-am', 'fille')
    writeFileSync(join(root, 'notes.txt'), 'base\n')
    writeFileSync(join(root, 'image.bin'), bin(7))
    git(root, 'commit', '-q', '-am', 'base')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.merge(target)).toEqual({
      status: 'conflicts',
      files: ['notes.txt', 'image.bin'],
      undecided: ['image.bin']
    })
    writeFileSync(join(target.worktree.path, 'notes.txt'), 'les deux\n')
    expect(await cycle.mergeContinue(target)).toEqual({
      status: 'conflicts',
      files: ['image.bin'],
      undecided: ['image.bin']
    })
  })
})

describe('« Mettre de côté » quand git n’a rien mis de côté (fiche 301)', () => {
  it('sous-module modifié dedans : l’ancienne entrée n’est ni appliquée ni supprimée', async () => {
    const sub = repo()
    const root = repo()
    git(root, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', sub, 'lib')
    git(root, 'commit', '-q', '-m', 'sous-module')
    writeFileSync(join(root, 'README.md'), 'brouillon perso\n')
    git(root, 'stash', 'push', '-q', '-m', 'mon vieux brouillon')
    const before = git(root, 'stash', 'list')
    const target = await child(root)
    commitIn(target.worktree.path, 'a.txt', 'a\n')
    writeFileSync(join(root, 'lib', 'README.md'), 'modifié dans le sous-module\n')
    const cycle = new WorktreeCycle(run)
    expect(await cycle.stashMain(target)).toBeUndefined()
    const outcome = await cycle.merge(target, { stash: true })
    expect(git(root, 'stash', 'list')).toBe(before)
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('un\n')
    expect(outcome).not.toHaveProperty('stash')
  })

  it('pile vide et rien à mettre de côté : rien n’est inventé', async () => {
    const sub = repo()
    const root = repo()
    git(root, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', sub, 'lib')
    git(root, 'commit', '-q', '-m', 'sous-module')
    const target = await child(root)
    writeFileSync(join(root, 'lib', 'README.md'), 'modifié\n')
    expect(await new WorktreeCycle(run).stashMain(target)).toBeUndefined()
    expect(git(root, 'stash', 'list')).toBe('')
  })

  it('deux mises de côté de suite, remises dans l’ordre inverse : chacune retrouve la sienne', async () => {
    const root = repo()
    const target = await child(root)
    // Sur le chemin de la fusion (recette 1.4 de la 316) : la branche les écrit aussi.
    commitIn(target.worktree.path, 'un.txt', 'branche\n')
    commitIn(target.worktree.path, 'deux.txt', 'branche\n')
    const cycle = new WorktreeCycle(run)
    writeFileSync(join(root, 'un.txt'), '1\n')
    const first = await cycle.stashMain(target)
    writeFileSync(join(root, 'deux.txt'), '2\n')
    const second = await cycle.stashMain(target)
    expect(first && second && first.hash !== second.hash).toBe(true)
    if (!first) throw new Error('rien mis de côté')
    expect(await cycle.restoreMain(first)).toEqual({ restored: true, count: 1 })
    expect(existsSync(join(root, 'un.txt'))).toBe(true)
    expect(existsSync(join(root, 'deux.txt'))).toBe(false)
    expect(git(root, 'stash', 'list').split('\n')).toHaveLength(1)
  })
})

describe('résolution confiée à l’agent (fiches 289, 301)', () => {
  it('fichier accentué résolu par l’agent : conclu « à relire », nom lisible', async () => {
    const { root, target, cycle } = await conflicted('café.txt', 'v1\n', 'fille\n', 'base\n')
    const main = git(root, 'rev-parse', 'main')
    expect(await cycle.markAgentResolution(target, ['café.txt'])).toBe(true)
    writeFileSync(join(target.worktree.path, 'café.txt'), 'résolu\n')
    expect(await cycle.concludeAgent(target)).toEqual({
      status: 'resolved',
      files: ['café.txt'],
      base: 'main'
    })
    expect(git(root, 'rev-parse', 'main')).toBe(main)
  })

  it('conflit binaire laissé tel quel par l’agent : toujours en conflit (indécis), jamais « résolu »', async () => {
    const { root, target, cycle } = await conflicted(
      'image.bin',
      Buffer.from([0, 1]),
      Buffer.from([0, 9]),
      Buffer.from([0, 7])
    )
    const main = git(root, 'rev-parse', 'main')
    await cycle.markAgentResolution(target, ['image.bin'])
    expect(await cycle.concludeAgent(target)).toEqual({
      status: 'conflicts',
      files: ['image.bin'],
      undecided: ['image.bin']
    })
    expect(git(root, 'rev-parse', 'main')).toBe(main)
  })

  it('conflit binaire tranché par l’agent (`git checkout --theirs` + `git add`) : son choix, à relire', async () => {
    const { target, cycle } = await conflicted(
      'image.bin',
      Buffer.from([0, 1]),
      Buffer.from([0, 9]),
      Buffer.from([0, 7])
    )
    await cycle.markAgentResolution(target, ['image.bin'])
    git(target.worktree.path, 'checkout', '--theirs', '--', 'image.bin')
    git(target.worktree.path, 'add', 'image.bin')
    expect(await cycle.concludeAgent(target)).toMatchObject({
      status: 'resolved',
      files: ['image.bin']
    })
  })
})

describe('« Committer puis fusionner » sur un conflit sans marqueurs (fiche 301)', () => {
  it('binaire indécis : refusé avant le commit du dossier principal', async () => {
    const { commitThenMerge } = await import('./commit-then-merge')
    const { root, target, cycle } = await conflicted(
      'image.bin',
      Buffer.from([0, 1]),
      Buffer.from([0, 9]),
      Buffer.from([0, 7])
    )
    writeFileSync(join(root, 'mere.txt'), 'm\n')
    const head = git(root, 'rev-parse', 'HEAD')
    expect(
      await commitThenMerge(cycle, target, { message: 'feat: mère', files: ['mere.txt'] })
    ).toEqual({
      status: 'conflicts',
      files: ['image.bin'],
      undecided: ['image.bin']
    })
    expect(git(root, 'rev-parse', 'HEAD')).toBe(head)
  })
})

describe('worktrees orphelins (fiche 301)', () => {
  it('orphelin qui contient le worktree d’une fille encore tenue : refusé, rien de touché', async () => {
    const root = repo()
    const worktrees = new Worktrees(run, 'git', { held: () => [] })
    const { workspace: _m, ...mother } = await worktrees.create(root)
    // Rangé dans le worktree de sa mère, comme avant la fiche 316 (enregistrements déjà là).
    const grandchild = { path: join(mother.path, '.worktrees', 'avant-316') }
    git(mother.path, 'worktree', 'add', '-q', '-b', 'bobine/avant-316', grandchild.path, 'HEAD')
    writeFileSync(join(grandchild.path, 'precieux.txt'), 'x\n')
    const cycle = new WorktreeCycle(run)
    const orphan = { root, path: mother.path, branch: mother.branch }
    await expect(cycle.removeOrphan(orphan, heldNow(new Set([grandchild.path])))).rejects.toThrow(
      /travail lancé depuis ici/
    )
    expect(existsSync(join(grandchild.path, 'precieux.txt'))).toBe(true)
  })

  it('caractérisation : orphelin simple supprimé avec sa branche, liste relue', async () => {
    const root = repo()
    const target = await child(root)
    const cycle = new WorktreeCycle(run)
    const [found] = await cycle.orphans([root], new Set())
    expect(found).toMatchObject({
      path: target.worktree.path,
      branch: target.worktree.branch,
      dirty: 0,
      ahead: 0
    })
    if (!found) throw new Error('aucun orphelin')
    await cycle.removeOrphan(found, heldNow(new Set()))
    expect(existsSync(target.worktree.path)).toBe(false)
    expect(await cycle.orphans([root], new Set())).toEqual([])
  })
})
