import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { OMZ_QUIET } from '../../e2e/shell-isolation.mjs'
import { parseArgs } from './args.mjs'
import { launchEnv, pathNote, pilotShell } from './instance.mjs'

/**
 * Chasse 1.4, I1 : le terminal d'une session pilotée lançait le vrai shell de l'utilisateur, avec
 * ses fichiers de démarrage (`.zshrc`, oh-my-zsh et sa question qui avale une frappe) et son
 * historique réel. Le pilote reprend l'isolement des e2e (`e2e/shell-isolation.mjs`), sauf
 * `--shell-reel`.
 */
const dirs = []
const tempDir = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('shell des sessions pilotées (chasse 1.4, I1)', () => {
  it('environnement : ZDOTDIR d’essai et oh-my-zsh silencieux, le shell gardé', () => {
    const env = launchEnv({ SHELL: '/bin/zsh', PATH: '/bin' }, {}, '/j/shell')
    if (process.platform === 'win32') {
      // Windows : le terminal y lance PowerShell, rien à isoler (`isolatedShellEnv`).
      expect(env.ZDOTDIR).toBeUndefined()
      expect(env.SHELL).toBe('/bin/zsh')
    } else {
      expect(env).toMatchObject({ SHELL: '/bin/zsh', ZDOTDIR: '/j/shell/zdotdir', ...OMZ_QUIET })
    }
  })

  it('le dossier du shell est préparé dans le journal ; --shell-reel l’écarte', () => {
    const journal = tempDir('pilote-journal-')
    const dir = pilotShell(journal, {}, { PATH: '/opt/outils/bin:/usr/bin:/bin' })
    expect(dir).toBe(join(journal, 'shell'))
    expect(readFileSync(join(dir, 'zdotdir', '.zshrc'), 'utf8')).toMatch(/^#/)
    // Le PATH du pilote (celui du terminal de l'utilisateur) reste celui des agents.
    expect(readFileSync(join(dir, 'zdotdir', '.zprofile'), 'utf8')).toContain(
      "export PATH='/opt/outils/bin:/usr/bin:/bin'"
    )
    expect(pilotShell(tempDir('pilote-journal-'), { 'shell-reel': true })).toBeUndefined()
    expect(parseArgs(['lancer', '--shell-reel']).options).toEqual({ 'shell-reel': true })
  })

  it('le lancement passe le shell isolé à Bobine', () => {
    const source = readFileSync(join(import.meta.dirname, 'instance.mjs'), 'utf8')
    expect(source).toMatch(
      /env: launchEnv\(process\.env, options, pilotShell\(journal, options\)\)/
    )
  })

  it.skipIf(!existsSync('/bin/zsh'))(
    'zsh réel : ni .zshrc ni .zprofile de l’utilisateur, historique dans le dossier d’essai',
    () => {
      // Dossier personnel fictif : rien de réel n'est lu ni écrit, même en cas d'échec.
      const home = tempDir('pilote-home-')
      const marker = join(home, 'lu')
      writeFileSync(join(home, '.zshrc'), `print -n zshrc >> '${marker}'\n`)
      writeFileSync(join(home, '.zprofile'), `print -n zprofile >> '${marker}'\n`)
      const journal = tempDir('pilote-journal-')
      const dir = pilotShell(journal, {}, { PATH: `/opt/pilote/bin:/usr/bin:/bin` })
      const env = {
        ...launchEnv({ SHELL: '/bin/zsh', HOME: home, PATH: '/usr/bin:/bin' }, {}, dir),
        HOME: home
      }
      const out = execFileSync(
        '/bin/zsh',
        ['-l', '-i', '-c', 'print -r -- "$HISTFILE"; print -r -- "$PATH"'],
        { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 }
      )
      const [histfile = '', path = ''] = out.trim().split('\n').slice(-2)
      expect(existsSync(marker)).toBe(false)
      expect(histfile.startsWith(join(dir, 'zdotdir'))).toBe(true)
      expect(path.split(':')).toContain('/opt/pilote/bin')
    }
  )
})

describe('agents hors du PATH (recette rc.2, P4)', () => {
  const installed = (paths) => (file) => paths.includes(file)
  // Système explicite : le même essai passe sur Mac, Linux et Windows (CI).
  const unix = (opts, env, exists) => pathNote(opts, env, exists, 'darwin')
  it('sous-shell minimal : une note qui dit --shell-reel, sans toucher au PATH', () => {
    const env = { PATH: '/usr/bin:/bin' }
    const note = unix({}, env, installed(['/opt/homebrew/bin/opencode']))
    expect(note).toContain('bob, opencode introuvables')
    expect(note).toContain('--shell-reel')
    expect(env.PATH).toBe('/usr/bin:/bin')
    expect(unix({}, env, installed(['/usr/bin/bob']))).toContain('opencode introuvable dans')
  })
  it('rien à dire : agents trouvés, --shell-reel ou agent factice', () => {
    const env = { PATH: '/opt/homebrew/bin:/usr/bin' }
    const both = installed(['/opt/homebrew/bin/opencode', '/usr/bin/bob'])
    expect(unix({}, env, both)).toBeUndefined()
    expect(pathNote({ 'shell-reel': true }, { PATH: '/bin' }, () => false)).toBeUndefined()
    expect(pathNote({ 'agent-factice': 'demo' }, { PATH: '/bin' }, () => false)).toBeUndefined()
  })
  it('Windows : PATH découpé par « ; » (C:\\… garde son « : »), commandes en .cmd/.exe de PATHEXT', () => {
    const env = {
      PATH: 'C:\\Windows;C:\\Users\\me\\AppData\\Roaming\\npm',
      PATHEXT: '.COM;.EXE;.CMD'
    }
    const win = (exists) => pathNote({}, env, exists, 'win32')
    const both = installed([
      'C:\\Users\\me\\AppData\\Roaming\\npm\\bob.cmd',
      'C:\\Users\\me\\AppData\\Roaming\\npm\\opencode.exe'
    ])
    expect(win(both)).toBeUndefined()
    expect(win(installed(['C:\\Windows\\bob.cmd']))).toContain('opencode introuvable dans')
  })
})
