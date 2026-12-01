/**
 * Les dossiers d'un worktree de Bobine (fiche 316, ADR-0082), trois notions à ne pas confondre :
 * - `storageRepo` : le dépôt où il est **rangé** (`<dépôt>/.worktrees/<nom>`), où lancer git pour le
 *   supprimer ou chercher les orphelins ;
 * - `startFolder` : le dossier d'où il **part** (le dépôt principal, ou le worktree de la mère pour
 *   une fille de fille), où la base est extraite et avance à la fusion — le dépôt où il est rangé si
 *   ce dossier a disparu (mère nettoyée) ;
 * - `mainFolder` : le **dossier principal** d'une conversation qui sort du worktree (« Nouvelle
 *   conversation », « Nettoyer »), jamais le worktree d'une autre conversation.
 */
import { existsSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** Dossier des worktrees de Bobine dans un dépôt. */
export const WORKTREES_DIR = '.worktrees'

/** Ce qu'il faut d'un worktree pour en connaître les dossiers. */
interface Places {
  /** Dossier d'où part le worktree. */
  root: string
  /** Dépôt où il est rangé ; absent (avant la fiche 316) : `root`. */
  home?: string
  /** Dossier du worktree. */
  path: string
}

const isDirectory = (path: string) => {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Dépôt où le worktree est rangé. */
export function storageRepo(info: Pick<Places, 'root' | 'home'>): string {
  return info.home ?? info.root
}

/** Dossier d'où part le worktree, s'il existe encore ; sinon le dépôt où il est rangé. */
export function startFolder(info: Pick<Places, 'root' | 'home'>): string {
  return info.home && !isDirectory(info.root) ? info.home : info.root
}

/**
 * Dossier principal d'une conversation en worktree : le même sous-dossier dans le dépôt principal.
 * Un worktree rangé dans un autre (enregistrement d'avant la fiche 316) remonte au dépôt qui les
 * tient tous.
 */
export function mainFolder(info: Places, workspace: string): string {
  const marker = `${sep}${WORKTREES_DIR}${sep}`
  const repo = storageRepo(info)
  const at = repo.lastIndexOf(marker)
  const nested = at >= 0 && !repo.slice(at + marker.length).includes(sep)
  const home = info.home ?? (nested ? repo.slice(0, at) : repo)
  return join(home, relative(info.path, workspace))
}
