/**
 * Fiche 316 : la branche qui bouge sous un worktree, sortie de `worktree-cycle.ts` (800 lignes au
 * plus). Un worktree parti d'une HEAD détachée n'a pas de branche où fusionner ; l'agent a pu
 * changer ou renommer la branche extraite (fusion et état portent alors sur elle ; la PR reste à la
 * branche créée par Bobine), ou détacher la tête du worktree (ni fusion ni PR). Tout est dit.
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
  moved?: { from: string; gone?: true }
  headDetached?: true
}

/**
 * Branche extraite dans le worktree (`git` lancé dans son dossier). Dossier disparu ou git en
 * échec : la cible telle quelle, les commandes suivantes disent leur erreur.
 */
export async function checkout<T extends Target>(git: GitIn, target: T): Promise<Checkout<T>> {
  if (!isDirectory(target.worktree.path)) return { target }
  // Le nom complet (revue finale B, R4) : `--short` rend `heads/x` quand une étiquette `x` existe.
  const head = await git.run(['symbolic-ref', '--quiet', 'HEAD'])
  const full = text(head.stdout)
  const current = full.startsWith('refs/heads/') ? full.slice('refs/heads/'.length) : ''
  // Code 1 : HEAD n'est pas une référence symbolique (tête détachée) ; autre échec : inconnu.
  if (head.code === 1) return { target, headDetached: true }
  if (head.code !== 0 || !current || current === target.worktree.branch) return { target }
  // Renommée (la branche de Bobine n'existe plus) ou changée (elle est toujours là) : dit autrement.
  const kept = await git.run([
    'show-ref',
    '--verify',
    '--quiet',
    `refs/heads/${target.worktree.branch}`
  ])
  return {
    target: { ...target, worktree: { ...target.worktree, branch: current } },
    moved: { from: target.worktree.branch, ...(kept.code !== 0 ? { gone: true as const } : {}) }
  }
}

/**
 * Fusion et PR : refusées, et dites, pour un worktree parti d'une HEAD détachée ou dont la tête
 * est détachée ; sinon la cible sur la branche vraiment extraite.
 */
export async function attached<T extends Target>(
  git: GitIn,
  target: T,
  options: { own?: boolean } = {}
): Promise<T> {
  if (detachedStart(target.worktree)) {
    throw new Error(
      t('worktreeCycle.error.detachedStart', { hash: shortHash(target.worktree.base) })
    )
  }
  const found = await checkout(git, target)
  if (found.headDetached) {
    throw new Error(t('worktreeCycle.error.headDetached', { branch: target.worktree.branch }))
  }
  // `own` (PR, fiche 316, revue P2) : seulement la branche que Bobine a créée ; une branche prise
  // par l'agent peut être celle d'un collègue (`develop`), jamais poussée ni suivie par Bobine.
  if (options.own && found.moved) {
    throw new Error(
      t('worktreeCycle.error.prMoved', {
        branch: found.target.worktree.branch,
        from: found.moved.from
      })
    )
  }
  return found.target
}

/** Commits de la tête du worktree que ne garde aucune branche ni étiquette (revue C, H3). */
export async function detachedCount(git: GitIn): Promise<number | undefined> {
  const n = await git.run(['rev-list', '--count', 'HEAD', '--not', '--branches', '--tags', '--'])
  // Illisible : rien de montré (revue B v3 D10), jamais « 0 ».
  const count = Number(n.stdout.toString('utf8').trim())
  return n.code === 0 && Number.isFinite(count) ? count : undefined
}
