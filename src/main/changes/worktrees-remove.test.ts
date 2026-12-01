/**
 * Suppression d'un worktree et de sa branche (fiche 301) : ce qui marchait avant (caractérisation)
 * et le garde-fou — jamais de commit perdu sans que l'utilisateur ait vu le compte, jamais le
 * worktree d'une autre conversation (petite-fille) emporté avec celui de sa mère.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { Worktrees, type WorktreeInfo } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], {
    cwd,
    encoding: 'utf8'
  }).trim()

function repo(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'wt-remove-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'maintenance.auto', 'false')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  return root
}

const commit = (cwd: string, file: string) => {
  writeFileSync(join(cwd, file), `${file}\n`)
  git(cwd, 'add', '.')
  git(cwd, 'commit', '-q', '-m', file)
}

const branchExists = (root: string, branch: string) =>
  git(root, 'branch', '--list', branch).length > 0

async function made(worktrees: Worktrees, from: string): Promise<WorktreeInfo> {
  const { workspace: _workspace, ...info } = await worktrees.create(from)
  return info
}

/**
 * Worktree d'une fille rangé dans celui de sa mère, comme `create` le faisait avant la fiche 316
 * (enregistrements déjà sur le disque) : le garde-fou de la fiche 301 les protège toujours.
 */
let nestedCount = 0
function nestedBefore316(mother: WorktreeInfo): WorktreeInfo {
  const name = `avant-316-${++nestedCount}`
  const path = join(mother.path, '.worktrees', name)
  const branch = `bobine/${name}`
  git(mother.path, 'worktree', 'add', '-q', '-b', branch, path, 'HEAD')
  return { root: mother.path, path, branch, base: git(mother.path, 'rev-parse', 'HEAD') }
}

describe('suppression d’un worktree : ce qui marchait avant (caractérisation)', () => {
  it('worktree intact, sans commit : dossier et branche supprimés, sans rien demander', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('fichiers non commités : refusé sans `force`, supprimé avec (pas de commit en jeu)', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    writeFileSync(join(info.path, 'brouillon.txt'), 'x\n')
    await expect(worktrees.remove(info)).rejects.toThrow()
    expect(existsSync(join(info.path, 'brouillon.txt'))).toBe(true)
    await worktrees.remove(info, { force: true })
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('commits déjà fusionnés dans la base : supprimé sans confirmation', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    git(root, 'merge', '-q', '--ff-only', info.branch)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('commits gardés par une étiquette ou une branche distante : rien de perdu, supprimé', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const tagged = await made(worktrees, root)
    commit(tagged.path, 't.txt')
    git(root, 'tag', 'v-essai', tagged.branch)
    await worktrees.remove(tagged)
    expect(branchExists(root, tagged.branch)).toBe(false)
    const pushed = await made(worktrees, root)
    commit(pushed.path, 'p.txt')
    git(root, 'update-ref', 'refs/remotes/origin/essai', pushed.branch)
    await worktrees.remove(pushed)
    expect(branchExists(root, pushed.branch)).toBe(false)
  })

  it('dossier déjà effacé à la main, sans commit : branche supprimée, worktree désinscrit', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    rmSync(info.path, { recursive: true, force: true })
    await worktrees.remove(info)
    expect(branchExists(root, info.branch)).toBe(false)
    expect(git(root, 'worktree', 'list')).not.toContain(info.path)
  })

  it('branche déjà supprimée à la main : le dossier part quand même, sans erreur', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    git(info.path, 'switch', '-q', '--detach')
    git(root, 'branch', '-D', info.branch)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })

  it('hors de `.worktrees` : refusé, rien de touché', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    await expect(worktrees.remove({ ...info, path: root })).rejects.toThrow()
    expect(existsSync(info.path)).toBe(true)
    expect(existsSync(join(root, 'README.md'))).toBe(true)
  })

  it('deux suppressions de suite : la seconde ne lève pas', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })

  it('fermeture de l’app : worktree intact supprimé, worktree modifié gardé', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const intact = await made(worktrees, root)
    const touched = await made(worktrees, root)
    writeFileSync(join(touched.path, 'brouillon.txt'), 'x\n')
    worktrees.removeIfUntouchedSync(intact)
    worktrees.removeIfUntouchedSync(touched)
    expect(existsSync(intact.path)).toBe(false)
    expect(branchExists(root, intact.branch)).toBe(false)
    expect(existsSync(join(touched.path, 'brouillon.txt'))).toBe(true)
    expect(branchExists(root, touched.branch)).toBe(true)
  })
})

describe('garde-fou : aucun commit perdu sans le dire (fiche 301)', () => {
  it('commits que rien d’autre ne garde : refusé sans confirmation, dossier et branche intacts', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    commit(info.path, 'b.txt')
    await expect(worktrees.remove(info)).rejects.toThrow(/2 commits/)
    await expect(worktrees.remove(info, { force: true })).rejects.toThrow(/2 commits/)
    expect(existsSync(join(info.path, 'b.txt'))).toBe(true)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('confirmé avec le bon compte : supprimé', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    commit(info.path, 'b.txt')
    await worktrees.remove(info, { force: true, lost: 2 })
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('un commit de plus depuis la confirmation : refusé (le compte vu n’est plus le bon)', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    commit(info.path, 'b.txt')
    await expect(worktrees.remove(info, { force: true, lost: 1 })).rejects.toThrow(/2 commits/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('confirmation à 0 ou négative : vaut refus quand des commits seraient perdus', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    await expect(worktrees.remove(info, { lost: 0 })).rejects.toThrow(/1 commit/)
    await expect(worktrees.remove(info, { lost: -5 })).rejects.toThrow(/1 commit/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('dossier effacé à la main mais branche avec des commits : la branche reste', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    rmSync(info.path, { recursive: true, force: true })
    await expect(worktrees.remove(info)).rejects.toThrow(/1 commit/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('base renommée après le départ : les commits de la fille comptent toujours', async () => {
    const root = repo()
    git(root, 'switch', '-q', '-c', 'feature-x')
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    git(root, 'switch', '-q', 'main')
    git(root, 'branch', '-m', 'feature-x', 'feature-y')
    await expect(worktrees.remove(info, { force: true })).rejects.toThrow(/1 commit/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('fermeture de l’app : worktree propre mais commité à la main, rien n’est supprimé', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    commit(info.path, 'fait-main.txt')
    const tip = git(info.path, 'rev-parse', 'HEAD')
    worktrees.removeIfUntouchedSync(info)
    expect(git(root, 'branch', '--contains', tip)).not.toBe('')
    expect(existsSync(join(info.path, 'fait-main.txt'))).toBe(true)
  })

  it('pré-vérification seule : dit ce qui serait perdu sans rien toucher', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    await worktrees.assertRemovable(info)
    commit(info.path, 'a.txt')
    await expect(worktrees.assertRemovable(info)).rejects.toThrow(/1 commit/)
    await worktrees.assertRemovable(info, { lost: 1 })
    expect(existsSync(info.path)).toBe(true)
    expect(branchExists(root, info.branch)).toBe(true)
  })
})

describe('garde-fou : les worktrees imbriqués des filles (fiche 301)', () => {
  it('mère qui contient le worktree d’une fille : refusé, avec ou sans force, travail intact', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(gitCommand))
    const mother = await made(worktrees, root)
    const child = nestedBefore316(mother)
    expect(child.path.startsWith(mother.path)).toBe(true)
    writeFileSync(join(child.path, 'precieux.txt'), 'travail non commité\n')
    await expect(worktrees.remove(mother)).rejects.toThrow(/travail lancé depuis ici/)
    await expect(worktrees.remove(mother, { force: true })).rejects.toThrow(
      /travail lancé depuis ici/
    )
    expect(existsSync(join(child.path, 'precieux.txt'))).toBe(true)
    expect(branchExists(root, mother.branch)).toBe(true)
  })

  it('la fille supprimée d’abord : la mère part ensuite', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(gitCommand))
    const mother = await made(worktrees, root)
    const child = nestedBefore316(mother)
    await worktrees.remove(child)
    await worktrees.remove(mother)
    expect(existsSync(mother.path)).toBe(false)
    expect(branchExists(root, mother.branch)).toBe(false)
  })

  it('dossier de la fille déjà effacé à la main : rien à emporter, la mère part', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(gitCommand))
    const mother = await made(worktrees, root)
    const child = nestedBefore316(mother)
    rmSync(child.path, { recursive: true, force: true })
    await worktrees.remove(mother)
    expect(existsSync(mother.path)).toBe(false)
  })

  it('un worktree voisin (pas dedans) ne bloque pas, même au nom qui commence pareil', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const a = await made(worktrees, root)
    // Voisin au nom préfixé par celui de `a` : `<a>-bis` n'est pas dans `<a>`.
    git(root, 'worktree', 'add', '-q', '-b', 'voisin', `${a.path}-bis`, 'HEAD')
    await worktrees.remove(a)
    expect(existsSync(a.path)).toBe(false)
    expect(existsSync(`${a.path}-bis`)).toBe(true)
  })
})

describe('PR fusionnée par squash ou rebase : ses commits ne sont pas perdus (fiche 301)', () => {
  /** Une branche de 3 commits, poussée puis fusionnée sur la forge : plus aucune référence locale. */
  async function squashed() {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const info = await made(worktrees, root)
    for (const file of ['a.txt', 'b.txt', 'c.txt']) commit(info.path, file)
    const prHead = git(info.path, 'rev-parse', 'HEAD')
    return { root, worktrees, info, prHead }
  }

  it('tête de la PR fusionnée gardée : rien de perdu, supprimé sans confirmation', async () => {
    const { root, worktrees, info, prHead } = await squashed()
    await expect(worktrees.remove(info, { force: true })).rejects.toThrow(/3 commits/)
    await worktrees.remove(info, { force: true, kept: [prHead] })
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('un commit local fait après la fusion de la PR : lui seul compte', async () => {
    const { root, worktrees, info, prHead } = await squashed()
    commit(info.path, 'apres.txt')
    await expect(worktrees.remove(info, { force: true, kept: [prHead] })).rejects.toThrow(
      /1 commit/
    )
    await worktrees.remove(info, { force: true, kept: [prHead], lost: 1 })
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('tête de PR inconnue du dépôt (ou vide) : ignorée, le garde-fou compte tout', async () => {
    const { worktrees, info } = await squashed()
    const unknown = 'f'.repeat(40)
    await expect(worktrees.assertRemovable(info, { kept: [unknown] })).rejects.toThrow(/3 commits/)
    await expect(worktrees.assertRemovable(info, { kept: [''] })).rejects.toThrow(/3 commits/)
  })

  it('tête de PR qui n’est pas dans la branche (autre historique) : rien de plus n’est gardé', async () => {
    const { root, worktrees, info } = await squashed()
    commit(root, 'ailleurs.txt')
    const elsewhere = git(root, 'rev-parse', 'HEAD')
    await expect(worktrees.assertRemovable(info, { kept: [elsewhere] })).rejects.toThrow(
      /3 commits/
    )
  })
})

describe('commande `archive` avant la suppression (fiche 175, D6 ; fiche 301)', () => {
  it('worktree sans commit perdu (modifié, forcé) : `archive` lancée, puis supprimé', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    const seen: string[] = []
    worktrees.beforeRemove = async (info) => {
      seen.push(info.path)
    }
    const info = await made(worktrees, root)
    writeFileSync(join(info.path, 'brouillon.txt'), 'x\n')
    await worktrees.remove(info, { force: true, lost: 0 })
    expect(seen).toEqual([info.path])
    expect(existsSync(info.path)).toBe(false)
  })

  it('refusé par le garde-fou (commits perdus, worktree imbriqué) : `archive` jamais lancée', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(gitCommand))
    const seen: string[] = []
    worktrees.beforeRemove = async (info) => {
      seen.push(info.path)
    }
    const lost = await made(worktrees, root)
    commit(lost.path, 'a.txt')
    await expect(worktrees.remove(lost, { force: true })).rejects.toThrow(/1 commit/)
    const mother = await made(worktrees, root)
    nestedBefore316(mother)
    await expect(worktrees.remove(mother, { force: true })).rejects.toThrow(/travail lancé/)
    expect(seen).toEqual([])
  })

  it('`archive` qui lève : la suppression se fait quand même (comme avant)', async () => {
    const root = repo()
    const worktrees = new Worktrees(gitCommand)
    worktrees.beforeRemove = async () => {
      throw new Error('archive en échec')
    }
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })
})
