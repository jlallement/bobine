/**
 * Barre du worktree, fiche 316 : départ d'une HEAD détachée (ni fusion ni PR, dit), branche changée
 * par l'agent (dite, la fusion porte sur elle), tête détachée dans le worktree, worktree partagé
 * avec une autre conversation (« Nettoyer » grisé, dit).
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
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

function bar(info: WorktreeCycleView) {
  window.api = {
    ...original,
    pr: {
      ...original.pr,
      status: async () => ({ status: 'none', checkedAt: 0 }),
      onChanged: () => () => {}
    }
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
  it('dit avec qui ; « Nettoyer » grisé avec sa raison, la fusion reste possible', () => {
    bar(view({ merged: true, ahead: 0, sharedWith: 'Fais les modifications · branche' }))
    expect(flat(screen.getByTestId('worktree-shared').textContent)).toContain(
      'Fais les modifications · branche'
    )
    const cleanup = screen.getByTestId('worktree-cleanup') as HTMLButtonElement
    expect(cleanup.disabled).toBe(true)
    expect(cleanup.title).toContain('supprimez l’une des deux conversations')
  })
})
