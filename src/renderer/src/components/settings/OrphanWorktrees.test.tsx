import { t } from 'i18next'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrphanWorktree } from '@shared/worktree-cycle'
import { OrphanWorktrees } from './OrphanWorktrees'

/**
 * Réglages › Données › Worktrees orphelins (fiches 110, 329) : en lecture seule. La détection
 * réelle est dans `worktree-ipc.test.ts` et `family-delete.test.ts` (main).
 */

const ORPHAN: OrphanWorktree = {
  root: '/projets/demo',
  path: '/projets/demo/.worktrees/essai',
  branch: 'bobine/essai'
}
const GONE: OrphanWorktree = {
  root: '/projets/demo',
  path: '/projets/demo/.worktrees/parti',
  branch: 'bobine/parti',
  missing: true
}

const api = window.api
let orphans: ReturnType<typeof vi.fn>
let openTerminal: ReturnType<typeof vi.fn>

beforeEach(() => {
  orphans = vi.fn(async () => [ORPHAN, GONE])
  openTerminal = vi.fn(async () => undefined)
  Object.assign(window, { api: { ...api, worktree: { ...api.worktree, orphans, openTerminal } } })
})
afterEach(() => {
  Object.assign(window, { api })
})

describe('Réglages › Données : worktrees orphelins (fiches 110, 329)', () => {
  it('listés en lecture seule : la branche, le chemin en infobulle, aucun geste qui supprime', async () => {
    render(<OrphanWorktrees />)
    const list = await screen.findByTestId('orphans')
    expect(screen.getAllByTestId('orphans-row')).toHaveLength(2)
    expect(list.textContent).toContain('bobine/essai')
    expect(list.querySelector(`[title="${ORPHAN.path}"]`)).toBeTruthy()
    // Un seul bouton par worktree présent : « Ouvrir le terminal ».
    expect(screen.getAllByRole('button', { name: /./ }).map((b) => b.dataset.testid)).toEqual([
      'orphans-refresh',
      'orphans-terminal'
    ])
  })

  it('« Ouvrir le terminal » : dans ce worktree ; un dossier parti le dit, sans bouton', async () => {
    render(<OrphanWorktrees />)
    fireEvent.click(await screen.findByTestId('orphans-terminal'))
    expect(openTerminal).toHaveBeenCalledWith(ORPHAN.path)
    expect(screen.getByTestId('orphans-missing').textContent).toBe(
      t('settings.data.orphans.missing')
    )
  })

  it('refus du main (plus orphelin entre-temps) : l’erreur dite', async () => {
    openTerminal.mockRejectedValueOnce(new Error('Plus de worktree ici.'))
    render(<OrphanWorktrees />)
    fireEvent.click(await screen.findByTestId('orphans-terminal'))
    await screen.findByText(/Plus de worktree ici/)
  })

  it('« Rechercher » relit la liste ; aucun orphelin : « Aucun. »', async () => {
    render(<OrphanWorktrees />)
    await screen.findByTestId('orphans')
    orphans.mockResolvedValueOnce([])
    fireEvent.click(screen.getByTestId('orphans-refresh'))
    await waitFor(() => expect(screen.getByTestId('orphans-none')).toBeTruthy())
    expect(orphans).toHaveBeenCalledTimes(2)
  })
})
