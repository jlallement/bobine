/**
 * Fiche 316 : la branche qui bouge sous un worktree, sortie de `worktree-cycle.ts` (800 lignes au
 * plus). Un worktree parti d'une HEAD détachée n'a pas de branche où fusionner ; l'agent a pu
 * changer ou renommer la branche extraite (fusion, PR et état portent alors sur elle), ou détacher
 * la tête du worktree (ni fusion ni PR). Tout est dit, rien n'est deviné.
 */
import { t } from 'i18next'
import { shortHash } from '@shared/worktree-cycle'
import { isDirectory } from '../agent/process-utils'
import type { GitIn } from './conflict-sides'
import type { WorktreeInfo } from './worktrees'

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/**
 * Parti d'une HEAD détachée : départ relevé (fiche 110) sans branche de base. Un enregistrement
 * d'avant la fiche 110 (rien de relevé) garde l'ancienne base par défaut.
 */
export function detachedStart(worktree: WorktreeInfo): boolean {
  return !worktree.baseBranch && worktree.dirtyAtStart !== undefined
}

/**
 * Dossier où lancer git pour tout le dépôt : celui d'où part le worktree, ou le dépôt principal
 * s'il a disparu (worktree de la mère nettoyé).
 */
export function repoDir(worktree: WorktreeInfo): string {
  return worktree.home && !isDirectory(worktree.root) ? worktree.home : worktree.root
}

/** Ce que le cycle sait d'une conversation en worktree (au moins). */
interface Target {
  worktree: WorktreeInfo
}

/**
 * Ce qui est vraiment extrait dans le worktree : la cible dont la branche est celle de HEAD
 * (changée ou renommée par l'agent), `moved` si elle diffère de celle créée, `headDetached` si
 * HEAD n'est sur aucune branche (la branche créée reste alors la cible).
 */
export interface Checkout<T extends Target> {
  target: T
  moved?: { from: string }
  headDetached?: true
}

/**
 * Branche extraite dans le worktree (`git` lancé dans son dossier). Dossier disparu ou git en
 * échec : la cible telle quelle, les commandes suivantes disent leur erreur.
 */
export async function checkout<T extends Target>(git: GitIn, target: T): Promise<Checkout<T>> {
  if (!isDirectory(target.worktree.path)) return { target }
  const head = await git.run(['symbolic-ref', '--quiet', '--short', 'HEAD'])
  const current = text(head.stdout)
  // Code 1 : HEAD n'est pas une référence symbolique (tête détachée) ; autre échec : inconnu.
  if (head.code === 1) return { target, headDetached: true }
  if (head.code !== 0 || !current || current === target.worktree.branch) return { target }
  return {
    target: { ...target, worktree: { ...target.worktree, branch: current } },
    moved: { from: target.worktree.branch }
  }
}

/**
 * Fusion et PR : refusées, et dites, pour un worktree parti d'une HEAD détachée ou dont la tête
 * est détachée ; sinon la cible sur la branche vraiment extraite.
 */
export async function attached<T extends Target>(git: GitIn, target: T): Promise<T> {
  if (detachedStart(target.worktree)) {
    throw new Error(
      t('worktreeCycle.error.detachedStart', { hash: shortHash(target.worktree.base) })
    )
  }
  const found = await checkout(git, target)
  if (found.headDetached) throw new Error(t('worktreeCycle.error.headDetached'))
  return found.target
}

/** Commit en tête du worktree, s'il est lisible. */
export async function headCommit(git: GitIn): Promise<string | undefined> {
  const head = await git.run(['rev-parse', '--verify', '--quiet', 'HEAD'])
  return head.code === 0 ? text(head.stdout) || undefined : undefined
}
