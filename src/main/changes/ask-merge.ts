/**
 * « Demander à l'agent de fusionner » (fiche 329, ADR-0085) : Bobine ne fusionne plus ; elle écrit
 * une consigne à l'agent de la conversation mère (à la conversation elle-même, sans mère), qui
 * fusionne avec le contexte, et explique les conflits dans le fil. Aucune commande git ici : la
 * consigne nomme les branches, le dossier principal et la base, lus de ce que Bobine sait déjà.
 * En anglais, comme tout ce qui va à l'agent (ADR-0014).
 */
import type { ConversationManager } from '../conversations/manager'
import type { CycleTarget } from './worktree-cycle'
import { mergeBlocker, type WorktreeCycleView } from '@shared/worktree-cycle'
import { t } from 'i18next'

export type AskMergeHost = Pick<ConversationManager, 'state' | 'worktreeOf' | 'prompt' | 'post'>

/**
 * Ce que la consigne doit savoir d'un worktree, lu au moment du clic (chasse rc.1) : sa base, et ce
 * qui empêcherait de le fusionner — les mêmes refus que la barre du worktree (`mergeBlocker`).
 */
export type AskMergeState = { base: string } & Pick<WorktreeCycleView, 'dirty' | 'ahead'> &
  Partial<
    Pick<WorktreeCycleView, 'turn' | 'baseMissing' | 'detachedStart' | 'headDetached' | 'branch'>
  >

/** Pourquoi ce worktree ne peut pas être fusionné maintenant, dit comme la barre le dit. */
function blockedText(title: string, state: AskMergeState): string | undefined {
  const blocker = mergeBlocker(state)
  if (!blocker || blocker === 'nothing') return undefined
  const reason =
    blocker === 'dirty'
      ? t('askMerge.blocked.dirty', { count: state.dirty })
      : blocker === 'baseMissing'
        ? t('askMerge.blocked.baseMissing', { base: state.base })
        : blocker === 'headDetached'
          ? t('askMerge.blocked.headDetached', { branch: state.branch ?? '' })
          : t(`askMerge.blocked.${blocker}`)
  return t('askMerge.blockedWork', { title, reason })
}

export interface AskMergeBranch {
  title: string
  branch: string
  base: string
}

/** La consigne : une branche (la conversation elle-même) ou plusieurs (filles, vues de la mère). */
export function askMergeText(
  branches: readonly AskMergeBranch[],
  repo: string,
  own: boolean
): string {
  const quote = (b: AskMergeBranch) => `\`${b.branch}\` into \`${b.base}\``
  const [only] = branches
  const head =
    own && only
      ? [`Please merge this conversation's branch ${quote(only)}.`]
      : [
          'Please merge these child branches, one at a time, in this order:',
          ...branches.map((b) => `- ${quote(b)} ("${b.title}")`)
        ]
  return [
    ...head,
    `The base branch is checked out in the main folder: ${repo}.`,
    'Check each branch first (git log / git diff, the project checks). If git reports a conflict,',
    'resolve it if the right answer is clear, otherwise stop and tell me which files and why.',
    'Never push, never force, never delete a branch or a worktree. Tell me what you merged.'
  ].join('\n')
}

/**
 * Envoie la consigne et rend la main aussitôt : `prompt` ne se résout qu'à la fin du tour de
 * l'agent (comme `children.ts`), un échec est dit dans le fil visé. Refuse sans rien envoyer si
 * aucune de ces conversations n'a de worktree, ou si une consigne pour l'un de ces worktrees est
 * encore en cours (`pending` : chemins des worktrees, jusqu'à la fin du tour qui la traite).
 * `state` : la base de chaque worktree et ce qui le bloque (lus par le cycle, comme pour sa barre).
 * Chasse rc.1 : un worktree bloqué (modifications non commitées, tour en cours…) refuse toute la
 * consigne, en le nommant ; un worktree sans rien à fusionner n'y entre pas ; aucun : refus.
 */
export async function askMerge(
  host: AskMergeHost,
  state: (target: CycleTarget) => Promise<AskMergeState>,
  ids: readonly string[],
  pending: Set<string> = new Set()
): Promise<void> {
  const targets = ids.flatMap((id) => host.worktreeOf(id) ?? [])
  const first = targets[0]
  if (!first) throw new Error(t('worktreeCycle.error.noWorktree'))
  const paths = targets.map((target) => target.worktree.path)
  if (paths.some((path) => pending.has(path))) throw new Error(t('askMerge.alreadySent'))
  // Retenus avant la première attente : deux clics rapprochés ne passent pas tous les deux.
  for (const path of paths) pending.add(path)
  const release = () => {
    for (const path of paths) pending.delete(path)
  }
  const read = await Promise.all(
    targets.map(async (target) => ({ target, state: await state(target) }))
  ).catch((error: unknown) => {
    release()
    throw error
  })
  const blocked = read.flatMap(({ target, state }) => blockedText(target.title, state) ?? [])
  const wanted = read.filter(({ state }) => mergeBlocker(state) !== 'nothing')
  if (blocked.length > 0 || wanted.length === 0) {
    release()
    throw new Error(
      blocked.length > 0
        ? blocked.join('\n')
        : t('askMerge.blocked.nothing', { base: read[0]?.state.base ?? '' })
    )
  }
  const branches = wanted.map(({ target, state }) => ({
    title: target.title,
    branch: target.worktree.branch,
    base: state.base
  }))
  const all = host.state().conversations
  const motherId = all.find((c) => c.id === first.id)?.startedFrom?.id
  const mother = motherId ? all.find((c) => c.id === motherId) : undefined
  const to = mother?.id ?? first.id
  // Une consigne de Bobine, dite comme telle dans le fil (fiche 301) : demandée depuis ce travail,
  // ou depuis la mère pour plusieurs.
  const from = targets.length === 1 || !mother ? first : mother
  void host
    .prompt(to, askMergeText(branches, first.worktree.root, !mother), [], {
      from: { kind: 'merge', id: from.id, title: from.title }
    })
    .catch((error: unknown) => {
      host.post(to, {
        type: 'notice',
        level: 'error',
        message: {
          key: 'askMerge.failed',
          params: { error: error instanceof Error ? error.message : String(error) }
        }
      })
    })
    .finally(release)
}
