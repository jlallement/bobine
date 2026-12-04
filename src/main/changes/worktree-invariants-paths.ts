/**
 * Fiche 316 : comment le harnais des invariants git compare les chemins, sur tout système. Sous
 * Windows, `join` rend des `\` : un `/` collé en dur après lui ne désigne jamais un dossier
 * (diagnostic « fichier disparu sans annonce », 2026-12-04). Tout passe par `samePath` et
 * `insidePath` de `git-platform.ts`, les clés de l'app. `system` est explicite pour que l'essai
 * rejoue les clés de Windows sur un Mac (`path.win32`).
 */
import { insidePath, samePath } from '../git/git-platform'
import type { ProcessSystem } from '../process-launch'

const separators = (system: ProcessSystem): RegExp => (system === 'posix' ? /\// : /[\\/]/)

/** Un dossier annoncé, sans séparateur final (`depot3/` et `depot3\` → `depot3`). */
export function dirKey(path: string, system: ProcessSystem): string {
  return path.replace(system === 'posix' ? /\/+$/ : /[\\/]+$/, '')
}

/** `file` est-il ce dossier annoncé, ou dessous ? Jamais un voisin au nom plus long (`depot30`). */
export function within(file: string, dir: string, system: ProcessSystem): boolean {
  const key = dirKey(dir, system)
  return samePath(file, key, system) || insidePath(file, key, system)
}

/** `file` passe-t-il par un dossier `.worktrees` ? */
export function inWorktrees(file: string, system: ProcessSystem): boolean {
  return file.split(separators(system)).includes('.worktrees')
}

/** Un chemin relatif en chemin de git (`a/b`, jamais `a\b`, dans `HASH:chemin` comme ailleurs). */
export function gitPath(relativePath: string, system: ProcessSystem): string {
  return relativePath.split(separators(system)).join('/')
}

/**
 * Les dossiers parcourus qui peuvent contenir des fichiers de `path` : lui-même, ses parents et ce
 * qu'il contient. Les autres worktrees n'y changent rien ; les lire coûte des processus git.
 */
export function related(dirs: readonly string[], path: string, system: ProcessSystem): string[] {
  return dirs.filter((d) => within(d, path, system) || within(path, d, system))
}
