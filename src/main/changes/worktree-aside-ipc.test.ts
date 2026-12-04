/**
 * Revue C de 3 bis (J2) : « Remettre à sa place » et « Ouvrir le dossier » ne visent qu'un dépôt
 * connu de Bobine (H2) et, pour l'ouverture, qu'un dossier mis de côté de ce dépôt.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { commitCheckMain, restoreAsideNow, revealAsideNow } from './worktree-aside-ipc'
import { PURGE_PREFIX } from './worktree-purge'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function deps(known: string) {
  const restoreAside = vi.fn(async () => 'restored' as const)
  const reveal = vi.fn()
  return {
    restoreAside,
    reveal,
    deps: {
      conversations: {
        worktreePaths: () => [],
        state: () => ({ conversations: [] })
      } as never,
      recentWorkspaces: () => [known],
      worktrees: { resumePurge: vi.fn(async () => true), restoreAside },
      reveal
    }
  }
}

function repo() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'aside-ipc-')))
  dirs.push(root)
  const aside = join(root, '.worktrees', `${PURGE_PREFIX}w1-abcd`)
  mkdirSync(aside, { recursive: true })
  return { root, aside }
}

describe('worktrees mis de côté vus de Réglages (J2)', () => {
  it('un dépôt inconnu de Bobine : refusé, rien de renommé ni d’ouvert', async () => {
    const { root, aside } = repo()
    const { deps: d, restoreAside, reveal } = deps('/ailleurs')
    const ref = { root, path: aside, branch: '', purge: true as const }
    await expect(restoreAsideNow(d, ref)).rejects.toThrow()
    await expect(revealAsideNow(d, ref)).rejects.toThrow()
    expect(restoreAside).not.toHaveBeenCalled()
    expect(reveal).not.toHaveBeenCalled()
  })

  it('« Ouvrir le dossier » : seulement un dossier mis de côté du dépôt', async () => {
    const { root, aside } = repo()
    const { deps: d, reveal } = deps(root)
    await expect(
      revealAsideNow(d, { root, path: join(root, 'src'), branch: '', purge: true })
    ).rejects.toThrow()
    expect(reveal).not.toHaveBeenCalled()
    await revealAsideNow(d, { root, path: aside, branch: '', purge: true })
    expect(reveal).toHaveBeenCalledWith(aside)
  })

  it('place prise : refusé, la raison dite', async () => {
    const { root, aside } = repo()
    const { deps: d, restoreAside } = deps(root)
    restoreAside.mockResolvedValueOnce('taken' as never)
    await expect(
      restoreAsideNow(d, { root, path: aside, branch: '', purge: true })
    ).rejects.toThrow(/place est prise/)
  })
})

describe('« Committer d’abord » : règle de la 312 dans le dossier principal (fiche 316)', () => {
  it('dépôt inconnu refusé ; connu : la vérification de la 312 dans ce dossier', async () => {
    const { root } = repo()
    const checkCommit = vi.fn(async () => ({ unmerged: [], markers: [{ path: 'a', lines: [1] }] }))
    const base = deps(root).deps
    await expect(
      commitCheckMain({ ...base, checkCommit }, 'c1', '/ailleurs', ['a'])
    ).rejects.toThrow()
    expect(checkCommit).not.toHaveBeenCalled()
    expect(await commitCheckMain({ ...base, checkCommit }, 'c1', root, ['a', 3])).toEqual({
      unmerged: [],
      markers: [{ path: 'a', lines: [1] }]
    })
    expect(checkCommit).toHaveBeenCalledWith(root, ['a'])
  })
})
