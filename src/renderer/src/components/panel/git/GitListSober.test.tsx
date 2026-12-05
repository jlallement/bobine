/**
 * Fiche 327, incrément 2 (la liste, maquette A) : titres de groupe avec leur case et l'état partiel,
 * jamais repliés ; ligne sans chevron (icône de type, une graisse, la barre de taille, rien pour une
 * image, « binaire » pour un autre binaire) ; « Ouvrir » et « Finder » au bout de la ligne ; en-tête
 * d'une ligne (« Tout cocher », totaux en infobulle, menu « Ranger ») ; Maj+Espace.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GitChanges, GitFileChange } from '@shared/changes'
import { GitView } from './GitView'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')
const f = (
  path: string,
  status: GitFileChange['status'] = 'modified',
  added: number | null = 1,
  removed: number | null = 0,
  extra: Partial<GitFileChange> = {}
): GitFileChange => ({ path, status, added, removed, ...extra })

const FILES = [
  f('src/app.ts', 'modified', 3, 3, { conflict: true }),
  f('README.md', 'modified', 6, 6),
  f('src/routes/users.ts', 'modified', 6, 6),
  f('package.json', 'modified', 2, 1),
  f('src/theme.css', 'renamed', 4, 4, { from: 'src/colors.css' }),
  f('public/logo.png', 'untracked', null, null),
  f('docs/guide.md', 'untracked', 48, 0),
  f('old/legacy.js', 'deleted', 0, 40),
  f('bin/tool.wasm', 'added', null, null)
]

const repo = (files: GitFileChange[] = FILES): GitChanges => ({
  root: '/depot',
  branch: 'main',
  files
})

const api = window.api
afterEach(() => {
  window.api = api
})

function setup(git: GitChanges = repo(), open: ReadonlySet<string> = new Set(), busy = false) {
  window.api = {
    ...api,
    changes: {
      commit: vi.fn(),
      undoCommit: vi.fn(),
      pushState: vi.fn(async () => null),
      push: vi.fn(),
      publish: vi.fn(),
      commitCheck: vi.fn(async () => ({ unmerged: [], markers: [] }))
    },
    commit: { draft: vi.fn(async () => ({ source: 'fallback', message: '' })), stop: vi.fn() }
  } as unknown as Window['api']
  const onToggle = vi.fn()
  const onAct = vi.fn()
  const utils = render(
    <Tooltip.Provider>
      <GitView
        conversationId="c1"
        git={git}
        open={open}
        onToggle={onToggle}
        gitDiffs={{}}
        annotationsFor={() => undefined}
        onAct={onAct}
        dock
        agentBusy={busy}
        handoff={{ editor: null, onShowTerminal: vi.fn() }}
        onChanged={vi.fn()}
        empty={<p data-testid="empty">vide</p>}
      />
    </Tooltip.Provider>
  )
  return { ...utils, onToggle, onAct }
}

const row = (path: string) =>
  screen.getAllByTestId('changes-file').find((li) => li.dataset.path === path) as HTMLElement
const box = (path: string) => within(row(path)).getByTestId('changes-check') as HTMLInputElement
const section = (key: string) =>
  screen.getAllByTestId('git-section').find((s) => s.dataset.key === key) as HTMLElement
const headBox = (key: string) =>
  within(section(key)).getByTestId('git-section-check') as HTMLInputElement
const master = () => screen.getByTestId('git-check-shown') as HTMLInputElement

describe('titres de groupe (fiche 327, inc. 2)', () => {
  it('cinq groupes dans l’ordre, « Renommés » à part, titres en casse normale avec leur compte', () => {
    setup()
    expect(screen.getAllByTestId('git-section').map((s) => s.dataset.key)).toEqual([
      'state:conflict',
      'state:modified',
      'state:renamed',
      'state:new',
      'state:deleted'
    ])
    expect(
      screen.getAllByTestId('git-section-title').map((t) => plain(t.textContent).trim())
    ).toEqual(['En conflit1', 'Modifiés3', 'Renommés1', 'Nouveaux3', 'Supprimés1'])
  })

  it('ni chevron ni lien « cocher les N » : un titre ne se replie pas', () => {
    setup()
    expect(screen.queryByTestId('git-section-toggle')).toBeNull()
    expect(screen.queryByTestId('git-section-quick')).toBeNull()
    expect(document.querySelector('.git-section-head svg.lucide-chevron-down')).toBeNull()
  })

  it('jamais replié d’office : 25 fichiers d’un même groupe sont tous affichés', () => {
    setup(repo(Array.from({ length: 25 }, (_, i) => f(`src/m${i}.ts`))))
    expect(within(section('state:modified')).getAllByTestId('changes-file')).toHaveLength(25)
    expect(headBox('state:modified').disabled).toBe(false)
  })

  it('la case d’un groupe le coche entier, partielle s’il ne l’est qu’en partie', () => {
    setup()
    fireEvent.click(box('README.md'))
    expect(headBox('state:modified').indeterminate).toBe(true)
    expect(headBox('state:modified').getAttribute('aria-checked')).toBe('mixed')
    fireEvent.click(headBox('state:modified'))
    expect(['README.md', 'src/routes/users.ts', 'package.json'].map((p) => box(p).checked)).toEqual(
      [true, true, true]
    )
    expect(headBox('state:modified').indeterminate).toBe(false)
    expect(headBox('state:modified').checked).toBe(true)
    fireEvent.click(headBox('state:modified'))
    expect(box('README.md').checked).toBe(false)
  })

  it('le titre est l’étiquette de sa case : un clic sur « Nouveaux » coche le groupe', () => {
    setup()
    fireEvent.click(within(section('state:new')).getByText('Nouveaux'))
    expect(box('docs/guide.md').checked).toBe(true)
    expect(box('public/logo.png').checked).toBe(true)
  })
})

describe('clavier : titres dans le parcours, Maj+Espace (fiche 327, inc. 2)', () => {
  it('↓ passe de la dernière ligne d’un groupe à la case du titre suivant, ↑ y revient', () => {
    setup()
    box('src/routes/users.ts').focus()
    fireEvent.keyDown(box('src/routes/users.ts'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(headBox('state:renamed'))
    fireEvent.keyDown(headBox('state:renamed'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(box('src/theme.css'))
    fireEvent.keyDown(box('src/theme.css'), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(headBox('state:renamed'))
  })

  it('le titre suit le roving : une seule case de la liste dans l’ordre de tabulation', () => {
    // Le focus est ailleurs : la liste ne le prend pas, rien n'a encore fait tourner le roving.
    const elsewhere = document.createElement('button')
    document.body.appendChild(elsewhere)
    elsewhere.focus()
    setup()
    expect(document.activeElement).toBe(elsewhere)
    // Avant tout geste : la première ligne seule (les titres n'y sont pas d'office).
    const first = [...document.querySelectorAll('.git-list .changes-check')].filter(
      (b) => b.getAttribute('tabindex') === '0'
    )
    expect(first).toEqual([within(row('src/app.ts')).getByTestId('git-conflict-lock')])
    elsewhere.remove()
    box('src/routes/users.ts').focus()
    fireEvent.keyDown(box('src/routes/users.ts'), { key: 'ArrowDown' })
    const tabbable = [...document.querySelectorAll('.git-list .changes-check')].filter(
      (b) => b.getAttribute('tabindex') === '0'
    )
    expect(tabbable).toEqual([headBox('state:renamed')])
  })

  it('Maj+Espace sur une ligne coche tous les fichiers du même état, puis les décoche', () => {
    setup()
    box('docs/guide.md').focus()
    // Le défaut est empêché : la case ne se coche pas en plus (Espace natif au keyup).
    expect(fireEvent.keyDown(box('docs/guide.md'), { key: ' ', shiftKey: true })).toBe(false)
    expect(box('docs/guide.md').checked).toBe(true)
    expect(box('public/logo.png').checked).toBe(true)
    expect(box('bin/tool.wasm').checked).toBe(true)
    expect(box('README.md').checked).toBe(false)
    fireEvent.keyDown(box('docs/guide.md'), { key: ' ', shiftKey: true })
    expect(box('docs/guide.md').checked).toBe(false)
    expect(box('public/logo.png').checked).toBe(false)
  })

  it('Maj+Espace en mode Dossier : le même état, quel que soit le dossier', async () => {
    setup()
    fireEvent.pointerDown(screen.getByTestId('git-arrange'), { button: 0, pointerType: 'mouse' })
    fireEvent.click(await screen.findByTestId('git-mode-folder'))
    box('README.md').focus()
    fireEvent.keyDown(box('README.md'), { key: ' ', shiftKey: true })
    expect(box('src/routes/users.ts').checked).toBe(true)
    expect(box('package.json').checked).toBe(true)
    expect(box('src/theme.css').checked).toBe(false)
    expect(box('docs/guide.md').checked).toBe(false)
  })
})

describe('cases grisées et limite (fiche 327, inc. 2)', () => {
  it('pendant un tour, ↓ saute la case grisée d’un titre', () => {
    setup(repo(), new Set(), true)
    expect(headBox('state:renamed').disabled).toBe(true)
    box('src/routes/users.ts').focus()
    fireEvent.keyDown(box('src/routes/users.ts'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(box('src/theme.css'))
  })

  it('au-delà de 500 fichiers, la case maîtresse reste grisée même avec un coché à la main', () => {
    setup({ ...repo(), total: 1234 })
    fireEvent.click(box('README.md'))
    expect(master().disabled).toBe(true)
  })
})

describe('la ligne (fiche 327, inc. 2)', () => {
  it('icône de type, pas de chevron ; un clic sur la ligne ouvre le diff', () => {
    const { onToggle } = setup()
    const line = row('src/routes/users.ts')
    expect(within(line).getByTestId('git-file-icon').querySelector('svg')).toBeTruthy()
    expect(within(line).queryByTestId('changes-chevron')).toBeNull()
    fireEvent.click(within(line).getByTestId('changes-dir'))
    expect(onToggle).toHaveBeenCalledWith('src/routes/users.ts')
    // La case ne déplie rien.
    onToggle.mockClear()
    fireEvent.click(box('src/routes/users.ts'))
    expect(onToggle).not.toHaveBeenCalled()
  })

  it('le nom dit si son diff est déplié (`aria-expanded`)', () => {
    setup(repo(), new Set(['README.md']))
    expect(within(row('README.md')).getByTestId('changes-name').getAttribute('aria-expanded')).toBe(
      'true'
    )
    expect(
      within(row('package.json')).getByTestId('changes-name').getAttribute('aria-expanded')
    ).toBe('false')
  })

  it('barre de 5 cases et chiffres ; les chiffres aussi dans l’infobulle de la ligne', () => {
    setup()
    const line = row('README.md')
    expect(line.querySelectorAll('.git-bar i')).toHaveLength(5)
    expect(plain(within(line).getByTestId('git-num').textContent)).toBe('+6 −6')
    expect(plain(line.querySelector('.git-row')?.getAttribute('title'))).toContain('+6 −6')
  })

  it('une image n’a rien au bout de sa ligne ; un autre binaire dit « binaire »', () => {
    setup()
    const image = row('public/logo.png')
    expect(image.querySelector('.git-bar')).toBeNull()
    expect(within(image).queryByTestId('git-num')).toBeNull()
    expect(within(image).queryByText('binaire')).toBeNull()
    const wasm = row('bin/tool.wasm')
    expect(wasm.querySelector('.git-bar')).toBeNull()
    expect(within(wasm).getByTestId('git-binary').textContent).toBe('binaire')
  })

  it('« Ouvrir » et « Finder » au bout de la ligne, plus de ligne du chemin sous la ligne ouverte', () => {
    const { onAct } = setup(repo(), new Set(['README.md']))
    expect(screen.queryByTestId('git-diff-path')).toBeNull()
    // Montés au survol (revue de l'inc. 2, m5).
    fireEvent.pointerEnter(row('package.json').querySelector('.git-row') as HTMLElement)
    fireEvent.click(within(row('package.json')).getByTestId('changes-open'))
    expect(onAct).toHaveBeenCalledWith('open', 'package.json')
    fireEvent.click(within(row('package.json')).getByTestId('changes-reveal'))
    expect(onAct).toHaveBeenCalledWith('reveal', 'package.json')
    // Un supprimé ne s'ouvre pas.
    fireEvent.pointerEnter(row('old/legacy.js').querySelector('.git-row') as HTMLElement)
    expect(within(row('old/legacy.js')).queryByTestId('changes-open')).toBeNull()
  })

  it('« Ouvrir » et « Finder » ne déplient pas le diff', () => {
    const { onToggle } = setup()
    fireEvent.pointerEnter(row('package.json').querySelector('.git-row') as HTMLElement)
    fireEvent.click(within(row('package.json')).getByTestId('changes-open'))
    expect(onToggle).not.toHaveBeenCalled()
  })
})

describe('l’en-tête d’une ligne (fiche 327, inc. 2)', () => {
  it('« Tout cocher » est une case ; ni sous-ligne, ni légende, ni compte, ni sélecteur', () => {
    setup()
    expect(master().type).toBe('checkbox')
    expect(screen.getByLabelText('Tout cocher')).toBe(master())
    for (const gone of ['changes-summary', 'git-keys', 'git-picked', 'git-mode-state']) {
      expect(screen.queryByTestId(gone)).toBeNull()
    }
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('les totaux sont dans l’infobulle de la case maîtresse', () => {
    setup()
    expect(plain(screen.getByTestId('git-check-all-row').getAttribute('title'))).toBe(
      '69 lignes ajoutées, 60 supprimées'
    )
  })

  it('partielle, puis pleine, puis vide ; jamais un conflit', () => {
    setup()
    fireEvent.click(box('README.md'))
    expect(master().indeterminate).toBe(true)
    expect(master().getAttribute('aria-checked')).toBe('mixed')
    fireEvent.click(master())
    expect(master().checked).toBe(true)
    expect(box('old/legacy.js').checked).toBe(true)
    expect(row('src/app.ts').querySelector('input')).toBeNull()
    fireEvent.click(master())
    expect(master().checked).toBe(false)
    expect(box('README.md').checked).toBe(false)
  })

  it('« Ranger » : par état ou par dossier', async () => {
    setup()
    fireEvent.pointerDown(screen.getByTestId('git-arrange'), { button: 0, pointerType: 'mouse' })
    fireEvent.click(await screen.findByTestId('git-mode-folder'))
    expect(screen.getAllByTestId('git-section')[0]?.dataset.key).toMatch(/^dir:/)
    fireEvent.pointerDown(screen.getByTestId('git-arrange'), { button: 0, pointerType: 'mouse' })
    await act(async () => {
      fireEvent.click(await screen.findByTestId('git-mode-state'))
    })
    expect(screen.getAllByTestId('git-section')[0]?.dataset.key).toBe('state:conflict')
  })
})
