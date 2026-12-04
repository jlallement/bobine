/**
 * Fiche 316, G2 de la revue A : « Mettre de côté » ne prend que ce qui refuse la fusion. Un fichier
 * non suivi que la fusion n'écrit pas reste en place, jamais mis de côté ni touché par une remise
 * en conflit ; un renommage indexé part entier (ses deux chemins) ; un fichier qui ne diffère que
 * par la casse d'un fichier de la fusion la refuse ; après la mise de côté, ce qui refuse encore
 * est relu : la mise de côté est remise et la fusion refusée. Même règle pour « Committer d'abord ».
 * Vrai git, dépôts jetables.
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
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { assertOnlyChecked } from './commit-then-merge'
import { WorktreeCycle, type CycleTarget } from './worktree-cycle'
import { Worktrees } from './worktrees'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
/**
 * Configuration git des essais (identité comprise) : gardée jusqu'à la fin du fichier. Effacée après
 * le premier essai avec les dépôts (`afterEach`), elle laissait les suivants sans identité : sur le
 * runner Linux de la CI, sans nom de compte à deviner, `git commit` y échouait (« Author identity
 * unknown »), alors qu'un Mac devinait le nom du compte.
 */
let configHome: string | undefined
beforeAll(() => {
  configHome = realpathSync(mkdtempSync(join(tmpdir(), 'partial-316-cfg-')))
  writeFileSync(join(configHome, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(configHome, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
afterAll(() => {
  if (configHome) rmSync(configHome, { recursive: true, force: true })
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const run = queuedGit(gitCommand)
const status = (root: string) =>
  git(root, 'status', '--porcelain=v1', '-uall').split('\n').filter(Boolean).sort()
const stashes = (root: string) => git(root, 'stash', 'list').split('\n').filter(Boolean).length

/** Un dépôt, une fille qui a commité `files` (chemin → contenu) dans son worktree. */
async function world(files: Record<string, string>) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'partial-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'README.md'), 'un\n')
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'src', 'garde.js'), 'garde\n')
  git(root, 'init', '-q', '-b', 'main')
  // Identité propre au dépôt jetable, en plus de la configuration des essais : jamais celle du poste.
  git(root, 'config', 'user.name', 't')
  git(root, 'config', 'user.email', 't@example.invalid')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  const { workspace, ...worktree } = await new Worktrees(run, 'git', { held: () => [] }).create(
    root
  )
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(worktree.path, path, '..'), { recursive: true })
    writeFileSync(join(worktree.path, path), content)
  }
  git(worktree.path, 'add', '.')
  git(worktree.path, 'commit', '-qm', 'travail')
  const target: CycleTarget = { id: 'f', title: 'F', workspace, worktree }
  return { root, target, cycle: new WorktreeCycle(run) }
}

describe('« Mettre de côté » : seulement ce qui refuse la fusion (G2 de A)', () => {
  it('non suivis dans un sous-dossier : celui sur le chemin part, son voisin reste en place', async () => {
    const { root, target, cycle } = await world({ 'src/a.js': 'de la fille\n' })
    writeFileSync(join(root, 'src', 'a.js'), 'à moi\n')
    writeFileSync(join(root, 'src', 'voisin.js'), 'voisin\n')
    writeFileSync(join(root, 'carnet.json'), '{}\n')
    const dirty = await cycle.mainDirty(target)
    expect(dirty?.untouched?.sort()).toEqual(['carnet.json', 'src/voisin.js'])
    const handle = await cycle.stashMain(target)
    if (!handle) throw new Error('rien de mis de côté')
    expect(handle.count).toBe(1)
    // Pendant la fusion : le voisin et le carnet n'ont jamais quitté le disque.
    expect(status(root)).toEqual(['?? carnet.json', '?? src/voisin.js'])
    const shown = git(root, 'stash', 'show', '--include-untracked', '--name-only', handle.hash)
    expect(shown.split('\n')).toEqual(['src/a.js'])
    expect(await cycle.restoreMain(handle)).toEqual({ restored: true, count: 1 })
    expect(readFileSync(join(root, 'src', 'a.js'), 'utf8')).toBe('à moi\n')
  })

  it('fusion mise de côté : partie, les fichiers hors du chemin jamais déplacés', async () => {
    const { root, target, cycle } = await world({ 'app.js': 'app\n' })
    writeFileSync(join(root, 'README.md'), 'modifié\n')
    writeFileSync(join(root, 'carnet.json'), '{"à": "garder"}\n')
    const outcome = await cycle.merge(target, { stash: true })
    expect(outcome).toMatchObject({ status: 'merged', stash: { restored: true, count: 1 } })
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('modifié\n')
    expect(readFileSync(join(root, 'carnet.json'), 'utf8')).toBe('{"à": "garder"}\n')
    expect(stashes(root)).toBe(0)
  })

  it('renommage indexé : ses deux chemins partent ensemble et reviennent en renommage', async () => {
    const { root, target, cycle } = await world({ 'app.js': 'app\n' })
    git(root, 'mv', 'README.md', 'LISEZMOI.md')
    writeFileSync(join(root, 'carnet.json'), '{}\n')
    const handle = await cycle.stashMain(target)
    if (!handle) throw new Error('rien de mis de côté')
    expect(status(root)).toEqual(['?? carnet.json'])
    await cycle.restoreMain(handle)
    expect(status(root)).toEqual(['?? carnet.json', 'R  README.md -> LISEZMOI.md'])
  })

  it('« Committer d’abord » : un renommage coché par son nouveau chemin suffit, un non suivi hors du chemin peut rester décoché', async () => {
    const { root, target, cycle } = await world({ 'app.js': 'app\n' })
    git(root, 'mv', 'README.md', 'LISEZMOI.md')
    writeFileSync(join(root, 'carnet.json'), '{}\n')
    await expect(assertOnlyChecked(cycle, target, ['LISEZMOI.md'], false)).resolves.toBeUndefined()
    // Un fichier suivi modifié et pas coché refuse toujours.
    writeFileSync(join(root, 'src', 'garde.js'), 'changé\n')
    await expect(assertOnlyChecked(cycle, target, ['LISEZMOI.md'], false)).rejects.toThrow(
      /garde\.js/
    )
  })

  it('casse : un non suivi « readme » face au « README » de la fusion la refuse', async () => {
    const { root, target, cycle } = await world({ README: 'de la fille\n' })
    writeFileSync(join(root, 'readme'), 'à moi\n')
    const dirty = await cycle.mainDirty(target)
    expect(dirty?.files.map((f) => f.path)).toEqual(['readme'])
    expect(dirty?.untouched ?? []).toEqual([])
    expect(await cycle.merge(target)).toMatchObject({ status: 'main-dirty' })
  })

  it('encore refusée après la mise de côté (dépôt imbriqué) : remise, puis refus nommé', async () => {
    const { root, target, cycle } = await world({ 'vendor/x.js': 'x\n' })
    writeFileSync(join(root, 'README.md'), 'modifié\n')
    // Un dépôt imbriqué non suivi : `git stash -u` le laisse là (« Ignoring path vendor/ »).
    mkdirSync(join(root, 'vendor'))
    git(join(root, 'vendor'), 'init', '-q', '-b', 'main')
    writeFileSync(join(root, 'vendor', 'v.js'), 'v\n')
    git(join(root, 'vendor'), 'add', '.')
    git(join(root, 'vendor'), 'commit', '-qm', 'v')
    await expect(cycle.merge(target, { stash: true })).rejects.toThrow(/vendor/)
    // Rien de perdu : la modification est revenue, aucune entrée laissée dans git stash.
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('modifié\n')
    expect(stashes(root)).toBe(0)
    expect(git(root, 'rev-parse', 'main')).toBe(git(root, 'rev-parse', 'HEAD'))
    expect(existsSync(join(root, 'vendor', 'x.js'))).toBe(false)
  })

  it('remise en conflit : le fichier laissé en place n’est pas touché', async () => {
    const { root, target, cycle } = await world({ 'README.md': 'de la fille\n' })
    writeFileSync(join(root, 'README.md'), 'à moi\n')
    writeFileSync(join(root, 'carnet.json'), '{"à": "garder"}\n')
    const outcome = await cycle.merge(target, { stash: true })
    expect(outcome).toMatchObject({ status: 'merged', stash: { restored: false } })
    expect(readFileSync(join(root, 'carnet.json'), 'utf8')).toBe('{"à": "garder"}\n')
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toBe('de la fille\n')
    expect(status(root)).toEqual(['?? carnet.json'])
    expect(stashes(root)).toBe(1)
  })
})
