import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { WorktreeBar } from './WorktreeBar'

/** Barre d'un worktree avec un commit à proposer (fiche 189, relecture du tech lead). */
const view = (over: Partial<WorktreeCycleView> = {}): WorktreeCycleView => ({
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
  ...over
})

const files = [{ path: 'a.txt', status: 'modified' as const }]

async function commitNow() {
  fireEvent.click(screen.getByTestId('worktree-commit'))
  await waitFor(() =>
    expect((screen.getByTestId('worktree-commit-message') as HTMLTextAreaElement).disabled).toBe(
      false
    )
  )
  fireEvent.click(screen.getByTestId('worktree-commit-confirm'))
}

describe('issue unique de la barre du worktree (fiche 189)', () => {
  it('réponse arrivée après un changement de worktree : jamais affichée dans l’autre', async () => {
    let answer: (() => void) | undefined
    const commit = vi.fn(
      () =>
        new Promise<{ hash: string; short: string }>(
          (resolve) => (answer = () => resolve({ hash: 'deadbeef', short: 'deadbee' }))
        )
    )
    window.api.worktree = { ...window.api.worktree, commit }
    const { rerender } = render(
      <WorktreeBar conversationId="c1" info={view()} selected={files} onChanged={() => {}} />
    )
    await commitNow()
    await waitFor(() => expect(commit).toHaveBeenCalled())
    rerender(
      <WorktreeBar
        conversationId="c2"
        info={view({ path: '/repo/.worktrees/y', branch: 'bobine/y' })}
        selected={files}
        onChanged={() => {}}
      />
    )
    await act(async () => answer?.())
    expect(screen.queryByTestId('worktree-note')).toBeNull()
    expect(screen.queryByTestId('worktree-error')).toBeNull()
  })

  it('erreur de commit : reste à la relecture de la vue ; « Actualiser » l’efface', async () => {
    const commit = vi.fn(async () => {
      throw new Error('commit refusé')
    })
    window.api.worktree = { ...window.api.worktree, commit }
    const { rerender } = render(
      <WorktreeBar conversationId="c1" info={view()} selected={files} onChanged={() => {}} />
    )
    await commitNow()
    await screen.findByTestId('worktree-error')
    const again = view({ behind: 1 })
    rerender(<WorktreeBar conversationId="c1" info={again} selected={files} onChanged={() => {}} />)
    expect(screen.getByTestId('worktree-error').textContent).toContain('commit refusé')
    expect(screen.queryByTestId('worktree-note')).toBeNull()
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={again}
        selected={files}
        onChanged={() => {}}
        resetKey={1}
      />
    )
    expect(screen.queryByTestId('worktree-error')).toBeNull()
  })
})
