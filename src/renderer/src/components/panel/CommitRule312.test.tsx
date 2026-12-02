import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommitCheck } from '@shared/commit-check'
import type { MergeOutcome, WorktreeCycleView } from '@shared/worktree-cycle'
import { WorktreeBar } from './WorktreeBar'

/**
 * Fiche 316 : la règle de la 312 (conflit ou marqueurs, « Committer quand même ») sur les deux
 * autres commits de l'app : « Committer » de la barre du worktree, et « Committer d'abord ». Un
 * fichier non fusionné refuse ; des marqueurs demandent une confirmation explicite.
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
  merged: false,
  pr: { ok: false, reason: 'no-gh' }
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

describe('« Committer d’abord » (règle de la 312)', () => {
  function setup(result: CommitCheck) {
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
    const commitCheckMain = vi.fn(async () => result)
    Object.assign(window, {
      api: { ...api, worktree: { ...api.worktree, merge, commitCheckMain } }
    })
    render(
      <WorktreeBar
        conversationId="c1"
        info={{ ...info, dirty: 0 }}
        selected={[]}
        onChanged={() => {}}
      />
    )
    return { merge, commitCheckMain }
  }

  async function commitFirst() {
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await screen.findByTestId('main-dirty')
    fireEvent.click(screen.getByTestId('main-dirty-commit'))
    fireEvent.click(screen.getByTestId('main-dirty-commit-check-all'))
    await ready('main-dirty-commit')
    fireEvent.click(screen.getByTestId('main-dirty-commit-confirm'))
  }

  it('marqueurs : ni commit ni fusion sans « Committer quand même »', async () => {
    const { merge, commitCheckMain } = setup({
      unmerged: [],
      markers: [{ path: 'notes.md', lines: [1] }]
    })
    await commitFirst()
    await screen.findByTestId('changes-commit-markers')
    expect(commitCheckMain).toHaveBeenCalledWith('c1', '/repo', ['notes.md'])
    expect(merge).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('changes-commit-anyway'))
    await waitFor(() => expect(merge).toHaveBeenCalledTimes(2))
    expect(merge).toHaveBeenLastCalledWith('c1', {
      commit: { message: expect.any(String), files: ['notes.md'] }
    })
  })

  it('fichier non fusionné : refusé, la fusion ne part pas', async () => {
    const { merge } = setup({ unmerged: ['notes.md'], markers: [] })
    await commitFirst()
    await screen.findByTestId('changes-commit-conflict')
    expect(screen.queryByTestId('changes-commit-anyway')).toBeNull()
    expect(merge).toHaveBeenCalledTimes(1)
  })
})
