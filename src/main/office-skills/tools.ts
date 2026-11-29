/**
 * Vérification des outils des skills Office (fiche 296, « Bobine vérifie, tu installes ») : rien
 * n'est installé, rien n'est téléchargé, aucun code des bibliothèques n'est exécuté.
 *
 * - **Python dédié** (`<outils>/python/bin/python`, posé par la commande de l'utilisateur) : lancé
 *   **une fois**, sans shell, isolé (`-I` : ni variables `PYTHON*`, ni dossier courant, ni site de
 *   l'utilisateur ; `-S` : pas de `site`, donc aucun fichier `.pth` des paquets exécuté), dossier
 *   courant temporaire, environnement réduit, sortie bornée et lue comme des données. Délai de
 *   10 s tenu : au-delà, le processus est tué (`SIGKILL`) et sa sortie n'est jamais acceptée. Le
 *   court programme cherche chaque module par `importlib.util.find_spec`, qui localise un module
 *   de premier niveau **sans l'importer**.
 * - **Node** : `node` et `npm` cherchés dans le `PATH` des agents (fichiers exécutables, rien
 *   lancé) ; bibliothèques : présence de leur `package.json`.
 * - **LibreOffice** : présence de `soffice` (dans `/Applications` ou le `PATH`), rien lancé.
 * - **Python de la machine** (quand le dédié manque, pour choisir entre la commande et « Python
 *   introuvable », R16) : celui qu'utilisera la commande, le premier `python3` du `PATH` du shell
 *   de connexion (celui du Terminal), **jamais exécuté** : sa version est lue dans son vrai chemin
 *   (`…/python3.13`, `…/Versions/3.12/…`). Celui d'Apple (`/usr/bin/python3`, outils en ligne de
 *   commande, Xcode) compte comme trop ancien (3.9) ; il n'est jamais lancé (sur un Mac sans les
 *   outils d'Apple, il ouvre une fenêtre d'installation).
 * - **Même nom** : un skill `docx`, `xlsx`, `pptx` ou `pdf` dans un emplacement global qu'un profil
 *   d'agent déclare (`globalSkillDirs`) : existence seulement (`lstat`), jamais lu.
 */
import { execFile } from 'node:child_process'
import { accessSync, constants, existsSync, lstatSync, realpathSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  MIN_PYTHON,
  NODE_MODULES,
  OFFICE_SKILLS,
  PYTHON_MODULES,
  type OfficeSkill,
  type OfficeToolsState
} from '@shared/office-skills'
import { abbreviateHome } from '@shared/presentation'
import { log } from '../log'

/** Attente maximale du Python dédié. */
export const PYTHON_CHECK_TIMEOUT_MS = 10_000
/** Sortie gardée du Python dédié : au-delà, la vérification échoue. */
const MAX_OUTPUT = 4096

/**
 * Programme lancé par le Python dédié. Sans `site` (`-S`), le dossier des paquets du venv est
 * calculé à la main : le venv est le dossier au-dessus de `bin/python` (`sys.executable`), reconnu
 * à son `pyvenv.cfg` ; ses chemins viennent de `sysconfig` avec le schéma `posix_prefix` et ce
 * dossier pour base. Sans schéma ni base imposés, un Python 3.9 ou 3.10 (et le Python « framework »
 * d'Apple) donnerait ceux du Python d'origine (revue de la fiche 296). `find_spec` ne fait que
 * localiser les modules de premier niveau : aucun n'est importé.
 */
export const CHECK_PROGRAM = [
  'import importlib.util, json, os, sys, sysconfig',
  'venv = os.path.dirname(os.path.dirname(sys.executable))',
  'if os.path.isfile(os.path.join(venv, "pyvenv.cfg")):',
  '    paths = sysconfig.get_paths(scheme="posix_prefix", vars={"base": venv, "platbase": venv})',
  '    for key in ("purelib", "platlib"):',
  '        if paths.get(key) and paths[key] not in sys.path: sys.path.append(paths[key])',
  `mods = ${JSON.stringify(PYTHON_MODULES.map((m) => m.module))}`,
  'found = {m: importlib.util.find_spec(m) is not None for m in mods}',
  'print(json.dumps({"version": list(sys.version_info[:3]), "found": found}))'
].join('\n')

/** Ce que le Python dédié a répondu, vérifié champ par champ. */
export interface PythonReport {
  version: [number, number, number]
  found: Record<string, boolean>
}

/** Sortie du programme lue comme des données : la moindre surprise donne `undefined`. */
export function parsePythonReport(stdout: string): PythonReport | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(stdout.trim())
  } catch {
    return undefined
  }
  if (typeof raw !== 'object' || raw === null) return undefined
  const { version, found } = raw as Record<string, unknown>
  if (
    !Array.isArray(version) ||
    version.length !== 3 ||
    !version.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 1000)
  ) {
    return undefined
  }
  if (typeof found !== 'object' || found === null) return undefined
  const modules: Record<string, boolean> = {}
  for (const { module } of PYTHON_MODULES) {
    const value = (found as Record<string, unknown>)[module]
    if (typeof value !== 'boolean') return undefined
    modules[module] = value
  }
  return { version: version as [number, number, number], found: modules }
}

const atLeast = (major: number, minor: number): boolean =>
  major > MIN_PYTHON[0] || (major === MIN_PYTHON[0] && minor >= MIN_PYTHON[1])

/** Lance le Python dédié une fois ; `undefined` s'il est absent, cassé, trop lent ou bavard. */
export type RunPython = (python: string) => Promise<string | undefined>

export const runPython =
  (cwd: string, timeout = PYTHON_CHECK_TIMEOUT_MS): RunPython =>
  (python) =>
    new Promise((resolve) => {
      let settled = false
      const done = (out: string | undefined) => {
        if (settled) return
        settled = true
        clearTimeout(deadline)
        resolve(out)
      }
      const child = execFile(
        python,
        ['-I', '-S', '-c', CHECK_PROGRAM],
        {
          cwd,
          // Rien de l'environnement de l'app : ni PYTHON*, ni proxy, ni clé.
          env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
          maxBuffer: MAX_OUTPUT,
          windowsHide: true,
          shell: false
        },
        (error, stdout) => {
          if (error)
            log.info(`Outils Office : Python dédié en échec (${error.message.split('\n')[0]})`)
          done(error ? undefined : stdout)
        }
      )
      // Délai tenu par ce minuteur seul : `SIGKILL` (un `SIGTERM` peut être ignoré), et rien
      // d'accepté après lui.
      const deadline = setTimeout(() => {
        child.kill('SIGKILL')
        log.info('Outils Office : Python dédié trop lent, abandonné')
        done(undefined)
      }, timeout)
      deadline.unref()
    })

const isExecutableFile = (path: string): boolean => {
  try {
    if (!statSync(path).isFile()) return false
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/** Premier exécutable de ce nom dans le `PATH` (rien lancé). */
export function findOnPath(name: string, path: string | undefined): string | undefined {
  for (const dir of (path ?? '').split(':')) {
    if (!dir.startsWith('/')) continue
    const candidate = join(dir, name)
    if (isExecutableFile(candidate)) return candidate
  }
  return undefined
}

/** Dossiers où un `python3` est celui d'Apple (3.9, fenêtre d'installation) : jamais retenu. */
const APPLE_PYTHON = ['/usr/bin/', '/Library/Developer/CommandLineTools/', '/Applications/Xcode']

/**
 * Version d'un `python3` d'après son vrai chemin (`python3.13`, `Versions/3.12`), sans le lancer ;
 * `null` : version inconnue (un relais `pyenv`, par exemple) ; `undefined` : écarté (absent,
 * Python d'Apple).
 */
export function pythonVersionOf(
  candidate: string,
  real: (path: string) => string = realpathSync
): string | null | undefined {
  if (!isExecutableFile(candidate)) return undefined
  let resolved: string
  try {
    resolved = real(candidate)
  } catch {
    return undefined
  }
  if (APPLE_PYTHON.some((dir) => candidate.startsWith(dir) || resolved.startsWith(dir))) {
    return undefined
  }
  const match = /python(\d+)\.(\d+)$/.exec(resolved) ?? /\/Versions\/(\d+)\.(\d+)\//.exec(resolved)
  return match ? `${match[1]}.${match[2]}` : null
}

/**
 * Le `python3` qu'utilisera la commande est-il en 3.10 ou plus ? Le premier du `PATH` (celui du
 * Terminal), jamais exécuté : version lue, ou inconnue (la commande s'arrête d'elle-même avec
 * « Python 3.10 or newer is required ») ; celui d'Apple compte comme trop ancien ; aucun : non.
 */
export function machineHasPython(
  path: string | undefined,
  versionOf: (candidate: string) => string | null | undefined = pythonVersionOf
): boolean {
  const first = findOnPath('python3', path)
  if (!first) return false
  const version = versionOf(first)
  if (version === undefined) return false
  if (version === null) return true
  const [major, minor] = version.split('.').map(Number)
  return atLeast(major ?? 0, minor ?? 0)
}

/** Où sont les outils (dossier fixe, le même pour tous les profils de Bobine). */
export interface ToolsPaths {
  dir: string
  python: string
  nodeModules: string
}

export const toolsPaths = (dir: string): ToolsPaths => ({
  dir,
  python: join(dir, 'python', 'bin', 'python'),
  nodeModules: join(dir, 'node', 'node_modules')
})

/** Ce que la vérification a trouvé. */
export interface ToolsReport {
  tools: OfficeToolsState
  /** `node` et `npm` dans le `PATH`. */
  node: boolean
  /** Bibliothèques Node présentes (sans objet si Node manque). */
  nodeModules: boolean
  /** Chemin de `soffice`, s'il est là. */
  soffice?: string
}

export interface CheckDeps {
  paths: ToolsPaths
  /** `PATH` des agents (celui du shell de connexion, fiche 043). */
  path: string | undefined
  run: RunPython
  hasMachinePython?: (path: string | undefined) => boolean
  /** LibreOffice de `/Applications` (injecté par les essais). */
  libreOfficeApp?: string
}

const LIBREOFFICE_APP = '/Applications/LibreOffice.app/Contents/MacOS/soffice'

/** Vérifie les outils ; ne lève jamais. */
export async function checkTools(deps: CheckDeps): Promise<ToolsReport> {
  const { paths, path } = deps
  const node = !!findOnPath('node', path) && !!findOnPath('npm', path)
  const missingNode = NODE_MODULES.filter(
    (name) => !existsSync(join(paths.nodeModules, name, 'package.json'))
  )
  const appSoffice = deps.libreOfficeApp ?? LIBREOFFICE_APP
  const soffice = isExecutableFile(appSoffice) ? appSoffice : findOnPath('soffice', path)
  const base = {
    node,
    nodeModules: node && missingNode.length === 0,
    ...(soffice ? { soffice } : {})
  }
  const nodeMissing = node ? [...missingNode] : []
  const report = existsSync(paths.python)
    ? parsePythonReport((await deps.run(paths.python)) ?? '')
    : undefined
  if (report && atLeast(report.version[0], report.version[1])) {
    const missing = [
      ...PYTHON_MODULES.filter((m) => !report.found[m.module]).map((m) => m.package),
      ...nodeMissing
    ]
    const tools: OfficeToolsState = missing.length
      ? { state: 'missing', missing }
      : { state: 'ready', pythonVersion: `${report.version[0]}.${report.version[1]}` }
    return { ...base, tools }
  }
  // Pas de Python dédié utilisable (absent, cassé, trop ancien, muet) : tout est à poser.
  const hasPython = (deps.hasMachinePython ?? machineHasPython)(path)
  const tools: OfficeToolsState = hasPython
    ? { state: 'missing', missing: [...PYTHON_MODULES.map((m) => m.package), ...nodeMissing] }
    : { state: 'noPython' }
  return { ...base, tools }
}

/**
 * Premier skill du même nom dans un emplacement global d'un agent (déclarés par les profils,
 * `globalSkillDirs`) : existence seulement (`lstat`), jamais lu. `place` : le dossier, `~` pour le
 * dossier personnel.
 */
export function sameNameSkill(
  dirs: readonly string[],
  home: string
): { name: OfficeSkill; place: string } | undefined {
  for (const name of OFFICE_SKILLS) {
    for (const dir of dirs) {
      try {
        lstatSync(join(dir, name))
        return { name, place: abbreviateHome(dir, home) }
      } catch {
        // Absent.
      }
    }
  }
  return undefined
}
