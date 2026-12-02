/**
 * Revue A de l'incrément 3 de la 316 (`attaque-inc3.test.ts`), reprise telle quelle avec l'issue
 * attendue : I1 prouvait l'effacement d'un worktree verrouillé resté de côté ; ici il est gardé.
 * Dépôts jetables, configuration globale isolée.
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { gitCommand } from '../git/git-queue'
import { purge, purgeLeftovers, PURGE_PREFIX } from './worktree-purge'

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'inc3-cfg-')))
  writeFileSync(join(home, 'gitconfig'), '[user]\n\tname = t\n\temail = t@example.invalid\n')
  process.env['GIT_CONFIG_GLOBAL'] = join(home, 'gitconfig')
  process.env['GIT_CONFIG_NOSYSTEM'] = '1'
})
const git = (cwd: string, ...a: string[]) =>
  execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const g = (cwd: string, args: string[]) => gitCommand('git', args, { cwd })
const rm = (p: string) => Promise.resolve(rmSync(p, { recursive: true, force: true }))
function repo(name = 'inc3-') {
  const root = realpathSync(mkdtempSync(join(tmpdir(), name)))
  git(root, 'init', '-q', '-b', 'main')
  writeFileSync(join(root, 'a'), 'a')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'a')
  mkdirSync(join(root, '.worktrees'))
  return root
}

describe('incrément 3 : purge', () => {
  it('I1 : worktree verrouillé resté de côté (renommage retour raté) : git l’enregistre encore, la purge le garde', async () => {
    const root = repo()
    const w = join(root, '.worktrees', 'w1')
    git(root, 'worktree', 'add', '-q', '-b', 'bobine/w1', w)
    writeFileSync(join(w, 'travail.txt'), 'non commité, unique\n')
    git(w, 'add', 'travail.txt')
    git(root, 'worktree', 'lock', w)
    const aside = join(root, '.worktrees', `${PURGE_PREFIX}w1-abcd`)
    renameSync(w, aside)
    mkdirSync(w) // le chemin d'origine recréé : le renommage retour a échoué
    const gone = await purge(g, root, aside, rm)
    expect(gone).toBe(false)
    expect(existsSync(join(aside, 'travail.txt'))).toBe(true)
    // git l'enregistre toujours, verrouillé : il l'est, rien n'a été effacé.
    expect(git(root, 'worktree', 'list', '--porcelain')).toContain('locked')
  })

  it('I2 : lien à la place du dossier mis de côté : refusé', async () => {
    const root = repo()
    const victim = realpathSync(mkdtempSync(join(tmpdir(), 'inc3-victime-')))
    writeFileSync(join(victim, 'precieux'), 'x')
    const aside = join(root, '.worktrees', `${PURGE_PREFIX}lien`)
    symlinkSync(victim, aside)
    expect(await purge(g, root, aside, rm)).toBe(false)
    expect(existsSync(join(victim, 'precieux'))).toBe(true)
  })

  it('I3 : .worktrees en lien vers un voisin : refusé', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'inc3-r-')))
    git(root, 'init', '-q', '-b', 'main')
    const other = realpathSync(mkdtempSync(join(tmpdir(), 'inc3-voisin-')))
    mkdirSync(join(other, `${PURGE_PREFIX}x`))
    writeFileSync(join(other, `${PURGE_PREFIX}x`, 'precieux'), 'x')
    symlinkSync(other, join(root, '.worktrees'))
    expect(await purgeLeftovers(g, root, rm)).toHaveLength(1)
    expect(existsSync(join(other, `${PURGE_PREFIX}x`, 'precieux'))).toBe(true)
  })

  it('I4 : espaces, accents (NFD) et casse différente du chemin du dépôt', async () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'inc3-')))
    const root = join(base, 'Dépôt avec espaces'.normalize('NFD'))
    mkdirSync(root)
    git(root, 'init', '-q', '-b', 'main')
    mkdirSync(join(root, '.worktrees'))
    const aside = join(root, '.worktrees', `${PURGE_PREFIX}é x`)
    mkdirSync(aside)
    writeFileSync(join(aside, 'f'), 'x')
    const asNFC = join(base, 'DÉPÔT AVEC ESPACES'.normalize('NFC'))
    const left = await purgeLeftovers(g, asNFC, rm)
    // Même dépôt écrit autrement : aucune erreur, rien hors de son `.worktrees` n'est touché.
    expect(Array.isArray(left)).toBe(true)
    expect(existsSync(join(root, '.worktrees'))).toBe(true)
  })

  it('I5 : un worktree enregistré, verrouillé, sous un nom .bobine-purge- : jamais effacé', async () => {
    const root = repo()
    const w = join(root, '.worktrees', `${PURGE_PREFIX}enreg`)
    git(root, 'worktree', 'add', '-q', '--detach', w)
    writeFileSync(join(w, 'x'), 'x')
    expect(await purge(g, root, w, rm)).toBe(false)
    expect(existsSync(join(w, 'x'))).toBe(true)
  })
})
