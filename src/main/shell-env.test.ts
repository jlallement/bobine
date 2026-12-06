import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyShellEnv,
  extractEnv,
  fallbackShell,
  loginShellEnv,
  mergePath,
  parseWindowsEnv,
  WINDOWS_ENV_SCRIPT
} from './shell-env'
import { LOGIN_SHELL, shellTestHome } from './test-platform'

const M = '__BOBINE_ENV__'

describe('shell-env', () => {
  // Vrais shells de connexion (`-ilc`, `-lc`, repli zsh) : sans la configuration de l'utilisateur.
  beforeEach(() => {
    for (const [name, value] of Object.entries(shellTestHome())) vi.stubEnv(name, value)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.runIf(LOGIN_SHELL)(
    'les shells de ces essais lisent le dossier personnel d’essai, jamais le vrai',
    async () => {
      const home = process.env['HOME'] ?? ''
      expect(home).not.toBe(userInfo().homedir)
      // Piège dans le dossier d'essai : le shell de connexion le lit, donc pas celui de l'utilisateur.
      writeFileSync(join(home, '.profile'), `touch '${join(home, 'lu')}'\n`)
      await loginShellEnv('/bin/sh')
      expect(existsSync(join(home, 'lu'))).toBe(true)
    }
  )

  it('extrait les variables malgré le bruit des fichiers rc ; vides omises', () => {
    const stdout =
      '[oh-my-zsh] Insecure completion-dependent directories detected\n' +
      `${M}/opt/homebrew/bin:/usr/bin${M}/Users/x/.cfg${M}${M}END\n(prompt)`
    expect(extractEnv(stdout)).toEqual({
      PATH: '/opt/homebrew/bin:/usr/bin',
      XDG_CONFIG_HOME: '/Users/x/.cfg'
    })
    expect(extractEnv('rien ici')).toEqual({})
  })

  it('fusionne : ordre du shell d’abord, puis le reste, sans doublon', () => {
    expect(mergePath('/opt/homebrew/bin:/usr/bin', '/usr/bin:/bin')).toBe(
      '/opt/homebrew/bin:/usr/bin:/bin'
    )
    expect(mergePath(undefined, '/usr/bin:/bin')).toBe('/usr/bin:/bin')
  })

  it('applique : PATH fusionné, XDG du shell seulement s’il manque', () => {
    const env: NodeJS.ProcessEnv = { PATH: '/usr/bin', XDG_DATA_HOME: '/deja' }
    applyShellEnv(
      { PATH: '/opt/homebrew/bin', XDG_CONFIG_HOME: '/cfg', XDG_DATA_HOME: '/autre' },
      env
    )
    expect(env).toEqual({
      PATH: '/opt/homebrew/bin:/usr/bin',
      XDG_CONFIG_HOME: '/cfg',
      XDG_DATA_HOME: '/deja'
    })
  })

  // Shell de connexion : Unix seulement ; sous Windows, `readUserEnv` lit les variables enregistrées.
  it.runIf(LOGIN_SHELL)('récupère les variables depuis un vrai shell', async () => {
    const result = await loginShellEnv('/bin/sh')
    expect(result.values.PATH).toContain('/usr/bin')
    expect(result.problem).toBeUndefined()
  })

  it.runIf(LOGIN_SHELL)('shell introuvable : repli (fiche 253)', async () => {
    const missing = await loginShellEnv('/nexiste/pas', 5000, 'linux')
    expect(missing.values.PATH).toContain('/usr/bin')
    expect(missing.fallbackFrom).toContain('/nexiste/pas')
  })

  it.runIf(LOGIN_SHELL)('shell trop lent (fiche 043) : arrêté au délai, problème dit', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'shell-'))
    const slow = join(dir, 'sh')
    // Comme un shell interactif, il ignore SIGTERM : arrêté quand même, et sans repli (fiche 253).
    // Il dormirait 30 s, plus que le délai de l'essai : attendre sa sortie au lieu de l'arrêter
    // ferait échouer l'essai. Pas de borne en temps écoulé, qui s'étire sous la charge (chasse 1.4).
    const pidFile = join(dir, 'pid')
    writeFileSync(slow, `#!/bin/sh\necho $$ > '${pidFile}'\ntrap '' TERM\nsleep 30\n`)
    chmodSync(slow, 0o755)
    const result = await loginShellEnv(slow, 200)
    expect(result.values).toEqual({})
    expect(result.problem).toContain('n’a pas répondu')
    expect(result.fallbackFrom).toBeUndefined()
    // Arrêté, pas seulement abandonné : le shell ne vit plus (condition attendue, pas un délai).
    // Sous charge, il peut être tué avant d'avoir écrit son pid (revue M2, fiche 326) : sans
    // fichier, rien n'a tourné, c'est la preuve qu'il est mort.
    const alive = () => {
      if (!existsSync(pidFile)) return false
      try {
        process.kill(Number(readFileSync(pidFile, 'utf8')), 0)
        return true
      } catch {
        return false
      }
    }
    await vi.waitFor(() => expect(alive()).toBe(false), { timeout: 10_000 })
  })

  describe('shells qui ne s’y prêtent pas (fiche 253)', () => {
    /** Shell factice `name` dans un dossier jetable : `body` reçoit `-ilc` et la commande. */
    function fakeShell(name: string, body: string): string {
      const file = join(mkdtempSync(join(tmpdir(), 'shell-')), name)
      writeFileSync(file, `#!/bin/sh\n${body}\n`)
      chmodSync(file, 0o755)
      return file
    }

    it.runIf(LOGIN_SHELL)(
      'un fichier rc qui lit l’entrée ne fait pas attendre le délai',
      async () => {
        // `read` bloque tant que l'entrée reste ouverte : avec stdin sur /dev/null, il finit aussitôt.
        // Bloqué, il irait jusqu'au délai : `problem` le dirait. Délai large et pas de borne en
        // temps écoulé : la charge de la machine ne fait pas échouer l'essai (chasse 1.4).
        const reader = fakeShell('sh', 'read answer\nexec /bin/sh -c "$2"')
        const result = await loginShellEnv(reader, 10_000)
        expect(result.problem).toBeUndefined()
        expect(result.values.PATH).toContain('/usr/bin')
      }
    )

    it.runIf(LOGIN_SHELL)(
      'shell qui refuse `-ilc` (comme tcsh) : repli, et le journal le dit',
      async () => {
        const refusing = fakeShell('mysh', 'echo "Unknown option: \\`-lc\'" >&2\nexit 1')
        const result = await loginShellEnv(refusing, 5000, 'linux')
        expect(result.problem).toBeUndefined()
        expect(result.values.PATH).toContain('/usr/bin')
        expect(result.fallbackFrom).toBe(`${refusing} (${refusing} : Unknown option: \`-lc')`)
      }
    )

    it.runIf(LOGIN_SHELL)(
      'PATH rendu sans être développé (`$PATH`, comme nushell) : rejeté, repli',
      async () => {
        const literal = fakeShell('mysh', `printf '%s' '${M}$PATH${M.repeat(6)}${M}END'`)
        const result = await loginShellEnv(literal, 5000, 'linux')
        expect(result.values.PATH).toContain('/usr/bin')
        expect(result.values.PATH).not.toContain('$')
        expect(result.fallbackFrom).toContain('PATH')
      }
    )

    it.runIf(LOGIN_SHELL)(
      'shell non POSIX connu (tcsh, nu…) : jamais lancé, repli direct',
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'shell-'))
        const witness = join(dir, 'lance')
        const tcsh = join(dir, 'tcsh')
        writeFileSync(tcsh, `#!/bin/sh\ntouch '${witness}'\nexit 1\n`)
        chmodSync(tcsh, 0o755)
        const result = await loginShellEnv(tcsh, 5000, 'linux')
        expect(result.values.PATH).toContain('/usr/bin')
        expect(result.fallbackFrom).toBe(`${tcsh} (non POSIX)`)
        expect(existsSync(witness)).toBe(false)
      }
    )

    it('repli : zsh de connexion interactif sous macOS, sh de connexion ailleurs', () => {
      expect(fallbackShell('darwin')).toEqual({ file: '/bin/zsh', flags: '-ilc' })
      expect(fallbackShell('linux')).toEqual({ file: '/bin/sh', flags: '-lc' })
    })
  })
})

describe('environnement sous Windows (fiche 229)', () => {
  it('PATH fusionné sur `;`, sans casse ni `\\` final en double, sous la clé `Path`', () => {
    expect(
      mergePath('C:\\Windows;C:\\Users\\a\\AppData\\Roaming\\npm', 'c:\\windows\\;D:\\x', 'windows')
    ).toBe('C:\\Windows;C:\\Users\\a\\AppData\\Roaming\\npm;D:\\x')
    const env: NodeJS.ProcessEnv = { Path: 'C:\\Windows' }
    applyShellEnv({ PATH: 'C:\\npm' }, env, 'windows')
    expect(env).toEqual({ Path: 'C:\\npm;C:\\Windows' })
  })

  it('variables enregistrées lues en JSON ; vides et sortie illisible ignorées', () => {
    expect(
      parseWindowsEnv('{"PATH":"C:\\\\a;C:\\\\b","HTTPS_PROXY":"","XDG_CONFIG_HOME":null}')
    ).toEqual({
      PATH: 'C:\\a;C:\\b'
    })
    expect(parseWindowsEnv('oups')).toEqual({})
    // Script constant : seulement les variables connues, rien de l’extérieur.
    expect(WINDOWS_ENV_SCRIPT).toContain("'PATH','XDG_CONFIG_HOME'")
    expect(WINDOWS_ENV_SCRIPT).toContain("GetEnvironmentVariable($n,'User')")
  })
})
