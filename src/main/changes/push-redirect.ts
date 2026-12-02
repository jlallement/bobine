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
import { pushBranch } from '../git/command-guard'
import { redact } from './forge'

const text = (result: RunResult) => result.stdout.toString('utf8').trim()

/** La clé de configuration en cause, ou rien. Dans le doute (lecture en erreur), une clé. */
export async function pushRedirection(
  read: (args: string[]) => Promise<RunResult>,
  remote: string
): Promise<string | undefined> {
  const program = await read(['config', '--get-all', `remote.${remote}.receivepack`])
  // 1 : clé absente ; tout autre code compte comme réglée.
  if (program.code !== 1) return `remote.${remote}.receivepack`
  // Revue B de l'incrément 2 (P4) : `remote.<r>.vcs` lance un programme d'aide `git-remote-<x>`
  // pris dans le PATH, même avec le gel.
  const helper = await read(['config', '--get-all', `remote.${remote}.vcs`])
  if (helper.code !== 1) return `remote.${remote}.vcs`
  const raw = await read(['config', '--get', `remote.${remote}.url`])
  const fetchUrl = await read(['remote', 'get-url', '--', remote])
  const pushUrl = await read(['remote', 'get-url', '--push', '--', remote])
  // Revue B du plan F1 : une règle `url.<…>.insteadOf` réécrit aussi l'adresse figée en ligne de
  // commande ; l'adresse écrite doit être celle où git irait vraiment, sans réécriture.
  if (raw.code === 0 && fetchUrl.code === 0 && text(raw) !== text(fetchUrl)) {
    return 'url.<adresse>.insteadOf'
  }
  if (
    raw.code === 0 &&
    fetchUrl.code === 0 &&
    pushUrl.code === 0 &&
    text(fetchUrl) === text(pushUrl)
  ) {
    return undefined
  }
  if (raw.code !== 0) return `remote.${remote}.url`
  const explicit = await read(['config', '--get-all', `remote.${remote}.pushurl`])
  return explicit.code === 1 ? 'url.<adresse>.pushInsteadOf' : `remote.${remote}.pushurl`
}

/** La clé qui lance un programme à la poussée (`configProgram` de la vue Git). */
export const runsProgram = (key: string | undefined): boolean =>
  !!key && (key.endsWith('.receivepack') || key.endsWith('.vcs'))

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

/**
 * L'adresse à figer pour la poussée (revue finale B 2, F1) : celle écrite dans la configuration, lue
 * juste avant, quand git sait remettre à zéro `remote.<r>.url` et `pushurl` en ligne de commande
 * (2.46 et plus). Avant 2.46, rien n'est figé : la poussée part par le nom, après les mêmes
 * vérifications (la course entre elles et la poussée reste une limite, ADR-0084).
 */
export async function frozenUrl(
  read: (args: string[]) => Promise<RunResult>,
  remote: string
): Promise<string | undefined> {
  if (!resetsRemoteLists(text(await read(['--version'])))) return undefined
  const raw = await read(['config', '--get', `remote.${remote}.url`])
  return raw.code === 0 && text(raw) ? text(raw) : undefined
}

/** `git version 2.46.0` (ou `2.47.1.windows.1`, `2.39.5 (Apple Git-154)`) : 2.46 ou plus ? */
export function resetsRemoteLists(version: string): boolean {
  const found = /(\d+)\.(\d+)/.exec(version)
  const [major, minor] = found ? [Number(found[1]), Number(found[2])] : [0, 0]
  return major > 2 || (major === 2 && minor >= 46)
}

/**
 * La poussée de « Ouvrir une PR » (ADR-0084) : la branche de Bobine, avec suivi, sans force ;
 * refusée si la configuration l'envoie ailleurs ou y lance un programme (`assertPushHere`), puis
 * figée sur l'adresse vérifiée (`frozenUrl`, revue finale B 2, F1). Un refus de git est dit par
 * `failed`, l'adresse masquée (jeton compris).
 */
export async function pushForPr(
  run: (args: string[], timeoutMs?: number) => Promise<RunResult>,
  remote: string,
  branch: string,
  failed: (stderr: string) => string
): Promise<void> {
  await assertPushHere(run, remote, branch)
  const args = pushBranch(remote, branch, await frozenUrl(run, remote))
  const pushed = await run(args, 180_000)
  if (pushed.code !== 0) throw new Error(redact(failed(pushed.stderr)))
}
