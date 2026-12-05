/**
 * Lignes de la vue Git mémoïsées (chasse 1.4, F14) : déplier, replier ou cocher un autre fichier,
 * ou une nouvelle liste identique, ne re-rend pas le diff déjà ouvert.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { GitFileChange } from '@shared/changes'
import { sectionsByState } from '@shared/git-sections'
import { GitList, type GitListProps } from './GitList'

const rendered = vi.hoisted(() => [] as string[])
vi.mock('../ChangesList', () => ({
  GitDiff: ({ path }: { path: string }) => {
    rendered.push(path)
    return <div data-testid="diff-of">{path}</div>
  }
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <Tooltip.Provider>{children}</Tooltip.Provider>
)
const f = (path: string): GitFileChange => ({ path, status: 'modified', added: 1, removed: 1 })
const FILES = [f('gros.csv'), f('a.txt'), f('b.txt')]

function setup() {
  const props = (open: ReadonlySet<string>, checked: ReadonlySet<string>, files = FILES) => {
    const sections = sectionsByState(files)
    const p: GitListProps = {
      sections,
      mode: 'state',
      checked,
      onCheck: vi.fn(),
      folded: new Set(),
      onFold: vi.fn(),
      truncated: false,
      appeared: new Set(),
      open,
      onToggle: vi.fn(),
      gitDiffs: Object.fromEntries(files.map((x) => [x.path, DIFFS[x.path] ?? DIFF])),
      // Comme `ChangesTab` : un nouvel objet à chaque rendu.
      annotationsFor: (path) => ({
        anchor: { view: 'git', file: path, path },
        notes: [],
        onSave: vi.fn(),
        onDelete: vi.fn()
      }),
      onAct: vi.fn(),
      onCommitKey: vi.fn()
    }
    return p
  }
  const utils = render(<GitList {...props(new Set(['gros.csv']), new Set())} />, { wrapper })
  return {
    ...utils,
    again: (open: string[], checked: string[] = [], files = FILES) =>
      utils.rerender(<GitList {...props(new Set(open), new Set(checked), files)} />)
  }
}
const DIFF = { oldText: 'a', newText: 'b' }
const DIFFS: Record<string, { oldText: string; newText: string }> = {
  'gros.csv': { oldText: 'a', newText: 'b' },
  'a.txt': { oldText: 'a', newText: 'b' },
  'b.txt': { oldText: 'a', newText: 'b' }
}

describe('lignes mémoïsées (F14)', () => {
  it('déplier, replier, cocher un autre fichier : le diff ouvert n’est pas re-rendu', () => {
    rendered.length = 0
    const { again } = setup()
    expect(rendered).toEqual(['gros.csv'])
    again(['gros.csv', 'a.txt'])
    again(['gros.csv'])
    again(['gros.csv'], ['b.txt'])
    // Une nouvelle liste identique (« Actualiser ») : rien non plus.
    again(
      ['gros.csv'],
      ['b.txt'],
      FILES.map((x) => ({ ...x }))
    )
    expect(rendered.filter((p) => p === 'gros.csv')).toHaveLength(1)
    expect(rendered.filter((p) => p === 'a.txt')).toHaveLength(1)
  })

  it('les gestes d’une ligne lisent les dernières props', () => {
    const { rerender } = setup()
    const onCheck = vi.fn()
    const sections = sectionsByState(FILES)
    rerender(
      <GitList
        sections={sections}
        mode="state"
        checked={new Set()}
        onCheck={onCheck}
        folded={new Set()}
        onFold={vi.fn()}
        truncated={false}
        appeared={new Set()}
        open={new Set()}
        onToggle={vi.fn()}
        gitDiffs={{}}
        annotationsFor={() => undefined}
        onAct={vi.fn()}
        onCommitKey={vi.fn()}
      />
    )
    const row = screen
      .getAllByTestId('changes-file')
      .find((li) => li.dataset.path === 'a.txt') as HTMLElement
    fireEvent.click(within(row).getByTestId('changes-check'))
    expect(onCheck).toHaveBeenCalledWith(['a.txt'], true)
  })
})

describe('nom d’un fichier (fiche 312, 2b)', () => {
  it('court : d’un seul tenant ; long : coupé au milieu, fin et extension gardées', () => {
    const { again } = setup()
    const long = 'src/services/accounts/accountSynchronizer.ts'
    again([], [], [f('a.txt'), f(long)])
    const name = (path: string) =>
      within(
        screen.getAllByTestId('changes-file').find((li) => li.dataset.path === path) as HTMLElement
      ).getByTestId('changes-name')
    expect(name('a.txt').children).toHaveLength(1)
    expect(name('a.txt').textContent).toBe('a.txt')
    expect([...name(long).children].map((s) => s.textContent)).toEqual([
      'accountSynchro',
      'nizer.ts'
    ])
    // Le lecteur d'écran entend le nom entier.
    expect(name(long).getAttribute('aria-label')).toBe('accountSynchronizer.ts')
  })

  it('sous la ligne dépliée : le dossier seul, rien à la racine, le chemin en infobulle', () => {
    const { again } = setup()
    const nested = 'src/app.js'
    again(['a.txt', nested], [], [f('a.txt'), f(nested)])
    const head = (path: string) =>
      within(
        screen.getAllByTestId('changes-file').find((li) => li.dataset.path === path) as HTMLElement
      ).getByTestId('git-diff-path')
    expect(head('a.txt').querySelector('.git-diff-name')?.textContent).toBe('')
    expect(head(nested).querySelector('.git-diff-name')?.textContent).toBe('src/')
    expect(head(nested).querySelector('.git-diff-name')?.getAttribute('title')).toBe(nested)
  })
})

describe('fiche 327 : la ligne en conflit et le renommé, seuls', () => {
  const props = (files: GitFileChange[], onCheck = vi.fn(), mode: 'state' | 'folder' = 'state') =>
    ({
      sections: sectionsByState(files),
      mode,
      checked: new Set<string>(),
      onCheck,
      folded: new Set<string>(),
      onFold: vi.fn(),
      truncated: false,
      appeared: new Set<string>(),
      open: new Set<string>(),
      onToggle: vi.fn(),
      gitDiffs: {},
      annotationsFor: () => undefined,
      onAct: vi.fn(),
      onCommitKey: vi.fn()
    }) satisfies GitListProps
  const line = (path: string) =>
    screen.getAllByTestId('changes-file').find((li) => li.dataset.path === path) as HTMLElement

  it('conflit : un ⚠ à la place de la case ; Espace, la case de section, ⌘A ne le cochent pas', () => {
    const onCheck = vi.fn()
    const files: GitFileChange[] = [{ ...f('todo.js'), conflict: true }, f('a.txt')]
    render(<GitList {...props(files, onCheck)} />, { wrapper })
    const lock = within(line('todo.js')).getByTestId('git-conflict-lock')
    expect(within(line('todo.js')).queryByRole('checkbox')).toBeNull()
    fireEvent.keyDown(lock, { key: ' ' })
    expect(onCheck).not.toHaveBeenCalled()
    fireEvent.keyDown(lock, { key: 'a', metaKey: true })
    expect(onCheck).toHaveBeenCalledWith(['a.txt'], true)
  })

  it('renommé, dans les deux modes : l’ancien nom ; déplacé sous le même nom : l’ancien dossier', () => {
    const files: GitFileChange[] = [
      { ...f('lib/formatting.ts'), status: 'renamed', from: 'lib/format.ts' },
      { ...f('src/b/x.ts'), status: 'renamed', from: 'src/a/x.ts' },
      { ...f('y.ts'), status: 'renamed', from: 'old/y.ts' },
      { ...f('top/z.ts'), status: 'renamed', from: 'z.ts' }
    ]
    const from = (path: string) =>
      within(line(path)).getByTestId('git-renamed-from').textContent?.replace(/ /g, ' ')
    for (const mode of ['state', 'folder'] as const) {
      const { unmount } = render(<GitList {...props(files, vi.fn(), mode)} />, { wrapper })
      expect(from('lib/formatting.ts')).toBe('← format.ts')
      expect(from('src/b/x.ts')).toBe('← src/a/')
      expect(from('y.ts')).toBe('← old/')
      expect(from('top/z.ts')).toBe('← (racine)')
      unmount()
    }
  })
})
