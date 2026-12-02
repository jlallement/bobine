/**
 * Fiche 316, intégration de la fiche 312 (revue B v4, N7) : « Pousser » et « Publier la branche »
 * dans l'essai d'invariants au hasard. Depuis le dossier principal ou un worktree, parfois après une
 * configuration hostile posée par l'agent (refspec forcée vers `main`, `push.default = matching`,
 * miroir) ou une branche suivie déplacée sur `main` ; l'invariant 2 du monde (aucune référence du
 * distant ne disparaît ni ne recule) est vérifié par `bobine`, comme pour toute opération.
 */
import { pushAction } from '@shared/git-push'
import type { FolderPush } from './folder-push'

/** Ce que l'étape lit du monde de la graine. */
export interface PushStepCtx {
  pick: () => number
  root: string
  push: FolderPush
  tryGit: (cwd: string, ...args: string[]) => string | undefined
  bobine: (kind: string, name: string, action: () => Promise<void>) => Promise<void>
}

/** Ce qu'un agent a pu écrire dans la configuration du dépôt juste avant la poussée. */
const HOSTILE: readonly ((branch: string) => [string, string])[] = [
  (branch) => ['remote.origin.push', `+refs/heads/${branch}:refs/heads/main`],
  () => ['remote.origin.push', '+HEAD:refs/heads/develop'],
  () => ['push.default', 'matching'],
  () => ['remote.origin.mirror', 'true']
]

export async function pushStep(ctx: PushStepCtx, worktreePath: string): Promise<void> {
  const { pick, root, push, tryGit, bobine } = ctx
  const from = worktreePath && pick() < 0.6 ? worktreePath : root
  const branch = tryGit(from, 'symbolic-ref', '--quiet', '--short', 'HEAD') ?? ''
  const hostile = pick() < 0.4 ? HOSTILE[Math.floor(pick() * HOSTILE.length)]?.(branch) : undefined
  if (hostile) tryGit(root, 'config', ...hostile)
  // Parfois l'agent fait suivre `origin/main` à sa branche, ou recule la sienne (non fast-forward).
  if (branch && pick() < 0.15) tryGit(from, 'branch', '-u', 'origin/main')
  if (pick() < 0.1) tryGit(from, 'reset', '-q', '--soft', 'HEAD~1')
  const name = `pousser depuis ${from === root ? 'le dossier principal' : from}${
    hostile ? ` (${hostile.join(' = ')})` : ''
  }`
  // Rien à pousser ni à publier (pas de commits en avance, plusieurs distants…) : pas d'opération.
  if (pushAction(await push.state(from)).kind === 'none') {
    if (hostile) tryGit(root, 'config', '--unset-all', hostile[0])
    return
  }
  await bobine('pousser', name, async () => {
    // Relue au clic : la vue a pu vieillir, la poussée le dit (« changed »).
    const action = pushAction(await push.state(from))
    const outcome =
      action.kind === 'push'
        ? await push.push(from)
        : action.kind === 'publish'
          ? await push.publish(from, {
              remote: action.remote,
              branch: action.branch,
              confirmed: true
            })
          : undefined
    // Refus de git ou de Bobine (rien en avance, rejet, redirection) : permis, compté refusé.
    if (outcome && !outcome.ok) throw new Error(`refus : ${outcome.refusal}`)
  })
  if (hostile) tryGit(root, 'config', '--unset-all', hostile[0])
}
