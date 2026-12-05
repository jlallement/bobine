/**
 * Revue indépendante de l'incrément 2 de la fiche 327 (`revue-327-inc2.md`) : tri naturel (M1),
 * boutons de la ligne montés au survol seulement, sans double infobulle (M2, m5, m6), « −0 » et
 * « +0 » omis (m2), totaux au pluriel juste (m4), Maj+Espace qui dit pourquoi il ne fait rien (m12).
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GitChanges, GitFileChange } from '@shared/changes'
import { sectionsByFolder, sectionsByState } from '@shared/git-sections'
import { GitView } from './GitView'

const plain = (text: string | null | undefined) => (text ?? '').replace(/[  ]/g, ' ')
const f = (
  path: string,
  status: GitFileChange['status'] = 'modified',
  added: number | null = 1,
  removed: number | null = 1
): GitFileChange => ({ path, status, added, removed })

const api = window.api
afterEach(() => {
  window.api = api
})

function setup(files: GitFileChange[], extra: Partial<GitChanges> = {}, busy = false) {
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
  return render(
    <Tooltip.Provider>
      <GitView
        conversationId="c1"
        git={{ root: '/depot', branch: 'main', files, ...extra }}
        open={new Set()}
        onToggle={vi.fn()}
        gitDiffs={{}}
        annotationsFor={() => undefined}
        onAct={vi.fn()}
        dock
        agentBusy={busy}
        handoff={{ editor: null, onShowTerminal: vi.fn() }}
        onChanged={vi.fn()}
        empty={<p />}
      />
    </Tooltip.Provider>
  )
}

const row = (path: string) =>
  screen.getAllByTestId('changes-file').find((li) => li.dataset.path === path) as HTMLElement

describe('M1 : tri naturel des fichiers (scène 3)', () => {
  it('mode État : module2 avant module10, dans chaque groupe', () => {
    const files = ['src/gen/module10.ts', 'src/gen/module2.ts', 'src/gen/module1.ts'].map((p) =>
      f(p)
    )
    expect(sectionsByState(files)[0]?.files.map((x) => x.path)).toEqual([
      'src/gen/module1.ts',
      'src/gen/module2.ts',
      'src/gen/module10.ts'
    ])
  })

  it('mode Dossier : les dossiers et leurs fichiers, en ordre naturel', () => {
    const files = ['v10/a.ts', 'v2/b10.ts', 'v2/b2.ts'].map((p) => f(p))
    const sections = sectionsByFolder(files)
    expect(sections.map((s) => s.dir)).toEqual(['v2/', 'v10/'])
    expect(sections[0]?.files.map((x) => x.path)).toEqual(['v2/b2.ts', 'v2/b10.ts'])
  })

  it('dans la vue : l’ordre affiché est naturel', () => {
    setup(['m10.ts', 'm9.ts', 'm1.ts'].map((p) => f(p)))
    expect(screen.getAllByTestId('changes-file').map((li) => li.dataset.path)).toEqual([
      'm1.ts',
      'm9.ts',
      'm10.ts'
    ])
  })
})

describe('M2, m5, m6 : « Ouvrir » et « Finder » au survol', () => {
  it('pas montés d’office : seulement au survol de la ligne', () => {
    setup([f('a.ts'), f('b.ts')])
    expect(screen.queryAllByTestId('changes-open')).toHaveLength(0)
    fireEvent.pointerEnter(row('a.ts').querySelector('.git-row') as HTMLElement)
    expect(within(row('a.ts')).getByTestId('changes-open')).toBeTruthy()
    expect(within(row('b.ts')).queryByTestId('changes-open')).toBeNull()
    fireEvent.pointerLeave(row('a.ts').querySelector('.git-row') as HTMLElement)
    expect(within(row('a.ts')).queryByTestId('changes-open')).toBeNull()
  })

  it('la ligne courante au clavier garde sa barre : le focus de la case ne monte pas les boutons', () => {
    setup([f('a.ts'), f('b.ts')])
    const box = within(row('a.ts')).getByTestId('changes-check')
    box.focus()
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(within(row('b.ts')).queryByTestId('changes-open')).toBeNull()
    expect(row('b.ts').querySelector('.git-bar')).toBeTruthy()
  })

  it('pas de double infobulle : le conteneur des boutons coupe le `title` de la ligne', () => {
    setup([f('a.ts')])
    fireEvent.pointerEnter(row('a.ts').querySelector('.git-row') as HTMLElement)
    expect(within(row('a.ts')).getByTestId('git-row-actions').getAttribute('title')).toBe('')
  })
})

describe('m2 : « −0 » et « +0 » omis', () => {
  it('« +48 » seul, « −40 » seul, sur la ligne et dans l’infobulle', () => {
    setup([f('docs/guide.md', 'untracked', 48, 0), f('old/legacy.js', 'deleted', 0, 40)])
    expect(plain(within(row('docs/guide.md')).getByTestId('git-num').textContent)).toBe('+48')
    expect(plain(within(row('old/legacy.js')).getByTestId('git-num').textContent)).toBe('−40')
    expect(plain(row('docs/guide.md').querySelector('.git-row')?.getAttribute('title'))).toBe(
      'docs/guide.md · +48'
    )
  })
})

describe('m4 : totaux au pluriel juste', () => {
  it('« 1 ligne ajoutée, 1 supprimée »', () => {
    setup([f('a.ts', 'modified', 1, 1)])
    expect(plain(screen.getByTestId('git-check-all-row').getAttribute('title'))).toBe(
      '1 ligne ajoutée, 1 supprimée'
    )
  })
})

describe('m12 : Maj+Espace dit pourquoi il ne fait rien', () => {
  it('pendant un tour : la raison est annoncée', () => {
    setup([f('a.ts'), f('b.ts')], {}, true)
    const box = within(row('a.ts')).getByTestId('changes-check') as HTMLInputElement
    fireEvent.keyDown(box, { key: ' ', shiftKey: true })
    expect(box.checked).toBe(false)
    expect(plain(screen.getByTestId('git-said').textContent)).toMatch(
      /écrit encore dans ce dossier/
    )
  })

  it('au-delà de 500 fichiers : la raison est annoncée', () => {
    setup([f('a.ts'), f('b.ts')], { total: 1234 })
    const box = within(row('a.ts')).getByTestId('changes-check')
    fireEvent.keyDown(box, { key: ' ', shiftKey: true })
    expect(plain(screen.getByTestId('git-said').textContent)).toBe(
      'Au-delà de 500 fichiers, cochez un à un, ou committez depuis un terminal.'
    )
  })
})

describe('m1 : la hauteur du pupitre pour le défilement au clavier', () => {
  it('posée en `--dock-h` sur l’onglet, retirée au démontage', () => {
    window.api = {
      ...api,
      changes: {
        pushState: vi.fn(async () => null),
        commitCheck: vi.fn(async () => ({ unmerged: [], markers: [] }))
      },
      commit: { draft: vi.fn(async () => ({ source: 'fallback', message: '' })), stop: vi.fn() }
    } as unknown as Window['api']
    const view = render(
      <div className="changes-tab" data-testid="tab">
        <Tooltip.Provider>
          <GitView
            conversationId="c1"
            git={{ root: '/depot', branch: 'main', files: [f('a.ts')] }}
            open={new Set()}
            onToggle={vi.fn()}
            gitDiffs={{}}
            annotationsFor={() => undefined}
            onAct={vi.fn()}
            dock
            agentBusy={false}
            handoff={{ editor: null, onShowTerminal: vi.fn() }}
            onChanged={vi.fn()}
            empty={<p />}
          />
        </Tooltip.Provider>
      </div>
    )
    const tab = screen.getByTestId('tab')
    // jsdom ne fait pas de mise en page : la hauteur vaut 0, mais elle est posée.
    expect(tab.style.getPropertyValue('--dock-h')).toBe('0px')
    view.unmount()
    expect(tab.style.getPropertyValue('--dock-h')).toBe('')
  })
})
