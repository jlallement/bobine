/**
 * Suppression d'un worktree et de sa branche (fiche 301) : ce qui marchait avant (caractérisation)
 * et le garde-fou — jamais de commit perdu sans que l'utilisateur ait vu le compte, jamais le
 * worktree d'une autre conversation (petite-fille) emporté avec celui de sa mère.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { nativeGitPath, samePath } from '../git/git-platform'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import type { Run } from '../simulator/run'
import { refusalOf, Worktrees, type WorktreeInfo } from './worktrees'

/**
 * Les commandes git lancées par `Worktrees`, encore en vol : le nettoyage de l'essai ne doit pas
 * effacer le dépôt pendant ce temps. Sous Windows, deux effacements du même arbre, ou un `git` dont le dossier courant est dans
 * le dépôt, donnent EPERM (ci.yml Windows, run 47460216906).
 */
const inFlight = new Set<Promise<unknown>>()
const trackedGit: Run = (file, args, options) => {
  const running = gitCommand(file, args, options)
  inFlight.add(running)
  const done = () => inFlight.delete(running)
  void running.then(done, done)
  return running
}

/** Plus rien en vol : aucun `git` lancé. */
async function settled(): Promise<void> {
  await vi.waitFor(
    () => {
      expect(inFlight.size).toBe(0)
    },
    { timeout: 8_000, interval: 20 }
  )
}

const dirs: string[] = []
afterEach(async () => {
  const roots = dirs.splice(0)
  await settled()
  for (const dir of roots) rmSync(dir, { recursive: true, force: true })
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
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('fichiers non commités : refusé sans les avoir annoncés, et par git une fois vus (fiche 329)', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    writeFileSync(join(info.path, 'brouillon.txt'), 'x\n')
    await expect(worktrees.remove(info)).rejects.toThrow()
    expect(existsSync(join(info.path, 'brouillon.txt'))).toBe(true)
    // Vus, mais jamais `--force` : git refuse, le travail reste.
    const seen = (await worktrees.status(info)).print
    // Revue M2 : dit par l'app, sans le conseil de git de forcer.
    const refused = await worktrees.remove(info, { seen }).then(
      () => '',
      (error: unknown) => (error instanceof Error ? error.message : String(error))
    )
    expect(refused).toMatch(/git ne supprime pas un dossier modifié/)
    expect(refused).not.toMatch(/--force|-f/)
    expect(existsSync(join(info.path, 'brouillon.txt'))).toBe(true)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('commits déjà fusionnés dans la base : supprimé sans confirmation', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    git(root, 'merge', '-q', '--ff-only', info.branch)
    expect(await worktrees.remove(info)).toEqual({})
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(false)
  })

  it('commits gardés par une étiquette : dossier supprimé, branche gardée par `branch -d` ; une branche de suivi seule ne garde rien', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const tagged = await made(worktrees, root)
    commit(tagged.path, 't.txt')
    git(root, 'tag', 'v-essai', tagged.branch)
    // Revue M2 : la branche gardée est rendue, pour que l'app le dise.
    expect(await worktrees.remove(tagged)).toEqual({ branchKept: tagged.branch })
    expect(existsSync(tagged.path)).toBe(false)
    // Fiche 329 : non fusionnée pour git, la branche reste (jamais `-D`).
    expect(branchExists(root, tagged.branch)).toBe(true)
    // Revue A (D10) : une branche de suivi (peut-être périmée) ne garde plus rien ; annoncé.
    const pushed = await made(worktrees, root)
    commit(pushed.path, 'p.txt')
    git(root, 'update-ref', 'refs/remotes/origin/essai', pushed.branch)
    await expect(worktrees.remove(pushed)).rejects.toThrow(/1 commit/)
    expect(branchExists(root, pushed.branch)).toBe(true)
  })

  it('dossier déjà effacé à la main, sans commit : branche supprimée, worktree désinscrit', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    rmSync(info.path, { recursive: true, force: true })
    await worktrees.remove(info)
    expect(branchExists(root, info.branch)).toBe(false)
    // CI Windows : git écrit `C:/…` ; comparé sans casse ni séparateur, jamais en texte brut.
    expect(
      git(root, 'worktree', 'list', '--porcelain')
        .split('\n')
        .filter((line) => line.startsWith('worktree '))
        .some((line) => samePath(nativeGitPath(line.slice('worktree '.length)), info.path))
    ).toBe(false)
  })

  it('branche déjà supprimée à la main : le dossier part quand même, sans erreur', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    git(info.path, 'switch', '-q', '--detach')
    git(root, 'branch', '-D', info.branch)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })

  it('hors de `.worktrees` : refusé, rien de touché', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    await expect(worktrees.remove({ ...info, path: root })).rejects.toThrow()
    expect(existsSync(info.path)).toBe(true)
    expect(existsSync(join(root, 'README.md'))).toBe(true)
  })

  it('deux suppressions de suite : la seconde ne lève pas', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })

  it('fermeture de l’app : worktree intact supprimé, worktree modifié gardé', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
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
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    commit(info.path, 'b.txt')
    await expect(worktrees.remove(info)).rejects.toThrow(/2 commits/)
    await expect(worktrees.remove(info, {})).rejects.toThrow(/2 commits/)
    expect(existsSync(join(info.path, 'b.txt'))).toBe(true)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('confirmé avec le bon compte : dossier supprimé, branche et commits gardés (fiche 329)', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    commit(info.path, 'b.txt')
    const tip = git(info.path, 'rev-parse', 'HEAD')
    expect(await worktrees.remove(info, { seen: (await worktrees.status(info)).print })).toEqual({
      branchKept: info.branch
    })
    expect(existsSync(info.path)).toBe(false)
    expect(git(root, 'rev-parse', info.branch)).toBe(tip)
  })

  it('un commit de plus depuis la confirmation : refusé (le compte vu n’est plus le bon)', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    commit(info.path, 'b.txt')
    await expect(worktrees.remove(info, { seen: 'f'.repeat(32) })).rejects.toThrow(/2 commits/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('confirmation à 0 ou négative : vaut refus quand des commits seraient perdus', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    await expect(worktrees.remove(info, {})).rejects.toThrow(/1 commit/)
    await expect(worktrees.remove(info, { seen: '' })).rejects.toThrow(/1 commit/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('dossier effacé à la main mais branche avec des commits : la branche reste', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    rmSync(info.path, { recursive: true, force: true })
    await expect(worktrees.remove(info)).rejects.toThrow(/1 commit/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('base renommée après le départ : les commits de la fille comptent toujours', async () => {
    const root = repo()
    git(root, 'switch', '-q', '-c', 'feature-x')
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'a.txt')
    git(root, 'switch', '-q', 'main')
    git(root, 'branch', '-m', 'feature-x', 'feature-y')
    await expect(worktrees.remove(info, {})).rejects.toThrow(/1 commit/)
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('fermeture de l’app : worktree propre mais commité à la main, rien n’est supprimé', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    commit(info.path, 'fait-main.txt')
    const tip = git(info.path, 'rev-parse', 'HEAD')
    worktrees.removeIfUntouchedSync(info)
    expect(git(root, 'branch', '--contains', tip)).not.toBe('')
    expect(existsSync(join(info.path, 'fait-main.txt'))).toBe(true)
  })

  it('pré-vérification seule : dit ce qui serait perdu sans rien toucher', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    await worktrees.assertRemovable(info)
    commit(info.path, 'a.txt')
    await expect(worktrees.assertRemovable(info)).rejects.toThrow(/1 commit/)
    await worktrees.assertRemovable(info, { seen: (await worktrees.status(info)).print })
    expect(existsSync(info.path)).toBe(true)
    expect(branchExists(root, info.branch)).toBe(true)
  })
})

describe('garde-fou : les worktrees imbriqués des filles (fiche 301)', () => {
  it('mère qui contient le worktree d’une fille : refusé, avec ou sans force, travail intact', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(trackedGit), 'git', { held: () => [] })
    const mother = await made(worktrees, root)
    const child = nestedBefore316(mother)
    expect(child.path.startsWith(mother.path)).toBe(true)
    writeFileSync(join(child.path, 'precieux.txt'), 'travail non commité\n')
    await expect(worktrees.remove(mother)).rejects.toThrow(/travail lancé depuis ici/)
    await expect(worktrees.remove(mother, {})).rejects.toThrow(/travail lancé depuis ici/)
    expect(existsSync(join(child.path, 'precieux.txt'))).toBe(true)
    expect(branchExists(root, mother.branch)).toBe(true)
  })

  it('la fille supprimée d’abord : la mère part ensuite', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(trackedGit), 'git', { held: () => [] })
    const mother = await made(worktrees, root)
    const child = nestedBefore316(mother)
    await worktrees.remove(child)
    await worktrees.remove(mother)
    expect(existsSync(mother.path)).toBe(false)
    expect(branchExists(root, mother.branch)).toBe(false)
  })

  it('dossier de la fille déjà effacé à la main : rien à emporter, la mère part', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(trackedGit), 'git', { held: () => [] })
    const mother = await made(worktrees, root)
    const child = nestedBefore316(mother)
    rmSync(child.path, { recursive: true, force: true })
    await worktrees.remove(mother)
    expect(existsSync(mother.path)).toBe(false)
  })

  it('un worktree voisin (pas dedans) ne bloque pas, même au nom qui commence pareil', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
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
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const info = await made(worktrees, root)
    for (const file of ['a.txt', 'b.txt', 'c.txt']) commit(info.path, file)
    const prHead = git(info.path, 'rev-parse', 'HEAD')
    return { root, worktrees, info, prHead }
  }

  it('tête de la PR fusionnée : ses commits, seulement dans la PR, annoncés puis supprimés sur confirmation (revue A, D8)', async () => {
    const { root, worktrees, info, prHead } = await squashed()
    await expect(worktrees.remove(info, {})).rejects.toThrow(/3 commits/)
    // Gardés par la seule PR (la forge peut avoir supprimé sa branche) : dit avant, jamais en silence.
    await expect(worktrees.remove(info, { kept: [prHead] })).rejects.toThrow()
    expect(existsSync(info.path)).toBe(true)
    const shown = await worktrees.status(info, [prHead])
    expect(shown.detail?.prOnly).toBe(3)
    await worktrees.remove(info, { kept: [prHead], seen: shown.print })
    expect(existsSync(info.path)).toBe(false)
    // Fiche 329 : `branch -d` la garde (non fusionnée pour git).
    expect(branchExists(root, info.branch)).toBe(true)
  })

  it('un commit local fait après la fusion de la PR : lui seul compte', async () => {
    const { root, worktrees, info, prHead } = await squashed()
    commit(info.path, 'apres.txt')
    await expect(worktrees.remove(info, { kept: [prHead] })).rejects.toThrow(/1 commit/)
    await worktrees.remove(info, {
      kept: [prHead],
      seen: (await worktrees.status(info, [prHead])).print
    })
    expect(existsSync(info.path)).toBe(false)
    expect(branchExists(root, info.branch)).toBe(true)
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
  it('worktree sans rien à perdre : `archive` lancée, puis supprimé', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    const seen: string[] = []
    worktrees.beforeRemove = async (info) => {
      seen.push(info.path)
    }
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    expect(seen).toEqual([info.path])
    expect(existsSync(info.path)).toBe(false)
  })

  it('refusé par le garde-fou (commits perdus, worktree imbriqué) : `archive` jamais lancée', async () => {
    const root = repo()
    const worktrees = new Worktrees(queuedGit(trackedGit), 'git', { held: () => [] })
    const seen: string[] = []
    worktrees.beforeRemove = async (info) => {
      seen.push(info.path)
    }
    const lost = await made(worktrees, root)
    commit(lost.path, 'a.txt')
    await expect(worktrees.remove(lost, {})).rejects.toThrow(/1 commit/)
    const mother = await made(worktrees, root)
    nestedBefore316(mother)
    await expect(worktrees.remove(mother, {})).rejects.toThrow(/travail lancé/)
    expect(seen).toEqual([])
  })

  it('`archive` qui lève : la suppression se fait quand même (comme avant)', async () => {
    const root = repo()
    const worktrees = new Worktrees(trackedGit, 'git', { held: () => [] })
    worktrees.beforeRemove = async () => {
      throw new Error('archive en échec')
    }
    const info = await made(worktrees, root)
    await worktrees.remove(info)
    expect(existsSync(info.path)).toBe(false)
  })
})

describe('refusalOf : le refus de git sans ses conseils de forcer (revue M2)', () => {
  it('retire `fatal:` et `use --force`', () => {
    expect(
      refusalOf(
        new Error(
          "fatal: '/d/.worktrees/w' contains modified or untracked files, use --force to delete it"
        )
      )
    ).toBe("'/d/.worktrees/w' contains modified or untracked files")
  })

  it('retire la ligne qui conseille `remove -f -f` ; garde la raison', () => {
    const text = refusalOf(
      new Error(
        "fatal: cannot remove a locked working tree, lock reason: x\nuse 'remove -f -f' to override or unlock first"
      )
    )
    expect(text).toBe('cannot remove a locked working tree, lock reason: x')
    expect(text).not.toMatch(/-f/)
  })
})
