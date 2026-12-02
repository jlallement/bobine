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
function bar(
  info: WorktreeCycleView,
  more: Record<string, unknown> = {},
  track: unknown = undefined,
  selected: { path: string; status: 'modified' }[] = []
) {
  cleanup.mockClear()
  mergeAbort.mockClear()
  window.api = {
    ...original,
    pr: {
      ...original.pr,
      status: async () => track ?? { status: 'none', checkedAt: 0 },
      onChanged: () => () => {}
    },
    worktree: { ...original.worktree, cleanup, mergeAbort, ...more }
  } as unknown as Window['api']
  return render(
    <WorktreeBar conversationId="c1" info={info} selected={selected} onChanged={() => {}} />
  )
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
    // Revue C v3 D8 : la raison est dite une fois, par l'avertissement.
    expect(flat(screen.getByTestId('worktree-detachedStart').textContent)).toContain('sans branche')
    expect(screen.queryByTestId('worktree-pr-blocker')).toBeNull()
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

  it('recette 1.4 finale : pas de « . » orphelin sous une perte ; refusé (verrouillé), la question se ferme', async () => {
    cleanup.mockRejectedValueOnce(
      new Error('Worktree verrouillé (git worktree lock) : rien n’est effacé.')
    )
    bar(
      view({
        merged: true,
        ahead: 0,
        lossDetail: { abandoned: 1, prOnly: 0, submodules: [], regenerable: [] }
      } as never)
    )
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    const loss = screen.getByTestId('worktree-cleanup-abandoned')
    expect(flat(loss.textContent)).toBe(
      '1 commit abandonné, retenu seulement par le journal du worktree'
    )
    expect(screen.getByTestId('worktree-cleanup-ask').textContent).not.toMatch(/worktree\.$/)
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await screen.findByText(/Worktree verrouillé/)
    expect(screen.queryByTestId('worktree-cleanup-ask')).toBeNull()
    expect(screen.queryByTestId('worktree-cleanup-confirm')).toBeNull()
  })

  it('recette 1.4 finale : « Committer » grisé faute de fichier coché dit pourquoi', () => {
    bar(view({ dirty: 1 }))
    const commit = screen.getByTestId('worktree-commit') as HTMLButtonElement
    expect(commit.disabled).toBe(true)
    expect(commit.title).toBe('Cochez au moins un fichier à committer.')
    expect(commit.getAttribute('aria-description')).toBe(commit.title)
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
    expect(line).toMatch(/pas de PR/)
    expect(screen.queryByTestId('worktree-pr-blocker')).toBeNull()
    expect(disabled('worktree-pr')).toBe(true)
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
    // Revue C v3 D2 : la phrase en police normale, seul le nom en code ; D8 : la raison une fois.
    expect(screen.getByTestId('worktree-start-branch').querySelector('code')?.textContent).toBe(
      'bobine/x'
    )
    expect(screen.queryByTestId('worktree-pr-blocker')).toBeNull()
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

describe('revue C v3 et revue B v3 (D2) de la fiche 316', () => {
  it('D3 : la question de « Nettoyer » remplace la rangée d’actions, plus rien d’autre de cliquable', () => {
    bar(view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'abcdef12' }))
    expect(screen.getByTestId('worktree-actions')).toBeTruthy()
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(screen.getByTestId('worktree-cleanup-ask')).toBeTruthy()
    expect(screen.queryByTestId('worktree-actions')).toBeNull()
    expect(screen.queryByTestId('worktree-merge')).toBeNull()
    expect(screen.queryByTestId('worktree-commit')).toBeNull()
    fireEvent.keyDown(screen.getByTestId('worktree-cleanup-keep'), { key: 'Escape' })
    expect(screen.getByTestId('worktree-actions')).toBeTruthy()
  })

  it('D3 : pendant la question d’abandon, « Fusionner » et « Ouvrir une PR » ne sont plus là', async () => {
    const merge = vi.fn(async () => ({ status: 'conflicts' as const, files: ['a.txt'] }))
    bar(view(), { merge })
    mergeAbort.mockResolvedValueOnce({ needsConfirm: true } as never)
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => screen.getByTestId('worktree-conflicts'))
    fireEvent.click(screen.getByTestId('worktree-merge-abort'))
    await screen.findByTestId('worktree-merge-abort-ask')
    expect(screen.queryByTestId('worktree-actions')).toBeNull()
  })

  it('revue B v3 D2 : la vue relue sous la question ouverte n’est jamais confirmée à l’aveugle', async () => {
    const shown = view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'aaaaaaaa' })
    const { rerender } = bar(shown)
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    // Relue (focus, fin de tour) : un fichier remplacé par un autre, même compte, autre empreinte.
    const relue = { ...shown, lossPrint: 'bbbbbbbb' }
    rerender(<WorktreeBar conversationId="c1" info={relue} selected={[]} onChanged={() => {}} />)
    expect(flat(screen.getByTestId('worktree-cleanup-changed').textContent)).toMatch(/a changé/)
    const action = screen.getByTestId('worktree-cleanup-reread')
    expect(flat(action.textContent)).toBe('Relire')
    fireEvent.click(action)
    expect(cleanup).not.toHaveBeenCalled()
    // Relue : la nouvelle vue est montrée ; la confirmation envoie ce qui est maintenant montré.
    expect(screen.queryByTestId('worktree-cleanup-changed')).toBeNull()
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'bbbbbbbb' }))
  })

  it('PR fusionnée, commits seulement dans la PR : la branche distante reste, et ces commits sont dits', async () => {
    const merged = {
      status: 'found',
      checkedAt: 0,
      options: { autoFix: false, autoMerge: false },
      pr: {
        number: 7,
        url: 'https://github.com/o/r/pull/7',
        title: 'Fais les modifications',
        state: 'merged',
        draft: false,
        head: 'h1',
        checks: [],
        summary: 'none',
        comments: 0,
        mergeable: 'mergeable',
        base: 'main',
        mergeState: 'clean'
      }
    }
    bar(
      view({
        merged: false,
        ahead: 1,
        lossPrint: 'abcdef12',
        lossDetail: { abandoned: 0, prOnly: 3, submodules: [], repos: [], regenerable: [] }
      }),
      {},
      merged
    )
    await screen.findByTestId('worktree-cleanup')
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(flat(screen.getByTestId('worktree-cleanup-ask').textContent)).toContain(
      'La branche reste sur GitHub'
    )
    expect(flat(screen.getByTestId('worktree-cleanup-pr').textContent)).toContain(
      '3 commits de la PR fusionnée, gardés seulement par la PR'
    )
  })
})

describe('tête détachée après une fusion (captures de la revue C v3)', () => {
  it('« Fusionné dans main » dit aussi les commits hors de toute branche', () => {
    bar(view({ merged: true, ahead: 0, headDetached: true, detachedCommits: 1 }))
    const line = flat(screen.getByTestId('worktree-state').textContent)
    expect(line).toContain('Fusionné dans main')
    expect(line).toContain('1 commit hors de toute branche')
  })
})

describe('« Nettoyer » sur une vue qui date (e2e pr-ci et worktree-cycle de 8e1c1e78)', () => {
  it('la question montre la mesure relue à son ouverture, et c’est elle qui est confirmée', async () => {
    const stale = view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'aaaaaaaa' })
    const relue = { ...stale, dirty: 0, lossPrint: 'cccccccc' }
    bar(stale, { info: vi.fn(async () => relue) })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    // Le fichier effacé depuis n'est plus annoncé, et l'empreinte envoyée est celle de la relecture.
    await waitFor(() => expect(screen.queryByTestId('worktree-cleanup-loss')).toBeNull())
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'cccccccc' }))
  })
})

describe('« Nettoyer » confirmé tout de suite (e2e pr-ci)', () => {
  it('la relecture dit la même chose : supprimé au premier clic', async () => {
    const shown = view({ merged: true, ahead: 0, lossPrint: 'aaaaaaaa' })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(shown, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    answer({ ...shown })
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'aaaaaaaa' }))
  })
})

describe('e2e worktree-cycle et pr-ci de 8e1c1e78 : la vue qui date', () => {
  it('confirmé avant la relecture, qui n’a plus rien à effacer : supprimé au premier clic', async () => {
    const stale = view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'aaaaaaaa' })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(stale, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    answer({ ...stale, dirty: 0, lossPrint: undefined })
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1'))
  })

  it('confirmé avant la relecture, qui annonce autre chose : rien de supprimé, la question se redemande', async () => {
    const stale = view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'aaaaaaaa' })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(stale, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    answer({ ...stale, dirty: 2, lossPrint: 'bbbbbbbb' })
    await screen.findByTestId('worktree-cleanup-reread')
    expect(cleanup).not.toHaveBeenCalled()
  })

  it('PR fusionnée depuis la dernière lecture : la vue est relue', async () => {
    const onChanged = vi.fn()
    window.api = {
      ...original,
      pr: {
        ...original.pr,
        status: async () => ({
          status: 'found',
          checkedAt: 0,
          options: { autoFix: false, autoMerge: false },
          pr: {
            number: 7,
            url: 'u',
            title: 't',
            state: 'merged',
            draft: false,
            head: 'h',
            checks: [],
            summary: 'none',
            comments: 0,
            mergeable: 'mergeable',
            base: 'main',
            mergeState: 'clean'
          }
        }),
        onChanged: () => () => {}
      },
      worktree: { ...original.worktree, cleanup, mergeAbort }
    } as unknown as Window['api']
    render(<WorktreeBar conversationId="c1" info={view()} selected={[]} onChanged={onChanged} />)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })
})

describe('relecture qui ne fait que retirer (e2e worktree-cycle)', () => {
  it('le fichier montré a été effacé, le commit abandonné reste : supprimé au premier clic, avec la relecture', async () => {
    const parts = { commits: '', files: 'f1', history: 'h1', modules: '' }
    const stale = view({
      merged: true,
      ahead: 0,
      dirty: 1,
      lossPrint: 'aaaaaaaa',
      lossParts: parts
    })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(stale, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    answer({ ...stale, dirty: 0, lossPrint: 'cccccccc', lossParts: { ...parts, files: '' } })
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'cccccccc' }))
  })

  it('une partie a changé (autre commit abandonné) : la question se redemande', async () => {
    const parts = { commits: '', files: 'f1', history: 'h1', modules: '' }
    const stale = view({
      merged: true,
      ahead: 0,
      dirty: 1,
      lossPrint: 'aaaaaaaa',
      lossParts: parts
    })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(stale, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    answer({
      ...stale,
      dirty: 0,
      lossPrint: 'dddddddd',
      lossParts: { ...parts, files: '', history: 'h2' }
    })
    await new Promise((r) => setTimeout(r, 50))
    expect(cleanup).not.toHaveBeenCalled()
  })
})

describe('revue C v4 (V1, V3) et revue B v4 (N1, N3)', () => {
  it('V1 : « Relire » et « Nettoyer » sont deux boutons distincts ; Entrée deux fois de suite ne supprime pas', async () => {
    const shown = view({ merged: true, ahead: 0, dirty: 1, lossPrint: 'aaaaaaaa' })
    const { rerender } = bar(shown)
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={{ ...shown, lossPrint: 'bbbbbbbb' }}
        selected={[]}
        onChanged={() => {}}
      />
    )
    // État « a changé » : pas d'action qui efface, les anciennes pertes ne sont plus montrées.
    expect(screen.queryByTestId('worktree-cleanup-confirm')).toBeNull()
    expect(screen.queryByTestId('worktree-cleanup-loss')).toBeNull()
    const reread = screen.getByTestId('worktree-cleanup-reread')
    expect(document.activeElement).toBe(screen.getByTestId('worktree-cleanup-keep'))
    // « Entrée » sur « Relire », puis encore sur ce qui a le focus : le refus, jamais « Nettoyer ».
    fireEvent.click(reread)
    const confirm = screen.getByTestId('worktree-cleanup-confirm')
    expect(confirm).not.toBe(reread)
    expect(document.activeElement).toBe(screen.getByTestId('worktree-cleanup-keep'))
    fireEvent.click(document.activeElement as HTMLElement)
    await new Promise((r) => setTimeout(r, 20))
    expect(cleanup).not.toHaveBeenCalled()
  })

  it('V3 : une question sans perte (« Archiver ») donne le focus à son refus', () => {
    bar(view({ merged: true, ahead: 0, sharedWith: 'Bonjour' }))
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    expect(document.activeElement).toBe(screen.getByTestId('worktree-cleanup-keep'))
  })

  it('relecture arrivée avant tout geste, qui ajoute une perte : montrée directement, sans « a changé »', async () => {
    const shown = view({ merged: true, ahead: 0, lossPrint: 'aaaaaaaa' })
    bar(shown, { info: vi.fn(async () => ({ ...shown, dirty: 1, lossPrint: 'bbbbbbbb' })) })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    // Sous charge, la relecture peut tarder : on attend l'état réel, avec de la marge.
    await screen.findByTestId('worktree-cleanup-loss', {}, { timeout: 5_000 })
    expect(screen.queryByTestId('worktree-cleanup-changed')).toBeNull()
    expect(screen.queryByTestId('worktree-cleanup-reread')).toBeNull()
    // Le bloc relu est un nouveau rendu (sa clé change) : le focus passe à son refus dans l'effet
    // qui suit l'affichage, pas forcément avant que l'élément soit trouvé (1 fois sur 5 sous charge).
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('worktree-cleanup-keep'))
    )
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'bbbbbbbb' }))
  })

  it('N1 : relecture arrivée après un geste dans la question, qui ajoute : « a changé », le premier clic relit', async () => {
    const shown = view({ merged: true, ahead: 0, lossPrint: 'aaaaaaaa' })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(shown, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    fireEvent.pointerDown(screen.getByTestId('worktree-cleanup-ask'))
    answer({ ...shown, dirty: 1, lossPrint: 'bbbbbbbb' })
    await screen.findByTestId('worktree-cleanup-reread')
    expect(screen.queryByTestId('worktree-cleanup-confirm')).toBeNull()
    fireEvent.click(screen.getByTestId('worktree-cleanup-reread'))
    fireEvent.click(screen.getByTestId('worktree-cleanup-confirm'))
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith('c1', { seen: 'bbbbbbbb' }))
  })

  it('N3 : double clic pendant la relecture : un seul nettoyage', async () => {
    const shown = view({ merged: true, ahead: 0, lossPrint: 'aaaaaaaa' })
    let answer: (v: WorktreeCycleView) => void = () => {}
    const info = vi.fn(() => new Promise<WorktreeCycleView>((resolve) => (answer = resolve)))
    bar(shown, { info })
    fireEvent.click(screen.getByTestId('worktree-cleanup'))
    const confirm = screen.getByTestId('worktree-cleanup-confirm')
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    answer({ ...shown })
    await waitFor(() => expect(cleanup).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(cleanup).toHaveBeenCalledTimes(1)
  })
})

describe('revue C v4 V5 : « Fusionné dans main. » une seule fois', () => {
  it('après une fusion faite ici, la note le dit, la ligne d’état ne le répète pas', async () => {
    const merge = vi.fn(async () => ({
      status: 'merged' as const,
      kind: 'merge' as const,
      base: 'main'
    }))
    const { rerender } = bar(view(), { merge })
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await waitFor(() => expect(merge).toHaveBeenCalled())
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={view({ merged: true, ahead: 0 })}
        selected={[]}
        onChanged={() => {}}
      />
    )
    await waitFor(() => expect(flat(document.body.textContent)).toMatch(/Fusionné dans main/))
    const said = flat(document.body.textContent).match(/Fusionné dans main/g) ?? []
    expect(said).toHaveLength(1)
  })
})

describe('revue finale C du 316 intégré (F2, F3, F5)', () => {
  const commitDone = (hash: string) => vi.fn(async () => ({ hash, short: hash.slice(0, 7) }))

  it('F2 : un commit de l’agent après celui de la barre : plus de « Défaire »', async () => {
    const hash = 'a'.repeat(40)
    const files = [{ path: 'a.txt', status: 'modified' as const }]
    const at = (head: string) => (
      <WorktreeBar
        conversationId="c1"
        info={view({ head })}
        selected={files}
        onChanged={() => {}}
      />
    )
    const { rerender } = bar(
      view({ head: 'f'.repeat(40) }),
      { commit: commitDone(hash) },
      undefined,
      files
    )
    fireEvent.click(screen.getByTestId('worktree-commit'))
    const message = (await screen.findByTestId('worktree-commit-message')) as HTMLTextAreaElement
    await waitFor(() => expect(message.disabled).toBe(false))
    fireEvent.change(message, { target: { value: 'feat: x' } })
    fireEvent.click(screen.getByTestId('worktree-commit-confirm'))
    rerender(at(hash))
    await waitFor(() =>
      expect(screen.getAllByTestId('worktree-commit-undo').length).toBeGreaterThan(0)
    )
    // La tête relue n'est plus ce commit (l'agent a committé derrière) : « Défaire » disparaît.
    rerender(at('b'.repeat(40)))
    expect(screen.queryByTestId('worktree-commit-undo')).toBeNull()
  })

  it('F3 : « Actualiser » efface le refus « dossier principal non commité »', async () => {
    const merge = vi.fn(async () => ({
      status: 'main-dirty' as const,
      count: 1,
      files: ['README.md'],
      base: 'main'
    }))
    const { rerender } = bar(view({ ahead: 1 }), { merge })
    fireEvent.click(screen.getByTestId('worktree-merge'))
    await screen.findByTestId('main-dirty')
    rerender(
      <WorktreeBar
        conversationId="c1"
        info={view({ ahead: 1 })}
        selected={[]}
        onChanged={() => {}}
        resetKey={1}
      />
    )
    expect(screen.queryByTestId('main-dirty')).toBeNull()
  })

  it('F5 : pendant une fusion arrêtée, « Ouvrir une PR » et « Fusionner » grisés, raison dite', () => {
    bar(view({ ahead: 1, merging: { files: ['README.md'] } }))
    expect(disabled('worktree-merge')).toBe(true)
    const pr = screen.queryByTestId('worktree-pr')
    if (pr) expect(disabled('worktree-pr')).toBe(true)
  })
})
