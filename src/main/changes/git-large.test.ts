/**
 * Gros fichiers dans la vue Git (chasse 1.4, F11) : la limite porte sur le diff, pas sur la taille
 * du fichier ; au-delà, la taille et le diff sont dits, et « Afficher quand même » reste possible.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { runCommand, type Run } from '../simulator/run'
import { FORCE_DIFF_BYTES, GitChangesReader, MAX_DIFF_BYTES } from './git'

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
  execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' })

/** 12 000 lignes de 50 caractères (≈ 600 Ko), commitées. */
const lines = (n: number, tag = '') =>
  Array.from({ length: n }, (_, i) => `ligne ${i}${tag} ${'x'.repeat(40)}`).join('\n') + '\n'
function repo() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'bob-gros-')))
  dirs.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  writeFileSync(join(dir, 'big.js'), lines(12_000))
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'init')
  return dir
}

describe('gros fichiers : la limite porte sur le diff (chasse 1.4, F11)', () => {
  it('600 Ko, 300 lignes changées : affiché', async () => {
    const dir = repo()
    const text = lines(12_000).replace(/^(ligne \d*7) /gm, '$1! ')
    expect(text.length).toBeGreaterThan(MAX_DIFF_BYTES)
    writeFileSync(join(dir, 'big.js'), text)
    const diff = await new GitChangesReader(run).fileDiff(dir, 'big.js')
    expect(diff.tooLarge).toBeUndefined()
    expect(diff.newText).toBe(text)
  })

  it('600 Ko réécrit en entier : taille et diff dits, « Afficher quand même » le montre', async () => {
    const dir = repo()
    writeFileSync(join(dir, 'big.js'), lines(12_000, 'b'))
    const reader = new GitChangesReader(run)
    const diff = await reader.fileDiff(dir, 'big.js')
    expect(diff).toMatchObject({ tooLarge: true, diffLines: 24_000, forcible: true })
    expect(diff.size).toBeGreaterThan(MAX_DIFF_BYTES)
    const whole = await reader.fileDiff(dir, 'big.js', undefined, undefined, undefined, {
      force: true
    })
    expect(whole.tooLarge).toBeUndefined()
    expect(whole.newText).toBe(lines(12_000, 'b'))
  })

  it('au-delà de la limite dure : jamais affiché, même demandé', async () => {
    const dir = repo()
    writeFileSync(join(dir, 'big.js'), 'z'.repeat(FORCE_DIFF_BYTES + 1))
    const diff = await new GitChangesReader(run).fileDiff(
      dir,
      'big.js',
      undefined,
      undefined,
      undefined,
      {
        force: true
      }
    )
    expect(diff).toMatchObject({ tooLarge: true })
    expect(diff.forcible).toBeUndefined()
  })
})
