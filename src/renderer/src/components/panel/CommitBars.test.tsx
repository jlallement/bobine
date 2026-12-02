import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { MergeOutcome, WorktreeCycleView } from '@shared/worktree-cycle'
import { WorktreeBar } from './WorktreeBar'

const text = (id: string) => screen.getByTestId(id).textContent
/** Fiche 246 : la proposition arrive du main (ici le repli, réglage coupé) ; le champ s'ouvre. */
const settled = (testid: string) =>
  waitFor(() =>
    expect((screen.getByTestId(`${testid}-message`) as HTMLTextAreaElement).disabled).toBe(false)
  )
const uncheck = (prefix: string, path: string) =>
  fireEvent.click(
    screen
      .getAllByTestId(`${prefix}-file`)
      .find((li) => li.dataset.path === path)
      ?.querySelector('input') as HTMLInputElement
  )

describe('Barre du worktree : fusion refusée, dossier principal sale (fiche 123)', () => {
  const info: WorktreeCycleView = {
    title: 'Import CSV',
    branch: 'bobine/x',
    path: '/repo/.worktrees/x',
    root: '/repo',
    base: 'abc1234',
    baseShort: 'abc1234',
    baseBranch: 'main',
    dirty: 0,
    ahead: 1,
    behind: 0,
    commits: ['feat: x'],
    merged: false,
    pr: { ok: false, reason: 'no-gh' }
  }

  it('« Fusionner » refusé : encadré, puis « Mettre de côté » fusionne et le dit', async () => {
    const outcomes: MergeOutcome[] = [
      {
        status: 'main-dirty',
        root: '/repo',
        base: 'main',
        title: 'Mère',
        files: [{ path: 'public/index.html', status: 'modified' }]
      },
      {
        status: 'merged',
        kind: 'fast-forward',
        base: 'main',
        stash: { restored: true, count: 1 }
      }
    ]
    const merge = vi.fn(async () => outcomes.shift() as MergeOutcome)
    window.api.worktree = { ...window.api.worktree, merge }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('main-dirty'))
    expect(text('main-dirty-title')).toBe(
      'Fusion refusée\u00a0: le dossier principal a une modification non commitée.'
    )
    expect(merge).toHaveBeenCalledWith('c1')
    fireEvent.click(screen.getByTestId('main-dirty-stash'))
    await waitFor(() => screen.getByTestId('worktree-note'))
    expect(merge).toHaveBeenLastCalledWith('c1', { stash: true })
    expect(text('worktree-note')).toBe(
      'Fusionné dans main (fast-forward). Votre modification mise de côté est revenue.'
    )
    expect(screen.queryByTestId('main-dirty')).toBeNull()
  })

  it('« Mettre de côté » retenu pour la reprise après un conflit', async () => {
    const outcomes: MergeOutcome[] = [
      {
        status: 'main-dirty',
        root: '/repo',
        base: 'main',
        files: [{ path: 'a', status: 'modified' }]
      },
      { status: 'conflicts', files: ['README.md'], stash: { restored: true, count: 1 } }
    ]
    const merge = vi.fn(async () => outcomes.shift() as MergeOutcome)
    const mergeContinue = vi.fn(
      async () => ({ status: 'merged', kind: 'merge', base: 'main' }) as MergeOutcome
    )
    window.api.worktree = { ...window.api.worktree, merge, mergeContinue }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('main-dirty'))
    fireEvent.click(screen.getByTestId('main-dirty-stash'))
    await waitFor(() => screen.getByTestId('worktree-conflicts'))
    fireEvent.click(screen.getByTestId('worktree-merge-retry'))
    await waitFor(() => expect(mergeContinue).toHaveBeenCalledWith('c1', { stash: true }))
  })

  it('« Committer d’abord » : commit dans le dossier principal, puis fusion', async () => {
    const outcomes: MergeOutcome[] = [
      {
        status: 'main-dirty',
        root: '/repo',
        base: 'main',
        files: [{ path: 'notes.md', status: 'modified' }]
      },
      { status: 'merged', kind: 'merge', base: 'main' }
    ]
    const merge = vi.fn(async () => outcomes.shift() as MergeOutcome)
    window.api.worktree = { ...window.api.worktree, merge }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('main-dirty'))
    fireEvent.click(screen.getByTestId('main-dirty-commit'))
    // Fiche 312 : rien n'est coché d'office.
    fireEvent.click(screen.getByTestId('main-dirty-commit-check-all'))
    await settled('main-dirty-commit')
    expect((screen.getByTestId('main-dirty-commit-message') as HTMLTextAreaElement).value).toBe(
      'docs: update notes.md'
    )
    fireEvent.click(screen.getByTestId('main-dirty-commit-confirm'))
    await waitFor(() => screen.getByTestId('worktree-note'))
    // Fiche 287 : un seul appel, le commit avec la fusion (le main committe après ses refus).
    expect(merge).toHaveBeenLastCalledWith('c1', {
      commit: { message: 'docs: update notes.md', files: ['notes.md'] }
    })
  })

  it('revue C (G3) : « Committer d’abord » puis « Annuler » : le refus relu ne cite que ce qui reste', async () => {
    const merge = vi.fn(async (): Promise<MergeOutcome> => ({
      status: 'main-dirty',
      root: '/repo',
      base: 'main',
      files: [
        { path: 'notes.md', status: 'modified' },
        { path: 'todo.md', status: 'modified' }
      ]
    }))
    // Entre-temps, `notes.md` a été commité depuis un terminal.
    const mainDirty = vi.fn(async () => ({
      root: '/repo',
      base: 'main',
      files: [{ path: 'todo.md', status: 'modified' as const }]
    }))
    window.api.worktree = { ...window.api.worktree, merge, mainDirty }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('main-dirty'))
    expect(screen.getAllByTestId('main-dirty-file').map((li) => li.textContent)).toEqual([
      'notes.md',
      'todo.md'
    ])
    fireEvent.click(screen.getByTestId('main-dirty-commit'))
    fireEvent.click(screen.getByTestId('main-dirty-commit-cancel'))
    await waitFor(() =>
      expect(screen.getAllByTestId('main-dirty-file').map((li) => li.textContent)).toEqual([
        'todo.md'
      ])
    )
    expect(mainDirty).toHaveBeenCalledWith('c1')
    expect(merge).toHaveBeenCalledTimes(1)
  })

  it('erreur de git sur plusieurs lignes : montrée en entier', async () => {
    const merge = vi.fn(async () => {
      throw new Error(
        'La branche de base n’a pas pu avancer dans le dépôt principal : error: Your local changes to the following files would be overwritten by merge:\n  README.md\nPlease commit your changes or stash them before you merge.'
      )
    })
    window.api.worktree = { ...window.api.worktree, merge }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('worktree-error'))
    expect(text('worktree-error')).toContain('README.md\nPlease commit your changes')
    expect(screen.getByTestId('worktree-error').classList.contains('git-error')).toBe(true)
  })

  it('fiche 244 : liste complète à cocher ; le .env décoché ne part pas, il est mis de côté', async () => {
    const files = [
      { path: 'notes.md', status: 'modified' as const },
      { path: '.env', status: 'untracked' as const },
      { path: 'src/app.js', status: 'untracked' as const }
    ]
    const outcomes: MergeOutcome[] = [
      { status: 'main-dirty', root: '/repo', base: 'main', files },
      { status: 'merged', kind: 'merge', base: 'main', stash: { restored: true, count: 1 } }
    ]
    const merge = vi.fn(async () => outcomes.shift() as MergeOutcome)
    window.api.worktree = { ...window.api.worktree, merge }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('main-dirty'))
    fireEvent.click(screen.getByTestId('main-dirty-commit'))
    // Fiche 312 : rien n'est coché d'office.
    fireEvent.click(screen.getByTestId('main-dirty-commit-check-all'))
    expect(screen.getAllByTestId('main-dirty-commit-file').map((li) => li.dataset.path)).toEqual(
      files.map((f) => f.path)
    )
    await settled('main-dirty-commit')
    uncheck('main-dirty-commit', '.env')
    const message = (screen.getByTestId('main-dirty-commit-message') as HTMLTextAreaElement).value
    expect(message).not.toContain('.env')
    expect(text('main-dirty-commit-left')).toBe(
      '1 fichier décoché reste non commité\u00a0: mis de côté le temps de la fusion, puis remis.'
    )
    fireEvent.click(screen.getByTestId('main-dirty-commit-confirm'))
    await waitFor(() => screen.getByTestId('worktree-note'))
    expect(merge).toHaveBeenLastCalledWith('c1', {
      stash: true,
      commit: { message, files: ['notes.md', 'src/app.js'] }
    })
    expect(text('worktree-note')).toBe(
      'Fusionné dans main (commit de fusion). Votre modification mise de côté est revenue.'
    )
  })

  it('fiche 244 : remise du .env en conflit, il reste dans git stash, et c’est dit', async () => {
    const files = [
      { path: 'notes.md', status: 'modified' as const },
      { path: '.env', status: 'untracked' as const }
    ]
    const outcomes: MergeOutcome[] = [
      { status: 'main-dirty', root: '/repo', base: 'main', files },
      {
        status: 'merged',
        kind: 'merge',
        base: 'main',
        stash: { restored: false, count: 1, ref: 'abc1234', conflicts: ['.env'] }
      }
    ]
    const merge = vi.fn(async () => outcomes.shift() as MergeOutcome)
    window.api.worktree = { ...window.api.worktree, merge }
    render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={vi.fn()} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('main-dirty'))
    fireEvent.click(screen.getByTestId('main-dirty-commit'))
    // Fiche 312 : rien n'est coché d'office.
    fireEvent.click(screen.getByTestId('main-dirty-commit-check-all'))
    await settled('main-dirty-commit')
    uncheck('main-dirty-commit', '.env')
    fireEvent.click(screen.getByTestId('main-dirty-commit-confirm'))
    await waitFor(() => screen.getByTestId('worktree-note'))
    expect(merge).toHaveBeenLastCalledWith('c1', expect.objectContaining({ stash: true }))
    expect(text('worktree-note')).toBe(
      'Fusionné dans main (commit de fusion). Vos modifications mises de côté n’ont pas pu revenir sans conflit (.env)\u00a0: le dossier est resté tel que la fusion l’a laissé, et elles sont intactes dans git stash (abc1234). Pour les reprendre et résoudre le conflit vous-même\u00a0: git stash apply abc1234'
    )
  })
})
