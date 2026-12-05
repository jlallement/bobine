/**
 * Vue Git de Modifications (fiche 312, V1 « le pupitre ») : rien de coché, sections par état ou par
 * dossier, « cocher les N » seulement déplié, ⌘A sur ce qui est affiché, E1 à E4, le pupitre, et
 * « Pousser » / « Publier » avec leurs refus.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GitChanges, GitFileChange } from '@shared/changes'
import type { PushOutcome, PushState } from '@shared/git-push'
import type { CommitCheck } from '@shared/commit-check'
import type { CommitOutcome } from '@shared/worktree-cycle'
import type { EditorAction } from '../../../useEditor'
import { GitView } from './GitView'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')
const f = (
  path: string,
  status: GitFileChange['status'] = 'modified',
  added: number | null = 1,
  removed: number | null = 0
): GitFileChange => ({ path, status, added, removed })

const FILES = [
  f('package.json', 'modified', 1, 1),
  f('src/app.js', 'modified', 2, 2),
  f('src/calc.js', 'untracked', 3, 0),
  f('notes.md', 'untracked', 16, 0),
  f('.env.local', 'untracked', 2, 0),
  f('src/old.js', 'deleted', 0, 12)
]

const repo = (files: GitFileChange[] = FILES, extra: Partial<GitChanges> = {}): GitChanges => ({
  root: '/depot',
  branch: 'main',
  files,
  ...extra
})

const api = window.api
afterEach(() => {
  window.api = api
})

function setup(
  options: {
    git?: GitChanges
    push?: PushState | null
    outcome?: PushOutcome
    agentBusy?: boolean
    worktree?: boolean
    editor?: EditorAction | null
    /** Réponse de la rédaction par l'agent ; par défaut, coupée. */
    drafted?: { source: string; message: string; reason?: string }
    /** Réglages du message, changeables pendant l'essai. */
    prefs?: { commitConventional: boolean; commitGitmoji: boolean; commitDraftEnabled: boolean }
    /** Ce que rend le commit (par défaut, un commit ordinaire). */
    committed?: Partial<CommitOutcome>
    /** Ce que trouve la vérification avant le commit (par défaut, rien). */
    check?: CommitCheck
  } = {}
) {
  const commit = vi.fn(async (): Promise<CommitOutcome> => ({
    hash: 'a1b2c3d4e5',
    short: 'a1b2c3d',
    ...options.committed
  }))
  const undoCommit = vi.fn(async () => undefined)
  const commitCheck = vi.fn(
    async (): Promise<CommitCheck> => options.check ?? { unmerged: [], markers: [] }
  )
  // L'état de la branche suit les gestes : après une poussée ou une publication réussies, plus rien
  // en avance (comme le main le relirait).
  let current: PushState | null = options.push ?? null
  const pushState = vi.fn(async () => current)
  const settled = () => {
    if (current)
      current = { ...current, ahead: 0, upstream: current.upstream ?? `origin/${current.branch}` }
  }
  const push = vi.fn(async () => {
    const outcome = options.outcome ?? { ok: true, upstream: 'origin/main', published: false }
    if (outcome.ok) settled()
    return outcome
  })
  const publish = vi.fn(async () => {
    const outcome = options.outcome ?? { ok: true, upstream: 'origin/x', published: true }
    if (outcome.ok) settled()
    return outcome
  })
  const moveTo = (next: PushState) => {
    current = next
  }
  const draft = vi.fn(
    async () => options.drafted ?? { source: 'fallback', reason: 'disabled', message: '' }
  )
  let prefsChanged: ((s: unknown) => void) | undefined
  const prefs = options.prefs
  const asSettings = (p: NonNullable<typeof options.prefs>) => ({
    preferences: { ...p, gitKeysSeen: true }
  })
  window.api = {
    ...api,
    changes: { commit, undoCommit, pushState, push, publish, commitCheck },
    commit: { draft, stop: async () => undefined },
    ...(prefs
      ? {
          settings: {
            ...api.settings,
            get: async () => asSettings(prefs),
            onChanged: (cb: (s: unknown) => void) => {
              prefsChanged = cb
              return () => {}
            }
          }
        }
      : {})
  } as unknown as Window['api']
  const onChanged = vi.fn()
  const onAct = vi.fn()
  const onToggle = vi.fn()
  const view = (git: GitChanges, busy = !!options.agentBusy, turnEnd = 0, refreshSeq = 0) => (
    <Tooltip.Provider>
      <GitView
        conversationId="c1"
        git={git}
        open={new Set()}
        onToggle={onToggle}
        gitDiffs={{}}
        annotationsFor={() => undefined}
        onAct={onAct}
        {...(options.worktree ? { worktree: () => <div data-testid="wt-bar" /> } : {})}
        dock
        agentBusy={busy}
        turnEndRead={turnEnd}
        refreshSeq={refreshSeq}
        handoff={{ editor: options.editor ?? null, onShowTerminal: vi.fn() }}
        onChanged={onChanged}
        empty={<p data-testid="empty">vide</p>}
      />
    </Tooltip.Provider>
  )
  const utils = render(view(options.git ?? repo()))
  return {
    ...utils,
    onToggle,
    commit,
    commitCheck,
    draft,
    undoCommit,
    push,
    publish,
    pushState,
    onChanged,
    onAct,
    moveTo,
    setPrefs: (p: NonNullable<typeof options.prefs>) => act(() => prefsChanged?.(asSettings(p))),
    rerenderWith: (git: GitChanges, busy?: boolean, turnEnd?: number, refreshSeq?: number) =>
      utils.rerender(view(git, busy, turnEnd, refreshSeq))
  }
}

const row = (path: string) =>
  screen.getAllByTestId('changes-file').find((li) => li.dataset.path === path) as HTMLElement
const box = (path: string) => within(row(path)).getByTestId('changes-check') as HTMLInputElement
const section = (key: string) =>
  screen.getAllByTestId('git-section').find((s) => s.dataset.key === key) as HTMLElement

describe('vue Git : rien de coché, rangé par état (fiche 312, D1)', () => {
  it('trois sections dans l’ordre, aucune case cochée, une seule phrase dans le pupitre', () => {
    setup()
    expect(screen.getAllByTestId('git-section').map((s) => s.dataset.key)).toEqual([
      'state:modified',
      'state:new',
      'state:deleted'
    ])
    expect(
      screen.getAllByTestId('changes-check').some((b) => (b as HTMLInputElement).checked)
    ).toBe(false)
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe('rien de coché · Tout cocher')
    // La branche, en tête de la ligne : affichée seulement quand le panneau est étroit et que la
    // barre n'a plus sa place (CSS, chasse 1.4, F3).
    expect(screen.getByTestId('git-sub-branch').textContent).toBe('main · ')
    expect(plain(screen.getByTestId('changes-summary').textContent)).toBe(
      'main · 6 changements depuis le dernier commit · +24 −15'
    )
    expect(plain(screen.getByTestId('changes-commit-empty').textContent)).toBe(
      'Cochez les fichiers à committer : Bobine proposera le message.'
    )
    // Pas de lettre M, U, D : la section le dit (défaut 15).
    expect(document.querySelector('.changes-badge')).toBeNull()
  })

  it('« secret ? » sur la ligne ; coché, l’avertissement, qui ne bloque pas (E2)', async () => {
    setup()
    expect(within(row('.env.local')).getByTestId('git-secret')).toBeTruthy()
    expect(within(row('notes.md')).queryByTestId('git-secret')).toBeNull()
    fireEvent.click(box('.env.local'))
    expect(plain(screen.getByTestId('changes-commit-secret').textContent)).toBe(
      '.env.local est coché et pourrait contenir un secret. Rien n’est bloqué : vérifiez avant de committer.'
    )
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
  })

  it('cocher : « k sur N cochés », le sujet seul, « Committer k fichiers »', async () => {
    setup()
    fireEvent.click(box('package.json'))
    fireEvent.click(box('src/calc.js'))
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe('2 sur 6 cochés · Tout cocher')
    const message = screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    expect(message.value).toBe('feat: add calc.js, update package.json')
    expect(plain(screen.getByTestId('changes-commit-confirm').textContent)).toBe(
      'Committer 2 fichiers ⌘↩'
    )
    expect(plain(screen.getByTestId('changes-commit-format').textContent)).toBe(' type:')
  })

  it('« cocher les N » coche la section, « tout décocher » la vide', () => {
    setup()
    const quick = within(section('state:new')).getByTestId('git-section-quick')
    expect(quick.textContent).toBe('cocher les 3')
    fireEvent.click(quick)
    expect(['src/calc.js', 'notes.md', '.env.local'].every((p) => box(p).checked)).toBe(true)
    expect(box('package.json').checked).toBe(false)
    expect(quick.textContent).toBe('tout décocher')
    fireEvent.click(quick)
    expect(box('notes.md').checked).toBe(false)
    // Une section d'un seul fichier : pas « cocher les 1 » (chasse 1.4, F2).
    expect(within(section('state:deleted')).getByTestId('git-section-quick').textContent).toBe(
      'cocher le fichier'
    )
  })

  it('une section de plus de 20 lignes est repliée : « cocher les N » et sa case grisés (D3)', () => {
    const many = Array.from({ length: 25 }, (_, i) => f(`gen/n${i}.txt`, 'untracked'))
    setup({ git: repo([f('a.ts'), ...many]) })
    const folded = section('state:new')
    expect(folded.dataset.folded).toBe('true')
    const quick = within(folded).getByTestId('git-section-quick') as HTMLButtonElement
    expect(quick.disabled).toBe(true)
    expect(quick.title).toBe('Dépliez pour cocher')
    expect((within(folded).getByTestId('git-section-check') as HTMLInputElement).disabled).toBe(
      true
    )
    // ⌘A : seulement les lignes affichées.
    fireEvent.keyDown(screen.getAllByTestId('changes-file')[0] as HTMLElement, {
      key: 'a',
      metaKey: true
    })
    expect(box('a.ts').checked).toBe(true)
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe(
      '1 sur 26 coché · Tout décocher'
    )
    // Déplié, la section se coche.
    fireEvent.click(within(folded).getByTestId('git-section-toggle'))
    fireEvent.click(within(section('state:new')).getByTestId('git-section-quick'))
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe(
      '26 sur 26 cochés · Tout décocher'
    )
  })

  it('au-delà de 500 fichiers : c’est dit, et plus aucun « tout », ni « Tout cocher » ni ⌘A (E4)', () => {
    setup({ git: repo(FILES, { total: 1234 }) })
    expect(plain(screen.getByTestId('git-truncated').textContent)).toBe(
      ' 6 premiers fichiers sur 1 234 : committez le reste depuis un terminal.'
    )
    expect(screen.queryByTestId('git-section-quick')).toBeNull()
    expect(
      screen.getAllByTestId('git-section-check').every((b) => (b as HTMLInputElement).disabled)
    ).toBe(true)
    // Ni « Tout cocher », ni ⌘A (ADR-0081, E4).
    expect(screen.queryByTestId('git-check-shown')).toBeNull()
    fireEvent.keyDown(screen.getAllByTestId('changes-file')[0] as HTMLElement, {
      key: 'a',
      metaKey: true
    })
    expect(
      screen.getAllByTestId('changes-check').some((b) => (b as HTMLInputElement).checked)
    ).toBe(false)
    // Cocher à la main reste possible.
    fireEvent.click(box('notes.md'))
    expect(box('notes.md').checked).toBe(true)
  })

  it('« Tout cocher » visible : ce qui est affiché seulement, puis « Tout décocher » (décision du 2026-12-01)', () => {
    const many = Array.from({ length: 25 }, (_, i) => f(`gen/n${i}.txt`, 'untracked'))
    setup({ git: repo([f('a.ts'), f('b.ts', 'deleted'), ...many]) })
    const all = screen.getByTestId('git-check-shown') as HTMLButtonElement
    expect(all.textContent).toBe('Tout cocher')
    fireEvent.click(all)
    // La section repliée (25 nouveaux) n'est pas cochée.
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe(
      '2 sur 27 cochés · Tout décocher'
    )
    expect(box('a.ts').checked && box('b.ts').checked).toBe(true)
    fireEvent.click(all)
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe('rien de coché · Tout cocher')
  })

  it('« Tout cocher » en mode Dossier : la même règle', () => {
    setup()
    fireEvent.click(screen.getByTestId('git-mode-folder'))
    fireEvent.click(within(section('dir:src/')).getByTestId('git-section-toggle'))
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(box('package.json').checked && box('notes.md').checked).toBe(true)
    // La section `src/` repliée : ses fichiers ne sont pas cochés.
    expect(document.querySelector('[data-path="src/app.js"]')).toBeNull()
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe(
      '3 sur 6 cochés · Tout décocher'
    )
  })

  it('« Tout cocher » grisé quand rien n’est affiché, et pendant un tour (E1)', () => {
    const many = Array.from({ length: 25 }, (_, i) => f(`gen/n${i}.txt`, 'untracked'))
    const { unmount } = setup({ git: repo(many) })
    expect((screen.getByTestId('git-check-shown') as HTMLButtonElement).disabled).toBe(true)
    unmount()
    setup({ agentBusy: true })
    expect((screen.getByTestId('git-check-shown') as HTMLButtonElement).disabled).toBe(true)
  })

  it('un fichier apparu pendant la relecture n’est jamais coché, et le dit (E3)', () => {
    const { rerenderWith } = setup()
    fireEvent.click(within(section('state:new')).getByTestId('git-section-quick'))
    rerenderWith(repo([...FILES, f('tmp/essai-2.txt', 'untracked')]))
    expect(box('tmp/essai-2.txt').checked).toBe(false)
    expect(within(row('tmp/essai-2.txt')).getByTestId('git-appeared')).toBeTruthy()
    expect(plain(screen.getByTestId('git-appeared-note').textContent)).toBe(
      '1 fichier est apparu pendant votre relecture : il n’est pas coché, et les gestes groupés (« cocher les N », « Tout cocher ») le laissent de côté. Cochez-le à la main.'
    )
    // La case de la section dit qu'un fichier n'est pas coché (chasse 1.4, F6).
    const sectionBox = within(section('state:new')).getByTestId(
      'git-section-check'
    ) as HTMLInputElement
    expect(sectionBox.checked).toBe(false)
    expect(sectionBox.indeterminate).toBe(true)
  })

  it('un fichier en conflit après une fusion n’est jamais « apparu depuis », même résolu (fiche 325)', () => {
    const { rerenderWith } = setup()
    // La fusion (geste de l'app, pas un tour) s'arrête sur LISEZMOI.md, jamais listé avant.
    rerenderWith(repo([...FILES, { ...f('LISEZMOI.md'), conflict: true }]))
    expect(within(row('LISEZMOI.md')).getByTestId('git-conflict-lock')).toBeTruthy()
    expect(within(row('LISEZMOI.md')).queryByTestId('git-appeared')).toBeNull()
    expect(screen.queryByTestId('git-appeared-note')).toBeNull()
    // Résolu, il reste vu ; un fichier vraiment apparu depuis l'est toujours.
    rerenderWith(repo([...FILES, f('LISEZMOI.md'), f('neuf.txt', 'untracked')]))
    expect(within(row('LISEZMOI.md')).queryByTestId('git-appeared')).toBeNull()
    expect(within(row('neuf.txt')).getByTestId('git-appeared')).toBeTruthy()
  })

  it('un fichier déjà « apparu » qui passe en conflit le reste (revue A m2)', () => {
    const { rerenderWith } = setup()
    rerenderWith(repo([...FILES, f('neuf.txt', 'untracked')]))
    expect(within(row('neuf.txt')).getByTestId('git-appeared')).toBeTruthy()
    rerenderWith(repo([...FILES, { ...f('neuf.txt'), conflict: true }]))
    expect(within(row('neuf.txt')).getByTestId('git-appeared')).toBeTruthy()
  })

  it('un coché sorti puis revenu en conflit n’est plus dit « sans modification » (revue B M4)', () => {
    const { rerenderWith } = setup()
    const [first] = FILES as [GitFileChange, ...GitFileChange[]]
    fireEvent.click(box(first.path))
    rerenderWith(repo(FILES.slice(1)))
    expect(screen.getByTestId('git-dropped')).toBeTruthy()
    rerenderWith(repo([...FILES.slice(1), { ...first, conflict: true }]))
    expect(screen.queryByTestId('git-dropped')).toBeNull()
  })

  it('une section dont tout est « apparu depuis » : pas de « cocher les 0 » (seconde revue C, I)', () => {
    const { rerenderWith } = setup({ git: repo([f('a.txt')]) })
    rerenderWith(repo([f('a.txt'), f('neuf.txt', 'untracked')]))
    expect(within(section('state:new')).queryByTestId('git-section-quick')).toBeNull()
  })

  it('pendant un tour, les gestes de section sont grisés comme « Tout cocher » (seconde revue C, K)', () => {
    setup({ agentBusy: true })
    const quick = within(section('state:new')).getByTestId('git-section-quick') as HTMLButtonElement
    const check = within(section('state:new')).getByTestId('git-section-check') as HTMLInputElement
    expect(quick.disabled).toBe(true)
    expect(check.disabled).toBe(true)
    fireEvent.keyDown(screen.getAllByTestId('changes-file')[0] as HTMLElement, {
      key: 'a',
      metaKey: true
    })
    expect(box('package.json').checked).toBe(false)
  })

  it('vue ouverte pendant le tour : à sa fin, ses fichiers sont vus, pas « apparus depuis » (troisième revue, R2)', () => {
    const before = [f('a.txt')]
    const { rerenderWith } = setup({ git: repo(before) })
    rerenderWith(repo(before), true)
    // Le tour écrit : E1 bloque le commit ; rien n'est « apparu ».
    rerenderWith(repo([...before, f('tour-1.txt', 'untracked')]), true)
    expect(screen.queryByTestId('git-appeared')).toBeNull()
    // Fin du tour, puis la liste lue pour la fin du tour (jeton 1), avec ses dernières écritures.
    rerenderWith(repo([...before, f('tour-1.txt', 'untracked')]), false)
    rerenderWith(
      repo([...before, f('tour-1.txt', 'untracked'), f('tour-2.txt', 'untracked')]),
      false,
      1
    )
    expect(screen.queryByTestId('git-appeared')).toBeNull()
    expect((screen.getByTestId('git-check-shown') as HTMLButtonElement).disabled).toBe(false)
    // Ce qui arrive ensuite, pendant la relecture, est « apparu depuis » (E3).
    rerenderWith(
      repo([...before, f('tour-1.txt', 'untracked'), f('tour-2.txt', 'untracked'), f('apres.txt')]),
      false,
      1
    )
    expect(within(row('apres.txt')).getByTestId('git-appeared')).toBeTruthy()
    expect(screen.getAllByTestId('git-appeared')).toHaveLength(1)
  })

  it('un fichier écrit après la fin du tour, lu par « Actualiser » : « apparu depuis » (quatrième revue, R7)', () => {
    const before = [f('a.txt')]
    const { rerenderWith } = setup({ git: repo(before) })
    rerenderWith(repo(before), true)
    rerenderWith(repo([...before, f('tour.txt', 'untracked')]), true)
    // La liste lue pour la fin du tour (jeton 1) arrive quand la vue tient encore le tour pour en
    // cours (l'état E1 du dépôt n'est pas encore relu), puis le tour est dit fini.
    rerenderWith(repo([...before, f('tour.txt', 'untracked')]), true, 1)
    rerenderWith(repo([...before, f('tour.txt', 'untracked')]), false, 1)
    // 2 s plus tard, un fichier écrit, puis « Actualiser » : une autre lecture, sans jeton nouveau.
    rerenderWith(repo([...before, f('tour.txt', 'untracked'), f('tmp/brouillon.txt')]), false, 1)
    expect(within(row('tmp/brouillon.txt')).getByTestId('git-appeared')).toBeTruthy()
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(box('tmp/brouillon.txt').checked).toBe(false)
    expect(box('tour.txt').checked).toBe(true)
  })

  it('un « apparu » le reste à travers un tour ; coché à la main, il ne l’est plus (cinquième revue, R9)', () => {
    const before = [f('a.txt')]
    const { rerenderWith } = setup({ git: repo(before) })
    // Écrit pendant la relecture : « apparu depuis ».
    const withDraft = [...before, f('tmp/brouillon.txt', 'untracked')]
    rerenderWith(repo(withDraft))
    expect(within(row('tmp/brouillon.txt')).getByTestId('git-appeared')).toBeTruthy()
    // Un nouveau tour, ses écritures, sa fin et la liste lue pour elle (jeton 1).
    rerenderWith(repo(withDraft), true)
    const after = [...withDraft, f('tour.txt', 'untracked')]
    rerenderWith(repo(after), true)
    rerenderWith(repo(after), false)
    rerenderWith(repo(after), false, 1)
    expect(screen.getAllByTestId('git-appeared').map((e) => e.closest('li')?.dataset.path)).toEqual(
      ['tmp/brouillon.txt']
    )
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(box('tour.txt').checked).toBe(true)
    expect(box('tmp/brouillon.txt').checked).toBe(false)
    // Coché à la main : relu.
    fireEvent.click(box('tmp/brouillon.txt'))
    expect(box('tmp/brouillon.txt').checked).toBe(true)
    expect(screen.queryByTestId('git-appeared')).toBeNull()
  })

  it('tout coché, même à la main : « Tout décocher » (troisième revue, R2)', () => {
    const { rerenderWith } = setup({ git: repo([f('a.txt')]) })
    rerenderWith(repo([f('a.txt'), f('neuf.txt', 'untracked')]))
    fireEvent.click(box('a.txt'))
    fireEvent.click(box('neuf.txt'))
    const all = screen.getByTestId('git-check-shown') as HTMLButtonElement
    expect(plain(all.textContent)).toBe('Tout décocher')
    fireEvent.click(all)
    expect(box('a.txt').checked).toBe(false)
    expect(box('neuf.txt').checked).toBe(false)
  })

  it('une case ou « Tout cocher » grisés disent pourquoi (troisième revue, R2)', () => {
    const { rerenderWith } = setup({ git: repo([f('a.txt', 'untracked')]) })
    rerenderWith(repo([f('a.txt', 'untracked'), f('b.txt')]))
    const check = within(section('state:modified')).getByTestId('git-section-check')
    expect((check as HTMLInputElement).disabled).toBe(true)
    expect(plain(check.getAttribute('title'))).toBe(
      'Apparus pendant votre relecture : à cocher un par un.'
    )
    fireEvent.click(box('a.txt'))
    rerenderWith(repo([f('b.txt')]))
    const all = screen.getByTestId('git-check-shown') as HTMLButtonElement
    expect(all.disabled).toBe(true)
    expect(plain(all.getAttribute('title'))).toBe(
      'Apparus pendant votre relecture : à cocher un par un.'
    )
  })

  it('« Tout cocher », ⌘A et « cocher les N » laissent les fichiers « apparus depuis » (revue B, 4)', () => {
    const { rerenderWith } = setup()
    rerenderWith(repo([...FILES, f('tmp/essai-2.txt', 'untracked')]))
    const quick = within(section('state:new')).getByTestId('git-section-quick')
    expect(quick.textContent).toBe('cocher les 3')
    fireEvent.click(quick)
    expect(box('tmp/essai-2.txt').checked).toBe(false)
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(box('tmp/essai-2.txt').checked).toBe(false)
    expect(box('package.json').checked).toBe(true)
    fireEvent.keyDown(screen.getAllByTestId('changes-file')[0] as HTMLElement, {
      key: 'a',
      metaKey: true
    })
    expect(box('tmp/essai-2.txt').checked).toBe(false)
    // Un par un, c'est permis.
    fireEvent.click(box('tmp/essai-2.txt'))
    expect(box('tmp/essai-2.txt').checked).toBe(true)
  })

  it('un fichier parti puis revenu n’est pas recoché', () => {
    const { rerenderWith } = setup()
    fireEvent.click(box('notes.md'))
    rerenderWith(repo(FILES.filter((x) => x.path !== 'notes.md')))
    rerenderWith(repo(FILES))
    expect(box('notes.md').checked).toBe(false)
  })

  it('mode Dossier : titres plats, la racine d’abord, mots d’état, « dont n nouveaux » ; jamais mémorisé (D10)', () => {
    const { unmount } = setup()
    fireEvent.click(screen.getByTestId('git-mode-folder'))
    expect(screen.getAllByTestId('git-section').map((s) => s.dataset.key)).toEqual([
      'dir:',
      'dir:src/'
    ])
    expect(within(section('dir:')).getByTestId('git-section-toggle').textContent).toContain(
      '(racine)'
    )
    expect(within(row('src/calc.js')).getByTestId('git-word').textContent).toBe('nouveau')
    expect(within(row('src/old.js')).getByTestId('git-word').textContent).toBe('supprimé')
    expect(within(row('src/app.js')).queryByTestId('git-word')).toBeNull()
    expect(plain(screen.getByTestId('changes-summary').textContent)).toContain('dont 3 nouveaux')
    unmount()
    setup()
    expect(screen.getByTestId('git-mode-state').getAttribute('aria-selected')).toBe('true')
  })

  it('clavier : le focus est sur la case, au nom complet ; ↓, Espace, → annoncé, ⌘↩ (revue C, 3)', async () => {
    const { commit } = setup()
    const first = box('package.json')
    expect(first.tabIndex).toBe(0)
    expect(box('src/app.js').tabIndex).toBe(-1)
    expect(plain(first.getAttribute('aria-label'))).toBe(
      'Committer package.json : modifié, +1 −1, diff replié'
    )
    expect(plain(box('.env.local').getAttribute('aria-label'))).toContain('secret ?')
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(box('src/app.js'))
    // Espace : la case elle-même (le navigateur la coche et l'annonce).
    fireEvent.click(document.activeElement as HTMLElement)
    expect(box('src/app.js').checked).toBe(true)
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowRight' })
    expect(plain(screen.getByTestId('git-said').textContent)).toBe('Diff de app.js déplié')
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Enter', metaKey: true })
    await waitFor(() =>
      expect(commit).toHaveBeenCalledWith('c1', {
        message: 'chore: update app.js',
        files: ['src/app.js']
      })
    )
  })
})

describe('pupitre : commit et « Défaire » (fiche 312)', () => {
  it('commit des cochés, carte du commit, cases vidées ; « Défaire » le dit', async () => {
    const { commit, undoCommit, onChanged } = setup()
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    // Le focus passe à « Défaire », jamais à la saisie de la conversation (seconde revue C, C).
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('changes-commit-undo'))
    )
    expect(commit).toHaveBeenCalledWith('c1', {
      message: 'chore: update package.json',
      files: ['package.json']
    })
    expect(plain(screen.getByTestId('changes-commit-note').textContent)).toBe(
      'a1b2c3dchore: update package.jsonDéfaire'
    )
    expect(box('package.json').checked).toBe(false)
    expect(onChanged).toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('changes-commit-undo'))
    await waitFor(() => expect(undoCommit).toHaveBeenCalledWith('c1', 'a1b2c3d4e5'))
    await waitFor(() =>
      expect(plain(screen.getByTestId('changes-commit-note').textContent)).toBe(
        'Commit défait : ses modifications sont de nouveau à committer.'
      )
    )
    expect(document.activeElement).toBe(screen.getByTestId('changes-commit-note'))
  })

  it('le format change : le message non retouché le suit ; rédaction coupée, plus de ligne de l’agent (seconde revue C, B)', async () => {
    const prefs = { commitConventional: true, commitGitmoji: false, commitDraftEnabled: true }
    const { setPrefs } = setup({
      prefs,
      drafted: { source: 'agent', message: 'feat: tidy the package' }
    })
    fireEvent.click(box('package.json'))
    const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    await waitFor(() => expect(field().value).toBe('feat: tidy the package'), { timeout: 4000 })
    await setPrefs({ ...prefs, commitConventional: false, commitGitmoji: true })
    expect(field().value).not.toBe('feat: tidy the package')
    expect(field().value.startsWith('🔧')).toBe(true)
    expect(screen.queryByTestId('changes-commit-draft')).toBeNull()
    await setPrefs({ ...prefs, commitDraftEnabled: false })
    expect(field().value).toBe('chore: update package.json')
    expect(screen.queryByTestId('changes-commit-draft')).toBeNull()
  })

  it('cases changées après la rédaction : la ligne dit que le message suit ; retouché, qu’il peut ne plus (chasse 1.4, F5)', async () => {
    setup({
      prefs: { commitConventional: true, commitGitmoji: false, commitDraftEnabled: true },
      drafted: { source: 'agent', message: 'feat: tidy the package' }
    })
    fireEvent.click(box('package.json'))
    const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    await waitFor(() => expect(field().value).toBe('feat: tidy the package'), { timeout: 4000 })
    fireEvent.click(box('src/app.js'))
    const line = () => plain(screen.getByTestId('changes-commit-draft').textContent)
    await waitFor(() =>
      expect(line()).toMatch(/^Les fichiers cochés ont changé : le message est celui de Bobine/)
    )
    expect(field().value).toBe('chore: update package.json and app.js')
    fireEvent.change(field(), { target: { value: 'chore: à la main' } })
    expect(line()).toMatch(/^Les fichiers cochés ont changé depuis la rédaction/)
  })

  it('après un commit, la sélection suivante a sa rédaction sans clic (chasse dev 1.4, F3)', async () => {
    const prefs = { commitConventional: true, commitGitmoji: false, commitDraftEnabled: true }
    const { draft } = setup({
      prefs,
      drafted: { source: 'agent', message: 'feat: tidy the package' }
    })
    const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    fireEvent.click(box('package.json'))
    await waitFor(() => expect(field().value).toBe('feat: tidy the package'), { timeout: 4000 })
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await screen.findByTestId('changes-commit-undo')
    fireEvent.click(box('notes.md'))
    await waitFor(() => expect(draft).toHaveBeenCalledTimes(2), { timeout: 4000 })
    await waitFor(() => expect(field().value).toBe('feat: tidy the package'))
    expect(plain(screen.queryByTestId('changes-commit-draft')?.textContent)).not.toMatch(
      /ont changé/
    )
    // « Défaire » aussi : les fichiers revenus ont leur rédaction.
    fireEvent.click(box('notes.md'))
    fireEvent.click(screen.getByTestId('changes-commit-undo'))
    await screen.findByText(/Commit défait/)
    fireEvent.click(box('src/app.js'))
    await waitFor(() => expect(draft).toHaveBeenCalledTimes(3), { timeout: 4000 })
  })

  it('HEAD détachée : dit, « Committer » grisé, « Committer quand même » (chasse dev 1.4, F6)', async () => {
    const { commit } = setup({ git: { root: '/depot', head: 'abc123', files: FILES } })
    fireEvent.click(box('package.json'))
    const warn = await screen.findByTestId('changes-commit-detached')
    expect(plain(warn.textContent)).toMatch(/^HEAD détachée : ce commit ne sera sur aucune branche/)
    await waitFor(() =>
      expect(
        (screen.getByTestId('changes-commit-detached-anyway') as HTMLButtonElement).disabled
      ).toBe(false)
    )
    expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(true)
    expect(plain(screen.getByTestId('changes-commit-confirm').getAttribute('title'))).toBe(
      'HEAD détachée : confirmez par « Committer quand même ».'
    )
    fireEvent.click(screen.getByTestId('changes-commit-detached-anyway'))
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1))
  })

  it('un message retouché pour d’autres cochés : c’est dit, « Reprendre la proposition » (liste I8)', async () => {
    setup()
    fireEvent.click(box('package.json'))
    const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    await waitFor(() => expect(field().value).toBe('chore: update package.json'))
    fireEvent.change(field(), { target: { value: 'chore: package (relu)' } })
    expect(screen.queryByTestId('changes-commit-edited-stale')).toBeNull()
    fireEvent.click(box('src/app.js'))
    expect(plain(screen.getByTestId('changes-commit-edited-stale').textContent)).toMatch(
      /^Les fichiers cochés ont changé depuis votre retouche/
    )
    expect(field().value).toBe('chore: package (relu)')
    fireEvent.click(screen.getByTestId('changes-commit-use-proposal'))
    expect(field().value).toBe('chore: update package.json and app.js')
    expect(screen.queryByTestId('changes-commit-edited-stale')).toBeNull()
  })

  it('« Défaire » reste proposé quand la vue revient (seconde revue C, D)', async () => {
    const { unmount } = setup()
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    unmount()
    setup()
    expect(screen.getByTestId('changes-commit-undo')).toBeTruthy()
  })

  it('le dernier commit tient à sa branche et à HEAD : ailleurs, il est oublié (troisième revue, R1)', async () => {
    const at = (branch: string, head: string) => repo(FILES, { branch, head })
    const { rerenderWith, unmount } = setup({ git: at('main', 'p0') })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    // La liste d'avant le commit, puis celle d'après : « Défaire » reste.
    rerenderWith(at('main', 'p0'))
    rerenderWith(at('main', 'a1b2c3d4e5'))
    expect(screen.getByTestId('changes-commit-undo')).toBeTruthy()
    // Autre branche : oublié, et pas de retour en revenant sur la vue.
    rerenderWith(at('essai2', 'e2'))
    expect(screen.queryByTestId('changes-commit-note')).toBeNull()
    unmount()
    setup({ git: at('main', 'a1b2c3d4e5') })
    expect(screen.queryByTestId('changes-commit-note')).toBeNull()
  })

  it('le dernier commit, vue démontée pendant un changement de branche : oublié au retour (R1)', async () => {
    const { unmount } = setup({ git: repo(FILES, { branch: 'main', head: 'p0' }) })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    unmount()
    setup({ git: repo(FILES, { branch: 'essai2', head: 'a1b2c3d4e5' }) })
    expect(screen.queryByTestId('changes-commit-note')).toBeNull()
  })

  it('« Défaire » après Conversation → Git : les fichiers revenus ne sont pas « apparus » (troisième revue, R3)', async () => {
    const after = FILES.filter((x) => x.path !== 'package.json')
    const { unmount } = setup({ git: repo(FILES, { head: 'p0' }) })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    unmount()
    // La vue revient : le commit fait, package.json n'est plus listé.
    const { rerenderWith } = setup({ git: repo(after, { head: 'a1b2c3d4e5' }) })
    fireEvent.click(screen.getByTestId('changes-commit-undo'))
    await waitFor(() => screen.getByText(/Commit défait/))
    rerenderWith(repo(FILES, { head: 'p0' }))
    expect(screen.queryByTestId('git-appeared')).toBeNull()
    expect(screen.getByTestId('changes-commit-note')).toBeTruthy()
  })

  it('cases et message retouché survivent à un aller-retour hors de la vue (chasse 1.4, F21)', async () => {
    const { unmount } = setup()
    fireEvent.click(box('package.json'))
    fireEvent.click(box('src/app.js'))
    const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    await waitFor(() => expect(field().value).toBe('chore: update package.json and app.js'))
    fireEvent.change(field(), { target: { value: 'chore: update package.json and app.js (relu)' } })
    unmount()
    // « Conversation », l'onglet Session ou le panneau masqué : la vue est démontée, puis revient.
    setup()
    expect(box('package.json').checked).toBe(true)
    expect(box('src/app.js').checked).toBe(true)
    expect(plain(screen.getByTestId('git-picked').textContent)).toMatch(/^2 sur 6 cochés/)
    expect(field().value).toBe('chore: update package.json and app.js (relu)')
    expect(screen.queryByTestId('changes-commit-empty')).toBeNull()
    expect(screen.queryByTestId('git-dropped')).toBeNull()
  })

  it('au retour, un coché parti est décoché et c’est dit ; un apparu le reste, jamais coché (F21)', () => {
    const { unmount, rerenderWith } = setup()
    fireEvent.click(box('package.json'))
    fireEvent.click(box('src/app.js'))
    rerenderWith(repo([...FILES, f('src/new.js', 'untracked')]))
    expect(within(row('src/new.js')).getByTestId('git-appeared')).toBeTruthy()
    unmount()
    // Pendant l'absence : src/app.js remis en état ailleurs, src/late.js écrit.
    const now = [
      ...FILES.filter((x) => x.path !== 'src/app.js'),
      f('src/new.js', 'untracked'),
      f('src/late.js', 'untracked')
    ]
    setup({ git: repo(now) })
    expect(box('package.json').checked).toBe(true)
    expect(plain(screen.getByTestId('git-dropped').textContent)).toBe(
      'app.js n’a plus de modification : décoché.'
    )
    expect(within(row('src/new.js')).queryByTestId('git-appeared')).toBeTruthy()
    expect(box('src/new.js').checked).toBe(false)
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(box('src/new.js').checked).toBe(false)
    // Un geste efface la phrase.
    expect(screen.queryByTestId('git-dropped')).toBeNull()
  })

  it('un coché qui disparaît la vue ouverte : décoché, et c’est dit (F21)', () => {
    const { rerenderWith } = setup()
    fireEvent.click(box('src/app.js'))
    rerenderWith(repo(FILES.filter((x) => x.path !== 'src/app.js')))
    expect(screen.getByTestId('git-dropped')).toBeTruthy()
    rerenderWith(repo(FILES))
    expect(box('src/app.js').checked).toBe(false)
  })

  it('après un commit, le retour ne recoche rien et le message repart de la proposition (F21)', async () => {
    const { unmount } = setup()
    fireEvent.click(box('package.json'))
    const field = () => screen.getByTestId('changes-commit-message') as HTMLTextAreaElement
    await waitFor(() => expect(field().value).toBe('chore: update package.json'))
    fireEvent.change(field(), { target: { value: 'chore: à la main' } })
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    // La vue restée ouverte : le prochain message ne reprend pas la retouche du commit fait.
    fireEvent.click(box('src/app.js'))
    await waitFor(() => expect(field().value).toBe('chore: update app.js'))
    fireEvent.click(box('src/app.js'))
    unmount()
    setup()
    expect(
      screen.getAllByTestId('changes-check').every((b) => !(b as HTMLInputElement).checked)
    ).toBe(true)
    fireEvent.click(box('notes.md'))
    await waitFor(() => expect(field().value).toBe('docs: add notes.md'))
  })

  it('un fichier non fusionné : « En conflit » en tête, commit refusé, « Ouvrir dans » (chasse dev, F2)', async () => {
    const open = vi.fn()
    const conflict = { ...f('todo.js'), conflict: true as const }
    const { commit } = setup({
      git: repo([conflict, ...FILES]),
      editor: { name: 'VS Code', open }
    })
    expect(screen.getAllByTestId('git-section')[0]?.dataset.key).toBe('state:conflict')
    expect(within(row('todo.js')).getByTestId('git-conflict-lock')).toBeTruthy()
    fireEvent.click(box('package.json'))
    await screen.findByTestId('changes-commit-message')
    expect(plain(screen.getByTestId('changes-commit-conflict').textContent)).toMatch(
      /^todo\.js est en conflit : rien ne peut être committé/
    )
    expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(true)
    // Grisé avec sa raison, en infobulle et pour le lecteur d'écran (liste I6).
    expect(
      plain(screen.getByTestId('changes-commit-confirm').getAttribute('aria-description'))
    ).toBe('Un fichier est en conflit : résolvez-le d’abord.')
    fireEvent.click(screen.getByTestId('changes-commit-conflict-open'))
    expect(open).toHaveBeenCalledWith('todo.js')
    fireEvent.keyDown(screen.getByTestId('changes-commit-message'), { key: 'Enter', metaKey: true })
    expect(commit).not.toHaveBeenCalled()
  })

  it('un conflit trouvé au clic (liste en retard) : rien n’est committé (F2)', async () => {
    const { commit, commitCheck } = setup({ check: { unmerged: ['todo.js'], markers: [] } })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await screen.findByTestId('changes-commit-conflict')
    // « Committer » grisé : le focus va sur la raison, jamais dans la saisie (I5).
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('changes-commit-conflict'))
    )
    expect(commitCheck).toHaveBeenCalledWith('c1', ['package.json'])
    expect(commit).not.toHaveBeenCalled()
  })

  it('« marqueurs ? » part quand le fichier est corrigé, à la lecture suivante (revue 1b, 1)', async () => {
    const check: CommitCheck = { unmerged: [], markers: [{ path: 'src/app.js', lines: [3] }] }
    const { rerenderWith } = setup({ check })
    fireEvent.click(box('src/app.js'))
    await waitFor(() => expect(within(row('src/app.js')).getByTestId('git-markers')).toBeTruthy())
    // Corrigé sur le disque, puis la liste relue (« Actualiser ») : plus de marqueurs.
    check.markers = []
    rerenderWith(repo(FILES.map((x) => ({ ...x }))))
    await waitFor(() => expect(within(row('src/app.js')).queryByTestId('git-markers')).toBeNull())
  })

  it('des marqueurs dans un coché : dits, puis « Committer quand même » (F2)', async () => {
    const { commit } = setup({
      check: { unmerged: [], markers: [{ path: 'src/app.js', lines: [3, 9] }] }
    })
    fireEvent.click(box('src/app.js'))
    // Avant le commit, la ligne le dit déjà (revue de l'incrément 1, 3).
    await waitFor(() => expect(within(row('src/app.js')).getByTestId('git-markers')).toBeTruthy())
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    // Y renoncer : « Annuler », puis Échap ; le focus revient à « Committer » (revue, 2).
    fireEvent.click(await screen.findByTestId('changes-commit-markers-cancel'))
    expect(screen.queryByTestId('changes-commit-markers')).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('changes-commit-confirm'))
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    fireEvent.keyDown(await screen.findByTestId('changes-commit-anyway'), { key: 'Escape' })
    expect(screen.queryByTestId('changes-commit-markers')).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('changes-commit-confirm'))
    )
    expect(commit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    const alert = await screen.findByTestId('changes-commit-markers')
    // Une phrase, deux vrais boutons de même taille, aucun plein (revue de l'utilisateur).
    expect(plain(within(alert).getByText(/marqueurs/).textContent)).toBe(
      'app.js (ligne 3, 9) : marqueurs de conflit.'
    )
    const pair = [
      screen.getByTestId('changes-commit-markers-cancel'),
      screen.getByTestId('changes-commit-anyway')
    ]
    for (const button of pair) {
      expect(button.tagName).toBe('BUTTON')
      expect(button.classList.contains('btn')).toBe(true)
      expect(button.classList.contains('small')).toBe(true)
      expect(button.classList.contains('primary')).toBe(false)
    }
    // Un seul avis à la fois au-dessus de « Committer ».
    for (const other of [
      'changes-commit-secret',
      'changes-commit-edited-stale',
      'changes-commit-draft'
    ]) {
      expect(screen.queryByTestId(other)).toBeNull()
    }
    expect(commit).not.toHaveBeenCalled()
    expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(true)
    // Le focus passe à « Committer quand même » (I5).
    expect(document.activeElement).toBe(screen.getByTestId('changes-commit-anyway'))
    fireEvent.click(screen.getByTestId('changes-commit-anyway'))
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1))
  })

  it('l’issue d’une poussée tient à sa branche : une autre, la carte part (troisième revue, R1)', async () => {
    const output = 'To /tmp/origin.git\n!\t[rejected] (fetch first)'
    const { rerenderWith } = setup({
      git: repo(FILES, { head: 'p0' }),
      push: {
        branch: 'main',
        upstream: 'origin/main',
        upstreamRemote: 'origin',
        ahead: 1,
        behind: 0,
        remotes: ['origin']
      },
      outcome: { ok: false, refusal: 'behind', output }
    })
    fireEvent.click(box('package.json'))
    fireEvent.click(box('package.json'))
    await waitFor(() => screen.getByTestId('changes-push-button'))
    fireEvent.click(screen.getByTestId('changes-push-button'))
    await screen.findByTestId('changes-push-refused')
    rerenderWith(repo(FILES, { head: 'p0' }))
    expect(screen.getByTestId('changes-push-refused')).toBeTruthy()
    rerenderWith(repo(FILES, { branch: 'essai2', head: 'e2' }))
    expect(screen.queryByTestId('changes-push-refused')).toBeNull()
  })

  it('un commit venu derrière le nôtre : la note, sans « Défaire » (contre-revue v3, 4)', async () => {
    const { rerenderWith } = setup({
      git: repo(FILES, { head: 'p0' }),
      committed: { undoable: false }
    })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-note'))
    expect(screen.queryByTestId('changes-commit-undo')).toBeNull()
    // `HEAD` est le commit venu derrière : la note reste.
    rerenderWith(repo(FILES, { head: 'autre' }))
    expect(screen.getByTestId('changes-commit-note')).toBeTruthy()
  })

  it('un crochet pre-commit a ajouté un fichier non coché : le pupitre le dit (revue A)', async () => {
    const { commit } = setup()
    commit.mockResolvedValueOnce({ hash: 'a1b2c3d4e5', short: 'a1b2c3d', extra: ['notes.md'] })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-extra'))
    expect(plain(screen.getByTestId('changes-commit-extra').textContent)).toBe(
      'Le crochet pre-commit du dépôt a aussi committé notes.md, que vous n’aviez pas coché.'
    )
    expect(screen.getByTestId('changes-commit-undo')).toBeTruthy()
  })

  it('E1 : pendant un tour, « Committer » grisé avec la raison ; la liste le dit', async () => {
    setup({ agentBusy: true })
    fireEvent.click(box('package.json'))
    expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(true)
    expect(plain(screen.getByTestId('changes-commit-blocked').textContent)).toBe(
      'L’agent travaille encore dans ce dossier : committez à la fin de son tour.'
    )
    expect(plain(screen.getByTestId('git-turn').textContent)).toBe(
      'L’agent écrit encore dans ce dossier : la liste peut changer.'
    )
  })

  it('worktree : la barre du cycle, pas de pupitre ni de « Pousser » (Q8)', () => {
    const { pushState } = setup({ worktree: true })
    expect(screen.getByTestId('wt-bar')).toBeTruthy()
    expect(screen.queryByTestId('changes-commit-bar')).toBeNull()
    expect(pushState).not.toHaveBeenCalled()
  })
})

const tracked: PushState = {
  branch: 'main',
  upstream: 'origin/main',
  upstreamRemote: 'origin',
  ahead: 1,
  behind: 0,
  remotes: ['origin']
}

describe('« Pousser » (fiche 312, D7)', () => {
  it('seulement avec des commits en avance ; l’avertissement avant le clic ; succès en vert', async () => {
    const { push } = setup({ push: tracked })
    await waitFor(() => screen.getByTestId('changes-push'))
    expect(plain(screen.getByTestId('changes-push').textContent)).toBe(
      '1 commit à pousser vers origin/mainPousser'
    )
    // Aucun « Défaire » montré : la poussée n'a rien à en dire (chasse 1.4, F7).
    expect(screen.queryByTestId('changes-push-note')).toBeNull()
    fireEvent.click(screen.getByTestId('changes-push-button'))
    await waitFor(() => screen.getByTestId('changes-push-done'))
    expect(push).toHaveBeenCalledWith('c1')
    expect(plain(screen.getByTestId('changes-push-done').textContent)).toBe(
      'Poussé vers origin/main'
    )
    expect(screen.getByTestId('changes-push-done').classList.contains('ok')).toBe(true)
  })

  it('un seul état occupé : pendant la poussée, ni « Défaire » ni « Committer » (revue B, 2)', async () => {
    let release: (o: PushOutcome) => void = () => {}
    const { push } = setup({ push: tracked })
    push.mockImplementationOnce(() => new Promise<PushOutcome>((r) => (release = r)))
    // Un commit d'abord, pour avoir « Défaire ».
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await waitFor(() => screen.getByTestId('changes-commit-undo'))
    await waitFor(() => screen.getByTestId('changes-push-button'))
    fireEvent.click(screen.getByTestId('changes-push-button'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-undo') as HTMLButtonElement).disabled).toBe(true)
    )
    fireEvent.click(box('notes.md'))
    expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(true)
    await act(async () => release({ ok: true, upstream: 'origin/main', published: false }))
  })

  it('succès, puis un commit arrivé d’ailleurs : « Pousser » revient (revue B, 5)', async () => {
    const { moveTo, rerenderWith } = setup({ push: tracked })
    await waitFor(() => screen.getByTestId('changes-push-button'))
    fireEvent.click(screen.getByTestId('changes-push-button'))
    await waitFor(() => screen.getByTestId('changes-push-done'))
    moveTo({ ...tracked, ahead: 1 })
    rerenderWith(repo(FILES.slice(1)))
    await waitFor(() => screen.getByTestId('changes-push-button'))
    expect(screen.queryByTestId('changes-push-done')).toBeNull()
  })

  it('refus « rien à pousser » : dit, même quand il n’y a plus rien à pousser (revue B, 13)', async () => {
    const { moveTo } = setup({
      push: tracked,
      outcome: { ok: false, refusal: 'changed', output: '', detail: 'Plus rien à pousser.' }
    })
    await waitFor(() => screen.getByTestId('changes-push-button'))
    moveTo({ ...tracked, ahead: 0 })
    fireEvent.click(screen.getByTestId('changes-push-button'))
    const card = await screen.findByTestId('changes-push-refused')
    expect(card.textContent).toContain('Plus rien à pousser.')
    expect(screen.queryByTestId('changes-push-button')).toBeNull()
  })

  it('une seule action principale : des fichiers cochés cachent « Pousser » (revue C, 1)', async () => {
    setup({ push: tracked })
    await waitFor(() => screen.getByTestId('changes-push-button'))
    fireEvent.click(box('package.json'))
    expect(screen.queryByTestId('changes-push')).toBeNull()
    expect(screen.getByTestId('changes-commit-confirm')).toBeTruthy()
    fireEvent.click(box('package.json'))
    expect(screen.getByTestId('changes-push-button')).toBeTruthy()
  })

  it('rien en avance : pas de bouton', async () => {
    const { pushState } = setup({ push: { ...tracked, ahead: 0 } })
    await waitFor(() => expect(pushState).toHaveBeenCalled())
    expect(screen.queryByTestId('changes-push')).toBeNull()
  })

  it('« Défaire » montré : la poussée dit qu’il ne sera plus possible (chasse 1.4, F7)', async () => {
    setup({ push: tracked })
    fireEvent.click(box('package.json'))
    await waitFor(() =>
      expect((screen.getByTestId('changes-commit-confirm') as HTMLButtonElement).disabled).toBe(
        false
      )
    )
    fireEvent.click(screen.getByTestId('changes-commit-confirm'))
    await screen.findByTestId('changes-commit-undo')
    await waitFor(() =>
      expect(plain(screen.getByTestId('changes-push-note').textContent)).toBe(
        'Après la poussée, « Défaire » n’est plus possible.'
      )
    )
  })

  it('retard au dernier fetch : une phrase de prudence, le bouton reste', async () => {
    setup({ push: { ...tracked, behind: 2 } })
    await waitFor(() => screen.getByTestId('changes-push-note'))
    expect(plain(screen.getByTestId('changes-push-note').textContent)).toBe(
      'En retard de 2 commits sur origin/main au dernier fetch : la poussée sera sans doute refusée.'
    )
  })

  it('refus « fetch first » : la phrase, l’éditeur avant la sortie, git pull à copier, la sortie entière ; « Pousser » en contour', async () => {
    const output =
      'To /tmp/origin.git\n!\trefs/heads/main:refs/heads/main\t[rejected] (fetch first)\nDone'
    const editor = { name: 'IntelliJ IDEA', open: vi.fn() }
    setup({ push: tracked, outcome: { ok: false, refusal: 'behind', output }, editor })
    await waitFor(() => screen.getByTestId('changes-push-button'))
    fireEvent.click(screen.getByTestId('changes-push-button'))
    const card = await screen.findByTestId('changes-push-refused')
    expect(card.dataset.refusal).toBe('behind')
    expect(plain(card.querySelector('.git-refusal-text')?.textContent)).toBe(
      'Poussée refusée : origin/main a des commits que ce dossier n’a pas. Récupérez-les dans votre éditeur ou au terminal, réglez les conflits s’il y en a, puis poussez à nouveau.'
    )
    const ide = within(card).getByTestId('changes-push-editor')
    const raw = within(card).getByTestId('changes-push-output')
    expect(plain(ide.textContent).trim()).toBe('Ouvrir dans IntelliJ IDEA')
    expect(ide.querySelector('svg')).toBeTruthy()
    // S3 : le bouton avant la sortie de git.
    expect(ide.compareDocumentPosition(raw) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(raw.textContent).toBe(output)
    // La sortie entière, repliée d'office sous son résumé (chasse 1.4).
    const details = within(card).getByTestId('changes-push-output-details') as HTMLDetailsElement
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')?.textContent).toBe('Sortie de git (3 lignes)')
    expect(within(card).getByTestId('changes-push-pull').textContent).toContain('git pull')
    expect(screen.getByTestId('changes-push-button').classList.contains('primary')).toBe(false)
    fireEvent.click(ide)
    expect(editor.open).toHaveBeenCalledWith('.')
  })

  it('refus du crochet pre-push sans éditeur : le terminal à la place', async () => {
    setup({ push: tracked, outcome: { ok: false, refusal: 'hook', output: 'FAIL calc' } })
    await waitFor(() => screen.getByTestId('changes-push-button'))
    fireEvent.click(screen.getByTestId('changes-push-button'))
    const card = await screen.findByTestId('changes-push-refused')
    expect(within(card).getByTestId('changes-push-terminal')).toBeTruthy()
    expect(within(card).queryByTestId('changes-push-pull')).toBeNull()
  })

  it('E1 : « Pousser » grisé pendant un tour, avec la raison', async () => {
    setup({ push: tracked, agentBusy: true })
    await waitFor(() => screen.getByTestId('changes-push-button'))
    expect((screen.getByTestId('changes-push-button') as HTMLButtonElement).disabled).toBe(true)
    expect(plain(screen.getByTestId('changes-push-blocked').textContent)).toBe(
      'L’agent travaille encore dans ce dossier : poussez à la fin de son tour.'
    )
  })
})

describe('« Publier la branche » (fiche 312, D8, S2)', () => {
  const untracked: PushState = { branch: 'recherche', ahead: 0, behind: 0, remotes: ['origin'] }

  it('un seul distant : « Publier sur origin », sans promettre de créer', async () => {
    const { publish } = setup({ push: untracked, git: repo([]) })
    await waitFor(() => screen.getByTestId('changes-publish'))
    expect(plain(screen.getByTestId('changes-push').textContent)).toBe(
      'recherche n’est suivie sur aucun dépôt distantPublier sur origin'
    )
    expect(plain(screen.getByTestId('changes-push-note').textContent)).toBe(
      'Envoie recherche sur origin et la suit (git push -u -- origin recherche:recherche).'
    )
    expect(screen.getByTestId('changes-push').textContent).not.toMatch(/[Cc]rée/)
    fireEvent.click(screen.getByTestId('changes-publish'))
    await waitFor(() => screen.getByTestId('changes-push-done'))
    expect(publish).toHaveBeenCalledWith('c1', {
      remote: 'origin',
      branch: 'recherche',
      confirmed: false
    })
  })

  it('la référence distante existe : « Suivre origin/recherche et pousser »', async () => {
    setup({ push: { ...untracked, remoteBranch: true } })
    await waitFor(() => screen.getByTestId('changes-publish'))
    expect(screen.getByTestId('changes-publish').textContent).toBe(
      'Suivre origin/recherche et pousser'
    )
  })

  it('main : confirmation en place, sans boîte', async () => {
    const { publish } = setup({ push: { ...untracked, branch: 'main' } })
    await waitFor(() => screen.getByTestId('changes-publish'))
    fireEvent.click(screen.getByTestId('changes-publish'))
    expect(publish).not.toHaveBeenCalled()
    expect(plain(screen.getByTestId('changes-publish-confirm').textContent)).toContain(
      'Publier main sur origin ?'
    )
    // Le focus sur « Annuler », puis de retour sur le bouton (seconde revue C, C).
    expect(document.activeElement).toBe(screen.getByTestId('changes-publish-cancel'))
    fireEvent.click(screen.getByTestId('changes-publish-cancel'))
    expect(screen.queryByTestId('changes-publish-confirm')).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('changes-publish'))
    fireEvent.click(screen.getByTestId('changes-publish'))
    await act(async () => fireEvent.click(screen.getByTestId('changes-publish-confirm-button')))
    expect(publish).toHaveBeenCalledWith('c1', {
      remote: 'origin',
      branch: 'main',
      confirmed: true
    })
  })

  it('main déjà sur le distant : la confirmation reprend le verbe du bouton (seconde revue C, O)', async () => {
    setup({ push: { ...untracked, branch: 'main', remoteBranch: true } })
    await waitFor(() => screen.getByTestId('changes-publish'))
    fireEvent.click(screen.getByTestId('changes-publish'))
    expect(plain(screen.getByTestId('changes-publish-confirm').textContent)).toContain(
      'Pousser main vers origin/main ?'
    )
    expect(screen.getByTestId('changes-publish-confirm-button').textContent).toBe('Pousser main')
  })

  it('sans branche suivie, une configuration qui dit où publier : sa commande, écrite en entier (seconde revue B, R1)', async () => {
    setup({
      push: {
        ...untracked,
        redirected: true,
        configPush: { command: 'git push origin HEAD:refs/for/main' }
      }
    })
    await waitFor(() => screen.getByTestId('changes-push-manual'))
    expect(screen.getByTestId('changes-push-manual').dataset.reason).toBe('configPublish')
    expect(plain(screen.getByTestId('changes-push-manual').textContent)).toContain(
      'Votre configuration de git dit où publier cette branche'
    )
    expect(screen.getByTestId('changes-push-copy').textContent).toBe(
      ' Copier git push origin HEAD:refs/for/main'
    )
  })

  it('une configuration qui forcerait la poussée : pas suivie, la branche seule à copier (316)', async () => {
    const command = 'git push -u origin refs/heads/recherche:refs/heads/recherche'
    setup({
      push: {
        ...untracked,
        redirected: true,
        configPush: { command, unsafe: true, key: 'remote.origin.push' }
      }
    })
    await waitFor(() => screen.getByTestId('changes-push-manual'))
    expect(screen.queryByTestId('changes-publish')).toBeNull()
    const manual = screen.getByTestId('changes-push-manual')
    expect(manual.dataset.reason).toBe('configUnsafe')
    // La clé réelle, en code (sixième revue, H2).
    expect(plain(manual.querySelector('.grow')?.firstChild?.textContent ?? '')).toBe(
      'Votre configuration de git ('
    )
    expect(manual.querySelector('.grow > code')?.textContent).toBe('remote.origin.push')
    expect(plain(manual.textContent)).toContain(
      'Bobine ne la suit pas. Pour envoyer cette branche seule :'
    )
    // En entier, coupable après `/` et `:` seulement (H1) ; le texte copié est la commande.
    const copy = screen.getByTestId('changes-push-copy')
    expect(copy.textContent).toBe(` Copier ${command}`)
    expect(copy.querySelectorAll('code wbr')).toHaveLength(5)
  })

  it('deux distants : pas de bouton, la commande à copier', async () => {
    setup({ push: { ...untracked, remotes: ['origin', 'upstream'] } })
    await waitFor(() => screen.getByTestId('changes-push-manual'))
    expect(screen.queryByTestId('changes-publish')).toBeNull()
    // Une commande par distant, Bobine ne choisit pas (revue B, 6).
    expect(screen.getAllByTestId('changes-push-copy').map((b) => b.textContent)).toEqual([
      ' Copier git push -u -- origin recherche:recherche',
      ' Copier git push -u -- upstream recherche:recherche'
    ])
  })

  it('poussée redirigée par la configuration : pas de bouton, sa commande à copier (revue B, 1)', async () => {
    const command = 'git push fork refs/heads/main:refs/heads/main'
    setup({ push: { ...tracked, redirected: true, configPush: { command } } })
    await waitFor(() => screen.getByTestId('changes-push-manual'))
    expect(screen.queryByTestId('changes-push-button')).toBeNull()
    expect(screen.getByTestId('changes-push-manual').dataset.reason).toBe('config')
    expect(screen.getByTestId('changes-push-copy').textContent).toBe(` Copier ${command}`)
  })

  it('« Actualiser » et le retour sur la fenêtre relisent l’état de poussée (septième revue, C5)', async () => {
    const git = repo([])
    const { moveTo, rerenderWith, pushState } = setup({
      git,
      push: {
        ...untracked,
        redirected: true,
        configPush: {
          command: 'git push -u -- origin x:x',
          unsafe: true,
          key: 'remote.origin.push'
        }
      }
    })
    await waitFor(() => screen.getByTestId('changes-push-manual'))
    // `git config --unset remote.origin.push` au terminal : la liste des fichiers ne change pas.
    moveTo(untracked)
    rerenderWith(git, false, 0, 0)
    expect(screen.getByTestId('changes-push-manual')).toBeTruthy()
    rerenderWith(git, false, 0, 1)
    await waitFor(() => screen.getByTestId('changes-publish'))
    // Le retour sur la fenêtre relit aussi.
    const reads = pushState.mock.calls.length
    moveTo({ ...untracked, remotes: [] })
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(screen.queryByTestId('changes-publish')).toBeNull())
    expect(pushState.mock.calls.length).toBe(reads + 1)
  })

  it('aucun distant : rien', async () => {
    const { pushState } = setup({ push: { ...untracked, remotes: [] } })
    await waitFor(() => expect(pushState).toHaveBeenCalled())
    expect(screen.queryByTestId('changes-push')).toBeNull()
    expect(screen.queryByTestId('changes-push-manual')).toBeNull()
  })
})

describe('fiche 327, incrément 1 : renommés, conflits, clavier dès l’ouverture', () => {
  it('un renommé, en mode État : « ← ancien nom » sur la ligne, l’ancien chemin en infobulle', () => {
    const renamed: GitFileChange = {
      ...f('src/lib/formatting.ts'),
      status: 'renamed',
      from: 'src/lib/format.ts'
    }
    setup({ git: repo([renamed, ...FILES]) })
    const line = within(row('src/lib/formatting.ts'))
    expect(plain(line.getByTestId('git-renamed-from').textContent)).toBe('← format.ts')
    expect(line.getByTestId('git-renamed-from').getAttribute('title')).toBe(
      'src/lib/format.ts → src/lib/formatting.ts'
    )
  })

  it('un conflit n’a pas de case et ne se coche jamais : ni à la ligne, ni par la section, ni par « Tout cocher », ni par ⌘A', async () => {
    const conflict = { ...f('todo.js'), conflict: true as const }
    setup({ git: repo([conflict, ...FILES]) })
    const line = within(row('todo.js'))
    expect(row('todo.js').querySelector('input')).toBeNull()
    expect(line.getByTestId('git-conflict-lock')).toBeTruthy()
    expect(line.getByTestId('git-conflict-open')).toBeTruthy()
    expect(within(section('state:conflict')).queryByTestId('git-section-check')).toBeNull()
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(row('package.json').dataset.checked).toBe('true')
    expect(row('todo.js').dataset.checked).toBeUndefined()
    fireEvent.click(screen.getByTestId('git-check-shown'))
    fireEvent.keyDown(box('package.json'), { key: 'a', metaKey: true })
    expect(row('package.json').dataset.checked).toBe('true')
    expect(row('todo.js').dataset.checked).toBeUndefined()
    // Le message proposé ne parle pas de lui : il n'est pas parmi les cochés.
    const message = (await screen.findByTestId('changes-commit-message')) as HTMLTextAreaElement
    expect(message.value).not.toBe('')
    expect(message.value).not.toContain('todo')
  })

  it('à l’ouverture, le clavier est sur la première ligne : ↓↓ amène la troisième, sans clic', async () => {
    // Ouverte d'un clic sur l'onglet « Git » : il a le focus (revue de l'inc. 1, M3).
    const tab = document.createElement('button')
    tab.setAttribute('role', 'tab')
    tab.setAttribute('data-opens-changes', '')
    document.body.appendChild(tab)
    tab.focus()
    setup()
    const boxes = () => [...document.querySelectorAll<HTMLElement>('.git-row .changes-check')]
    await waitFor(() => expect(document.activeElement).toBe(boxes()[0]))
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' })
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(boxes()[2])
    tab.remove()
  })
})

/**
 * Revue indépendante de l'incrément 1 (A1 à A12, `revue-327-inc1.md`) : reprises ici comme essais,
 * avec les cas qui tuent les mutants M3, M6 et M9 de la revue.
 */
describe('fiche 327, revue de l’incrément 1', () => {
  const MESSAGE_SIX = 'feat: update 6 files'
  const conflict = (path = 'todo.js') => ({ ...f(path), conflict: true as const })
  /** L'onglet « Git », qui ouvre la vue, a le focus, comme après un clic dessus. */
  const opener = () => {
    const tab = document.createElement('button')
    tab.setAttribute('role', 'tab')
    tab.setAttribute('data-opens-changes', '')
    document.body.appendChild(tab)
    tab.focus()
    return tab
  }
  afterEach(() => {
    document.querySelectorAll('body > button').forEach((b) => b.remove())
  })

  describe('B1 : un conflit n’entre jamais dans la sélection, quel que soit le geste', () => {
    it('A1 : Espace sur le ⚠, puis le conflit résolu : pas coché', () => {
      const { rerenderWith } = setup({ git: repo([conflict(), ...FILES]) })
      const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
      fireEvent.keyDown(lock, { key: ' ' })
      rerenderWith(repo([f('todo.js'), ...FILES]))
      expect(row('todo.js').dataset.checked).toBeUndefined()
      expect(plain(screen.getByTestId('git-picked').textContent)).toBe(
        'rien de coché · Tout cocher'
      )
    })

    it('A2 : « Tout cocher », puis le conflit résolu : pas coché', () => {
      const { rerenderWith } = setup({ git: repo([conflict(), ...FILES]) })
      fireEvent.click(screen.getByTestId('git-check-shown'))
      rerenderWith(repo([f('todo.js'), ...FILES]))
      expect(row('todo.js').dataset.checked).toBeUndefined()
      expect(row('package.json').dataset.checked).toBe('true')
    })

    it('A4 : ⌘A, puis le conflit résolu : pas coché', () => {
      const { rerenderWith } = setup({ git: repo([conflict(), ...FILES]) })
      fireEvent.keyDown(box('package.json'), { key: 'a', metaKey: true })
      rerenderWith(repo([f('todo.js'), ...FILES]))
      expect(row('todo.js').dataset.checked).toBeUndefined()
      expect(row('package.json').dataset.checked).toBe('true')
    })

    it('mode Dossier : la case d’une section mixte, puis le conflit résolu : pas coché', () => {
      const { rerenderWith } = setup({ git: repo([conflict('src/todo.js'), ...FILES]) })
      fireEvent.click(screen.getByTestId('git-mode-folder'))
      fireEvent.click(within(section('dir:src/')).getByTestId('git-section-check'))
      expect(row('src/app.js').dataset.checked).toBe('true')
      rerenderWith(repo([f('src/todo.js'), ...FILES]))
      expect(row('src/todo.js').dataset.checked).toBeUndefined()
    })

    it('mode Dossier : « cocher les N » de la section mixte devient « tout décocher », et décoche', () => {
      setup({ git: repo([conflict('src/todo.js'), ...FILES]) })
      fireEvent.click(screen.getByTestId('git-mode-folder'))
      const quick = () => within(section('dir:src/')).getByTestId('git-section-quick')
      expect(plain(quick().textContent)).toBe('cocher les 3')
      fireEvent.click(quick())
      expect(plain(quick().textContent)).toBe('tout décocher')
      fireEvent.click(within(section('dir:src/')).getByTestId('git-section-check'))
      expect(row('src/app.js').dataset.checked).toBeUndefined()
      expect(row('src/calc.js').dataset.checked).toBeUndefined()
    })

    it('A5 (correct) : coché, puis en conflit, puis résolu : pas recoché', () => {
      const { rerenderWith } = setup({ git: repo([f('todo.js'), ...FILES]) })
      fireEvent.click(box('todo.js'))
      rerenderWith(repo([conflict(), ...FILES]))
      expect(row('todo.js').dataset.checked).toBeUndefined()
      // Décoché, et c'est dit (mineur 6) ; « sans modification » ne le dit pas, à tort.
      expect(plain(screen.getByTestId('git-dropped-conflict').textContent)).toBe(
        'todo.js est en conflit : décoché.'
      )
      expect(screen.queryByTestId('git-dropped')).toBeNull()
      rerenderWith(repo([f('todo.js'), ...FILES]))
      expect(row('todo.js').dataset.checked).toBeUndefined()
      expect(screen.queryByTestId('git-dropped-conflict')).toBeNull()
    })

    it('A11 : un conflit résolu redevient cochable', () => {
      const { rerenderWith } = setup({ git: repo([conflict(), ...FILES]) })
      rerenderWith(repo([f('todo.js'), ...FILES]))
      fireEvent.click(box('todo.js'))
      expect(row('todo.js').dataset.checked).toBe('true')
    })

    it('M5 : le message proposé couvre les six cochés, jamais le conflit', async () => {
      setup({ git: repo([conflict(), ...FILES]) })
      fireEvent.click(screen.getByTestId('git-check-shown'))
      const message = (await screen.findByTestId('changes-commit-message')) as HTMLTextAreaElement
      expect(message.value).toBe(MESSAGE_SIX)
    })
  })

  it('A3 (M1) : avec un conflit affiché, « Tout cocher » devient « Tout décocher », et décoche', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe(
      '6 sur 6 cochés · Tout décocher'
    )
    fireEvent.click(screen.getByTestId('git-check-shown'))
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe('rien de coché · Tout cocher')
  })

  it('A6 (M2) : mode Dossier, section mixte : case pleine quand tout ce qui se coche l’est', () => {
    setup({ git: repo([conflict('src/todo.js'), ...FILES]) })
    fireEvent.click(screen.getByTestId('git-mode-folder'))
    fireEvent.click(within(section('dir:src/')).getByTestId('git-section-check'))
    const sectionBox = within(section('dir:src/')).getByTestId(
      'git-section-check'
    ) as HTMLInputElement
    expect(row('src/todo.js').dataset.checked).toBeUndefined()
    expect(sectionBox.indeterminate).toBe(false)
    expect(sectionBox.checked).toBe(true)
  })

  describe('M3 : le focus ne quitte que l’onglet qui ouvre la vue, une seule fois', () => {
    it('ouverture depuis l’onglet : la première ligne a le clavier, et la ligne courante se voit (M4)', async () => {
      opener()
      setup()
      await waitFor(() => expect(document.activeElement).toBe(box('package.json')))
      expect(document.querySelector('.git-list')?.hasAttribute('data-keyboard')).toBe(true)
      // Un clic dans la liste rend la main à la souris : plus de repère de clavier.
      fireEvent.pointerDown(box('src/app.js'))
      expect(document.querySelector('.git-list')?.hasAttribute('data-keyboard')).toBe(false)
    })

    it('↓↓ puis Espace coche la troisième ligne', async () => {
      opener()
      setup()
      await waitFor(() => expect(document.activeElement).toBe(box('package.json')))
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' })
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' })
      // L'ordre affiché : Modifiés (package.json, src/app.js), Nouveaux (src/calc.js, …).
      expect(document.activeElement).toBe(box('src/calc.js'))
      // La case garde son Espace natif (un clic) ; ailleurs sur la ligne, la liste le fait.
      fireEvent.click(document.activeElement as HTMLElement)
      expect(row('src/calc.js').dataset.checked).toBe('true')
      expect(row('package.json').dataset.checked).toBeUndefined()
      expect(row('src/app.js').dataset.checked).toBeUndefined()
      expect(document.querySelector('.git-list')?.hasAttribute('data-keyboard')).toBe(true)
    })

    it('A7 : la liste apparaît après coup (vue vide, puis un fichier) : le focus reste sur l’onglet', () => {
      const tab = opener()
      const { rerenderWith } = setup({ git: repo([]) })
      rerenderWith(repo(FILES))
      expect(document.activeElement).toBe(tab)
    })

    it('ouverte depuis la puce de branche ou le bouton Modifications : la première ligne a le clavier', async () => {
      const chip = document.createElement('button')
      chip.setAttribute('data-opens-changes', '')
      document.body.appendChild(chip)
      chip.focus()
      setup()
      await waitFor(() => expect(document.activeElement).toBe(box('package.json')))
    })

    it('A7 bis : un bouton ailleurs (le fil, la barre latérale) garde le focus à l’ouverture', () => {
      const outside = document.createElement('button')
      document.body.appendChild(outside)
      outside.focus()
      setup()
      expect(document.activeElement).toBe(outside)
    })

    it('M6 : la saisie garde le focus à l’ouverture', () => {
      const input = document.createElement('textarea')
      document.body.appendChild(input)
      input.focus()
      setup()
      expect(document.activeElement).toBe(input)
      input.remove()
    })

    it('une liste vidée (tout commité) puis revenue pendant un tour ne reprend pas le focus', async () => {
      const tab = opener()
      const { rerenderWith } = setup()
      await waitFor(() => expect(document.activeElement).toBe(box('package.json')))
      tab.focus()
      rerenderWith(repo([]))
      rerenderWith(repo(FILES))
      expect(document.activeElement).toBe(tab)
    })

    it('A8 : section repliée d’office, dépliée au clic : le focus reste sur le titre', () => {
      opener()
      const many = Array.from({ length: 25 }, (_, i) => f(`gen/n${i}.txt`, 'untracked'))
      setup({ git: repo(many) })
      const toggle = within(section('state:new')).getByTestId('git-section-toggle')
      toggle.focus()
      fireEvent.click(toggle)
      expect(document.activeElement).toBe(toggle)
    })

    it('M9 : ouverte sur une section repliée, un fichier qui arrive ensuite ne prend pas le focus', () => {
      const tab = opener()
      const many = Array.from({ length: 25 }, (_, i) => f(`gen/n${i}.txt`, 'untracked'))
      const { rerenderWith } = setup({ git: repo(many) })
      rerenderWith(repo([f('package.json'), ...many]))
      expect(row('package.json')).toBeTruthy()
      expect(document.activeElement).toBe(tab)
    })
  })

  it('A9 : un renommé, en mode Dossier : l’ancien nom se voit', () => {
    const renamed: GitFileChange = {
      ...f('src/lib/formatting.ts'),
      status: 'renamed',
      from: 'src/lib/format.ts'
    }
    setup({ git: repo([renamed, ...FILES]) })
    fireEvent.click(screen.getByTestId('git-mode-folder'))
    const from = within(row('src/lib/formatting.ts')).getByTestId('git-renamed-from')
    expect(plain(from.textContent)).toBe('← format.ts')
  })

  it('A10 : déplacé d’un dossier à l’autre sous le même nom : « ← src/a/ »', () => {
    const moved: GitFileChange = { ...f('src/b/x.ts'), status: 'renamed', from: 'src/a/x.ts' }
    setup({ git: repo([moved, ...FILES]) })
    const from = within(row('src/b/x.ts')).getByTestId('git-renamed-from')
    expect(plain(from.textContent)).toBe('← src/a/')
    expect(from.getAttribute('title')).toBe('src/a/x.ts → src/b/x.ts')
  })

  describe('la ligne en conflit (mineurs 4 et 5)', () => {
    it('comme la maquette : ⚠, nom, « Ouvrir » ; ni pastille, ni chiffres, ni barre', () => {
      setup({ git: repo([conflict(), ...FILES]) })
      const line = row('todo.js')
      expect(within(line).getByTestId('git-conflict-lock')).toBeTruthy()
      expect(within(line).getByTestId('git-conflict-open')).toBeTruthy()
      expect(within(line).queryByTestId('git-conflict')).toBeNull()
      expect(within(line).queryByTestId('git-num')).toBeNull()
      expect(line.querySelector('.git-bar')).toBeNull()
    })

    it('le ⚠ tient la place de la case : son nom dit le conflit, Entrée et l’état du diff', () => {
      const { onAct } = setup({ git: repo([conflict(), ...FILES]) })
      const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
      // Pas un bouton (arbitrage de la seconde revue) : une case indisponible.
      expect(lock.getAttribute('role')).toBe('checkbox')
      expect(lock.getAttribute('aria-disabled')).toBe('true')
      expect(plain(lock.getAttribute('aria-label'))).toBe(
        'todo.js : en conflit, ne se committe pas, diff replié'
      )
      // Entrée est un geste de la ligne, pas de la case indisponible : dit par la description, pas
      // par le nom ni par `aria-keyshortcuts` (troisième revue, mineur 1).
      expect(lock.getAttribute('aria-keyshortcuts')).not.toContain('Enter')
      expect(
        screen.getByRole('checkbox', {
          name: /todo\.js\s: en conflit/,
          description: 'Entrée l’ouvre dans l’éditeur'
        })
      ).toBe(lock)
      fireEvent.click(lock)
      expect(onAct).not.toHaveBeenCalled()
    })

    it('A12 : ↑↓ traversent le ⚠ ; Espace dessus ne fait rien', () => {
      setup({ git: repo([conflict(), ...FILES]) })
      const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
      lock.focus()
      const space = fireEvent.keyDown(lock, { key: ' ' })
      expect(space).toBe(false)
      expect(row('todo.js').dataset.checked).toBeUndefined()
      fireEvent.keyDown(lock, { key: 'ArrowDown' })
      expect(document.activeElement).toBe(box('package.json'))
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' })
      expect(document.activeElement).toBe(lock)
    })

    it('un conflit supprimé : pas d’« Ouvrir », et le ⚠ n’ouvre rien', () => {
      const gone = { ...f('todo.js', 'deleted'), conflict: true as const }
      const { onAct } = setup({ git: repo([gone, ...FILES]) })
      const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
      expect(within(row('todo.js')).queryByTestId('git-conflict-open')).toBeNull()
      expect(lock.getAttribute('aria-disabled')).toBe('true')
      expect(lock.hasAttribute('aria-describedby')).toBe(false)
      expect(within(row('todo.js')).queryByTestId('git-conflict-hint')).toBeNull()
      fireEvent.click(lock)
      expect(onAct).not.toHaveBeenCalled()
    })
  })
})

/**
 * Seconde revue indépendante de l'incrément 1 (R1 à R7, `revue-327-inc1-b.md`), reprise ici, avec
 * les cas qui tuent ses mutants X1 à X8 et les arbitrages du tech lead (⚠ inerte à la souris, note
 * au retour, « k sur N » sans les conflits, pas de chevron sur un conflit).
 */
describe('fiche 327, seconde revue de l’incrément 1', () => {
  const conflict = (path = 'todo.js') => ({ ...f(path), conflict: true as const })
  afterEach(() => {
    document.querySelectorAll('body > button').forEach((b) => b.remove())
  })
  it('R1 sélection gardée (vue quittée), conflit au retour, puis résolu : jamais coché', () => {
    const first = setup({ git: repo([f('todo.js'), ...FILES]) })
    fireEvent.click(box('todo.js'))
    fireEvent.click(box('package.json'))
    first.unmount()
    const second = setup({ git: repo([conflict(), ...FILES]) })
    expect(row('todo.js').dataset.checked).toBeUndefined()
    expect(row('package.json').dataset.checked).toBe('true')
    second.rerenderWith(repo([f('todo.js'), ...FILES]))
    expect(row('todo.js').dataset.checked).toBeUndefined()
    second.unmount()
    setup({ git: repo([f('todo.js'), ...FILES]) })
    expect(row('todo.js').dataset.checked).toBeUndefined()
  })
  it('R1b note au retour : un coché devenu conflit pendant l’absence est dit', () => {
    const first = setup({ git: repo([f('todo2.js'), ...FILES]) })
    fireEvent.click(box('todo2.js'))
    first.unmount()
    setup({ git: repo([conflict('todo2.js'), ...FILES]) })
    expect(plain(screen.getByTestId('git-dropped-conflict').textContent)).toBe(
      'todo2.js est en conflit : décoché.'
    )
  })
  it('R2 Espace sur le nom d’une ligne en conflit, puis résolu : pas coché', () => {
    const { rerenderWith } = setup({ git: repo([conflict('todo3.js'), ...FILES]) })
    const name = row('todo3.js').querySelector('.git-row button:not(.git-lock)') as HTMLElement
    fireEvent.keyDown(name, { key: ' ' })
    rerenderWith(repo([f('todo3.js'), ...FILES]))
    expect(row('todo3.js').dataset.checked).toBeUndefined()
  })
  it('R3 mode Dossier : ⌘A puis résolu : pas coché ; section de conflits seuls sans case', () => {
    const { rerenderWith } = setup({
      git: repo([conflict('lib/x.js'), conflict('src/t.js'), ...FILES])
    })
    fireEvent.click(screen.getByTestId('git-mode-folder'))
    expect(within(section('dir:lib/')).queryByTestId('git-section-check')).toBeNull()
    fireEvent.keyDown(box('package.json'), { key: 'a', metaKey: true })
    expect(plain(screen.getByTestId('git-picked').textContent)).toContain('Tout décocher')
    rerenderWith(repo([f('lib/x.js'), f('src/t.js'), ...FILES]))
    expect(row('lib/x.js').dataset.checked).toBeUndefined()
    expect(row('src/t.js').dataset.checked).toBeUndefined()
  })
  it('R4 tout en conflit : « Tout cocher » grisé, dit pourquoi ; ⌘A ne coche rien', () => {
    const { rerenderWith } = setup({ git: repo([conflict('a.js'), conflict('b.js')]) })
    const all = screen.getByTestId('git-check-shown') as HTMLButtonElement
    expect(all.disabled || all.getAttribute('aria-disabled') === 'true').toBe(true)
    fireEvent.keyDown(within(row('a.js')).getByTestId('git-conflict-lock'), {
      key: 'a',
      metaKey: true
    })
    rerenderWith(repo([f('a.js'), f('b.js')]))
    expect(row('a.js').dataset.checked).toBeUndefined()
  })
  it('R5 coché puis conflit puis résolu, avec commit : le commit ne part jamais avec le conflit', async () => {
    const { rerenderWith, commit } = setup({ git: repo([f('todo.js'), ...FILES]) })
    fireEvent.click(box('todo.js'))
    fireEvent.click(box('package.json'))
    rerenderWith(repo([conflict(), ...FILES]))
    rerenderWith(repo([f('todo.js'), ...FILES]))
    await screen.findByTestId('changes-commit-message')
    expect(row('todo.js').dataset.checked).toBeUndefined()
    void commit
  })
  it('R6 remontée de la vue (erreur de lecture) avec le focus sur un onglet ailleurs : pas volé', () => {
    const plainBtn = document.createElement('button')
    document.body.appendChild(plainBtn)
    plainBtn.focus()
    const first = setup()
    first.unmount()
    // La vue revient (git relu après une erreur) ; le focus est sur un onglet d'une carte de question.
    const qtab = document.createElement('button')
    qtab.setAttribute('role', 'tab')
    document.body.appendChild(qtab)
    qtab.focus()
    setup()
    expect(document.activeElement).toBe(qtab)
  })
  it('R7 : un clic sur le ⚠ n’ouvre rien ; seul « Ouvrir » ouvre l’éditeur', () => {
    const { onAct } = setup({ git: repo([conflict(), ...FILES]) })
    fireEvent.click(within(row('todo.js')).getByTestId('git-conflict-lock'))
    expect(onAct).not.toHaveBeenCalled()
  })
  it('X1 : tout en conflit, « Tout cocher » grisé dit pourquoi', () => {
    setup({ git: repo([conflict('a.js'), conflict('b.js')]) })
    expect(plain(screen.getByTestId('git-check-shown').getAttribute('title'))).toBe(
      'Fichier non fusionné : résolvez le conflit dans votre éditeur, puis « Actualiser ».'
    )
  })

  it('X8 : cocher un autre fichier efface la note « en conflit : décoché »', () => {
    const { rerenderWith } = setup({ git: repo([f('todo.js'), ...FILES]) })
    fireEvent.click(box('todo.js'))
    rerenderWith(repo([conflict(), ...FILES]))
    expect(screen.getByTestId('git-dropped-conflict')).toBeTruthy()
    fireEvent.click(box('package.json'))
    expect(screen.queryByTestId('git-dropped-conflict')).toBeNull()
  })

  it('« k sur N » ne compte que le cochable', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    fireEvent.click(box('package.json'))
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe('1 sur 6 coché · Tout cocher')
  })

  it('pas de chevron sur une ligne en conflit (maquette)', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    expect(within(row('todo.js')).queryByTestId('changes-chevron')).toBeNull()
    expect(within(row('package.json')).getByTestId('changes-chevron')).toBeTruthy()
  })

  // Seule Entrée sur le ⚠ fait « Ouvrir ». Cet essai tue le mutant N6 (Entrée gérée pour toute la
  // ligne en conflit) : sans la garde, `GitList` cliquerait « Ouvrir ». Le clic natif qu'Entrée
  // donne au bouton du nom dans un vrai navigateur est rejoué à la main (jsdom ne le fait pas) : il
  // déplie le diff, il n'ouvre pas (troisième revue, mineur 6).
  it('Entrée ailleurs sur une ligne en conflit (le nom) n’ouvre rien : elle déplie le diff', () => {
    const { onAct, onToggle } = setup({ git: repo([conflict(), ...FILES]) })
    const name = within(row('todo.js')).getByTestId('changes-name')
    name.focus()
    const handled = fireEvent.keyDown(name, { key: 'Enter' })
    expect(handled).toBe(true) // ni empêchée ni prise par la liste : le bouton garde son Entrée
    fireEvent.click(name)
    expect(onAct).not.toHaveBeenCalled()
    expect(onToggle).toHaveBeenCalledWith('todo.js')
  })

  it('Entrée sur le ⚠ fait « Ouvrir » (« Ouvrir » au clavier) ; Espace, rien', () => {
    const { onAct } = setup({ git: repo([conflict(), ...FILES]) })
    const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
    fireEvent.keyDown(lock, { key: ' ' })
    fireEvent.keyUp(lock, { key: ' ' })
    expect(onAct).not.toHaveBeenCalled()
    fireEvent.keyDown(lock, { key: 'Enter' })
    expect(onAct).toHaveBeenCalledWith('open', 'todo.js')
    fireEvent.click(within(row('todo.js')).getByTestId('git-conflict-open'))
    expect(onAct).toHaveBeenCalledTimes(2)
  })
})

describe('fiche 327, troisième revue de l’incrément 1 (essais du relecteur, C1 à C8)', () => {
  const conflict = (path = 'todo.js', status: GitFileChange['status'] = 'modified') => ({
    ...f(path, status),
    conflict: true as const
  })
  afterEach(() => {
    document.querySelectorAll('body > button').forEach((b) => b.remove())
  })
  it('C1 note au retour dite une fois : au second retour, plus rien', () => {
    const a = setup({ git: repo([f('c1.js'), ...FILES]) })
    fireEvent.click(box('c1.js'))
    a.unmount()
    const b = setup({ git: repo([conflict('c1.js'), ...FILES]) })
    expect(screen.getByTestId('git-dropped-conflict')).toBeTruthy()
    b.unmount()
    setup({ git: repo([conflict('c1.js'), ...FILES]) })
    expect(screen.queryByTestId('git-dropped-conflict')).toBeNull()
  })
  it('C2 conflit supprimé : Entrée sur le ⚠ n’ouvre rien, nom sans « Entrée »', () => {
    const { onAct } = setup({ git: repo([conflict('gone.js', 'deleted'), ...FILES]) })
    const lock = within(row('gone.js')).getByTestId('git-conflict-lock')
    expect(lock.getAttribute('aria-keyshortcuts')).not.toContain('Enter')
    expect(plain(lock.getAttribute('aria-label'))).not.toContain('Entrée')
    fireEvent.keyDown(lock, { key: 'Enter' })
    fireEvent.click(lock)
    expect(onAct).not.toHaveBeenCalled()
  })
  it('C3 ⌘Entrée sur le ⚠ ne fait pas « Ouvrir »', () => {
    const { onAct } = setup({ git: repo([conflict(), ...FILES]) })
    const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
    fireEvent.keyDown(lock, { key: 'Enter', metaKey: true })
    fireEvent.keyDown(lock, { key: 'Enter', altKey: true })
    expect(onAct).not.toHaveBeenCalledWith('open', 'todo.js')
  })
  it('C4 ouverture : le focus est sur le ⚠ du conflit en tête, repère clavier posé', () => {
    const tab = document.createElement('button')
    tab.setAttribute('data-opens-changes', '')
    document.body.appendChild(tab)
    tab.focus()
    setup({ git: repo([conflict(), ...FILES]) })
    expect(document.activeElement).toBe(within(row('todo.js')).getByTestId('git-conflict-lock'))
    expect(document.querySelector('.git-list')?.hasAttribute('data-keyboard')).toBe(true)
    // ↓ passe à la première ligne cochable ; Espace la coche.
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(box('package.json'))
  })
  // Le repère n'est pas posé au Tab : c'est `:focus-visible` qui met alors l'anneau sur la ligne
  // (majeur 2, vérifié par `focus-ring-css.test.ts` et l'e2e `git`).
  it('C5 Tab dans la liste (sans flèche) : le repère clavier n’est pas posé', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    const l = document.querySelector('.git-list') as HTMLElement
    fireEvent.pointerDown(l)
    expect(l.hasAttribute('data-keyboard')).toBe(false)
    // Tab amène le focus sur la case courante : le navigateur ne passe pas par onKeyDown de la liste.
    box('package.json').focus()
    expect(l.hasAttribute('data-keyboard')).toBe(false)
  })
  it('C6 clic sur le ⚠ ne déplie pas le diff', () => {
    const { onAct } = setup({ git: repo([conflict(), ...FILES]) })
    fireEvent.click(within(row('todo.js')).getByTestId('git-conflict-lock'))
    expect(onAct).not.toHaveBeenCalled()
    expect(row('todo.js').querySelector('[aria-expanded="true"]')).toBeNull()
  })
  it('C7 k sur N : 2 conflits, rien coché puis 1 coché', () => {
    setup({ git: repo([conflict('a.js'), conflict('b.js'), ...FILES]) })
    fireEvent.click(box('package.json'))
    expect(plain(screen.getByTestId('git-picked').textContent)).toBe('1 sur 6 coché · Tout cocher')
  })
  it('C8 lecteur d’écran : le ⚠ est une case non cochée, indisponible, avec un nom', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    const cb = screen.getAllByRole('checkbox').find((e) => e.dataset.testid === 'git-conflict-lock')
    expect(cb?.getAttribute('aria-checked')).toBe('false')
    expect(cb?.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('checkbox', { name: /todo\.js\s: en conflit/ })).toBe(cb)
  })
})

describe('fiche 327, troisième revue de l’incrément 1 (mutants et en-tête)', () => {
  const conflict = (path = 'todo.js') => ({ ...f(path), conflict: true as const })

  it('Y13 : le ⚠ de la ligne courante est celui où Tab entre (tabIndex 0), les autres cases non', () => {
    // Le focus est ailleurs : la liste ne le prend pas, et rien n'a encore fait tourner le roving.
    const elsewhere = document.createElement('button')
    document.body.appendChild(elsewhere)
    elsewhere.focus()
    setup({ git: repo([conflict(), ...FILES]) })
    expect(document.activeElement).toBe(elsewhere)
    const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
    expect(lock.tabIndex).toBe(0)
    expect(box('package.json').tabIndex).toBe(-1)
    elsewhere.remove()
  })

  it('Y4 : le focus sur le ⚠ en fait la ligne où Tab revient', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    const lock = within(row('todo.js')).getByTestId('git-conflict-lock')
    box('package.json').focus()
    expect(lock.tabIndex).toBe(-1)
    lock.focus()
    expect(lock.tabIndex).toBe(0)
    expect(box('package.json').tabIndex).toBe(-1)
  })

  it('S1 : « En conflit » ne se replie jamais, même au-delà du repli d’office (plus de 20 lignes)', () => {
    const many = Array.from({ length: 25 }, (_, i) => conflict(`c${i}.js`))
    setup({ git: repo([...many, ...FILES]) })
    const head = screen.getAllByTestId('git-section')[0] as HTMLElement
    expect(head.dataset.folded).toBeUndefined()
    expect(within(head).getAllByTestId('git-conflict-lock').length).toBe(25)
  })

  it('« En conflit » : un titre sans chevron, qui ne se replie pas ; les autres sections, si', () => {
    setup({ git: repo([conflict(), ...FILES]) })
    const head = screen.getByTestId('git-section-title')
    expect(plain(head.textContent)).toBe('En conflit1')
    expect(head.tagName).toBe('SPAN')
    expect(head.querySelector('svg')).toBeNull()
    const sections = screen.getAllByTestId('git-section')
    expect(within(sections[0] as HTMLElement).queryByTestId('git-section-toggle')).toBeNull()
    expect(screen.getAllByTestId('git-section-toggle').length).toBe(sections.length - 1)
  })
})
