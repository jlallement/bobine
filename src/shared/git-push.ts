/**
 * « Pousser » et « Publier la branche » depuis la vue Git (fiche 312, ADR-0081) : ce que la vue sait
 * de la branche, l'action qu'elle propose, et le genre d'un refus d'après ce que git a écrit.
 * Générique : git seul, aucune forge, aucun agent.
 */

/** Branches qu'on ne publie qu'après une confirmation (S2). */
export const MAIN_BRANCHES: readonly string[] = ['main', 'master', 'develop']

/** Ce que le main lit de la branche du dossier, sans jamais lancer `fetch`. */
export interface PushState {
  /** Branche extraite ; absente : HEAD détachée, rien à pousser. */
  branch?: string
  /** Branche suivie (`origin/main`), et son dépôt distant. */
  upstream?: string
  upstreamRemote?: string
  /** Commits en avance sur la branche suivie, et en retard **au dernier fetch**. */
  ahead: number
  behind: number
  /** Dépôts distants du dépôt (`git remote`). */
  remotes: string[]
  /**
   * Sans branche suivie et avec un seul distant : `refs/remotes/<distant>/<branche>` existe (au
   * dernier fetch) — « Suivre … et pousser » plutôt que « Publier ».
   */
  remoteBranch?: boolean
  /** Un tour écrit dans ce dossier (E1) : titre de sa conversation. */
  turn?: string
}

/** L'action que le pupitre propose. */
export type PushAction =
  | { kind: 'push'; upstream: string; ahead: number; behind: number }
  | { kind: 'publish'; remote: string; branch: string; existing: boolean; confirm: boolean }
  /** Pas de branche suivie et plusieurs distants : Bobine ne choisit pas, la commande à copier. */
  | { kind: 'manual'; branch: string; remotes: string[]; command: string }
  | { kind: 'none' }

/** La commande de publication, telle qu'elle est lancée et montrée. */
export const publishCommand = (remote: string, branch: string) => `git push -u ${remote} ${branch}`

/**
 * L'action du moment : « Pousser » avec une branche suivie et des commits en avance ; « Publier »
 * sans branche suivie et avec un seul distant ; la commande à copier avec plusieurs ; rien sinon.
 */
export function pushAction(state: PushState | null | undefined): PushAction {
  if (!state?.branch) return { kind: 'none' }
  if (state.upstream) {
    return state.ahead > 0
      ? { kind: 'push', upstream: state.upstream, ahead: state.ahead, behind: state.behind }
      : { kind: 'none' }
  }
  const [only, ...others] = state.remotes
  if (!only) return { kind: 'none' }
  if (others.length > 0) {
    return {
      kind: 'manual',
      branch: state.branch,
      remotes: state.remotes,
      command: publishCommand('<remote>', state.branch)
    }
  }
  return {
    kind: 'publish',
    remote: only,
    branch: state.branch,
    existing: state.remoteBranch === true,
    confirm: MAIN_BRANCHES.includes(state.branch)
  }
}

/** Genre d'un refus, pour la phrase qui l'accompagne ; la sortie de git est toujours montrée. */
export type PushRefusal =
  /** Le distant a des commits que ce dossier n'a pas (`fetch first`, `non-fast-forward`). */
  | 'behind'
  /** Branche protégée, règle du serveur, crochet du serveur. */
  | 'remote'
  /** Identifiants refusés ou demandés (jamais saisis). */
  | 'auth'
  /** Clé SSH refusée, hôte inconnu. */
  | 'ssh'
  /** Crochet `pre-push` du dépôt. */
  | 'hook'
  /** Serveur injoignable. */
  | 'network'
  /** Délai dépassé. */
  | 'timeout'
  /** Rien n'était plus à faire comme prévu (branche changée, déjà poussée…). */
  | 'changed'
  | 'other'

/** Issue d'une poussée ou d'une publication. */
export type PushOutcome =
  | { ok: true; upstream: string; published: boolean }
  | {
      ok: false
      refusal: PushRefusal
      /** Ce que git a écrit, en entier (sortie `--porcelain` et erreurs), secrets masqués. */
      output: string
      /** Pour `changed` : ce qui a changé, déjà dit par le main. */
      detail?: string
    }

/**
 * Le genre d'un refus d'après la sortie de `git push --porcelain` (stdout et stderr, `LANGUAGE=C`).
 * Les lignes de refus (`!\tsrc:dst\t[rejected] (fetch first)`) d'abord, puis les erreurs fatales.
 */
export function pushRefusal(output: string, timedOut = false): PushRefusal {
  if (timedOut) return 'timeout'
  if (/\[rejected\]\s*\((fetch first|non-fast-forward)\)/.test(output)) return 'behind'
  if (/\[remote rejected\]|\bGH0\d\d\b|protected branch|pre-receive hook declined/i.test(output)) {
    return 'remote'
  }
  if (
    /Permission denied \(publickey|Host key verification failed|ssh: |kex_exchange/i.test(output)
  ) {
    return 'ssh'
  }
  if (
    /could not read (Username|Password)|terminal prompts disabled|Authentication failed|HTTP Basic: Access denied|(returned error|error): 40[13]\b|invalid credentials/i.test(
      output
    )
  ) {
    return 'auth'
  }
  if (
    /Could not resolve host|unable to access|Connection (refused|timed out)|Network is unreachable|Operation timed out/i.test(
      output
    )
  ) {
    return 'network'
  }
  // Un crochet `pre-push` qui échoue : git n'a rien envoyé (aucune ligne `To <distant>`).
  if (/failed to push some refs/i.test(output) && !/^To /m.test(output)) return 'hook'
  return 'other'
}
