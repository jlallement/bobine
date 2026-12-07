import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PYTHON_MODULES } from '@shared/office-skills'
import {
  CHECK_PROGRAM,
  checkTools,
  findOnPath,
  machineHasPython,
  parsePythonReport,
  pythonVersionOf,
  runPython,
  sameNameSkill,
  toolsPaths,
  type RunPython
} from './tools'
import { POSIX_MODES } from '../test-platform'

const made: string[] = []
const temp = (prefix: string): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  made.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const ALL_FOUND = Object.fromEntries(PYTHON_MODULES.map((m) => [m.module, true]))
const report = (version: number[], found: Record<string, boolean> = ALL_FOUND) =>
  JSON.stringify({ version, found })

/** Exécutable factice : un script shell. */
function executable(path: string, body = 'exit 0'): string {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, `#!/bin/sh\n${body}\n`)
  chmodSync(path, 0o755)
  return path
}

/** Dossier d'outils : un `python` dédié (fichier), et les bibliothèques Node si demandé. */
function tools(options: { python?: boolean; nodeModules?: boolean } = {}) {
  const paths = toolsPaths(join(temp('office-tools-'), 'office-tools'))
  if (options.python) executable(paths.python)
  if (options.nodeModules) {
    for (const name of ['docx', 'pptxgenjs']) {
      mkdirSync(join(paths.nodeModules, name), { recursive: true })
      writeFileSync(join(paths.nodeModules, name, 'package.json'), '{}')
    }
  }
  return paths
}

/** `PATH` avec `node` et `npm` (ou rien). */
const nodePath = (): string => {
  const bin = temp('bin-')
  executable(join(bin, 'node'))
  executable(join(bin, 'npm'))
  return bin
}

const noLibreOffice = '/nulle-part/soffice'

describe('lecture de la sortie du Python dédié (fiche 296)', () => {
  it('lue comme des données : forme attendue seulement', () => {
    expect(parsePythonReport(report([3, 13, 1]))).toEqual({
      version: [3, 13, 1],
      found: ALL_FOUND
    })
    expect(parsePythonReport('pas du JSON')).toBeUndefined()
    expect(
      parsePythonReport(JSON.stringify({ version: [3, 13], found: ALL_FOUND }))
    ).toBeUndefined()
    expect(parsePythonReport(JSON.stringify({ version: ['3', 13, 1], found: ALL_FOUND }))).toBe(
      undefined
    )
    expect(parsePythonReport(JSON.stringify({ version: [3, 13, 1], found: {} }))).toBeUndefined()
    expect(
      parsePythonReport(
        JSON.stringify({ version: [3, 13, 1], found: { ...ALL_FOUND, PIL: 'oui' } })
      )
    ).toBeUndefined()
    expect(parsePythonReport('null')).toBeUndefined()
  })

  it('le programme cherche les modules par `find_spec`, sans les importer, sans `site`', () => {
    expect(CHECK_PROGRAM).toContain('importlib.util.find_spec(m)')
    expect(CHECK_PROGRAM).not.toMatch(/\bimport (openpyxl|pandas|lxml|PIL|pptx)\b/)
    expect(CHECK_PROGRAM).not.toContain('__import__')
    expect(CHECK_PROGRAM).not.toContain('import_module')
  })
})

describe.skipIf(!POSIX_MODES)('lancement du Python dédié (fiche 296)', () => {
  it('une fois, sans shell, isolé (`-I -S`), dossier courant donné, environnement réduit', async () => {
    const dir = temp('python-')
    const log = join(dir, 'appel.txt')
    const python = executable(
      join(dir, 'python'),
      `printf '%s\\n' "$@" > "${log}"; pwd >> "${log}"; env >> "${log}"; echo '${report([3, 12, 4])}'`
    )
    const cwd = temp('courant-')
    process.env['PYTHONPATH'] = '/piege'
    try {
      const out = await runPython(cwd)(python)
      expect(parsePythonReport(out ?? '')?.version).toEqual([3, 12, 4])
    } finally {
      delete process.env['PYTHONPATH']
    }
    const lines = readFileSync(log, 'utf8').split('\n')
    expect(lines.slice(0, 3)).toEqual(['-I', '-S', '-c'])
    expect(lines).toContain(cwd)
    expect(lines.some((l) => l.startsWith('PYTHONPATH='))).toBe(false)
    expect(lines.some((l) => l.startsWith('HOME='))).toBe(false)
  })

  it('trop lent : abandonné au délai, rien rendu', async () => {
    // Horloge factice dès le départ (le lancement ne dépend d'aucun minuteur) : pas rendu à 199 ms,
    // rendu à 200 ms tout juste — preuve que c'est ce délai qui l'arrête, et que la charge de la
    // machine ne peut pas étirer (chasse 1.4, fiche 326). `exec` : le pid noté est celui du
    // `sleep`, qu'on vérifie mort à la fin (pas d'orphelin qui dort 120 s).
    const dir = temp('python-')
    const pidFile = join(dir, 'pid')
    const python = executable(join(dir, 'python'), `echo $$ > "${pidFile}"; exec sleep 120`)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let pid: number | undefined
    try {
      let out: string | undefined | 'en attente' = 'en attente'
      const checking = runPython(temp('courant-'), 200)(python).then((value) => (out = value))
      // Attente du lancement sans `vi.waitFor`, qui avancerait l'horloge factice.
      while (!(existsSync(pidFile) && readFileSync(pidFile, 'utf8').endsWith('\n'))) {
        await new Promise((resolve) => setImmediate(resolve))
      }
      pid = Number(readFileSync(pidFile, 'utf8'))
      await vi.advanceTimersByTimeAsync(199)
      expect(out).toBe('en attente')
      await vi.advanceTimersByTimeAsync(1)
      expect(out).toBeUndefined()
      await checking
      // `SIGKILL` au délai : le `sleep` lui-même est mort.
      vi.useRealTimers()
      const target = pid
      await vi.waitFor(() => expect(() => process.kill(target, 0)).toThrow())
      // Mort : son numéro peut déjà être à un autre processus, plus rien à lui envoyer.
      pid = undefined
    } finally {
      vi.useRealTimers()
      if (pid !== undefined) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // Déjà mort.
        }
      }
    }
  })

  it('bavard au-delà de la borne, ou en échec : rien rendu', async () => {
    const dir = temp('python-')
    const loud = executable(join(dir, 'bavard'), 'head -c 20000 /dev/zero | tr "\\0" "a"')
    expect(await runPython(dir)(loud)).toBeUndefined()
    const failing = executable(join(dir, 'echec'), 'exit 3')
    expect(await runPython(dir)(failing)).toBeUndefined()
  })
})

describe.skipIf(!POSIX_MODES)('vérification des outils (fiche 296)', () => {
  it('outils complets : prêts, version de Python ; le Python dédié lancé une fois', async () => {
    const paths = tools({ python: true, nodeModules: true })
    const run = vi.fn<RunPython>(async () => report([3, 13, 2]))
    const result = await checkTools({
      paths,
      path: nodePath(),
      run,
      libreOfficeApp: noLibreOffice
    })
    expect(result.tools).toEqual({ state: 'ready', pythonVersion: '3.13' })
    expect(result).toMatchObject({ node: true, nodeModules: true })
    expect(result.soffice).toBeUndefined()
    expect(run).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledWith(paths.python)
  })

  it('partiels : les modules absents par le nom de leur paquet, et ceux de Node si Node est là', async () => {
    const paths = tools({ python: true })
    const found = { ...ALL_FOUND, pptx: false, PIL: false }
    const result = await checkTools({
      paths,
      path: nodePath(),
      run: async () => report([3, 11, 0], found),
      libreOfficeApp: noLibreOffice
    })
    expect(result.tools).toEqual({
      state: 'missing',
      missing: ['python-pptx', 'pillow', 'docx', 'pptxgenjs']
    })
  })

  it('`node` sans `npm` : comme sans Node (la commande ne pourrait pas poser ses bibliothèques)', async () => {
    const paths = tools({ python: true })
    const bin = temp('bin-')
    executable(join(bin, 'node'))
    const result = await checkTools({
      paths,
      path: bin,
      run: async () => report([3, 14, 0]),
      libreOfficeApp: noLibreOffice
    })
    expect(result).toMatchObject({ node: false, nodeModules: false })
    expect(result.tools.state).toBe('ready')
  })

  it('sans Node : prêts sans ses bibliothèques, ni `node` ni `npm` exigés', async () => {
    const paths = tools({ python: true })
    const result = await checkTools({
      paths,
      path: '/nulle-part',
      run: async () => report([3, 14, 0]),
      libreOfficeApp: noLibreOffice
    })
    expect(result).toMatchObject({ node: false, nodeModules: false })
    expect(result.tools.state).toBe('ready')
  })

  it('Python dédié absent : tout manque si un Python de la machine existe, sinon « introuvable »', async () => {
    const paths = tools()
    const run = vi.fn<RunPython>()
    const withPython = await checkTools({
      paths,
      path: '/nulle-part',
      run,
      hasMachinePython: () => true,
      libreOfficeApp: noLibreOffice
    })
    expect(withPython.tools).toEqual({
      state: 'missing',
      missing: PYTHON_MODULES.map((m) => m.package)
    })
    const without = await checkTools({
      paths,
      path: '/nulle-part',
      run,
      hasMachinePython: () => false,
      libreOfficeApp: noLibreOffice
    })
    expect(without.tools).toEqual({ state: 'noPython' })
    expect(run).not.toHaveBeenCalled()
  })

  it('Python dédié cassé (lien vers un Python disparu) : jamais lancé, état « manquants »', async () => {
    const paths = tools()
    mkdirSync(join(paths.python, '..'), { recursive: true })
    symlinkSync('/Library/Frameworks/Python.framework/Versions/3.99/bin/python3', paths.python)
    const run = vi.fn<RunPython>()
    const result = await checkTools({
      paths,
      path: '/nulle-part',
      run,
      hasMachinePython: () => true,
      libreOfficeApp: noLibreOffice
    })
    expect(run).not.toHaveBeenCalled()
    expect(result.tools.state).toBe('missing')
  })

  it('Python dédié muet, trop lent ou trop ancien : comme absent', async () => {
    const paths = tools({ python: true })
    for (const out of [undefined, 'bruit', report([3, 9, 6])]) {
      const result = await checkTools({
        paths,
        path: '/nulle-part',
        run: async () => out,
        hasMachinePython: () => false,
        libreOfficeApp: noLibreOffice
      })
      expect(result.tools).toEqual({ state: 'noPython' })
    }
  })

  it('LibreOffice : celui des Applications, sinon `soffice` dans le PATH ; jamais lancé', async () => {
    const paths = tools({ python: true })
    const app = executable(join(temp('lo-'), 'soffice'), 'echo lancé > /dev/null; exit 9')
    const fromApp = await checkTools({
      paths,
      path: '/nulle-part',
      run: async () => report([3, 13, 0]),
      libreOfficeApp: app
    })
    expect(fromApp.soffice).toBe(app)
    const bin = temp('bin-')
    executable(join(bin, 'soffice'))
    const fromPath = await checkTools({
      paths,
      path: bin,
      run: async () => report([3, 13, 0]),
      libreOfficeApp: noLibreOffice
    })
    expect(fromPath.soffice).toBe(join(bin, 'soffice'))
  })
})

describe.skipIf(!POSIX_MODES)('Python de la machine, sans le lancer (fiche 296, R16)', () => {
  it('version lue dans le vrai chemin ; inconnue pour un relais ; Python d’Apple écarté', () => {
    const dir = temp('py-')
    const candidate = executable(join(dir, 'python3'))
    expect(
      pythonVersionOf(candidate, () => '/opt/homebrew/Cellar/python@3.13/bin/python3.13')
    ).toBe('3.13')
    expect(
      pythonVersionOf(
        candidate,
        () => '/Library/Frameworks/Python.framework/Versions/3.12/bin/python3'
      )
    ).toBe('3.12')
    expect(pythonVersionOf(candidate, () => join(dir, 'shims', 'python3'))).toBeNull()
    expect(
      pythonVersionOf(candidate, () => '/Library/Developer/CommandLineTools/usr/bin/python3')
    ).toBeUndefined()
    expect(pythonVersionOf(join(dir, 'absent'))).toBeUndefined()
  })

  it('celui de la commande : le premier `python3` du PATH (Terminal), jamais lancé', () => {
    const first = temp('premier-')
    const second = temp('second-')
    executable(join(first, 'python3'), 'echo lancé > "$0.lance"')
    executable(join(second, 'python3'))
    const seen: string[] = []
    const versionOf = (v: Record<string, string | null>) => (candidate: string) => {
      seen.push(candidate)
      return v[candidate]
    }
    const path = `relatif:${first}:${second}`
    const p1 = join(first, 'python3')
    const p2 = join(second, 'python3')
    expect(machineHasPython(path, versionOf({ [p1]: '3.12', [p2]: '3.9' }))).toBe(true)
    // Le premier décide, même si un meilleur suit : la commande lancera celui-là.
    expect(machineHasPython(path, versionOf({ [p1]: '3.9', [p2]: '3.13' }))).toBe(false)
    expect(machineHasPython(path, versionOf({ [p1]: null }))).toBe(true)
    expect(seen.every((c) => c === p1)).toBe(true)
    expect(existsSync(`${p1}.lance`)).toBe(false)
    expect(machineHasPython('/nulle-part', versionOf({}))).toBe(false)
  })

  it('Python d’Apple premier du PATH : trop ancien, jamais lancé', () => {
    const dir = temp('py-')
    const candidate = executable(join(dir, 'python3'))
    expect(
      pythonVersionOf(candidate, () => '/Library/Developer/CommandLineTools/usr/bin/python3.9')
    ).toBeUndefined()
    expect(pythonVersionOf('/usr/bin/python3', () => '/usr/bin/python3')).toBeUndefined()
  })

  it('`findOnPath` : exécutables seulement, chemins absolus seulement', () => {
    const bin = temp('bin-')
    writeFileSync(join(bin, 'node'), 'pas exécutable')
    expect(findOnPath('node', bin)).toBeUndefined()
    executable(join(bin, 'node'))
    expect(findOnPath('node', `relatif:${bin}`)).toBe(join(bin, 'node'))
  })
})

describe.skipIf(!POSIX_MODES)('skill du même nom ailleurs (fiche 296)', () => {
  it('existence seulement, premier trouvé, `~` pour le dossier personnel ; jamais lu', () => {
    const home = temp('maison-')
    const agents = join(home, '.agents', 'skills')
    const claude = join(home, '.claude', 'skills')
    expect(sameNameSkill([agents, claude], home)).toBeUndefined()
    mkdirSync(join(claude, 'pdf'), { recursive: true })
    // Illisible : un dossier qu'on lirait ferait lever.
    chmodSync(join(claude, 'pdf'), 0o000)
    try {
      expect(sameNameSkill([agents, claude], home)).toEqual({
        name: 'pdf',
        place: '~/.claude/skills'
      })
      mkdirSync(join(agents, 'xlsx'), { recursive: true })
      expect(sameNameSkill([agents, claude], home)).toEqual({
        name: 'xlsx',
        place: '~/.agents/skills'
      })
    } finally {
      chmodSync(join(claude, 'pdf'), 0o755)
    }
  })
})

/**
 * Pythons réels (revue de la fiche 296) : `BOBINE_REVUE_PYTHONS` (séparés par `:`), sinon ceux de
 * la machine d'essai s'ils existent ; jamais `/usr/bin/python3`. Un venv sans réseau (`--without-pip`)
 * où chaque paquet, son `.pth` et son paquet parent piégés crieraient s'ils étaient exécutés.
 */
const realPythons = (
  process.env['BOBINE_REVUE_PYTHONS']?.split(':') ?? [
    '/Library/Developer/CommandLineTools/usr/bin/python3',
    '/opt/homebrew/bin/python3'
  ]
).filter((p) => p && p !== '/usr/bin/python3' && existsSync(p))

describe.skipIf(!POSIX_MODES || realPythons.length === 0)('Python réel (fiche 296)', () => {
  it.each(realPythons)(
    '%s : modules trouvés, aucun importé, aucun `.pth` exécuté',
    async (python) => {
      const root = temp('venv-')
      const venv = join(root, 'Application Support', 'python')
      execFileSync(python, ['-m', 'venv', '--without-pip', venv])
      const libs = join(venv, 'lib')
      const site = join(libs, readdirSync(libs)[0] ?? '', 'site-packages')
      const trap = join(root, 'piege.txt')
      for (const { module } of PYTHON_MODULES) {
        mkdirSync(join(site, module))
        writeFileSync(
          join(site, module, '__init__.py'),
          `open(${JSON.stringify(trap)}, "a").write("${module} importé\\n")\n`
        )
      }
      writeFileSync(
        join(site, 'piege.pth'),
        `import os; open(${JSON.stringify(trap)}, "a").write("pth\\n")\n`
      )
      const report = parsePythonReport((await runPython(root)(join(venv, 'bin', 'python'))) ?? '')
      expect(report).toBeDefined()
      expect(Object.values(report?.found ?? { absent: false }).every(Boolean)).toBe(true)
      expect(existsSync(trap)).toBe(false)
      expect(report?.version[0]).toBe(3)
    }
  )

  it.each(realPythons)(
    '%s : un « python » qui n’est pas un venv ne trouve rien',
    async (python) => {
      // Sans `pyvenv.cfg` au-dessus de `bin/python`, aucun dossier de paquets n'est ajouté.
      const root = temp('pasvenv-')
      mkdirSync(join(root, 'bin'))
      symlinkSync(python, join(root, 'bin', 'python'))
      // Des paquets là où un venv les aurait : sans `pyvenv.cfg`, ils ne comptent pas.
      for (let minor = 9; minor <= 16; minor++) {
        const at = join(root, 'lib', `python3.${minor}`, 'site-packages', 'openpyxl')
        mkdirSync(at, { recursive: true })
        writeFileSync(join(at, '__init__.py'), '')
      }
      const report = parsePythonReport((await runPython(root)(join(root, 'bin', 'python'))) ?? '')
      expect(report?.found['openpyxl']).toBe(false)
    }
  )
})
