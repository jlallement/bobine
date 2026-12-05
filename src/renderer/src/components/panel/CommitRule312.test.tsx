import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommitCheck } from '@shared/commit-check'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import { WorktreeBar } from './WorktreeBar'

/**
 * Fiche 316 : la règle de la 312 (conflit ou marqueurs, « Committer quand même ») sur l'autre
 * commit de l'app : « Committer » de la barre du worktree. Un fichier non fusionné refuse ; des
 * marqueurs demandent une confirmation explicite.
 */

const info: WorktreeCycleView = {
  title: 'Import CSV',
  branch: 'bobine/x',
  path: '/repo/.worktrees/x',
  root: '/repo',
  base: 'abc1234',
  baseShort: 'abc1234',
  baseBranch: 'main',
  dirty: 1,
  ahead: 1,
  behind: 0,
  commits: ['feat: x'],
  merged: false
}
const markers: CommitCheck = { unmerged: [], markers: [{ path: 'a.txt', lines: [3] }] }
const unmerged: CommitCheck = { unmerged: ['a.txt'], markers: [] }
const api = window.api
afterEach(() => Object.assign(window, { api }))

const ready = (testid: string) =>
  waitFor(() =>
    expect((screen.getByTestId(`${testid}-message`) as HTMLTextAreaElement).disabled).toBe(false)
  )

describe('« Committer » de la barre du worktree (règle de la 312)', () => {
  function setup(result: CommitCheck) {
    const commit = vi.fn(async () => ({ hash: 'h'.repeat(40), short: 'hhhhhhh', undoable: true }))
    const commitCheck = vi.fn(async () => result)
    Object.assign(window, {
      api: {
        ...api,
        worktree: { ...api.worktree, commit },
        changes: { ...(api as unknown as { changes?: object }).changes, commitCheck }
      }
    })
    const files = [{ path: 'a.txt', status: 'modified' as const }]
    render(<WorktreeBar conversationId="c1" info={info} selected={files} onChanged={() => {}} />)
    return { commit, commitCheck }
  }

  it('marqueurs : rien ne part sans « Committer quand même »', async () => {
    const { commit, commitCheck } = setup(markers)
    fireEvent.click(screen.getByTestId('worktree-commit'))
    await ready('worktree-commit')
    fireEvent.click(screen.getByTestId('worktree-commit-confirm'))
    await screen.findByTestId('changes-commit-markers')
    expect(commitCheck).toHaveBeenCalledWith('c1', ['a.txt'])
    expect(commit).not.toHaveBeenCalled()
    // Le focus va à « Committer quand même », comme dans la vue Git.
    expect(document.activeElement).toBe(screen.getByTestId('changes-commit-anyway'))
    fireEvent.click(screen.getByTestId('changes-commit-anyway'))
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1))
  })

  it('fichier non fusionné : refusé, aucun moyen de passer outre', async () => {
    const { commit } = setup(unmerged)
    fireEvent.click(screen.getByTestId('worktree-commit'))
    await ready('worktree-commit')
    fireEvent.click(screen.getByTestId('worktree-commit-confirm'))
    await screen.findByTestId('changes-commit-conflict')
    expect(screen.queryByTestId('changes-commit-anyway')).toBeNull()
    expect(commit).not.toHaveBeenCalled()
  })
})
