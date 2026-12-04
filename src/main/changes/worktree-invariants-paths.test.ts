/**
 * Fiche 316 : les clés de chemins du harnais des invariants, sur les deux systèmes (diagnostic
 * « fichier disparu sans annonce » sous Windows, 2026-12-04). Les chemins de Windows sont bâtis
 * avec `path.win32`, comme `join` les rend là-bas : l'essai tourne pareil sur Mac et sous Linux.
 */
import { posix, win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dirKey, gitPath, inWorktrees, related, within } from './worktree-invariants-paths'

const systems = [
  {
    system: 'windows' as const,
    path: win32,
    root: 'C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\inv-316-x'
  },
  { system: 'posix' as const, path: posix, root: '/private/var/folders/x/inv-316-x' }
]

describe('clés de chemins du harnais des invariants (fiche 316)', () => {
  for (const { system, path, root } of systems) {
    const wt = path.join(root, '.worktrees', '20261204-2022-1a33')
    const file = path.join(wt, 'depot3', 'a.txt')

    it(`${system} : un dépôt imbriqué annoncé (\`loss.repos\`) couvre ses fichiers`, () => {
      expect(within(file, path.join(wt, 'depot3'), system)).toBe(true)
    })

    it(`${system} : l'entrée \`?? depot3/\` couvre ses fichiers, quel que soit le séparateur final`, () => {
      // `join` garde le séparateur final : `…/depot3/` (posix), `…\depot3\` (win32).
      expect(within(file, path.join(wt, 'depot3/'), system)).toBe(true)
      expect(dirKey(path.join(wt, 'depot3/'), system)).toBe(path.join(wt, 'depot3'))
    })

    it(`${system} : jamais un voisin au nom plus long, jamais un parent`, () => {
      expect(within(path.join(wt, 'depot30', 'a.txt'), path.join(wt, 'depot3'), system)).toBe(false)
      expect(within(wt, path.join(wt, 'depot3'), system)).toBe(false)
      expect(within(path.join(root, 'depot3', 'a.txt'), path.join(wt, 'depot3'), system)).toBe(
        false
      )
    })

    it(`${system} : le dossier principal et ses worktrees`, () => {
      expect(within(path.join(root, 'README.md'), root, system)).toBe(true)
      expect(inWorktrees(file, system)).toBe(true)
      expect(inWorktrees(path.join(root, 'src', 'a.ts'), system)).toBe(false)
    })

    it(`${system} : \`copiesOf\` ne parcourt que le worktree, ses parents et ce qu'il contient`, () => {
      const other = path.join(root, '.worktrees', 'autre')
      const inner = path.join(wt, 'sous')
      expect(related([root, wt, other, inner], wt, system)).toEqual([root, wt, inner])
    })

    it(`${system} : chemin de git en \`/\` (\`git show HASH:chemin\`, \`ls-files\`)`, () => {
      expect(gitPath(path.relative(wt, file), system)).toBe('depot3/a.txt')
    })
  }

  it('windows : sans casse et `/` contre `\\`, comme les clés de l’app (`samePath`)', () => {
    const wt = 'C:\\Users\\x\\depot\\.worktrees\\w'
    expect(within('c:/users/x/depot/.worktrees/w/depot3/a.txt', `${wt}\\depot3`, 'windows')).toBe(
      true
    )
    expect(inWorktrees('C:/Users/x/depot/.worktrees/w/a.txt', 'windows')).toBe(true)
  })

  it('le défaut corrigé : `/` collé après un `join` de win32 ne couvrait rien', () => {
    const wt = 'C:\\Users\\x\\depot\\.worktrees\\w'
    const file = win32.join(wt, 'depot3', 'a.txt')
    // Les anciennes clés du harnais (l. 464, 491-493, 505, 512 avant correction).
    expect(file.startsWith(`${win32.join(wt, 'depot3')}/`)).toBe(false)
    expect(file.startsWith(`${win32.join(wt, 'depot3/')}/`)).toBe(false)
    expect(file.startsWith(`${wt}/`)).toBe(false)
    // Les nouvelles.
    expect(within(file, win32.join(wt, 'depot3'), 'windows')).toBe(true)
    expect(within(file, win32.join(wt, 'depot3/'), 'windows')).toBe(true)
    expect(within(file, wt, 'windows')).toBe(true)
  })
})
