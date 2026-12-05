/**
 * Clavier de la vue Git, au niveau de l'onglet Modifications (fiche 327, seconde revue de
 * l'incrément 1, R6) : une remontée de la vue après une erreur de lecture n'est pas une ouverture ;
 * le focus posé ailleurs (ici, un onglet d'une carte de question du fil) y reste.
 */
import * as Tooltip from '@radix-ui/react-tooltip'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { GitChanges } from '@shared/changes'
import { ChangesTab } from './ChangesTab'

const api = window.api
afterEach(() => {
  window.api = api
  document.querySelectorAll('body > button').forEach((b) => b.remove())
})

const REPO: GitChanges = {
  root: '/depot',
  branch: 'main',
  files: [
    { path: 'a.txt', status: 'modified', added: 1, removed: 0 },
    { path: 'b.txt', status: 'modified', added: 1, removed: 0 }
  ]
}

describe('ChangesTab : le focus à l’ouverture de la vue Git, pas à sa remontée', () => {
  it('ouverte : la première ligne a le clavier ; remontée après une erreur : le focus reste où il est', async () => {
    const answers: (GitChanges | Error)[] = [REPO, new Error('git a échoué'), REPO]
    window.api = {
      ...api,
      changes: {
        ...api.changes,
        git: async () => {
          const next = answers.shift() ?? REPO
          if (next instanceof Error) throw next
          return next
        },
        folderTurn: async () => null
      },
      worktree: { ...api.worktree, info: async () => null },
      settings: { get: async () => ({ preferences: {} }), onChanged: () => () => {} }
    } as unknown as Window['api']
    render(
      <Tooltip.Provider>
        <ChangesTab conversationId="focus-r6" workspace="/depot" items={[]} />
      </Tooltip.Provider>
    )
    const first = () => document.querySelector<HTMLElement>('.git-row .changes-check')
    // Ouverte (le focus était libre) : la liste a le clavier.
    await waitFor(() => expect(document.activeElement).toBe(first()))
    // Le focus part sur un onglet du fil (carte de question), puis la lecture échoue et reprend.
    const tab = document.createElement('button')
    tab.setAttribute('role', 'tab')
    document.body.appendChild(tab)
    tab.focus()
    const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
    refresh()
    await waitFor(() => expect(first()).toBeNull())
    refresh()
    await waitFor(() => expect(first()).not.toBeNull())
    await act(async () => {})
    expect(document.activeElement).toBe(tab)
  })

  it('remontée après une erreur, le focus libre (corps de la page) : la liste ne le prend pas', async () => {
    const answers: (GitChanges | Error)[] = [REPO, new Error('git a échoué'), REPO]
    window.api = {
      ...api,
      changes: {
        ...api.changes,
        git: async () => {
          const next = answers.shift() ?? REPO
          if (next instanceof Error) throw next
          return next
        },
        folderTurn: async () => null
      },
      worktree: { ...api.worktree, info: async () => null },
      settings: { get: async () => ({ preferences: {} }), onChanged: () => () => {} }
    } as unknown as Window['api']
    render(
      <Tooltip.Provider>
        <ChangesTab conversationId="focus-r6-body" workspace="/depot" items={[]} />
      </Tooltip.Provider>
    )
    const first = () => document.querySelector<HTMLElement>('.git-row .changes-check')
    await waitFor(() => expect(document.activeElement).toBe(first()))
    const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
    refresh()
    await waitFor(() => expect(first()).toBeNull())
    ;(document.activeElement as HTMLElement | null)?.blur()
    refresh()
    await waitFor(() => expect(first()).not.toBeNull())
    await act(async () => {})
    expect(document.activeElement).toBe(document.body)
  })

  it('choisir « Git » est une ouverture : depuis son onglet, la liste reprend le clavier', async () => {
    window.api = {
      ...api,
      changes: { ...api.changes, git: async () => REPO, folderTurn: async () => null },
      worktree: { ...api.worktree, info: async () => null },
      settings: { get: async () => ({ preferences: {} }), onChanged: () => () => {} }
    } as unknown as Window['api']
    render(
      <Tooltip.Provider>
        <ChangesTab conversationId="focus-r6-choose" workspace="/depot" items={[]} />
      </Tooltip.Provider>
    )
    const first = () => document.querySelector<HTMLElement>('.git-row .changes-check')
    await waitFor(() => expect(document.activeElement).toBe(first()))
    fireEvent.click(screen.getByTestId('changes-view-conversation'))
    await waitFor(() => expect(first()).toBeNull())
    const git = screen.getByTestId('changes-view-git')
    git.focus()
    fireEvent.click(git)
    await waitFor(() => expect(document.activeElement).toBe(first()))
  })
})

const mkApi = (answers: (GitChanges | Error)[]) => {
  window.api = {
    ...api,
    changes: {
      ...api.changes,
      git: async () => {
        const next = answers.shift() ?? REPO
        if (next instanceof Error) throw next
        return next
      },
      folderTurn: async () => null
    },
    worktree: { ...api.worktree, info: async () => null },
    settings: { get: async () => ({ preferences: {} }), onChanged: () => () => {} }
  } as unknown as Window['api']
}
describe('ChangesTab : ni un « Git » recliqué ni la saisie ne donnent une ouverture (troisième revue)', () => {
  it('D1 « Git » recliqué alors qu’elle est déjà ouverte, puis remontée (focus libre) : pas volé', async () => {
    mkApi([REPO, new Error('x'), REPO])
    render(
      <Tooltip.Provider>
        <ChangesTab conversationId="revc-d1" workspace="/depot" items={[]} />
      </Tooltip.Provider>
    )
    const first = () => document.querySelector<HTMLElement>('.git-row .changes-check')
    await waitFor(() => expect(document.activeElement).toBe(first()))
    // Un clic de trop sur « Git », déjà choisie : rien ne change à l'écran.
    fireEvent.click(screen.getByTestId('changes-view-git'))
    await act(async () => {})
    const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
    refresh()
    await waitFor(() => expect(first()).toBeNull())
    ;(document.activeElement as HTMLElement | null)?.blur()
    refresh()
    await waitFor(() => expect(first()).not.toBeNull())
    await act(async () => {})
    expect(document.activeElement).toBe(document.body)
  })
  it('D2 remontée, focus dans la saisie (textarea) : pas volé', async () => {
    mkApi([REPO, new Error('x'), REPO])
    render(
      <Tooltip.Provider>
        <ChangesTab conversationId="revc-d2" workspace="/depot" items={[]} />
      </Tooltip.Provider>
    )
    const first = () => document.querySelector<HTMLElement>('.git-row .changes-check')
    await waitFor(() => expect(document.activeElement).toBe(first()))
    const ta = document.createElement('textarea')
    document.body.appendChild(ta)
    const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
    refresh()
    await waitFor(() => expect(first()).toBeNull())
    ta.focus()
    refresh()
    await waitFor(() => expect(first()).not.toBeNull())
    await act(async () => {})
    expect(document.activeElement).toBe(ta)
    ta.remove()
  })
})
