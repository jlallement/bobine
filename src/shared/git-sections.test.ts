import { describe, expect, it } from 'vitest'
import {
  appeared,
  bulkAllowed,
  dirOf,
  FOLD_FROM,
  foldedByDefault,
  middleCut,
  nameOf,
  pruneChecked,
  sectionCheck,
  sectionsByFolder,
  sectionsByState,
  setChecked,
  sizeBar,
  stateOf,
  type GitListed
} from './git-sections'

const f = (path: string, status: GitListed['status'] = 'modified'): GitListed => ({ path, status })

/** Le monorepo de la maquette (mode Dossier, 15 changements). */
const MONO = [
  f('packages/core/src/parser.ts'),
  f('packages/core/src/tokens.ts'),
  f('packages/core/test/tokens.test.ts', 'untracked'),
  f('apps/desktop/src/renderer/components/legacy.css', 'deleted'),
  f('docs/search.md', 'added'),
  f('package.json'),
  f('.env.local', 'untracked'),
  f('src/new.ts', 'renamed')
]

describe('stateOf (fiche 312)', () => {
  it('renommé = modifié ; ajouté ou non suivi = nouveau', () => {
    expect(stateOf(f('a', 'renamed'))).toBe('modified')
    expect(stateOf(f('a', 'added'))).toBe('new')
    expect(stateOf(f('a', 'untracked'))).toBe('new')
    expect(stateOf(f('a', 'deleted'))).toBe('deleted')
    expect(stateOf(f('a'))).toBe('modified')
    // Non fusionné (chasse dev 1.4, F2) : « En conflit », quel que soit le statut.
    expect(stateOf({ status: 'deleted', conflict: true })).toBe('conflict')
    expect(
      sectionsByState([f('b'), { path: 'a', status: 'modified', conflict: true }]).map(
        (s) => s.state
      )
    ).toEqual(['conflict', 'modified'])
  })
})

describe('sectionsByState (fiche 312)', () => {
  it('Modifiés, Nouveaux, Supprimés, dans cet ordre, l’ordre de git gardé dedans', () => {
    const sections = sectionsByState(MONO)
    expect(sections.map((s) => s.state)).toEqual(['modified', 'new', 'deleted'])
    expect(sections[0]?.files.map((x) => x.path)).toEqual([
      'packages/core/src/parser.ts',
      'packages/core/src/tokens.ts',
      'package.json',
      'src/new.ts'
    ])
    expect(sections[1]?.files.map((x) => x.path)).toEqual([
      'packages/core/test/tokens.test.ts',
      'docs/search.md',
      '.env.local'
    ])
  })

  it('une section vide n’est pas rendue', () => {
    expect(sectionsByState([f('a.ts'), f('b.ts', 'untracked')]).map((s) => s.key)).toEqual([
      'state:modified',
      'state:new'
    ])
    expect(sectionsByState([])).toEqual([])
  })
})

describe('sectionsByFolder (fiche 312, D10)', () => {
  it('titres plats, la racine d’abord, puis l’ordre alphabétique', () => {
    expect(sectionsByFolder(MONO).map((s) => s.dir)).toEqual([
      '',
      'apps/desktop/src/renderer/components/',
      'docs/',
      'packages/core/src/',
      'packages/core/test/',
      'src/'
    ])
    expect(sectionsByFolder(MONO)[0]?.files.map((x) => x.path)).toEqual([
      'package.json',
      '.env.local'
    ])
  })

  it('jamais d’arbre : un dossier et son sous-dossier sont deux titres', () => {
    const sections = sectionsByFolder([f('a/x.ts'), f('a/b/y.ts')])
    expect(sections.map((s) => s.dir)).toEqual(['a/', 'a/b/'])
  })
})

describe('dirOf, nameOf', () => {
  it('le dossier garde sa barre finale ; racine vide', () => {
    expect(dirOf('a/b/c.ts')).toBe('a/b/')
    expect(dirOf('c.ts')).toBe('')
    expect(nameOf('a/b/c.ts')).toBe('c.ts')
    expect(nameOf('c.ts')).toBe('c.ts')
  })
})

describe('middleCut (fiche 312, S1)', () => {
  const width = (max: number) => (text: string) => text.length <= max

  it('un chemin qui tient reste entier : rien n’est coupé d’avance', () => {
    expect(middleCut('packages/core/src/', width(40))).toBe('packages/core/src/')
    expect(middleCut('', width(0))).toBe('')
  })

  it('coupé au milieu : premier dossier, …, autant de derniers que la place permet', () => {
    const dir = 'apps/desktop/src/renderer/components/'
    expect(middleCut(dir, width(31))).toBe('apps/…/src/renderer/components/')
    expect(middleCut(dir, width(27))).toBe('apps/…/renderer/components/')
    expect(middleCut(dir, width(18))).toBe('apps/…/components/')
    expect(middleCut('packages/core/src/', width(16))).toBe('packages/…/src/')
  })

  it('faute de place, la forme la plus courte', () => {
    expect(middleCut('packages/core/src/', width(3))).toBe('…/src/')
    expect(middleCut('packages/core/src/', width(7))).toBe('…/src/')
  })

  it('un chemin de fichier : entre ses dossiers, puis au milieu de son nom (fiche 325)', () => {
    const path = 'docs/feuille-de-route.md'
    expect(middleCut(path, width(24))).toBe(path)
    expect(middleCut(path, width(21))).toBe('…/feuille-de-route.md')
    expect(middleCut(path, width(13))).toBe('…/feuil…te.md')
    expect(middleCut('feuille-de-route.md', width(9))).toBe('feui…e.md')
  })

  it('un seul dossier trop long : tel quel (la coupe en fin le prend)', () => {
    expect(middleCut('a-very-long-folder/', width(5))).toBe('a-very-long-folder/')
  })
})

describe('sizeBar (fiche 312)', () => {
  it('échelle log sur 5 cases, ajouts puis retraits', () => {
    expect(sizeBar(1, 0)).toEqual({ added: 1, removed: 0 })
    expect(sizeBar(2, 2)).toEqual({ added: 1, removed: 1 })
    expect(sizeBar(34, 12)).toEqual({ added: 4, removed: 1 })
    expect(sizeBar(210, 180)).toEqual({ added: 3, removed: 2 })
    expect(sizeBar(0, 88)).toEqual({ added: 0, removed: 5 })
  })

  it('binaire ou vide : aucune case pleine', () => {
    expect(sizeBar(null, null)).toEqual({ added: 0, removed: 0 })
    expect(sizeBar(0, 0)).toEqual({ added: 0, removed: 0 })
  })

  it('jamais plus de 5 cases', () => {
    const big = sizeBar(100_000, 50_000)
    expect(big.added + big.removed).toBe(5)
  })
})

describe('appeared (E3)', () => {
  it('les fichiers absents à l’ouverture', () => {
    const seen = new Set(['a.ts', 'b.ts'])
    expect([...appeared([f('a.ts'), f('c.ts', 'untracked'), f('b.ts')], seen)]).toEqual(['c.ts'])
  })
})

describe('cases (fiche 312)', () => {
  it('rien n’est coché tant qu’on ne coche pas ; un fichier parti sort des cases', () => {
    const checked = setChecked(new Set(), ['a.ts', 'b.ts'], true)
    expect([...pruneChecked(checked, [f('a.ts'), f('c.ts')])]).toEqual(['a.ts'])
    // Rien de parti : le même ensemble (pas de rendu de trop).
    expect(pruneChecked(checked, [f('a.ts'), f('b.ts')])).toBe(checked)
  })

  it('un fichier en conflit sort des cases : il ne se committe pas (fiche 327, inc. 1)', () => {
    const checked = setChecked(new Set(), ['a.ts', 'b.ts'], true)
    expect([...pruneChecked(checked, [f('a.ts'), { ...f('b.ts'), conflict: true }])]).toEqual([
      'a.ts'
    ])
  })

  it('un fichier parti puis revenu n’est pas recoché (E3)', () => {
    let checked = setChecked(new Set(), ['a.ts'], true)
    checked = pruneChecked(checked, [])
    checked = pruneChecked(checked, [f('a.ts')])
    expect(checked.has('a.ts')).toBe(false)
  })

  it('setChecked coche et décoche sans toucher au reste', () => {
    const checked = setChecked(new Set(['x']), ['a', 'b'], true)
    expect([...setChecked(checked, ['a'], false)].sort()).toEqual(['b', 'x'])
  })

  it('case de section : tout, une partie, rien', () => {
    const [section] = sectionsByState([f('a'), f('b')])
    if (!section) throw new Error('section')
    expect(sectionCheck(section, new Set())).toBe('none')
    expect(sectionCheck(section, new Set(['a']))).toBe('some')
    expect(sectionCheck(section, new Set(['a', 'b', 'z']))).toBe('all')
  })

  it('« tout » seulement sur une section dépliée, jamais au-delà de 500 (D3, E4)', () => {
    expect(bulkAllowed(false, false)).toBe(true)
    expect(bulkAllowed(true, false)).toBe(false)
    expect(bulkAllowed(false, true)).toBe(false)
  })

  it('une section de plus de 20 lignes est repliée d’office', () => {
    const many = Array.from({ length: FOLD_FROM + 1 }, (_, i) => f(`n${i}.ts`, 'untracked'))
    const [big] = sectionsByState(many)
    const [small] = sectionsByState(many.slice(0, FOLD_FROM))
    if (!big || !small) throw new Error('sections')
    expect(foldedByDefault(big)).toBe(true)
    expect(foldedByDefault(small)).toBe(false)
  })
})
