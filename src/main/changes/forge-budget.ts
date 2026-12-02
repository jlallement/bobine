/**
 * La forge attendue au plus quelques centaines de millisecondes (fiche 110), sortie de
 * `worktree-cycle.ts` (fiche 316, revue B v3 D3) : la vue git ne reste jamais bloquée par un hôte
 * qui ne répond pas ; « en cours de vérification » d'ici là, puis `settled` dit quand relire. Le
 * dernier état connu de chaque worktree et dépôt distant est gardé pendant une nouvelle
 * vérification (gh lent toutes les 5 min), pour que ni le bouton ni la MR ne sautent.
 */
import type { PrAvailability } from '@shared/worktree-cycle'
import type { RemoteInfo } from './forge-resolver'
import type { WorktreeInfo } from './worktrees'

export const FORGE_BUDGET_MS = 250

export class ForgeBudget {
  private readonly last = new Map<string, PrAvailability>()
  private readonly budgetMs: number
  private readonly settled: ((conversationId: string) => void) | undefined

  constructor(budgetMs: number = FORGE_BUDGET_MS, settled?: (conversationId: string) => void) {
    this.budgetMs = budgetMs
    this.settled = settled
  }

  async of(
    target: { id: string; worktree: Pick<WorktreeInfo, 'path' | 'branch'> },
    remote: RemoteInfo | undefined,
    pr: Promise<PrAvailability>
  ): Promise<PrAvailability> {
    const key = JSON.stringify([
      target.id,
      target.worktree.path,
      target.worktree.branch,
      remote?.name,
      remote?.url
    ])
    const remember = (value: PrAvailability) => {
      if (value.ok || value.reason !== 'checking') this.last.set(key, value)
      return value
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), this.budgetMs)
    })
    const first = await Promise.race([pr, late])
    clearTimeout(timer)
    if (first !== 'late') return remember(first)
    void pr.then(
      (value) => {
        remember(value)
        this.settled?.(target.id)
      },
      () => this.settled?.(target.id)
    )
    // « Vérification en cours » seulement au tout premier chargement.
    return this.last.get(key) ?? { ok: false, reason: 'checking' }
  }

  /** « Actualiser » : plus d'ancien état gardé (« vérification » plutôt qu'un vieux refus). */
  clear(): void {
    this.last.clear()
  }
}
