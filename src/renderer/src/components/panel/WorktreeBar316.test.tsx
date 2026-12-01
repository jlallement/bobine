/**
 * Barre du worktree, fiche 316 : départ d'une HEAD détachée (ni fusion ni PR, dit), branche changée
 * par l'agent (dite, la fusion porte sur elle), tête détachée dans le worktree, worktree partagé
 * avec une autre conversation (« Nettoyer » grisé, dit).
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
  ahead: 1,
  behind: 0,
  commits: ['travail'],
  merged: false,
  pr: { ok: true, remote: 'origin' },
  ...over
})

const original = window.api
afterEach(() => {
  window.api = original
})

const cleanup = vi.fn(async () => ({}))
const mergeAbort = vi.fn(async () => undefined)
function bar(info: WorktreeCycleView) {
  cleanup.mockClear()
  mergeAbort.mockClear()
  window.api = {
    ...original,
    pr: {
      ...original.pr,
      status: async () => ({ status: 'none', checkedAt: 0 }),
      onChanged: () => () => {}
    },
    worktree: { ...original.worktree, cleanup, mergeAbort }
  } as unknown as Window['api']
  return render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={() => {}} />)
}

const flat = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')
const disabled = (testId: string) => {
  const button = screen.getByTestId(testId) as HTMLButtonElement
  return button.disabled || button.getAttribute('aria-disabled') === 'true'
}

describe('caractérisation (fiche 316)', () => {
  it('branche créée par Bobine, rien de partagé : aucun avertissement, tout est possible', () => {
    bar(view())
    expect(screen.queryByTestId('worktree-moved')).toBeNull()
    expect(screen.queryByTestId('worktree-headDetached')).toBeNull()
    expect(screen.queryByTestId('worktree-shared')).toBeNull()
    expect(flat(screen.getByTestId('worktree-merge').textContent)).toContain('Fusionner dans main')
    expect(disabled('worktree-merge')).toBe(false)
    expect(disabled('worktree-pr')).toBe(false)
  })
})

describe('départ d’une HEAD détachée (fiche 316)', () => {
  it('« Fusionner » sans base, grisé ; PR grisée avec sa raison ; départ dit', () => {
    bar(view({ baseBranch: '', detachedStart: true }))
    const merge = screen.getByTestId('worktree-merge')
    expect(flat(merge.textContent)).not.toContain('dans')
    expect(disabled('worktree-merge')).toBe(true)
    expect(disabled('worktree-pr')).toBe(true)
    expect(flat(document.body.textContent)).toContain('Parti d’une HEAD détachée')
    expect(flat(screen.getByTestId('worktree-start').textContent)).toContain('abc1234')
  })

  it('revue : pas un cul-de-sac — que faire est dit, et « Nettoyer » est possible', () => {
    bar(view({ baseBranch: '', detachedStart: true, lost: 1 }))
    const line = flat(screen.getByTestId('worktree-detachedStart').textContent)
    expect(line).toContain('bobine/x')
    expect(line).toMatch(/demandez à l’agent/i)
    expect((screen.getByTestId('worktree-cleanup') as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('textes (revue de la fiche 316)', () => {
  it('ni consigne de terminal, ni conseil de supprimer une conversation', () => {
    bar(
      view({
        headDetached: true,
        moved: { from: 'bobine/y' },
        sharedWith: 'Autre',
        merged: true,
        ahead: 0
      })
    )
    const text = flat(document.body.textContent)
    expect(text).not.toMatch(/git switch|git checkout|terminal/i)
    expect(text).not.toMatch(/supprimez/i)
    expect(screen.getByTestId('worktree-cleanup').getAttribute('title') ?? '').not.toMatch(
      /supprimez/i
    )
  })
})

describe('« Nettoyer » : ce qui sera effacé part avec la confirmation (fiche 316)', () => {
  it('modifications et fichiers ignorés annoncés, et leur compte envoyé', async () => {
    bar(view({ merged: true, ahead: 0, dirty: 2, ignored: 1, lost: 0 }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(flat(screen.getByTestId('worktree-cleanup-ignored').textContent)).toContain('1')
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { dirty: 2, ignored: 1 }))
  })

  it('après une PR fusionnée, la question dit que la branche distante reste', () => {
    bar(view({ merged: true, ahead: 0 }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(flat(screen.getByTestId('worktree-cleanup-ask').textContent)).not.toMatch(/sur GitHub/)
  })
})

describe('la branche bouge dans le worktree (fiche 316)', () => {
  it('branche changée par l’agent : dite, avec celle que « Nettoyer » supprimera', () => {
    bar(view({ branch: 'fix/agent', moved: { from: 'bobine/x' } }))
    const moved = flat(screen.getByTestId('worktree-moved').textContent)
    expect(moved).toContain('fix/agent')
    expect(moved).toContain('bobine/x')
    expect(disabled('worktree-merge')).toBe(false)
  })

  it('tête détachée dans le worktree : dite, ni fusion ni PR', () => {
    bar(view({ headDetached: true }))
    expect(flat(screen.getByTestId('worktree-headDetached').textContent)).toContain('détachée')
    expect(disabled('worktree-merge')).toBe(true)
    expect(disabled('worktree-pr')).toBe(true)
  })
})

describe('worktree partagé, « Repartir » (fiche 316)', () => {
  it('dit avec qui ; « Nettoyer » laisse le worktree à l’autre, et le dit', async () => {
    bar(view({ merged: true, ahead: 0, sharedWith: 'Fais les modifications · branche' }))
    expect(flat(screen.getByTestId('worktree-shared').textContent)).toContain(
      'Fais les modifications · branche'
    )
    const button = screen.getByTestId('worktree-cleanup') as HTMLButtonElement
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(flat(screen.getByTestId('worktree-cleanup-ask').textContent)).toContain(
      'Fais les modifications · branche'
    )
  })
})
