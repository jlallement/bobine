/**
 * Ce qui change pour git sous Windows (fiche 229, lot 4), en un seul endroit. Le système est celui
 * des processus (`launchSystem()`, ADR-0050), jamais `BOBINE_PLATFORM` : sur macOS et sous Linux,
 * chaque fonction rend exactement ce qu'elle reçoit. N'importe pas `electron`.
 */
import { resolve, win32 } from 'node:path'
import { launchSystem, type ProcessSystem } from '../process-launch'

/**
 * Le nom d'un outil, le même pour toutes les vérifications (revue finale B 2, F3) : sans dossier
 * (`/` ou `\\`, sur tout système), en minuscules, sans `.exe`, `.cmd` ni `.bat`. La barrière
 * (`command-guard.ts`), le lanceur durci et la file le lisent de la même façon.
 */
export function toolName(file: string): string {
  return (file.split(/[\\/]/).at(-1) ?? file).toLowerCase().replace(/\.(exe|cmd|bat)$/, '')
}

/**
 * Le programme lancé est-il git ? `git`, `git.exe`, `git.cmd`, `git.bat`, sans casse, quel que
 * soit le séparateur du chemin (`toolName`) : jamais un git que la barrière ne verrait pas.
 */
export function isGitProgram(file: string, _system: ProcessSystem = launchSystem()): boolean {
  return toolName(file) === 'git'
}

/**
 * Chemin rendu par git (`rev-parse --show-toplevel`, `worktree list`, `--git-common-dir`) en chemin
 * du système. Git for Windows écrit `C:/Users/x/dépôt` ; l'app compare et joint des chemins
 * `C:\Users\x\dépôt`. Unix : inchangé.
 */
export function nativeGitPath(path: string, system: ProcessSystem = launchSystem()): string {
  if (system === 'posix' || !path) return path
  // `C:/…` ou `//serveur/partage/…` : absolus ; un chemin relatif garde sa forme (joint ensuite).
  if (!/^([A-Za-z]:[\\/]|[\\/]{2}[^\\/])/.test(path)) return path.replace(/\//g, '\\')
  const normalized = win32.normalize(path)
  // Lecteur en majuscule, comme `process.cwd()` et les boîtes de dialogue de Windows.
  return normalized.replace(/^[a-z]:/, (drive) => drive.toUpperCase())
}

/** Clé de comparaison d'un chemin : Windows, sans casse ni `/` contre `\` ni `\` final. */
function pathKey(p: string, system: ProcessSystem): string {
  if (system === 'posix') return p
  return win32.normalize(nativeGitPath(p, system)).replace(/\\+$/, '').toLowerCase()
}

/** Deux chemins du système désignent-ils le même dossier ? Windows : sans casse ni `/` contre `\`. */
export function samePath(a: string, b: string, system: ProcessSystem = launchSystem()): boolean {
  return pathKey(a, system) === pathKey(b, system)
}

/** `child` est-il sous `parent` (pas égal) ? Même comparaison que `samePath`. */
export function insidePath(
  child: string,
  parent: string,
  system: ProcessSystem = launchSystem()
): boolean {
  const sep = system === 'posix' ? '/' : '\\'
  return pathKey(child, system).startsWith(`${pathKey(parent, system)}${sep}`)
}

/** L'un de ces chemins (résolus) désigne-t-il `path` ? Ex. : un worktree tenu par une conversation. */
export function samePathIn(paths: Iterable<string>, path: string): boolean {
  return [...paths].some((known) => samePath(resolve(known), resolve(path)))
}

/**
 * Réglages ajoutés aux commandes git de l'app sous Windows, par l'environnement
 * (`GIT_CONFIG_COUNT`, git 2.31+), sans toucher à la configuration de l'utilisateur :
 * `core.longpaths`, car les worktrees (`<dépôt>\.worktrees\<nom>\…`) dépassent vite 260
 * caractères. Un `GIT_CONFIG_COUNT` déjà posé est prolongé ; dans l'app, `gitEnv` retire avant
 * toute configuration venue de l'environnement (fiche 316, revue A v3), si bien qu'il n'en reste pas.
 */
const WINDOWS_GIT_CONFIG: ReadonlyArray<readonly [string, string]> = [['core.longpaths', 'true']]

export function windowsGitConfig(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const start = Number(env['GIT_CONFIG_COUNT'])
  const base = Number.isInteger(start) && start > 0 ? start : 0
  const added: NodeJS.ProcessEnv = {}
  WINDOWS_GIT_CONFIG.forEach(([key, value], i) => {
    added[`GIT_CONFIG_KEY_${base + i}`] = key
    added[`GIT_CONFIG_VALUE_${base + i}`] = value
  })
  return { ...env, ...added, GIT_CONFIG_COUNT: String(base + WINDOWS_GIT_CONFIG.length) }
}
