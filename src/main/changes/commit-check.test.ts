/**
 * Conflits avant un commit (chasse dev 1.4, F2) : un fichier non fusionné est « En conflit » et
 * refuse le commit ; les marqueurs des cochés sont trouvés, sans lire au-delà.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { markerLines } from '@shared/commit-check'
import { runCommand, type Run } from '../simulator/run'
import { GitChangesReader } from './git'
import { MAX_SCAN_BYTES } from './commit-check'

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Essai',
  GIT_AUTHOR_EMAIL: 'essai@example.invalid',
  GIT_COMMITTER_NAME: 'Essai',
  GIT_COMMITTER_EMAIL: 'essai@example.invalid',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null'
}
const run: Run = (file, args, options) =>
  runCommand(file, args, { ...options, env: { ...ENV, ...options?.env } })
const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8', stdio: 'pipe' })

/** `todo.js` modifié des deux côtés, fusion arrêtée en conflit. */
function conflicted() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'bob-conflit-')))
  dirs.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  writeFileSync(join(dir, 'todo.js'), 'a\n')
  writeFileSync(join(dir, 'doc.md'), 'Titre\n=======\n')
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'init')
  git(dir, 'switch', '-q', '-c', 'autre')
  writeFileSync(join(dir, 'todo.js'), 'b\n')
  git(dir, 'commit', '-qam', 'b')
  git(dir, 'switch', '-q', 'main')
  writeFileSync(join(dir, 'todo.js'), 'c\n')
  git(dir, 'commit', '-qam', 'c')
  try {
    git(dir, 'merge', '-q', 'autre')
  } catch {
    // Conflit attendu.
  }
  return dir
}

describe('conflits avant un commit (chasse dev 1.4, F2)', () => {
  it('un fichier non fusionné est « En conflit » dans la liste, et refuse le commit', async () => {
    const dir = conflicted()
    const reader = new GitChangesReader(run)
    const changes = await reader.changes(dir)
    expect(changes?.files.find((f) => f.path === 'todo.js')).toMatchObject({ conflict: true })
    const check = await reader.commitCheck(dir, ['todo.js'])
    expect(check.unmerged).toEqual(['todo.js'])
    expect(check.markers).toEqual([{ path: 'todo.js', lines: [1] }])
  })

  it('résolu en gardant les marqueurs : plus de conflit, mais les marqueurs sont dits', async () => {
    const dir = conflicted()
    git(dir, 'add', 'todo.js')
    const reader = new GitChangesReader(run)
    expect((await reader.changes(dir))?.files[0]?.conflict).toBeUndefined()
    const check = await reader.commitCheck(dir, ['todo.js', 'doc.md'])
    expect(check).toEqual({ unmerged: [], markers: [{ path: 'todo.js', lines: [1] }] })
  })

  // Lien symbolique : droits Unix (fiche 229).
  it.skipIf(process.platform === 'win32')('ne lit ni un lien ni un fichier trop gros', async () => {
    const dir = conflicted()
    git(dir, 'add', 'todo.js')
    const marks = '<<<<<<< a\nx\n=======\ny\n>>>>>>> b\n'
    writeFileSync(join(dir, 'gros.txt'), marks + 'z'.repeat(MAX_SCAN_BYTES))
    symlinkSync(join(dir, 'todo.js'), join(dir, 'lien.js'))
    const check = await new GitChangesReader(run).commitCheck(dir, ['gros.txt', 'lien.js', '../x'])
    expect(check.markers).toEqual([])
  })
})

describe('marqueurs de conflit', () => {
  it('le triplet seulement, au début de la ligne', () => {
    expect(markerLines('a\n<<<<<<< HEAD\nb\n=======\nc\n>>>>>>> autre\n')).toEqual([2])
    expect(markerLines('<<<<<<< HEAD\r\nb\r\n=======\r\nc\r\n>>>>>>> x\r\n')).toEqual([1])
    // Un titre Markdown souligné, des marqueurs cités : rien.
    expect(markerLines('Titre\n=======\n')).toEqual([])
    expect(markerLines('  <<<<<<< HEAD\n=======\n>>>>>>> x\n')).toEqual([])
    expect(markerLines('<<<<<<< HEAD\n>>>>>>> x\n')).toEqual([])
  })
})
