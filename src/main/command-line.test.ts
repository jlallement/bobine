import { execFileSync } from 'node:child_process'
import { initI18n } from './i18n'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMAND_MARKER, CommandLine, commandScript, nodeCommandLineIo } from './command-line'
import { parseLaunchArgs } from './launch-request'
import { POSIX_SHELL } from './test-platform'

function setup(options: { systemWritable: boolean; path?: string }) {
  const root = mkdtempSync(join(tmpdir(), 'bobine-cmd-'))
  const system = join(root, 'usr-local-bin')
  const home = join(root, 'home')
  if (options.systemWritable) mkdirSync(system)
  mkdirSync(home)
  const line = new CommandLine({
    io: nodeCommandLineIo(),
    launcher: () => ({ bundle: '/Applications/Bobine.app' }),
    home,
    systemBin: system,
    pathEnv: () => options.path ?? ''
  })
  return { root, system, home, line }
}

initI18n('fr')

// Commande `bobine` en `sh` : masquée sous Windows (POSIX_SHELL).
describe.runIf(POSIX_SHELL)('commandScript', () => {
  it('macOS : relance par open -n -a avec le dossier résolu', () => {
    const script = commandScript({ bundle: "/Applications/L'app.app" })
    expect(script).toContain(COMMAND_MARKER)
    expect(script).toContain(`open -n -a '/Applications/L'\\''app.app' --args "$dir" -- "$*"`)
    expect(script).toContain('pwd -P')
  })
  it('sources ou Linux : appelle le binaire, détaché', () => {
    const script = commandScript({ binary: '/opt/Bobine/bobine' })
    expect(script).toContain(`'/opt/Bobine/bobine' "$dir" -- "$*" >/dev/null 2>&1 &`)
  })
  it('un message qui commence par « - » reste un message (fiche 196, relecture)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bobine-sh-'))
    const fake = join(dir, 'app')
    writeFileSync(fake, '#!/bin/sh\nprintf "%s\\n" "$@"\n', { mode: 0o755 })
    const file = join(dir, 'bobine')
    writeFileSync(file, commandScript({ binary: fake }).replaceAll(' >/dev/null 2>&1 &', ''))
    const args = execFileSync('sh', [file, dir, '-v', 'corrige'], { encoding: 'utf8' })
      .trim()
      .split('\n')
    expect(parseLaunchArgs(args.slice(0), '/w')).toEqual({
      folder: realpathSync(dir),
      message: '-v corrige'
    })
  })
  it('est du sh valide, et refuse un dossier absent', () => {
    const script = commandScript({ bundle: '/Applications/Bobine.app' })
    const file = join(mkdtempSync(join(tmpdir(), 'bobine-sh-')), 'bobine')
    writeFileSync(file, script)
    execFileSync('sh', ['-n', file])
    expect(() => execFileSync('sh', [file, '/inexistant-bobine'], { stdio: 'pipe' })).toThrow()
  })
})

/** Lance le script `bobine` (lanceur « binaire » qui note ses arguments) ; rend les arguments reçus. */
function runScript(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}): string[] {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'bobine-run-')))
  const log = join(dir, 'args.txt')
  const fake = join(dir, 'app')
  writeFileSync(fake, `#!/bin/sh\nfor a in "$@"; do printf '[%s]' "$a"; done > '${log}'\n`, {
    mode: 0o755
  })
  const file = join(dir, 'bobine')
  writeFileSync(file, commandScript({ binary: fake }).replaceAll(' >/dev/null 2>&1 &', ''))
  const { CDPATH: _ignored, ...base } = process.env
  execFileSync('sh', [file, ...args], { cwd, env: { ...base, ...env }, stdio: 'pipe' })
  return (readFileSync(log, 'utf8').match(/\[([^\]]*)\]/g) ?? []).map((a) => a.slice(1, -1))
}

// Fiche 302 : le dossier reçu par l'app est celui que l'utilisateur désigne, tel quel résolu.
describe.runIf(POSIX_SHELL)('commande bobine : dossier résolu (fiche 302)', () => {
  const base = () => realpathSync(mkdtempSync(join(tmpdir(), 'bobine-dir-')))
  it('chemin absolu, relatif, avec espaces, « . » et message', () => {
    const root = base()
    mkdirSync(join(root, 'mon projet', 'sous'), { recursive: true })
    expect(runScript('/', [join(root, 'mon projet')])).toEqual([join(root, 'mon projet')])
    expect(runScript(root, ['mon projet'])).toEqual([join(root, 'mon projet')])
    expect(runScript(join(root, 'mon projet'), ['.'])).toEqual([join(root, 'mon projet')])
    expect(runScript(join(root, 'mon projet'), ['sous/..'])).toEqual([join(root, 'mon projet')])
    expect(runScript(root, ['mon projet', 'corrige', 'le test'])).toEqual([
      join(root, 'mon projet'),
      '--',
      'corrige le test'
    ])
  })
  it('lien symbolique : le dossier réel (pwd -P)', () => {
    const root = base()
    mkdirSync(join(root, 'vrai'))
    symlinkSync(join(root, 'vrai'), join(root, 'lien'))
    expect(runScript(root, ['lien'])).toEqual([join(root, 'vrai')])
  })
  it('CDPATH exporté : ./projet, pas le projet de CDPATH, et sur une seule ligne', () => {
    const root = base()
    mkdirSync(join(root, 'ici', 'projet'), { recursive: true })
    mkdirSync(join(root, 'ailleurs', 'projet'), { recursive: true })
    expect(runScript(join(root, 'ici'), ['projet'], { CDPATH: join(root, 'ailleurs') })).toEqual([
      join(root, 'ici', 'projet')
    ])
    // Sans dossier du même nom ici, rien de CDPATH non plus : « n'est pas un dossier ».
    expect(() => runScript(root, ['projet'], { CDPATH: join(root, 'ailleurs') })).toThrow()
  })
  it('dossier dont le nom commence par « - » (ou « - » seul) : un dossier, pas une option', () => {
    const root = base()
    mkdirSync(join(root, '-P'))
    mkdirSync(join(root, '-'))
    mkdirSync(join(root, 'autre'))
    const inRoot = join(root, 'autre', '..')
    expect(runScript(inRoot, ['-P'])).toEqual([join(root, '-P')])
    expect(runScript(inRoot, ['-'], { OLDPWD: join(root, 'autre') })).toEqual([join(root, '-')])
  })
})

// Commande `bobine` en `sh` : masquée sous Windows (POSIX_SHELL).
describe.runIf(POSIX_SHELL)('CommandLine', () => {
  it('installe dans le dossier système quand on peut y écrire', () => {
    const { system, line } = setup({ systemWritable: true, path: '/usr/bin' })
    const status = line.install()
    expect(status.path).toBe(join(system, 'bobine'))
    expect(status.current).toBe(true)
    expect(statSync(join(system, 'bobine')).mode & 0o111).not.toBe(0)
    expect(status.inPath).toBe(false)
  })
  it('sinon dans ~/.local/bin, et dit si le PATH le contient', () => {
    const { home, line } = setup({ systemWritable: false })
    const status = line.install()
    expect(status.path).toBe(join(home, '.local', 'bin', 'bobine'))
    expect(status.inPath).toBe(false)
    const withPath = setup({ systemWritable: false })
    const inPath = new CommandLine({
      launcher: () => ({ bundle: '/Applications/Bobine.app' }),
      home: withPath.home,
      systemBin: withPath.system,
      pathEnv: () => `/usr/bin:${join(withPath.home, '.local', 'bin')}`
    })
    expect(inPath.install().inPath).toBe(true)
  })
  it('désinstalle, et ne touche pas à un bobine qui n’est pas le sien', () => {
    const { system, line } = setup({ systemWritable: true })
    writeFileSync(join(system, 'bobine'), '#!/bin/sh\necho autre\n')
    expect(() => line.install()).toThrow('n’a pas été installé par Bobine')
    expect(line.uninstall().path).toBeUndefined()
    expect(readFileSync(join(system, 'bobine'), 'utf8')).toContain('autre')
    writeFileSync(join(system, 'bobine'), '')
    rmOurs(line, system)
  })
  it('signale un script périmé (app déplacée)', () => {
    const { system, home, line } = setup({ systemWritable: true })
    line.install()
    const moved = new CommandLine({
      launcher: () => ({ bundle: '/Users/moi/Applications/Bobine.app' }),
      home,
      systemBin: system
    })
    expect(moved.status().current).toBe(false)
    expect(moved.install().current).toBe(true)
    expect(moved.uninstall().path).toBeUndefined()
    expect(existsSync(join(system, 'bobine'))).toBe(false)
  })
})

function rmOurs(line: CommandLine, system: string): void {
  writeFileSync(join(system, 'bobine'), `${COMMAND_MARKER}\n`)
  line.uninstall()
  expect(existsSync(join(system, 'bobine'))).toBe(false)
}
