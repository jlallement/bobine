import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrphanWorktree } from '@shared/worktree-cycle'
import { OrphanWorktrees } from './OrphanWorktrees'

/**
 * Réglages › Données › Worktrees orphelins (fiches 110, 126) : remplace les vérifications de
 * composant de l'e2e `worktree-cycle` (n° 17, 18). La détection et la suppression réelles (dossier,
 * branche) sont dans `worktree-ipc.test.ts` (main).
 */

const ORPHAN: OrphanWorktree = {
  root: '/projets/demo',
  path: '/projets/demo/.bobine/worktrees/essai',
  branch: 'bobine/essai',
  dirty: 2,
  ahead: 1,
  ignored: 0,
  print: 'a1b2c3d4e5f60718'
}

/** Texte affiché, insécables de la typographie française ramenées à des espaces. */
const plain = (el: HTMLElement) => (el.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')

const api = window.api
let orphans: ReturnType<typeof vi.fn>
let removeOrphan: ReturnType<typeof vi.fn>
/** L'évènement du main « corbeille changée » (fiche 228). */
let orphansChanged: (() => void) | undefined

beforeEach(() => {
  orphans = vi.fn(async () => [ORPHAN])
  removeOrphan = vi.fn(async () => [])
  orphansChanged = undefined
  const onOrphansChanged = (listener: () => void) => {
    orphansChanged = listener
    return () => (orphansChanged = undefined)
  }
  Object.assign(window, {
    api: { ...api, worktree: { ...api.worktree, orphans, removeOrphan, onOrphansChanged } }
  })
})
afterEach(() => {
  Object.assign(window, { api })
})

describe('Réglages › Données : worktrees orphelins (fiche 110)', () => {
  it('orphelin listé : sa branche, ce qu’il contient, le chemin en infobulle', async () => {
    render(<OrphanWorktrees />)
    const list = await screen.findByTestId('orphans')
    expect(list.textContent).toContain('bobine/essai')
    expect(plain(list)).toContain('2 fichiers non commités · 1 commit non fusionné')
    // Revue C (F2, F3) : les pertes en ambre, comme dans la vue Git.
    expect(screen.getByTestId('orphans-loss').classList.contains('worktree-loss-inline')).toBe(true)
    expect(list.querySelector(`[title="${ORPHAN.path}"]`)).toBeTruthy()
  })

  it('« Nettoyer » : rien n’est supprimé avant la confirmation, qui dit ce qui sera perdu', async () => {
    render(<OrphanWorktrees />)
    fireEvent.click(await screen.findByTestId('orphans-clean'))
    expect(removeOrphan).not.toHaveBeenCalled()
    const ask = plain(screen.getByTestId('orphans-confirm'))
    expect(ask).toContain('Supprimer le worktree bobine/essai et sa branche ?')
    // Revue C (M3, F3) : le modèle unique, pertes en ambre, une ligne chacune.
    // Revue C v4 V5 : chaque perte finit par une pause pour le lecteur d'écran.
    expect(plain(screen.getByTestId('orphans-confirm-dirty'))).toBe('2 fichiers non commités.')
    expect(plain(screen.getByTestId('orphans-confirm-ahead'))).toBe('1 commit non fusionné.')
    expect(screen.getByTestId('orphans-confirm-dirty').className).toBe('confirm-block-loss')
    expect(document.activeElement).toBe(screen.getByTestId('orphans-confirm-keep'))
    fireEvent.click(screen.getByTestId('orphans-confirm-keep'))
    expect(removeOrphan).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('orphans-clean'))
    await act(async () => {
      fireEvent.click(screen.getByTestId('orphans-confirm-confirm'))
    })
    expect(removeOrphan).toHaveBeenCalledWith(ORPHAN)
    expect(screen.getByTestId('orphans-none')).toBeTruthy()
  })

  it('corbeille changée (restauration…) : la liste est relue sans ⟳ (chasse rc.5)', async () => {
    const { unmount } = render(<OrphanWorktrees />)
    await screen.findByTestId('orphans')
    orphans.mockResolvedValue([])
    await act(async () => orphansChanged?.())
    expect(screen.getByTestId('orphans-none')).toBeTruthy()
    unmount()
    expect(orphansChanged).toBeUndefined()
  })

  it('« Nettoyer » refusé par le main (worktree tenu entre-temps) : erreur dite, liste relue', async () => {
    removeOrphan.mockRejectedValue(new Error('Ce worktree sert encore à une conversation'))
    render(<OrphanWorktrees />)
    fireEvent.click(await screen.findByTestId('orphans-clean'))
    orphans.mockResolvedValue([])
    await act(async () => {
      fireEvent.click(screen.getByTestId('orphans-confirm-confirm'))
    })
    expect(screen.getByText(/sert encore à une conversation/)).toBeTruthy()
    expect(screen.getByTestId('orphans-none')).toBeTruthy()
  })

  it('aucun orphelin : « Aucun. »', async () => {
    orphans.mockResolvedValue([])
    render(<OrphanWorktrees />)
    expect((await screen.findByTestId('orphans-none')).textContent).toBe('Aucun.')
  })

  it('revue finale C 2 (G1) : un effacement interrompu se voit, et « Reprendre » le finit', async () => {
    const PURGE: OrphanWorktree = {
      root: '/projets/demo',
      path: '/projets/demo/.worktrees/.bobine-purge-20261202-1000-ab12-cd34',
      branch: '',
      dirty: 0,
      ahead: 0,
      ignored: 0,
      print: '',
      purge: true
    }
    orphans.mockResolvedValue([PURGE])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('Effacement interrompu')
    expect(screen.queryByTestId('orphans-clean')).toBeNull()
    fireEvent.click(screen.getByTestId('orphans-resume'))
    expect(removeOrphan).toHaveBeenCalledWith(PURGE)
    expect(await screen.findByTestId('orphans-none')).toBeTruthy()
    // I5 : le focus ne reste pas sur la ligne partie ; il va au bouton « Rechercher » du titre.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('orphans-refresh')))
  })

  it('revues A et C de l’incrément 3 : refusé (worktree encore connu de git), la raison dite, « Reprendre » grisé', async () => {
    orphans.mockResolvedValue([
      {
        root: '/projets/demo',
        path: '/projets/demo/.worktrees/.bobine-purge-w1-abcd',
        branch: '',
        dirty: 0,
        ahead: 0,
        ignored: 0,
        print: '',
        purge: true,
        purgeBlocked: 'registered'
      }
    ])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('git connaît encore ce worktree')
    const resume = screen.getByTestId('orphans-resume') as HTMLButtonElement
    expect(resume.disabled).toBe(true)
    expect(resume.getAttribute('aria-description')).toContain('git connaît encore ce worktree')
  })
})
