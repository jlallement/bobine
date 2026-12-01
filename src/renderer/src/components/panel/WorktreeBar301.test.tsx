/**
 * Barre du worktree, fiche 301 : commits perdus annoncés dans « Nettoyer » (et le compte transmis),
 * « Nettoyer » grisé pendant un tour, côté à choisir pour un conflit sans marqueurs, base
 * introuvable dite.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { WorktreeBar } from './WorktreeBar'

const view = (over: Partial<WorktreeCycleView> = {}): WorktreeCycleView => ({
  title: 'Fais les modifications',
  branch: 'bobine/x',
  path: '/repo/.worktrees/x',
  root: '/repo',
  base: 'abc1234',
  baseShort: 'abc1234',
  baseBranch: 'main',
  dirty: 0,
  ahead: 0,
  behind: 0,
  commits: [],
  merged: true,
  pr: { ok: false, reason: 'no-gh' },
  ...over
})

const original = window.api
function api() {
  const worktree = {
    ...original.worktree,
    cleanup: vi.fn(async () => ({})),
    pickSide: vi.fn(async () => undefined),
    mergeContinue: vi.fn(async () => ({ status: 'merged', kind: 'merge', base: 'main' }))
  }
  window.api = {
    ...original,
    pr: {
      ...original.pr,
      status: async () => ({ status: 'none', checkedAt: 0 }),
      onChanged: () => () => {}
    },
    worktree
  } as unknown as Window['api']
  return worktree
}
afterEach(() => {
  window.api = original
})

const bar = (info: WorktreeCycleView, onChanged = () => {}) =>
  render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={onChanged} />)

const flat = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')

describe('« Nettoyer » et les commits perdus (fiche 301)', () => {
  it('caractérisation : rien à perdre — ni avertissement ni compte transmis', async () => {
    const worktree = api()
    bar(view({ lost: 0 }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(screen.queryByTestId('worktree-cleanup-lost')).toBeNull()
    expect(screen.getByTestId('worktree-cleanup-keep').className).toContain('ghost')
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(worktree.cleanup).toHaveBeenCalledWith('c1'))
  })

  it('caractérisation : vue sans compte (main d’avant) — comme rien à perdre', async () => {
    const worktree = api()
    bar(view())
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(screen.queryByTestId('worktree-cleanup-lost')).toBeNull()
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(worktree.cleanup).toHaveBeenCalledWith('c1'))
  })

  it('3 commits seraient perdus : dit, « Garder » par défaut, le compte part avec la confirmation', async () => {
    const worktree = api()
    bar(view({ lost: 3, lossPrint: 'abcdef12' }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(flat(screen.getByTestId('worktree-cleanup-lost').textContent)).toContain(
      '3 commits de la branche ne sont gardés par aucune autre branche'
    )
    const keep = screen.getByTestId('worktree-cleanup-keep')
    expect(keep.className).toContain('ghost')
    expect(document.activeElement).toBe(keep)
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(worktree.cleanup).toHaveBeenCalledWith('c1', { seen: 'abcdef12' }))
  })

  it('« Garder » : rien n’est supprimé', () => {
    const worktree = api()
    bar(view({ lost: 1 }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-keep'))
    expect(worktree.cleanup).not.toHaveBeenCalled()
  })

  it('pendant un tour de l’agent : « Nettoyer » grisé, avec sa raison', () => {
    api()
    bar(view({ turn: true }))
    // Grisé avec sa raison, au survol et au clavier (ReasonButton, fiche 287).
    const button = screen.getByTestId('worktree-cleanup')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('data-reason')).toBeTruthy()
  })
})

describe('conflit sans marqueurs : choisir le côté (fiche 301)', () => {
  it('fichier indécis : deux choix ; « Garder celle de main » l’envoie, puis la ligne disparaît', async () => {
    const worktree = api()
    const changed = vi.fn()
    bar(
      view({
        merged: false,
        ahead: 1,
        merging: { files: ['notes.txt', 'image.bin'], undecided: ['image.bin'] }
      }),
      changed
    )
    const pickers = screen.getAllByTestId('worktree-side-picker')
    expect(pickers).toHaveLength(1)
    expect(screen.getByTestId('worktree-keep-base').textContent).toBe('Garder celle de main')
    fireEvent.click(screen.getByTestId('worktree-keep-base'))
    await waitFor(() => expect(worktree.pickSide).toHaveBeenCalledWith('c1', 'image.bin', 'base'))
    await waitFor(() => expect(screen.queryByTestId('worktree-side-picker')).toBeNull())
    expect(screen.getAllByTestId('worktree-conflict-file').map((li) => li.textContent)).toEqual([
      'notes.txt'
    ])
    expect(changed).toHaveBeenCalled()
  })

  it('« Garder celle de la branche » : côté branche envoyé', async () => {
    const worktree = api()
    bar(view({ merged: false, ahead: 1, merging: { files: ['a.bin'], undecided: ['a.bin'] } }))
    fireEvent.click(screen.getByTestId('worktree-keep-branch'))
    await waitFor(() => expect(worktree.pickSide).toHaveBeenCalledWith('c1', 'a.bin', 'branch'))
  })

  it('caractérisation : conflits texte seuls — aucun choix proposé', () => {
    api()
    bar(view({ merged: false, ahead: 1, merging: { files: ['notes.txt'] } }))
    expect(screen.queryByTestId('worktree-side-picker')).toBeNull()
    expect(screen.getByTestId('worktree-merge-retry')).toBeTruthy()
  })

  it('choix refusé par le main : erreur dite, la ligne reste', async () => {
    const worktree = api()
    worktree.pickSide.mockRejectedValueOnce(new Error('« a.bin » n’est pas (ou plus) en conflit'))
    bar(view({ merged: false, ahead: 1, merging: { files: ['a.bin'], undecided: ['a.bin'] } }))
    fireEvent.click(screen.getByTestId('worktree-keep-base'))
    expect(await screen.findByTestId('worktree-error')).toBeTruthy()
    expect(screen.getByTestId('worktree-side-picker')).toBeTruthy()
  })
})

describe('base introuvable (fiche 301)', () => {
  it('dit dans l’état ; « Fusionner » grisé avec sa raison ; ni « fusionnée » ni « Nettoyer »', () => {
    api()
    bar(view({ merged: false, ahead: 2, baseMissing: true, baseBranch: 'feature-x', lost: 2 }))
    expect(flat(screen.getByTestId('worktree-state').textContent)).toContain('feature-x')
    expect(flat(screen.getByTestId('worktree-state').textContent)).toContain('introuvable')
    const merge = screen.getByTestId('worktree-merge') as HTMLButtonElement
    expect(merge.disabled || merge.getAttribute('aria-disabled') === 'true').toBe(true)
    expect(screen.queryByTestId('worktree-cleanup')).toBeNull()
  })
})
