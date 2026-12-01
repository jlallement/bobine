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
function bar(info: WorktreeCycleView, more: Record<string, unknown> = {}) {
  cleanup.mockClear()
  mergeAbort.mockClear()
  window.api = {
    ...original,
    pr: {
      ...original.pr,
      status: async () => ({ status: 'none', checkedAt: 0 }),
      onChanged: () => () => {}
    },
    worktree: { ...original.worktree, cleanup, mergeAbort, ...more }
  } as unknown as Window['api']
  return render(<WorktreeBar conversationId="c1" info={info} selected={[]} onChanged={() => {}} />)
}

const flat = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')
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
    expect(line).toContain('abc1234')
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
  it('modifications et éléments ignorés annoncés, et l’empreinte de ce qui a été vu envoyée', async () => {
    bar(
      view({
        merged: true,
        ahead: 0,
        dirty: 2,
        ignored: 1,
        ignoredNames: ['.env.local'],
        lost: 0,
        lossPrint: 'abcdef12'
      })
    )
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(flat(screen.getByTestId('worktree-cleanup-ignored').textContent)).toContain('.env.local')
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'abcdef12' }))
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
    // Revue C F1 : chaque nom une seule fois.
    expect(moved.split('fix/agent')).toHaveLength(2)
    expect(moved.split('bobine/x')).toHaveLength(2)
    expect(disabled('worktree-merge')).toBe(false)
  })

  it('tête détachée dans le worktree : dite, ni fusion ni PR', () => {
    bar(view({ headDetached: true }))
    expect(flat(screen.getByTestId('worktree-headDetached').textContent)).toContain(
      'hors de toute branche'
    )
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

/** La raison d'un bouton grisé (`ReasonButton`). */
const reason = (testId: string) => flat(screen.getByTestId(testId).getAttribute('data-reason'))

describe('revue C de la fiche 316', () => {
  it('B1 : la question d’abandon remplace la rangée d’actions ; rien d’autre pendant la question', async () => {
    const merge = vi.fn(async () => ({
      status: 'conflicts' as const,
      files: ['a.txt'],
      undecided: ['a.txt']
    }))
    bar(view(), { merge })
    mergeAbort.mockResolvedValueOnce({ needsConfirm: true } as never)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('worktree-conflicts'))
    fireEvent.click(screen.getByTestId('worktree-merge-abort'))
    const ask = await screen.findByTestId('worktree-merge-abort-ask')
    expect(ask.className).toBe('confirm-block')
    // La rangée d'actions est remplacée, les choix de côté grisés pendant la question.
    expect(screen.queryByTestId('worktree-merge-retry')).toBeNull()
    expect(screen.queryByTestId('worktree-merge-resolve')).toBeNull()
    const sides = screen.getByTestId('worktree-conflicts').querySelectorAll('li button')
    expect(sides.length).toBeGreaterThan(0)
    for (const side of sides) expect((side as HTMLButtonElement).disabled).toBe(true)
    // F4 : « Continuer la résolution », pas « Garder ».
    expect(flat(screen.getByTestId('worktree-merge-abort-keep').textContent)).toBe(
      'Continuer la résolution'
    )
    fireEvent.click(screen.getByTestId('worktree-merge-abort-keep'))
    expect(screen.getByTestId('worktree-merge-retry')).toBeTruthy()
    expect(mergeAbort).toHaveBeenCalledTimes(1)
  })

  it('H2 : branche renommée, un texte à elle (pas « changée »), sans PR', () => {
    bar(view({ branch: 'feature/new', moved: { from: 'bobine/x', gone: true } }))
    const line = flat(screen.getByTestId('worktree-moved').textContent)
    expect(line).toContain('renommé')
    expect(line).toContain('feature/new')
    expect(flat(screen.getByTestId('worktree-pr-blocker').textContent)).toMatch(/renomm/)
  })

  it('H3 : tête détachée — en-tête, commits hors branche comptés, consigne qui nomme la branche', () => {
    bar(view({ headDetached: true, detachedCommits: 2 }))
    expect(flat(screen.getByTestId('worktree-start-branch').textContent)).toBe(
      'HEAD détachée (depuis bobine/x)'
    )
    expect(flat(screen.getByTestId('worktree-state').textContent)).toContain(
      '2 commits hors de toute branche'
    )
    const warning = flat(screen.getByTestId('worktree-headDetached').textContent)
    expect(warning).toContain('ramener ces commits sur bobine/x')
    expect(reason('worktree-merge')).toContain('ramener ces commits sur bobine/x')
    expect(flat(screen.getByTestId('worktree-pr-blocker').textContent)).toContain(
      'ramener ces commits sur bobine/x'
    )
  })

  it('M1 : les vrais noms des éléments ignorés, le mot « éléments »', () => {
    bar(
      view({
        merged: true,
        ahead: 0,
        ignored: 4,
        ignoredNames: ['.env.local', 'local.db', 'node_modules/', 'cache/'],
        lossPrint: 'abcdef12'
      })
    )
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    const line = flat(screen.getByTestId('worktree-cleanup-ignored').textContent)
    expect(line).toContain('éléments')
    expect(line).toContain('.env.local, local.db, node_modules/…')
  })

  it('M2 : départ détaché, la perte ne conseille pas « Fusionnez » à côté d’un « Fusionner » grisé', () => {
    bar(view({ baseBranch: '', detachedStart: true, lost: 1, lossPrint: 'abcdef12' }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    const line = flat(screen.getByTestId('worktree-cleanup-lost').textContent)
    expect(line).not.toMatch(/Fusionnez/)
    expect(line).toMatch(/demandez à l’agent/i)
  })

  it('M3 : un seul modèle — refus en texte seul à gauche, action danger à droite', () => {
    bar(view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'abcdef12' }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    const ask = screen.getByTestId('worktree-cleanup-ask')
    expect(ask.className).toBe('confirm-block')
    const buttons = [...ask.querySelectorAll('button')]
    expect(buttons.map((b) => b.dataset.testid)).toEqual([
      'worktree-cleanup-keep',
      'worktree-cleanup-confirm'
    ])
    expect(buttons[0]?.className).toContain('ghost')
    expect(buttons[1]?.className).toContain('danger')
  })

  it('M4, M5 : partagé, le bouton dit « Archiver », style normal, sans parler de « Nettoyer »', () => {
    bar(view({ merged: true, ahead: 0, sharedWith: 'Bonjour' }))
    const button = screen.getByTestId('worktree-cleanup')
    expect(flat(button.textContent)).toBe('Archiver')
    fireEvent.click(button)
    const ask = screen.getByTestId('worktree-cleanup-ask')
    expect(flat(ask.textContent)).not.toContain('Nettoyer')
    expect(flat(screen.getByTestId('worktree-shared').textContent)).not.toContain('Nettoyer')
    const confirm = screen.getByTestId('worktree-cleanup-confirm')
    expect(flat(confirm.textContent)).toBe('Archiver')
    expect(confirm.className).not.toContain('danger')
  })

  it('M6 : une fille part du worktree — « Nettoyer » grisé d’avance, la fille nommée', () => {
    bar(view({ merged: true, ahead: 0, dependents: ['API et tests'] }))
    const button = screen.getByTestId('worktree-cleanup')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(reason('worktree-cleanup')).toContain('« API et tests »')
    fireEvent.click(button)
    expect(screen.queryByTestId('worktree-cleanup-ask')).toBeNull()
  })

  it('F4 : pendant le tour de l’autre conversation, la raison la nomme', () => {
    bar(view({ turn: true, turnBy: 'Bonjour · branche' }))
    expect(reason('worktree-merge')).toContain('« Bonjour · branche »')
  })
})
