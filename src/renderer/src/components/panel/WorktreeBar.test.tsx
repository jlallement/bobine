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
  unpushed: 0,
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
describe('barre du worktree : départ et fusion (fiches 110, 123)', () => {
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

  it('« Fusionner » bloqué tant qu’il reste du non commité, la raison au survol et au clavier', async () => {
    stub()
    const merging = vi.fn()
    window.api.worktree = { ...window.api.worktree, merge: merging }
    const { rerender } = bar(view({ dirty: 2 }))
    const merge = screen.getByTestId('worktree-merge') as HTMLButtonElement
    const why = 'Committez d’abord\u00a0: 2 modifications non commitées.'
    // Fiche 287 : atteignable au clavier (pas `disabled`), sans effet, et il dit pourquoi.
    expect(merge.disabled).toBe(false)
    expect(merge.getAttribute('aria-disabled')).toBe('true')
    expect(merge.getAttribute('aria-description')).toBe(why)
    fireEvent.click(merge)
    expect(merging).not.toHaveBeenCalled()
    act(() => merge.focus())
    await waitFor(() => expect(screen.getAllByRole('tooltip')[0]?.textContent).toBe(why))
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={view({ dirty: 0 })}
        selected={[]}
        onChanged={() => {}}
      />
    )
    expect((screen.getByTestId('worktree-merge') as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByTestId('worktree-merge').hasAttribute('aria-disabled')).toBe(false)
  })

  it('fiche 289 : « Laisser l’agent résoudre » s’arrête à relire ; la fusion part sur « Fusionner dans main »', async () => {
    stub()
    const resolve = vi.fn(async () => ({
      status: 'resolved' as const,
      files: ['README.md'],
      base: 'main'
    }))
    const merging = vi.fn(async () => ({ status: 'nothing' as const, base: 'main' }))
    window.api.worktree = { ...window.api.worktree, resolveWithAgent: resolve, merge: merging }
    const { rerender } = bar(view({ merging: { files: ['README.md'] } }))
    // Revue finale C (F5) : pendant la fusion arrêtée, « Fusionner » est grisé, sa raison dite.
    expect(screen.getByTestId('worktree-merge').getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByTestId('worktree-merge-resolve'))
    const note = await screen.findByTestId('worktree-note')
    expect(note.dataset['kind']).toBe('resolved')
    // Fiche 301 : texte neutre, l'utilisateur a pu résoudre lui-même après avoir sollicité l'agent.
    expect(note.textContent).toBe(
      'Conflit dans README.md résolu et commité dans la branche ; rien n’est entré dans main. Relisez la résolution (onglet Conversation, « Faire relire… ») avant de fusionner.'
    )
    expect(screen.queryByTestId('worktree-conflicts')).toBeNull()
    expect(merging).not.toHaveBeenCalled()
    // La vue relue après la résolution : plus de fusion en cours.
    rerender(<WorktreeBar conversationId="c1" info={view({})} selected={[]} onChanged={() => {}} />)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => expect(merging).toHaveBeenCalledWith('c1'))
  })

  it('fiche 289 : résolution à relire dite par le main (fille, après un redémarrage)', () => {
    stub()
    bar(view({ review: { files: ['README.md', 'src/a.ts'] } }))
    const note = screen.getByTestId('worktree-note')
    expect(note.dataset['kind']).toBe('resolved')
    expect(note.textContent).toContain('README.md et src/a.ts')
  })
})
