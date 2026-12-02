/**
 * Le dépôt distant d'une base, les têtes de PR récupérées en lecture seule (fiches 301, 316), la
 * date d'un commit et le texte d'un échec de la forge, sortis de `worktree-cycle.ts` (revue B v3
 * D3).
 */
import { t } from 'i18next'
import type { RunResult } from '../simulator/run'
import { forgeFailure, redact } from './forge'
import { gitError } from './git-errors'
import { toolError } from './git-text'
import { startFolder } from './worktree-folders'
import type { WorktreeInfo } from './worktrees'

/** Git dans un dossier, au nom d'une conversation (journal), avec un délai. */
type GitIn = (cwd: string, args: string[], timeoutMs?: number) => Promise<RunResult>

const text = (buffer: Buffer) => buffer.toString('utf8').trim()

/** Dépôt distant de la base, sinon `origin`, sinon le seul qu'il y a. */
export async function remoteOfBase(
  git: GitIn,
  worktree: WorktreeInfo,
  base: string
): Promise<string | undefined> {
  // Dépôt principal, même configuration que le worktree : lu aussi une fois le worktree supprimé
  // (branche distante d'une PR fusionnée, supprimée après le nettoyage local, fiche 301).
  const cwd = startFolder(worktree)
  // Sans base (HEAD détachée, fiche 316) : `branch..remote` n'est pas une clé, git échoue.
  const configured = await git(cwd, ['config', '--get', `branch.${base}.remote`])
  if (configured.code === 0 && text(configured.stdout)) return text(configured.stdout)
  const remotes = text((await git(cwd, ['remote'])).stdout)
    .split('\n')
    .filter(Boolean)
  return remotes.includes('origin') ? 'origin' : remotes[0]
}

/** Têtes de PR demandées au distant, une fois par session (réussie ou non). */
export class PrHeads {
  private readonly fetched = new Set<string>()

  /**
   * Le commit est-il connu ici ? Sinon, `git fetch <distant> <commit>` **en lecture seule** : rien
   * n'est écrit sur le distant, aucune référence locale n'est créée (ADR-0083).
   */
  async know(
    git: GitIn,
    worktree: WorktreeInfo,
    commit: string,
    base: () => Promise<string>
  ): Promise<void> {
    if (!/^[0-9a-f]{40,64}$/.test(commit) || this.fetched.has(commit)) return
    const cwd = startFolder(worktree)
    if ((await git(cwd, ['cat-file', '-e', `${commit}^{commit}`])).code === 0) return
    this.fetched.add(commit)
    const remote = await remoteOfBase(git, worktree, await base())
    if (!remote || remote === '.' || remote.startsWith('-')) return
    await git(cwd, ['fetch', '--quiet', '--no-tags', remote, commit], 60_000)
  }
}

/** Date (ms) d'un commit, lue par git ; `undefined` si le commit n'est pas connu ici. */
export async function commitDateIn(
  git: GitIn,
  path: string,
  commit: string
): Promise<number | undefined> {
  if (!/^[0-9a-f]{7,64}$/.test(commit)) return undefined
  const shown = await git(path, ['show', '-s', '--format=%ct', commit], 10_000)
  const seconds = Number(text(shown.stdout))
  return shown.code === 0 && seconds > 0 ? seconds * 1000 : undefined
}

/** Le texte d'un échec de « Ouvrir une PR / MR » : connu de la forge, sinon l'erreur, sans secret. */
export function forgeErrorText(
  host: string | undefined,
  stderr: string,
  step: 'push' | 'create',
  branch: string
): string {
  const failure = forgeFailure(stderr)
  if (failure) return t(`worktreeCycle.mr.error.${failure}`, { host: host ?? '', branch })
  const detail = redact(step === 'push' ? gitError(stderr) : toolError(stderr))
  return detail || t('worktreeCycle.pr.failed', { context: 'mr' })
}
