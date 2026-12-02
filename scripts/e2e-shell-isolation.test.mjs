import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OMZ_QUIET, isolatedShellEnv, prepareIsolatedShell } from '../e2e/shell-isolation.mjs'

/**
 * Shell des terminaux de l'app essayée, isolé de la configuration de l'utilisateur (fiche 115) :
 * la question de mise à jour d'oh-my-zsh avalait la première frappe de la suite `session`.
 */
describe('shell isolé des e2e', () => {
  it('zsh : ZDOTDIR d’essai, le shell de l’utilisateur gardé, oh-my-zsh silencieux', () => {
    const env = isolatedShellEnv('/t', '/bin/zsh', () => true, 'darwin')
    expect(env).toEqual({ ZDOTDIR: '/t/zdotdir', ...OMZ_QUIET })
    expect(env.DISABLE_AUTO_UPDATE).toBe('true')
    expect(env.DISABLE_UPDATE_PROMPT).toBe('true')
  })

  it('bash ou autre, avec zsh au système : zsh isolé à sa place', () => {
    expect(isolatedShellEnv('/t', '/usr/local/bin/bash', () => true, 'linux')).toEqual({
      SHELL: '/bin/zsh',
      ZDOTDIR: '/t/zdotdir',
      ...OMZ_QUIET
    })
  })

  it('sans zsh (Linux de la CI) : bash sans profil ni rc, sous le nom `bash`', () => {
    const env = isolatedShellEnv('/t', '/bin/bash', () => false, 'linux')
    expect(env.SHELL).toBe('/t/bin/bash')
  })

  it('Windows : rien à isoler, le terminal y lance PowerShell (qui ne lit ni SHELL ni ZDOTDIR)', () => {
    expect(isolatedShellEnv('C:\\t', '', () => false, 'win32')).toEqual({})
  })

  // Le lanceur de bash n'existe que pour un terminal POSIX : sous Windows, il n'est jamais utilisé
  // (environnement vide, ci-dessus) et le bit d'exécution n'y existe pas.
  it.skipIf(process.platform === 'win32')(
    'le dossier d’essai : .zshrc vide, lanceur de bash --noprofile --norc exécutable',
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'bob-shell-iso-'))
      try {
        prepareIsolatedShell(dir)
        expect(readFileSync(join(dir, 'zdotdir', '.zshrc'), 'utf8')).toMatch(/^#/)
        const bash = readFileSync(join(dir, 'bin', 'bash'), 'utf8')
        expect(bash).toMatch(/exec \S*bash --noprofile --norc "\$@"/)
        expect(statSync(join(dir, 'bin', 'bash')).mode & 0o111).not.toBe(0)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  )

  it('NEUTRAL_ENV, passé à chaque app essayée, contient l’isolement', () => {
    const lib = readFileSync(join(import.meta.dirname, '..', 'e2e', 'lib.mjs'), 'utf8')
    const neutral = lib.slice(lib.indexOf('export const NEUTRAL_ENV = {'))
    const body = neutral.slice(0, neutral.indexOf('\n}\n'))
    expect(body).toContain('...SHELL_ISOLATION')
    expect(lib).toMatch(/const SHELL_ISOLATION = isolatedShellEnv\(\s*prepareIsolatedShell\(/)
  })

  it('l’app ne lit aucune de ces variables : rien ne change pour l’utilisateur réel', () => {
    const root = join(import.meta.dirname, '..', 'src')
    const offenders = readdirSync(root, { recursive: true })
      .filter((f) => /\.(ts|tsx|mts)$/.test(f) && !/\.test\./.test(f))
      .filter((f) =>
        /ZDOTDIR|DISABLE_AUTO_UPDATE|DISABLE_UPDATE_PROMPT/.test(
          readFileSync(join(root, f), 'utf8')
        )
      )
    expect(offenders).toEqual([])
  })
})
