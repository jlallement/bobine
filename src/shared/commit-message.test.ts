import { describe, expect, it } from 'vitest'
import {
  commitKind,
  commitScope,
  conformCommitMessage,
  DEFAULT_COMMIT_STYLE,
  filesSubjectLine,
  formatSample,
  proposeCommitMessage,
  styleInstruction,
  SUBJECT_MAX,
  type CommitStyle
} from './commit-message'
import type { CommitFile } from './worktree-cycle'

const m = (path: string): CommitFile => ({ path, status: 'modified' })
const a = (path: string): CommitFile => ({ path, status: 'untracked' })
const d = (path: string): CommitFile => ({ path, status: 'deleted' })
const r = (path: string): CommitFile => ({ path, status: 'renamed' })

const CC: CommitStyle = { conventional: true, gitmoji: false }
const CC_EMOJI: CommitStyle = { conventional: true, gitmoji: true }
const EMOJI: CommitStyle = { conventional: false, gitmoji: true }
const PLAIN: CommitStyle = { conventional: false, gitmoji: false }

/** Les fichiers de la maquette, mode Dossier (S7). */
const MONO = [
  m('packages/core/src/parser.ts'),
  m('packages/core/src/tokens.ts'),
  m('packages/core/test/parser.test.ts'),
  a('packages/core/test/tokens.test.ts')
]

describe('commitKind (fiche 312)', () => {
  it('feat seulement pour un nouveau fichier de code hors essais', () => {
    expect(commitKind([m('src/app.js'), a('src/calc.js')])).toBe('feat')
    expect(commitKind([m('src/app.js'), a('notes.md')])).toBe('chore')
    expect(commitKind(MONO)).toBe('chore')
    expect(commitKind([a('src/calc.test.js'), m('src/app.js')])).toBe('chore')
  })

  it('docs ou test quand tous les fichiers le sont', () => {
    expect(commitKind([m('README.md'), a('docs/guide.txt')])).toBe('docs')
    expect(commitKind([a('src/a.test.ts'), m('tests/b.py')])).toBe('test')
  })

  it('chore sinon, et pour une liste vide', () => {
    expect(commitKind([m('package.json')])).toBe('chore')
    expect(commitKind([])).toBe('chore')
    expect(commitKind([d('src/old.js')])).toBe('chore')
  })
})

describe('commitScope (fiche 312)', () => {
  it('le paquet d’un monorepo', () => {
    expect(commitScope(MONO)).toBe('core')
    expect(commitScope([m('apps/desktop/src/a.ts'), m('apps/desktop/b.ts')])).toBe('desktop')
  })

  it('le dernier dossier qui n’est pas de rangement', () => {
    expect(commitScope([m('src/composer/a.tsx'), a('src/composer/b.tsx')])).toBe('composer')
    expect(commitScope([m('composer/src/a.ts')])).toBe('composer')
  })

  it('rien quand ce n’est pas net', () => {
    expect(commitScope([m('src/a.ts'), m('README.md')])).toBe('')
    expect(commitScope([m('src/a.ts')])).toBe('')
    expect(commitScope([m('packages/a/x.ts'), m('packages/b/y.ts')])).toBe('')
    expect(commitScope([m('mon dossier/a.ts')])).toBe('')
    expect(commitScope([])).toBe('')
  })
})

describe('filesSubjectLine (fiche 312)', () => {
  it('verbes selon l’état, trois noms au plus, puis « and N more »', () => {
    expect(filesSubjectLine(MONO)).toBe(
      'add tokens.test.ts, update parser.ts, tokens.ts and 1 more'
    )
    expect(filesSubjectLine([m('package.json'), m('src/app.js')])).toBe(
      'update package.json and app.js'
    )
    expect(filesSubjectLine([a('src/calc.js'), m('package.json'), m('src/app.js')])).toBe(
      'add calc.js, update package.json and app.js'
    )
  })

  it('renommés et supprimés ont leur verbe', () => {
    expect(filesSubjectLine([r('src/new.ts'), d('src/old.js')])).toBe(
      'rename new.ts, remove old.js'
    )
  })

  it('« and N more » seulement pour des fichiers du même état ; mêlés : compté (chasse 1.4, F4)', () => {
    expect(filesSubjectLine([a('a.ts'), a('b.ts'), a('c.ts'), a('d.ts')])).toBe(
      'add a.ts, b.ts, c.ts and 1 more'
    )
    // Jamais « add a.ts, b.ts, c.ts and 3 more » quand deux des trois sont modifié et supprimé.
    const files = [a('a.ts'), a('b.ts'), a('c.ts'), a('d.ts'), m('e.ts'), d('f.ts')]
    expect(filesSubjectLine(files)).toBe('update 6 files')
  })

  it('trop long : change de forme, sans couper un mot', () => {
    const long = 'a-very-long-component-name-that-would-never-fit-in-a-subject-line.tsx'
    expect(filesSubjectLine([m(`src/${long}`), m('src/b.ts')])).toBe('update 2 files in src')
    expect(filesSubjectLine([a(`x/${long}`), a(`y/${long}`)])).toBe('add 2 files')
  })

  it('liste vide : un sujet neutre', () => {
    expect(filesSubjectLine([])).toBe('update files')
  })
})

describe('proposeCommitMessage (fiche 312, P3)', () => {
  const files = [a('src/calc.js'), m('package.json'), m('src/app.js')]

  it('par défaut, Conventional Commits seul, le sujet seul', () => {
    expect(DEFAULT_COMMIT_STYLE).toEqual(CC)
    expect(proposeCommitMessage(files, CC)).toBe(
      'feat: add calc.js, update package.json and app.js'
    )
    expect(proposeCommitMessage(MONO, CC)).toBe(
      'chore(core): add tokens.test.ts, update parser.ts, tokens.ts and 1 more'
    )
    expect(proposeCommitMessage(files, CC)).not.toContain('\n')
  })

  it('les quatre combinaisons', () => {
    const one = [a('src/composer/BranchPicker.tsx')]
    expect(proposeCommitMessage(one, CC)).toBe('feat(composer): add BranchPicker.tsx')
    expect(proposeCommitMessage(one, CC_EMOJI)).toBe('feat(composer): ✨ add BranchPicker.tsx')
    expect(proposeCommitMessage(one, EMOJI)).toBe('✨ Add BranchPicker.tsx')
    expect(proposeCommitMessage(one, PLAIN)).toBe('Add BranchPicker.tsx')
  })

  it('gitmoji d’après le type', () => {
    expect(proposeCommitMessage([m('docs/roadmap.md')], CC_EMOJI)).toBe(
      'docs: 📝 update roadmap.md'
    )
    expect(proposeCommitMessage([m('a.test.ts')], CC_EMOJI)).toBe('test: ✅ update a.test.ts')
    expect(proposeCommitMessage([m('package.json')], EMOJI)).toBe('🔧 Update package.json')
  })

  it('jamais plus de SUBJECT_MAX caractères', () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      a(`packages/somewhat-long-package/src/file-number-${i}.ts`)
    )
    for (const style of [CC, CC_EMOJI, EMOJI, PLAIN]) {
      expect([...proposeCommitMessage(many, style)].length).toBeLessThanOrEqual(SUBJECT_MAX)
    }
  })
})

describe('formatSample (fiche 312)', () => {
  it('le format par l’exemple', () => {
    expect(formatSample(CC)).toBe('type:')
    expect(formatSample(CC_EMOJI)).toBe('type: ✨')
    expect(formatSample(EMOJI)).toBe('✨ Aa')
    expect(formatSample(PLAIN)).toBe('Aa')
  })
})

describe('conformCommitMessage (fiche 312, P3)', () => {
  const files = [a('src/calc.js')]

  it('déjà au format : le sujet seul, sans le corps (D5, revue C)', () => {
    const message = 'feat: add calculator\n\nAdds add() and sub().'
    expect(conformCommitMessage(message, files, CC)).toBe('feat: add calculator')
  })

  it('type ajouté s’il manque, minuscule initiale sauf sigle', () => {
    expect(conformCommitMessage('Add calculator', files, CC)).toBe('feat: add calculator')
    expect(conformCommitMessage('README tweaks', [m('README.md')], CC)).toBe('docs: README tweaks')
    // Un mot suivi de deux-points n'est pas un type (seconde revue B, 7).
    expect(conformCommitMessage('Note: tweak', [m('README.md')], CC)).toBe('docs: note: tweak')
    expect(conformCommitMessage('Fix: crash', files, CC)).toBe('Fix: crash')
    expect(conformCommitMessage('Add x\n\nbody', [m('src/composer/a.ts')], CC)).toBe(
      'chore(composer): add x'
    )
  })

  it('gitmoji ajouté s’il manque : après le type, ou en tête', () => {
    expect(conformCommitMessage('fix(ui): repair the menu', files, CC_EMOJI)).toBe(
      'fix(ui): 🐛 repair the menu'
    )
    expect(conformCommitMessage('feat!: drop node 18', files, CC_EMOJI)).toBe(
      'feat!: ✨ drop node 18'
    )
    expect(conformCommitMessage('Add calculator', files, EMOJI)).toBe('✨ Add calculator')
    expect(conformCommitMessage('Add calculator', files, CC_EMOJI)).toBe('feat: ✨ add calculator')
  })

  it('un émoji déjà là n’est pas doublé, ni déplacé de place inutilement', () => {
    expect(conformCommitMessage('feat: ✨ add x', files, CC_EMOJI)).toBe('feat: ✨ add x')
    expect(conformCommitMessage('🎉 Initial commit', files, EMOJI)).toBe('🎉 Initial commit')
    expect(conformCommitMessage(':sparkles: add x', files, CC_EMOJI)).toBe('feat: :sparkles: add x')
  })

  it('rien n’est retiré de ce que le réglage ne demande pas', () => {
    expect(conformCommitMessage('feat: ✨ add x', files, PLAIN)).toBe('feat: ✨ add x')
    expect(conformCommitMessage('Add x', files, PLAIN)).toBe('Add x')
  })

  it('fins de ligne Windows et blancs autour', () => {
    expect(conformCommitMessage('  feat: x\r\n\r\nbody  ', files, CC)).toBe('feat: x')
    expect(conformCommitMessage('   ', files, CC)).toBe('')
  })
})

describe('styleInstruction (fiche 312)', () => {
  it('dit le format choisi, en anglais', () => {
    expect(styleInstruction(CC)).toContain('Conventional Commits')
    expect(styleInstruction(CC)).not.toContain('gitmoji')
    expect(styleInstruction(CC_EMOJI)).toContain('right after the colon')
    expect(styleInstruction(EMOJI)).toContain('starting with a gitmoji')
    expect(styleInstruction(PLAIN)).toContain('without a type prefix')
  })
})

describe('déductions et remise au format (revue B, 7)', () => {
  const CC_ONLY: CommitStyle = { conventional: true, gitmoji: false }
  it('ni CMakeLists.txt ni requirements.txt ne sont de la documentation', () => {
    expect(proposeCommitMessage([m('CMakeLists.txt'), m('requirements.txt')], CC_ONLY)).toMatch(
      /^chore: /
    )
  })
  it('un dossier de code nommé `doc` n’en fait pas de la documentation', () => {
    expect(proposeCommitMessage([a('src/doc/parser.ts')], CC_ONLY)).toMatch(/^feat\(doc\): /)
    expect(proposeCommitMessage([m('docs/guide.md')], CC_ONLY)).toMatch(/^docs: /)
  })
  it('test_*.py, *Test.java, *Tests.swift sont des essais', () => {
    expect(proposeCommitMessage([a('test_api.py'), a('src/FooTest.java')], CC_ONLY)).toMatch(
      /^test(\(.*\))?: /
    )
    expect(commitKind([a('App/BarTests.swift')])).toBe('test')
  })
  it('gitmoji avec sélecteur de variante : gardé entier, type déduit de l’émoji', () => {
    expect(conformCommitMessage('♻️ Refactor the parser', [m('src/p.ts')], CC_ONLY)).toBe(
      'refactor: ♻️ refactor the parser'
    )
  })
  it('émoji puis type : pas de type en double', () => {
    expect(conformCommitMessage('✨ feat: add x', [a('x.ts')], CC_ONLY)).toBe('feat: ✨ add x')
  })
  it('une URL n’est pas un type', () => {
    expect(conformCommitMessage('https://x.y fix', [m('a.ts')], CC_ONLY)).toBe(
      'chore: https://x.y fix'
    )
  })
})
