/**
 * Barre du worktree (fiches 110, 123) et question « Nettoyer » : remplaçants de vérifications de
 * composant des suites e2e ; la suppression réelle reste en e2e.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WorktreeCycleView } from '@shared/worktree-cycle'
import i18next from 'i18next'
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
  commits: ['feat: x'],
  merged: false,
  ...over
})
const original = window.api
/** La barre sans le main : « Nettoyer » simulé. */
function stub() {
  window.api = {
    ...original,
    worktree: { ...original.worktree, cleanup: vi.fn(async () => ({})) }
  } as unknown as Window['api']
}
afterEach(() => {
  window.api = original
})

const bar = (info: WorktreeCycleView) =>
  render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={() => {}} />)

describe('barre du worktree : « Nettoyer » (fiches 176, 301)', () => {
  it('modification non commitée : la question le dit, « Garder » est le bouton par défaut (N1)', async () => {
    stub()
    bar(view({ merged: true, ahead: 0, commits: [], dirty: 1 }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    const ask = screen.getByTestId('worktree-cleanup-ask')
    expect(ask.textContent?.replace(/[\u00a0\u202f]/g, ' ')).toContain(
      '1 fichier non commité serait perdu'
    )
    const keep = screen.getByTestId('worktree-cleanup-keep')
    // Revue C (M3) : le refus est en texte seul, à gauche ; il prend le focus.
    expect(keep.className).toContain('ghost')
    expect(document.activeElement).toBe(keep)
    fireEvent.click(keep)
    expect(window.api.worktree.cleanup).not.toHaveBeenCalled()
  })

  it('rien à perdre : pas d’avertissement', async () => {
    stub()
    bar(view({ merged: true, ahead: 0, commits: [], dirty: 0 }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(screen.queryByTestId('worktree-cleanup-loss')).toBeNull()
  })

  it('fusionnée en local : la question ne parle pas de GitHub', async () => {
    stub()
    bar(view({ merged: true, ahead: 0, commits: [] }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(screen.getByTestId('worktree-cleanup-ask').textContent).not.toContain('GitHub')
  })
})

/**
 * Barre d'un worktree ouvert depuis le menu du dossier : remplaçant des vérifications de composant
 * n° 5 et 7 de la suite e2e `worktree-cycle` (inventaire A). La case par fichier est celle de la
 * liste de la vue Git (`ChangesTab.test.tsx`).
 */
describe('barre du worktree : départ, fusion demandée à l’agent (fiches 110, 329)', () => {
  it('départ rappelé (branche, commit), avertissement sur le dossier d’origine', async () => {
    stub()
    bar(view({ dirtyAtStart: 2, baseSubject: 'Merge fiche 114' }))
    const start = screen.getByTestId('worktree-start')
    expect(start.textContent).toContain('bobine/x')
    expect(start.textContent).toContain('main')
    expect(start.textContent).toContain('abc1234')
    expect(start.textContent).toContain('Merge fiche 114')
    expect(screen.getByTestId('worktree-dirty-at-start').textContent).toContain('2')
  })

  it('le bandeau suit le dossier d’origine relu, pas l’instantané de la création (fiche 325)', () => {
    stub()
    const { rerender } = bar(view({ dirtyAtStart: 2, originDirty: 4 }))
    expect(screen.getByTestId('worktree-dirty-at-start').textContent).toBe(
      i18next.t('worktreeCycle.start.dirty', { count: 4 })
    )
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={view({ dirtyAtStart: 2, originDirty: 0 })}
        selected={[]}
        onChanged={() => {}}
      />
    )
    expect(screen.queryByTestId('worktree-dirty-at-start')).toBeNull()
  })

  it('« Demander à l’agent de fusionner » bloqué tant qu’il reste du non commité, la raison au survol et au clavier (fiche 329)', async () => {
    stub()
    const asking = vi.fn(async () => undefined)
    window.api.worktree = { ...window.api.worktree, askMerge: asking }
    const { rerender } = bar(view({ dirty: 2 }))
    const ask = screen.getByTestId('ask-merge') as HTMLButtonElement
    const why = 'Committez d’abord\u00a0: 2 modifications non commitées.'
    // Fiche 287 : atteignable au clavier (pas `disabled`), sans effet, et il dit pourquoi.
    expect(ask.disabled).toBe(false)
    expect(ask.getAttribute('aria-disabled')).toBe('true')
    expect(ask.getAttribute('aria-description')).toBe(why)
    fireEvent.click(ask)
    expect(asking).not.toHaveBeenCalled()
    act(() => ask.focus())
    await waitFor(() => expect(screen.getAllByRole('tooltip')[0]?.textContent).toBe(why))
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={view({ dirty: 0 })}
        selected={[]}
        onChanged={() => {}}
      />
    )
    const ready = screen.getByTestId('ask-merge') as HTMLButtonElement
    expect(ready.hasAttribute('aria-disabled')).toBe(false)
    // Bobine ne fusionne rien : la consigne part à l'agent ; le bouton le dit, une seule fois.
    fireEvent.click(ready)
    await waitFor(() => expect(asking).toHaveBeenCalledWith(['c1']))
    await waitFor(() => expect(ready.dataset['state']).toBe('sent'))
    expect(ready.textContent).toBe('Consigne envoyée à l’agent')
    expect(screen.queryByTestId('worktree-note')).toBeNull()
    expect(ready.disabled).toBe(true)
  })

  it('fusionnée à côté (par l’agent) : dit, sans bouton de fusion qui la referait', () => {
    stub()
    bar(view({ ahead: 0, merged: true }))
    expect(screen.getByTestId('worktree-state').textContent).toBe('Fusionné dans main.')
    expect(screen.getByTestId('ask-merge').getAttribute('aria-description')).toBe(
      'Rien à fusionner\u00a0: main a déjà tout.'
    )
  })

  it('« Ouvrir le terminal » : dans le dossier du worktree', () => {
    stub()
    const open = vi.fn(async () => undefined)
    window.api.workspace = { ...window.api.workspace, openTerminal: open }
    bar(view())
    fireEvent.click(screen.getByTestId('worktree-terminal'))
    expect(open).toHaveBeenCalledWith('c1')
  })
})
