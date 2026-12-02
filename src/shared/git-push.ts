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
  /**
   * La poussée ne va pas (ou pas sûrement) là où irait l'action de Bobine : distant de la branche
   * suivie hors de `git remote` (branche qui suit une branche locale), `pushRemote`,
   * `remote.pushDefault`, `remote.<r>.push`, ou `@{push}` différent de `@{upstream}` (revue B, 1).
   * Pas de bouton : la commande `git push` à copier, que la configuration de l'utilisateur guide.
   */
  redirected?: true
  /**
   * Poussée redirigée : la commande à copier, écrite par le main d'après la configuration
   * (`pushRemote`, `pushDefault`, `remote.<r>.push`), refspecs explicites, sans `+` (revue
   * adversariale de la 316). `unsafe` : la configuration forcerait la poussée ou viserait une autre
   * branche ; la commande envoie alors la branche seule, sous son nom.
   */
  configPush?: { command: string; unsafe?: true; key?: string }
}

/** L'action que le pupitre propose. */
export type PushAction =
  | { kind: 'push'; upstream: string; ahead: number; behind: number }
  | { kind: 'publish'; remote: string; branch: string; existing: boolean; confirm: boolean }
  /**
   * Pas de bouton, des commandes à copier : plusieurs distants (une par distant, Bobine ne choisit
   * pas), ou une poussée que la configuration redirige (`git push`).
   */
  | {
      kind: 'manual'
      reason: 'remotes' | 'config' | 'configPublish' | 'configUnsafe'
      commands: string[]
      /** `configUnsafe` : la clé de configuration en cause (`remote.origin.push`). */
      key?: string
    }
  | { kind: 'none' }

/** Un mot cité pour le shell POSIX s'il sort des caractères sûrs (revue B, 6). */
export function shellWord(word: string): string {
  return /^[A-Za-z0-9._/@%+=:,-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`
}

/**
 * La commande de publication, telle qu'elle est montrée, citée pour le shell. `<b>:<b>` : la
 * destination écrite, sinon git la prendrait (avec un éventuel `+`) dans `remote.<r>.push`
 * (revue adversariale de la 316). `--` : un distant nommé `--force` reste un nom (revue v5, R1).
 */
export const publishCommand = (remote: string, branch: string) =>
  `git push -u -- ${shellWord(remote)} ${shellWord(`${branch}:${branch}`)}`

/**
 * L'action du moment : « Pousser » avec une branche suivie et des commits en avance ; « Publier »
 * sans branche suivie et avec un seul distant ; la commande à copier avec plusieurs ; rien sinon.
 */
export function pushAction(state: PushState | null | undefined): PushAction {
  if (!state?.branch) return { kind: 'none' }
  const branch = state.branch
  if (state.upstream) {
    if (state.ahead <= 0) return { kind: 'none' }
    if (state.redirected) return configured(state, 'config')
    return { kind: 'push', upstream: state.upstream, ahead: state.ahead, behind: state.behind }
  }
  const [only, ...others] = state.remotes
  if (!only) return { kind: 'none' }
  if (others.length > 0) {
    return {
      kind: 'manual',
      reason: 'remotes',
      commands: state.remotes.map((remote) => publishCommand(remote, branch))
    }
  }
  // Sans branche suivie, une poussée que la configuration règle (Gerrit, `remote.<r>.push`) : un
  // refspec en ligne de commande l'ignorerait ; `git push` seul la suit (seconde revue B, R1).
  if (state.redirected) return configured(state, 'configPublish')
  return {
    kind: 'publish',
    remote: only,
    branch,
    existing: state.remoteBranch === true,
    confirm: MAIN_BRANCHES.includes(branch)
  }
}

/** La commande à copier d'une poussée que la configuration règle (main : `configPush`). */
function configured(state: PushState, reason: 'config' | 'configPublish'): PushAction {
  const push = state.configPush
  if (!push) return { kind: 'manual', reason: 'configUnsafe', commands: [] }
  return {
    kind: 'manual',
    reason: push.unsafe ? 'configUnsafe' : reason,
    commands: push.command ? [push.command] : [],
    ...(push.unsafe && push.key ? { key: push.key } : {})
  }
}

/**
 * Les entrées de `remote.<r>.push` que Bobine reprend telles quelles (cas Gerrit, seconde revue B,
 * R1 ; revue adversariale de la 316) : chacune sans `+`, sans motif, de `HEAD` ou de la branche
 * extraite vers `refs/for/…` ou vers la branche du même nom. Une seule autre : `undefined`.
 */
export function safePushRefspecs(entries: readonly string[], branch: string): string[] | undefined {
  if (entries.length === 0) return undefined
  const own = `refs/heads/${branch}`
  for (const entry of entries) {
    const parts = entry.split(':')
    if (entry.startsWith('+') || entry.includes('*') || parts.length !== 2) return undefined
    const [src = '', dst = ''] = parts
    if (src !== 'HEAD' && src !== own) return undefined
    if (!(dst.startsWith('refs/for/') && dst.length > 'refs/for/'.length) && dst !== own) {
      return undefined
    }
  }
  return [...entries]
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
  /** git a refusé avant d'envoyer quoi que ce soit (référence locale, configuration). */
  | 'local'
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
  // Refus local de git, avant tout envoi (revue B, 13) : jamais pris pour un crochet.
  if (
    /src refspec .* does not match|does not match any|not a git repository|no configured push destination|invalid refspec|cannot lock ref|unable to push to unqualified destination/i.test(
      output
    )
  ) {
    return 'local'
  }
  // Un crochet `pre-push` qui échoue : git n'a rien envoyé (aucune ligne `To <distant>`).
  if (/failed to push some refs/i.test(output) && !/^To /m.test(output)) return 'hook'
  return 'other'
}
