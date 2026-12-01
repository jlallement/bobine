import type { Committed } from './CommitDock'

/**
 * Le dernier commit fait depuis la vue Git, par conversation (seconde revue C, D) : il survit au
 * démontage de la vue (passage sur « Conversation », autre onglet du panneau), pour que « Défaire »
 * reste proposé. Le main revérifie tout au clic : un commit devenu indéfaisable est refusé.
 */
export interface LastCommit {
  committed?: Committed | undefined
  /** Le dernier commit vient d'être défait. */
  undone: boolean
}

const remembered = new Map<string, LastCommit>()

export const lastCommitOf = (conversationId: string): LastCommit =>
  remembered.get(conversationId) ?? { undone: false }

export function rememberLastCommit(conversationId: string, last: LastCommit): void {
  if (!last.committed && !last.undone) remembered.delete(conversationId)
  else remembered.set(conversationId, last)
}

/** Essais : chaque essai repart sans dernier commit. */
export const forgetLastCommits = (): void => remembered.clear()
