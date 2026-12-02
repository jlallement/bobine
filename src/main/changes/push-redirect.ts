/**
 * Où partirait une poussée vers `remote` (fiche 316, revue finale B, R3 et risque résiduel) : le
 * dépôt que la vue nomme, ou ailleurs (`remote.<r>.pushurl`, `url.<adresse>.pushInsteadOf`), et
 * lancerait-elle un programme écrit dans le dépôt (`remote.<r>.receivepack`) ? Partagé par
 * « Pousser », « Publier la branche » et « Ouvrir une PR ». Les crochets (`core.hooksPath`, husky)
 * restent permis : ADR-0084, Conséquences.
 */
import { t } from 'i18next'
import { shellWord } from '@shared/git-push'
import type { RunResult } from '../simulator/run'

const text = (result: RunResult) => result.stdout.toString('utf8').trim()

/** La clé de configuration en cause, ou rien. Dans le doute (lecture en erreur), une clé. */
export async function pushRedirection(
  read: (args: string[]) => Promise<RunResult>,
  remote: string
): Promise<string | undefined> {
  const program = await read(['config', '--get-all', `remote.${remote}.receivepack`])
  // 1 : clé absente ; tout autre code compte comme réglée.
  if (program.code !== 1) return `remote.${remote}.receivepack`
  const fetchUrl = await read(['remote', 'get-url', '--', remote])
  const pushUrl = await read(['remote', 'get-url', '--push', '--', remote])
  if (fetchUrl.code === 0 && pushUrl.code === 0 && text(fetchUrl) === text(pushUrl)) {
    return undefined
  }
  const explicit = await read(['config', '--get-all', `remote.${remote}.pushurl`])
  return explicit.code === 1 ? 'url.<adresse>.pushInsteadOf' : `remote.${remote}.pushurl`
}

/** La clé qui lance un programme à la poussée (`configProgram` de la vue Git). */
export const runsProgram = (key: string | undefined): boolean => !!key?.endsWith('.receivepack')

/**
 * « Ouvrir une PR » (revue finale B, R3 ; recette 1.4, 3) : refusée si la poussée partirait à une
 * autre adresse (aucune commande : `git push` la suivrait encore) ou lancerait un programme du dépôt
 * (la commande à copier, si l'utilisateur lui fait confiance).
 */
export async function assertPushHere(
  read: (args: string[]) => Promise<RunResult>,
  remote: string,
  branch: string
): Promise<void> {
  const key = await pushRedirection(read, remote)
  if (!key) return
  if (!runsProgram(key)) throw new Error(t('worktreeCycle.pr.elsewhere', { key }))
  const ref = `refs/heads/${branch}`
  const command = ['git push -u --', shellWord(remote), shellWord(`${ref}:${ref}`)].join(' ')
  throw new Error(t('worktreeCycle.pr.redirected', { key, command }))
}
