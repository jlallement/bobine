import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as installed from '../e2e/packaged-installed.mjs'
import {
  ISOLATED_PROBE,
  OMZ_QUIET,
  SHELL_WITNESS,
  isolatedShellEnv,
  prepareIsolatedShell
} from '../e2e/shell-isolation.mjs'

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
        const zshrc = readFileSync(join(dir, 'zdotdir', '.zshrc'), 'utf8')
        expect(zshrc).toMatch(/^#/)
        expect(zshrc).toContain(`export ${SHELL_WITNESS.name}=${SHELL_WITNESS.value}`)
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
      // Chemins relatifs en `/` sur tous les systèmes (Windows les rend en `\`).
      .map((f) => f.split(sep).join('/'))
      // `test-platform.ts` : outils des essais unitaires (`shellTestHome`), hors de l'app.
      .filter((f) => /\.(ts|tsx|mts)$/.test(f) && !/\.test\.|(^|\/)test-platform\.ts$/.test(f))
      .filter((f) =>
        /ZDOTDIR|DISABLE_AUTO_UPDATE|DISABLE_UPDATE_PROMPT|BOBINE_E2E_SHELL/.test(
          readFileSync(join(root, f), 'utf8')
        )
      )
    expect(offenders).toEqual([])
  })

  it('la commande d’essai du terminal : le témoin à l’écran, jamais dans la ligne tapée', () => {
    expect(ISOLATED_PROBE.command).toBe('echo bob-$((6*7))-$BOBINE_E2E_SHELL\r')
    expect(ISOLATED_PROBE.command).not.toContain(ISOLATED_PROBE.expected)
  })

  it('les essais de l’app packagée (Mac, Linux, Windows) lancent l’app dans le shell isolé', () => {
    const read = (f) => readFileSync(join(import.meta.dirname, '..', 'e2e', f), 'utf8')
    const mac = read('packaged.mjs')
    expect(mac).toMatch(/const SHELL_ISOLATION = isolatedShellEnv\(\s*prepareIsolatedShell\(/)
    expect(mac).toMatch(/BOBINE_UPDATE_CHECK: 'off',\s*\.\.\.SHELL_ISOLATION,\s*\.\.\.extraEnv/)
    expect(mac).toContain('JSON.stringify(ISOLATED_PROBE.command)')
    const other = read('packaged-installed.mjs')
    expect(other).toMatch(/const shellEnv = isolatedShellEnv\(\s*prepareIsolatedShell\(/)
    expect(other).toMatch(/BOBINE_DEFAULT_WORKSPACE: workspace,\s*\.\.\.shellEnv/)
    // L'essai du paquet en CI passe sa fixture par le PATH, plus par un `.zshrc` dans HOME.
    expect(read('packaged-ci.mjs')).not.toMatch(/ZDOTDIR|\.zshrc/)
  })

  it('packaged-installed.mjs (autonome) garde une copie identique de l’isolement', () => {
    expect(installed.OMZ_QUIET).toEqual(OMZ_QUIET)
    expect(installed.SHELL_WITNESS).toEqual(SHELL_WITNESS)
    expect(installed.ISOLATED_PROBE).toEqual(ISOLATED_PROBE)
    expect(installed.terminalProbe('linux')).toEqual(ISOLATED_PROBE)
    for (const [shell, zsh, platform] of [
      ['/bin/zsh', true, 'darwin'],
      ['/usr/local/bin/bash', true, 'linux'],
      ['/bin/bash', false, 'linux'],
      [undefined, false, 'linux'],
      ['', false, 'win32']
    ]) {
      expect(installed.isolatedShellEnv('/t', shell, () => zsh, platform)).toEqual(
        isolatedShellEnv('/t', shell, () => zsh, platform)
      )
    }
    const a = mkdtempSync(join(tmpdir(), 'bob-shell-a-'))
    const b = mkdtempSync(join(tmpdir(), 'bob-shell-b-'))
    try {
      prepareIsolatedShell(a, { path: "/opt/l'outil/bin:/usr/bin" })
      installed.prepareIsolatedShell(b, { path: "/opt/l'outil/bin:/usr/bin" })
      for (const f of ['zdotdir/.zshrc', 'zdotdir/.zprofile', 'bin/bash']) {
        expect(readFileSync(join(b, f), 'utf8')).toBe(readFileSync(join(a, f), 'utf8'))
      }
    } finally {
      rmSync(a, { recursive: true, force: true })
      rmSync(b, { recursive: true, force: true })
    }
  })
})

/**
 * Preuve sur de vrais shells : un dossier personnel piégé (fictif, à la place du vrai) dont chaque
 * fichier de démarrage écrit un marqueur. Témoin d'abord : sans isolement, le shell le lit (le
 * piège marche) ; avec l'isolement des essais, rien n'est lu et le témoin du shell isolé est là.
 * Aucun fichier réel de l'utilisateur n'est lu ni écrit.
 */
describe.skipIf(process.platform === 'win32')('shell isolé : un dossier personnel piégé', () => {
  const STARTUP = [
    '.zshenv',
    '.zprofile',
    '.zshrc',
    '.zlogin',
    '.profile',
    '.bash_profile',
    '.bashrc'
  ]

  /** Dossier personnel fictif ; `lu` y reçoit le nom de chaque fichier de démarrage lu. */
  function trappedHome() {
    const home = mkdtempSync(join(tmpdir(), 'bob-shell-trap-'))
    for (const f of STARTUP) writeFileSync(join(home, f), `printf '%s ' '${f}' >> '${home}/lu'\n`)
    return home
  }

  /** Lance `file` en shell de connexion interactif, comme le terminal de l'app (`-l`, `-i`). */
  function run(file, env) {
    return execFileSync(file, ['-l', '-i', '-c', `printf '%s' "$${SHELL_WITNESS.name}"`], {
      env: { PATH: '/usr/bin:/bin', ...env },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10_000
    })
  }

  const readTrap = (home) =>
    existsSync(join(home, 'lu')) ? readFileSync(join(home, 'lu'), 'utf8') : ''

  /** Piège vérifié sans isolement (`control`), puis isolement : rien lu, témoin présent. */
  function prove(shell, control, isolated) {
    const home = trappedHome()
    const dir = mkdtempSync(join(tmpdir(), 'bob-shell-iso-'))
    try {
      run(shell, { HOME: home })
      expect(readTrap(home)).toContain(control)
      writeFileSync(join(home, 'lu'), '')
      prepareIsolatedShell(dir)
      const env = isolated(dir)
      const out = run(env.SHELL ?? shell, { HOME: home, ...env })
      expect(readTrap(home)).toBe('')
      expect(out.trim().endsWith(SHELL_WITNESS.value)).toBe(true)
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it.skipIf(!existsSync('/bin/zsh'))('zsh : ni .zshenv, ni .zprofile, ni .zshrc lus', () => {
    prove('/bin/zsh', '.zshrc', (dir) => isolatedShellEnv(dir, '/bin/zsh'))
  })

  it.skipIf(!existsSync('/bin/bash'))(
    'bash, sans zsh au système : ni .bash_profile, ni .profile, ni .bashrc lus',
    () => {
      prove('/bin/bash', '.bash_profile', (dir) =>
        isolatedShellEnv(dir, '/bin/bash', () => false, 'linux')
      )
    }
  )
})
