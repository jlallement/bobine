import type { Committed } from './CommitDock'

/** Où en est le dépôt : branche extraite et `HEAD` (troisième revue, R1). */
export interface RepoAt {
  branch?: string | undefined
  head?: string | undefined
}

/**
 * Le dernier commit fait depuis la vue Git, par conversation (seconde revue C, D) : il survit au
 * démontage de la vue (passage sur « Conversation », autre onglet du panneau), pour que sa note
 * reste.
 *
 * Rattaché à la branche et à `HEAD` (troisième revue, R1) : `from` est le dépôt juste avant le geste
 * (ce qu'une liste pas encore relue montre encore), `at` celui qu'il a laissé, une fois vu. Le dépôt
 * ailleurs (autre branche, autre `HEAD`) : le geste est oublié.
 */
export interface LastCommit {
  committed?: Committed | undefined
  from?: RepoAt | undefined
  at?: RepoAt | undefined
}

export const NO_COMMIT: LastCommit = {}

const same = (a: RepoAt | undefined, b: RepoAt): boolean =>
  !!a && a.branch === b.branch && a.head === b.head

/**
 * Le dernier geste confronté au dépôt relu : gardé, daté (`at`), ou oublié. Pure ; rend `last`
 * lui-même quand rien ne change (pas de nouveau rendu).
 */
export function settleLastCommit(last: LastCommit, now: RepoAt): LastCommit {
  if (!last.committed) return last
  // Dépôt sans `HEAD` lisible (pas encore relu, dépôt vide) : rien à juger.
  if (!now.head) return last
  if (last.at) return same(last.at, now) ? last : NO_COMMIT
  // Pas encore vu le dépôt après le geste : la liste d'avant le geste peut encore être là.
  if (same(last.from, now)) return last
  return now.head === last.committed.hash && (!last.from || now.branch === last.from.branch)
    ? { ...last, at: now }
    : NO_COMMIT
}

const remembered = new Map<string, LastCommit>()

export const lastCommitOf = (conversationId: string): LastCommit =>
  remembered.get(conversationId) ?? NO_COMMIT

export function rememberLastCommit(conversationId: string, last: LastCommit): void {
  if (!last.committed) remembered.delete(conversationId)
  else remembered.set(conversationId, last)
}

/** Essais : chaque essai repart sans dernier commit. */
export const forgetLastCommits = (): void => remembered.clear()
