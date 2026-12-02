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
    // Revue C v4 V5 : une pause entre les pertes (liste), sans « . » caché (recette 1.4 finale).
    expect(plain(screen.getByTestId('orphans-confirm-dirty'))).toBe('2 fichiers non commités')
    expect(plain(screen.getByTestId('orphans-confirm-ahead'))).toBe('1 commit non fusionné')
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
    expect(removeOrphan).toHaveBeenCalledWith(
      expect.objectContaining({ root: PURGE.root, path: PURGE.path, purge: true })
    )
    expect(await screen.findByTestId('orphans-none')).toBeTruthy()
    // I5 : le focus ne reste pas sur la ligne partie ; il va au bouton « Rechercher » du titre.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('orphans-refresh')))
  })

  it('revues A et C de l’incrément 3 : refusé (nom étranger), la raison dite, « Reprendre » grisé', async () => {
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
        purgeBlocked: 'name'
      }
    ])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('ne porte pas le nom')
    const resume = screen.getByTestId('orphans-resume') as HTMLButtonElement
    expect(resume.disabled).toBe(true)
    expect(resume.getAttribute('aria-description')).toContain('ne porte pas le nom')
  })

  it('I6 : illisible (sans `.git` ni nom sûr) : la raison dite, « Ouvrir le dossier », rien d’effacé', async () => {
    const aside = vi.fn(async () => [])
    Object.assign(window, {
      api: { ...window.api, worktree: { ...window.api.worktree, aside } }
    })
    orphans.mockResolvedValue([
      {
        root: '/projets/demo',
        path: '/projets/demo/.worktrees/.bobine-purge-sanstirage',
        branch: '',
        dirty: 0,
        ahead: 0,
        ignored: 0,
        print: '',
        purge: true,
        purgeBlocked: 'unreadable'
      }
    ])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('Illisible pour git')
    expect(screen.queryByTestId('orphans-resume')).toBeNull()
    fireEvent.click(screen.getByTestId('orphans-reveal'))
    expect(aside).toHaveBeenCalledWith(expect.anything(), 'reveal')
    expect(removeOrphan).not.toHaveBeenCalled()
  })
  it('revue C de 3 bis (J2) : verrouillé, place libre : « Remettre à sa place », sans le texte faux', async () => {
    const ASIDE: OrphanWorktree = {
      root: '/projets/demo',
      path: '/projets/demo/.worktrees/.bobine-purge-w1-abcd',
      branch: '',
      dirty: 0,
      ahead: 0,
      ignored: 0,
      print: '',
      purge: true,
      purgeBlocked: 'registered',
      purgeHome: '/projets/demo/.worktrees/w1'
    }
    const aside = vi.fn(async () => [])
    Object.assign(window, {
      api: { ...window.api, worktree: { ...window.api.worktree, aside } }
    })
    orphans.mockResolvedValue([ASIDE])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('Verrouillé, mis de côté')
    // Le nom d'origine du worktree, le nom interne en infobulle.
    const name = row.querySelector('.orphan-name')
    expect(name?.textContent).toBe('w1')
    expect(name?.getAttribute('title')).toBe('.bobine-purge-w1-abcd')
    expect(row.querySelector('[title]')?.getAttribute('title')).toBe('/projets/demo/.worktrees/w1')
    expect(plain(row)).not.toContain('Déverrouillez')
    expect(screen.queryByTestId('orphans-resume')).toBeNull()
    fireEvent.click(screen.getByTestId('orphans-restore'))
    expect(aside).toHaveBeenCalledWith(
      expect.objectContaining({ root: ASIDE.root, path: ASIDE.path }),
      'restore'
    )
    expect(await screen.findByTestId('orphans-none')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('orphans-refresh')))
  })

  it('J2 : place prise : la place nommée, « Ouvrir le dossier » seulement, rien d’effacé', async () => {
    const aside = vi.fn(async () => [])
    Object.assign(window, {
      api: { ...window.api, worktree: { ...window.api.worktree, aside } }
    })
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
        purgeBlocked: 'registered',
        purgeHome: '/projets/demo/.worktrees/w1',
        purgeHomeTaken: true
      }
    ])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('sa place est prise')
    expect(screen.queryByTestId('orphans-restore')).toBeNull()
    expect(screen.queryByTestId('orphans-resume')).toBeNull()
    fireEvent.click(screen.getByTestId('orphans-reveal'))
    expect(aside).toHaveBeenCalledWith(expect.anything(), 'reveal')
    expect(removeOrphan).not.toHaveBeenCalled()
  })

  it('revue C (G5) : un gros effacement en cours se dit, sans bouton, et la liste est relue jusqu’à sa fin', async () => {
    orphans
      .mockResolvedValueOnce([
        {
          root: '/projets/demo',
          path: '/projets/demo/.worktrees/.bobine-purge-gros-ab12',
          branch: '',
          dirty: 0,
          ahead: 0,
          ignored: 0,
          print: '',
          purge: true,
          purgeErasing: true
        }
      ])
      .mockResolvedValue([])
    render(<OrphanWorktrees />)
    const row = await screen.findByTestId('orphans-purge')
    expect(plain(row)).toContain('Effacement en cours')
    expect(row.querySelector('button')).toBeNull()
    expect(await screen.findByTestId('orphans-none', {}, { timeout: 5000 })).toBeTruthy()
  })
})
