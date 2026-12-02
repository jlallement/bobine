/**
 * Fiche 316, chasse 1.4 dev (F2, bloquant) : la remise d'une mise de côté en conflit ne laisse
 * jamais de fichier non fusionné ni de marqueurs. Le dossier revient exactement à son état d'après
 * la fusion, pour les seuls chemins de l'entrée ; l'entrée reste intacte dans `git stash` (rien de
 * perdu), un autre fichier non commité, hors de l'entrée, ne bouge pas. Vrai git, dépôts jetables.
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
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { gitCommand, queuedGit } from '../git/git-queue'
import { stashPush, stashRestore } from './main-stash'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'stash-316-cfg-')))
  writeFileSync(
    join(home, 'gitconfig'),
    '[user]\n\tname = t\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n'
  )
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const run = queuedGit(gitCommand)
const gitIn = (cwd: string) => ({
  cwd,
  run: (args: string[], timeoutMs?: number) =>
    run('git', args, { cwd, ...(timeoutMs ? { timeoutMs } : {}) }),
  exec: async (args: string[], timeoutMs?: number) => {
    const result = await run('git', args, { cwd, ...(timeoutMs ? { timeoutMs } : {}) })
    if (result.code !== 0) throw new Error(result.stderr)
    return result.stdout.toString('utf8').trim()
  }
})

/**
 * Le dossier principal avec une modification non commitée de `todo.js` (et un fichier non suivi,
 * et un fichier indexé), mise de côté ; puis la fusion fait avancer `main` sur `todo.js`.
 */
async function world() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'stash-316-')))
  dirs.push(root)
  writeFileSync(join(root, 'todo.js'), 'module.exports = [\n  "a",\n]\n')
  writeFileSync(join(root, 'autre.js'), 'autre\n')
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'init')
  writeFileSync(join(root, 'todo.js'), 'module.exports = [\n  "a",\n  "de-moi",\n]\n')
  mkdirSync(join(root, 'notes'))
  writeFileSync(join(root, 'notes', 'idee.md'), 'une idée\n')
  writeFileSync(join(root, 'indexe.txt'), 'indexé\n')
  git(root, 'add', 'indexe.txt')
  const handle = await stashPush(gitIn(root), root, 'c1', 'bobine: avant fusion', 3)
  if (!handle) throw new Error('rien de mis de côté')
  // La fusion des travaux : `main` change la même ligne.
  writeFileSync(join(root, 'todo.js'), 'module.exports = [\n  "a",\n  "de-la-fille",\n]\n')
  git(root, 'commit', '-qam', 'fusion de la fille')
  return { root, handle }
}

const status = (root: string) => git(root, 'status', '--porcelain=v1', '--untracked-files=all')

describe('retour d’une mise de côté en conflit (chasse 1.4 dev, F2)', () => {
  it('ni non fusionné ni marqueurs ; le dossier d’après la fusion ; l’entrée intacte, à reprendre', async () => {
    const { root, handle } = await world()
    const entry = git(root, 'stash', 'show', '-p', '--include-untracked', handle.hash)
    const outcome = await stashRestore(gitIn(root), handle)
    expect(outcome).toMatchObject({
      restored: false,
      conflicts: ['todo.js'],
      command: `git stash apply ${handle.hash}`
    })
    expect('dirty' in outcome).toBe(false)
    expect(status(root)).toBe('')
    expect(readFileSync(join(root, 'todo.js'), 'utf8')).toBe(
      'module.exports = [\n  "a",\n  "de-la-fille",\n]\n'
    )
    expect(existsSync(join(root, 'notes'))).toBe(false)
    expect(existsSync(join(root, 'indexe.txt'))).toBe(false)
    // Rien de perdu : l'entrée est toujours là, avec le même contenu.
    expect(git(root, 'stash', 'list', '--format=%H')).toContain(handle.hash)
    expect(git(root, 'stash', 'show', '-p', '--include-untracked', handle.hash)).toBe(entry)
  })

  it('un autre fichier non commité, hors de l’entrée, ne bouge pas', async () => {
    const { root, handle } = await world()
    // Écrit après la mise de côté (l'agent, ou l'utilisateur pendant la fusion).
    writeFileSync(join(root, 'autre.js'), 'autre, modifié pendant la fusion\n')
    writeFileSync(join(root, 'brouillon.txt'), 'à garder\n')
    const before = status(root)
    const outcome = await stashRestore(gitIn(root), handle)
    expect(outcome).toMatchObject({ restored: false, conflicts: ['todo.js'] })
    expect('dirty' in outcome).toBe(false)
    expect(status(root)).toBe(before)
    expect(readFileSync(join(root, 'autre.js'), 'utf8')).toBe('autre, modifié pendant la fusion\n')
    expect(readFileSync(join(root, 'brouillon.txt'), 'utf8')).toBe('à garder\n')
    expect(readFileSync(join(root, 'todo.js'), 'utf8')).not.toContain('<<<<<<<')
    expect(git(root, 'stash', 'list', '--format=%H')).toContain(handle.hash)
  })

  it('la commande donnée reprend bien tout (le conflit, à résoudre à la main)', async () => {
    const { root, handle } = await world()
    const outcome = await stashRestore(gitIn(root), handle)
    if (outcome.restored || !outcome.command) throw new Error('attendu : non remis')
    try {
      execFileSync('sh', ['-c', outcome.command], { cwd: root, stdio: 'ignore' })
    } catch {
      // Le conflit, attendu.
    }
    expect(readFileSync(join(root, 'notes', 'idee.md'), 'utf8')).toBe('une idée\n')
    expect(readFileSync(join(root, 'todo.js'), 'utf8')).toContain('de-moi')
  })

  it('sans conflit : remis, l’entrée retirée (témoin)', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'stash-316-ok-')))
    dirs.push(root)
    writeFileSync(join(root, 'a.txt'), 'a\n')
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'init')
    writeFileSync(join(root, 'a.txt'), 'a modifié\n')
    const handle = await stashPush(gitIn(root), root, 'c1', 'bobine', 1)
    if (!handle) throw new Error('rien de mis de côté')
    writeFileSync(join(root, 'b.txt'), 'b\n')
    git(root, 'add', 'b.txt')
    git(root, 'commit', '-qm', 'fusion')
    expect(await stashRestore(gitIn(root), handle)).toEqual({ restored: true, count: 1 })
    expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('a modifié\n')
    expect(git(root, 'stash', 'list')).toBe('')
  })
})

describe('retrait de l’entrée après la remise (revue A finale de la 316)', () => {
  it('une mise de côté faite entre la lecture de la pile et le retrait n’est jamais supprimée', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'stash-316-drop-')))
    dirs.push(root)
    writeFileSync(join(root, 'a.txt'), 'a\n')
    writeFileSync(join(root, 'b.txt'), 'b\n')
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'init')
    writeFileSync(join(root, 'a.txt'), 'à remettre\n')
    const base = gitIn(root)
    const handle = await stashPush(base, root, 'c1', 'bobine: avant fusion', 1)
    if (!handle) throw new Error('rien de mis de côté')
    // Quelqu'un met de côté son propre travail juste après la lecture de la pile par Bobine.
    let raced = false
    const racing = {
      ...base,
      run: async (args: string[], timeoutMs?: number) => {
        const result = await base.run(args, timeoutMs)
        if (!raced && args[0] === 'stash' && args[1] === 'list') {
          raced = true
          writeFileSync(join(root, 'b.txt'), 'le travail d’un autre\n')
          git(root, 'stash', 'push', '-m', 'autre', '--', 'b.txt')
        }
        return result
      }
    }
    expect(await stashRestore(racing, handle)).toEqual({ restored: true, count: 1 })
    expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('à remettre\n')
    // L'entrée de l'autre est toujours là, la seule de la pile.
    expect(git(root, 'stash', 'list', '--format=%s')).toBe('On main: autre')
    git(root, 'stash', 'pop', '-q')
    expect(readFileSync(join(root, 'b.txt'), 'utf8')).toBe('le travail d’un autre\n')
  })
})

describe('remise bloquée par un fichier que la fusion a écrit (recette 1.4 finale, f1)', () => {
  it('le fichier en cause est nommé, la commande pour reprendre donnée', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'stash-316-f1-')))
    dirs.push(root)
    writeFileSync(join(root, 'a.txt'), 'a\n')
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'init')
    mkdirSync(join(root, 'docs'))
    writeFileSync(join(root, 'docs', 'aide.md'), 'mon texte\n')
    const handle = await stashPush(gitIn(root), root, 'c1', 'bobine: avant fusion', 1)
    if (!handle) throw new Error('rien de mis de côté')
    // La fusion écrit le même chemin.
    mkdirSync(join(root, 'docs'), { recursive: true })
    writeFileSync(join(root, 'docs', 'aide.md'), 'celui de la fusion\n')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'fusion')
    const outcome = await stashRestore(gitIn(root), handle)
    expect(outcome).toMatchObject({
      restored: false,
      conflicts: ['docs/aide.md'],
      command: `git stash apply ${handle.hash}`
    })
    expect(readFileSync(join(root, 'docs', 'aide.md'), 'utf8')).toBe('celui de la fusion\n')
    expect(git(root, 'stash', 'list', '--format=%H')).toBe(handle.hash)
  })
})
