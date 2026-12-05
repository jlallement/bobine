/**
 * « Demander à l'agent de fusionner » (fiche 329, ADR-0085) : Bobine ne fusionne plus ; elle écrit
 * une consigne à l'agent de la conversation mère (à la conversation elle-même, sans mère), qui
 * fusionne avec le contexte, et explique les conflits dans le fil. Aucune commande git ici : la
 * consigne nomme les branches, le dossier principal et la base, lus de ce que Bobine sait déjà.
 * En anglais, comme tout ce qui va à l'agent (ADR-0014).
 */
import type { ConversationManager } from '../conversations/manager'
import type { CycleTarget } from './worktree-cycle'
import { t } from 'i18next'

export type AskMergeHost = Pick<ConversationManager, 'state' | 'worktreeOf' | 'prompt' | 'post'>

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
 * `base` : la branche de base de chaque worktree (lue par le cycle, comme pour son état).
 */
export async function askMerge(
  host: AskMergeHost,
  base: (target: CycleTarget) => Promise<string>,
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
  const branches = await Promise.all(
    targets.map(async (target) => ({
      title: target.title,
      branch: target.worktree.branch,
      base: await base(target)
    }))
  ).catch((error: unknown) => {
    release()
    throw error
  })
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
