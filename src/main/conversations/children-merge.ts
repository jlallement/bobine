/**
 * Fusionner toutes les filles finies depuis la carte « Sous-tâches » de la mère (fiche 120).
 *
 * - `plan` : ce que le pied de carte montre. Chaque fille en worktree, dans l'ordre de lancement
 *   (éléments `child-started` du fil de la mère), avec son état git (`WorktreeCycle.branchState`),
 *   les fichiers que deux filles modifient toutes les deux, et le refus d'avance si la base est
 *   extraite dans un autre worktree.
 * - `start` : la fusion enchaînée. Chaque fille passe par `WorktreeCycle.merge` (ADR-0022 : la
 *   base entre dans son worktree, puis avance en fast-forward), l'une après l'autre. Au premier
 *   conflit, la consigne générique de la fiche 110 part à la fille ; à la fin de son tour, si les
 *   marqueurs ont disparu, la résolution est commitée dans sa branche et la chaîne s'arrête là,
 *   à relire (fiche 289) : la base n'avance que sur un clic de l'utilisateur. Sinon, elle s'arrête
 *   sur le conflit.
 * - `stop` : la fusion en cours finit (jamais de base à moitié avancée), les autres attendent.
 * - Fiche 123 : le dossier principal non commité (la base y est extraite) refuse la fusion d'avance ;
 *   `start(…, { commit })` y committe d'abord (« Committer puis fusionner »), seulement si rien ne
 *   refuse la fusion (fiche 287 : travail au travail, base extraite ailleurs…) ;
 *   `start(…, { stash })` le met de côté le temps de la chaîne (`git stash -u`), puis le remet.
 *   Fiche 300 : rien de tout cela ne part tant qu'un tour écrit dans le dossier principal.
 *
 * L'état est posé dans le fil de la mère (évènement `children-merge`, remplacé à chaque étape) :
 * il part au renderer par l'évènement de conversation habituel et survit au redémarrage.
 */
import { randomUUID } from 'node:crypto'
import { t } from 'i18next'
import type { AttentionState } from '@shared/attention'
import {
  mergeOverlaps,
  mergeable,
  mergedRows,
  type ChildrenMerge,
  type ChildrenMergePlan,
  type ChildrenMergeRow,
  type MergeCandidate,
  type MergeCandidateState
} from '@shared/children-merge'
import { childState } from '@shared/children'
import { roundtableChildIds } from '../roundtable/participants'
import { messageOf } from '@shared/errors'
import { conflictPrompt, type CommitRequest, type MergeOutcome } from '@shared/worktree-cycle'
import type { ConversationSummary } from '@shared/agent'
import type { TranscriptItem } from '@shared/transcript'
import type { CycleTarget, StashHandle, WorktreeCycle } from '../changes/worktree-cycle'
import type { Worktrees } from '../changes/worktrees'
import { assertOnlyChecked } from '../changes/commit-then-merge'
import { turnInFolder } from '../changes/folder-turn'
import { assertIdle } from '../changes/folder-push-ipc'
import type { ConversationManager } from './manager'

/** Ce que la fusion demande au gestionnaire de conversations. */
export type ChildrenMergeHost = Pick<
  ConversationManager,
  'state' | 'view' | 'worktreeOf' | 'post' | 'prompt' | 'leaveWorktree' | 'canLeaveWorktree'
>

export interface ChildrenMergeDeps {
  conversations: ChildrenMergeHost
  cycle: Pick<
    WorktreeCycle,
    | 'merge'
    | 'markAgentResolution'
    | 'markReviewed'
    | 'concludeAgent'
    | 'branchState'
    | 'baseElsewhere'
    | 'baseBranch'
    | 'mainDirty'
    | 'stashMain'
    | 'inRepoQueue'
    | 'restoreMain'
    | 'commitMain'
    | 'shortHead'
    | 'worktreeHead'
  >
  /** Suppression d'un worktree et de sa branche (« Puis nettoyer »). */
  worktrees: Pick<Worktrees, 'remove' | 'assertRemovable'>
  /** Conversations qui attendent l'utilisateur (fiche 024) : une fille finie « à lire » compte. */
  attention?: () => AttentionState
  /** Une ligne du journal des commandes (`agents.log`, fiche 080). */
  log?: (motherId: string, line: string) => void
  /** Le dépôt a changé (fusions faites) : vues Git à relire (fiche 246, D4). */
  changed?: (motherId: string) => void
  now?: () => number
}

interface Run {
  merge: ChildrenMerge
  /** Tête de chaque branche fusionnée (fiche 264) : le nettoyage ne supprime que celle-là. */
  heads: Map<string, string>
  stop: boolean
  done: Promise<void>
  /** Modifications du dossier principal mises de côté pour la chaîne (fiche 123). */
  stash?: StashHandle
}

/** Fichiers cités dans une phrase, au plus. */
const MAX_FILES = 3
const fileList = (files: readonly { path: string }[]): string => {
  const shown = files
    .slice(0, MAX_FILES)
    .map((f) => f.path)
    .join(', ')
  return files.length > MAX_FILES ? `${shown}…` : shown
}

/**
 * L'état d'un travail pour la fusion : un agent qui démarre (`starting`, session rechargée au
 * redémarrage de l'app) n'écrit rien, ce n'est pas « au travail » (fiche 289, rc.2 : sur un Mac
 * lent, le travail résolu était écarté du clic qui devait le fusionner).
 */
const mergeState: typeof childState = (child, attention) =>
  child.status === 'starting'
    ? childState({ ...child, status: 'ready' }, attention)
    : childState(child, attention)

/** Rang de lancement de chaque fille, d'après le fil de la mère. */
function launchRank(items: readonly TranscriptItem[]): (id: string) => number {
  const launched = items.flatMap((i) => (i.kind === 'child-started' ? [i.childId] : []))
  return (id) => {
    const index = launched.indexOf(id)
    return index === -1 ? launched.length : index
  }
}

export class ChildrenMerger {
  private readonly deps: ChildrenMergeDeps
  private readonly runs = new Map<string, Run>()
  /** Mères dont une fusion se prépare (base lue) : un second départ est refusé. */
  private readonly starting = new Set<string>()

  constructor(deps: ChildrenMergeDeps) {
    this.deps = deps
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  /** Le travail travaille encore ou attend un accord (fiche 264). */
  private busy(child: ConversationSummary): boolean {
    const state = mergeState(child, (this.deps.attention?.() ?? {})[child.id])
    return state === 'running' || state === 'waiting'
  }

  /** Un Code reviewer de ce travail (`reviewOf`) travaille encore ou attend un accord. */
  private reviewing(childId: string): boolean {
    return this.deps.conversations
      .state()
      .conversations.some((c) => c.reviewOf?.id === childId && !c.archived && this.busy(c))
  }

  /** Une fusion de cette mère tourne. */
  running(motherId: string): boolean {
    return this.runs.has(motherId)
  }

  /** Fin de la fusion en cours de cette mère (essais) ; résolue tout de suite sans fusion. */
  settled(motherId: string): Promise<void> {
    return this.runs.get(motherId)?.done ?? Promise.resolve()
  }

  /** Conversation en worktree, ou `null` (supprimée, partagée, plus de worktree). */
  private target(id: string): CycleTarget | null {
    try {
      return this.deps.conversations.worktreeOf(id)
    } catch {
      return null
    }
  }

  /**
   * Filles encore liées à la mère (hors archivées et hors participants d'un tour de table, qui ne
   * se fusionnent pas : fiche 285), dans l'ordre de lancement.
   */
  private children(motherId: string): ConversationSummary[] {
    const { conversations } = this.deps.conversations.state()
    const items = this.deps.conversations.view(motherId).transcript.items
    const rank = launchRank(items)
    const participants = roundtableChildIds(items)
    return conversations
      .filter((c) => c.startedFrom?.id === motherId && !c.archived && !participants.has(c.id))
      .sort((a, b) => rank(a.id) - rank(b.id))
  }

  /**
   * Filles dans l'ordre d'une carte (fiche 264) : celui de `ids` (ses lignes), puis les autres
   * dans l'ordre de lancement ; sans `ids`, l'ordre de lancement (« Sous-tâches », fiche 120).
   */
  private ordered(motherId: string, ids?: readonly string[]): ConversationSummary[] {
    const children = this.children(motherId)
    if (!ids) return children
    const rank = (id: string) => (ids.includes(id) ? ids.indexOf(id) : ids.length)
    return [...children].sort((a, b) => rank(a.id) - rank(b.id))
  }

  /**
   * Ce que montre le pied d'une carte : « Sous-tâches » (toutes les filles), ou une carte de
   * groupe ou de travail (fiche 264, `ids`) : seulement ses travaux, leurs recouvrements entre eux,
   * et le refus d'avance lu depuis le premier d'entre eux. Seules ces branches sont lues.
   */
  async plan(motherId: string, ids?: readonly string[]): Promise<ChildrenMergePlan> {
    const attention = this.deps.attention?.() ?? {}
    const candidates: MergeCandidate[] = []
    const targets = new Map<string, CycleTarget>()
    const wanted = ids && new Set(ids)
    for (const child of this.ordered(motherId, ids)) {
      if (wanted && !wanted.has(child.id)) continue
      const target = this.target(child.id)
      if (!target) continue
      targets.set(child.id, target)
      candidates.push(await this.candidate(child, target, mergeState(child, attention[child.id])))
    }
    const ready = mergeable({ children: candidates })
    const first = ready[0] ?? candidates[0]
    const firstTarget = ready[0] && targets.get(ready[0].id)
    return {
      base: first?.base ?? '',
      children: candidates,
      overlaps: mergeOverlaps(ready),
      ...(firstTarget ? await this.blocked(motherId, firstTarget) : {}),
      running: this.running(motherId),
      ...(this.runs.get(motherId) ? { runId: this.runs.get(motherId)?.merge.runId } : {})
    }
  }

  /** Refus d'avance : base extraite ailleurs, ou dossier principal non commité (fiche 123). */
  private async blocked(
    motherId: string,
    target: CycleTarget
  ): Promise<Pick<ChildrenMergePlan, 'blocked'>> {
    const elsewhere = await this.deps.cycle.baseElsewhere(target)
    if (elsewhere) return { blocked: { reason: 'base-elsewhere', path: elsewhere } }
    // Lu au mieux : un dossier principal illisible ne cache pas le pied de carte.
    const dirty = await this.deps.cycle.mainDirty(target).catch(() => undefined)
    if (!dirty) return {}
    const { root, ...rest } = dirty
    const title = this.motherTitle(motherId)
    return { blocked: { reason: 'main-dirty', path: root, ...rest, ...(title ? { title } : {}) } }
  }

  /** Titre de la mère : d'où proposer le message de « Committer d'abord ». */
  private motherTitle(motherId: string): string | undefined {
    const { conversations } = this.deps.conversations.state()
    return (
      conversations.find((c) => c.id === motherId)?.title ??
      conversations.find((c) => c.startedFrom?.id === motherId)?.startedFrom?.title
    )
  }

  private async candidate(
    child: ConversationSummary,
    target: CycleTarget,
    state: ReturnType<typeof childState>
  ): Promise<MergeCandidate> {
    const base = {
      id: child.id,
      title: child.title,
      branch: target.worktree.branch,
      ...(target.worktree.base ? { from: target.worktree.base.slice(0, 7) } : {})
    }
    if (state === 'running' || state === 'waiting' || state === 'error') {
      // Une fille au travail : son dossier bouge, rien à lire avant qu'elle ait fini.
      const baseBranch = target.worktree.baseBranch ?? ''
      return { ...base, base: baseBranch, state, files: [], dirty: 0 }
    }
    try {
      const branch = await this.deps.cycle.branchState(target)
      const status: MergeCandidateState = branch.conflicts
        ? 'conflict'
        : branch.dirty > 0
          ? 'dirty'
          : branch.ahead > 0
            ? 'ready'
            : branch.sinceBase > 0
              ? 'merged'
              : 'empty'
      return {
        ...base,
        // Fiche 316 : la branche vraiment extraite (l'agent a pu en changer), celle qui fusionnera.
        branch: branch.branch,
        base: branch.base,
        state: status,
        files: branch.files,
        dirty: branch.dirty,
        added: branch.added,
        removed: branch.removed
      }
    } catch {
      // Dossier du worktree illisible (supprimé à la main) : la fille n'est pas proposée.
      return {
        ...base,
        base: target.worktree.baseBranch ?? '',
        state: 'error',
        files: [],
        dirty: 0
      }
    }
  }

  /**
   * Lance la fusion enchaînée de ces filles de `motherId`, dans l'ordre de lancement ; rend son
   * premier état. Refusée si une fusion de cette mère tourne déjà, sans fille, ou si une fille a
   * été supprimée, archivée ou n'est plus dans un worktree. `commit` (fiche 287) : commité dans le
   * dossier principal après tous les refus possibles, jamais avant.
   */
  async start(
    motherId: string,
    ids: readonly string[],
    cleanup: boolean,
    { stash = false, commit }: { stash?: boolean; commit?: CommitRequest } = {}
  ): Promise<ChildrenMerge> {
    if (this.runs.has(motherId) || this.starting.has(motherId)) {
      throw new Error(t('childrenMerge.error.running'))
    }
    if (ids.length === 0) throw new Error(t('childrenMerge.error.none'))
    const chosen = this.ordered(motherId, ids).filter((c) => ids.includes(c.id))
    const targets = chosen.map((c) => this.target(c.id))
    if (chosen.length !== new Set(ids).size || targets.some((target) => !target)) {
      throw new Error(t('childrenMerge.error.gone'))
    }
    // Un travail qui travaille encore (ou attend un accord) ne se fusionne pas : sa branche bouge.
    const busy = chosen.find((c) => this.busy(c))
    if (busy) throw new Error(t('childrenMerge.error.busy', { title: busy.title }))
    // Sa relecture tourne encore (fiche 265) : elle lit son dossier, que le nettoyage supprimerait.
    const reviewed = chosen.find((c) => this.reviewing(c.id))
    if (reviewed) throw new Error(t('childrenMerge.error.reviewing', { title: reviewed.title }))
    const first = targets[0] as CycleTarget
    // Fiche 300 : un tour écrit dans le dossier principal (la mère, une fille en lecture seule…) ;
    // ni commit, ni mise de côté (`git stash -u` lui retirerait ses fichiers), ni base qui y avance.
    const { conversations } = this.deps.conversations.state()
    const writing = turnInFolder(conversations, first.worktree.root, this.deps.attention?.() ?? {})
    if (writing) throw new Error(t('worktreeCycle.error.turnRunning', { title: writing.title }))
    this.starting.add(motherId)
    let base: string
    let kept: StashHandle | undefined
    try {
      base = await this.deps.cycle.baseBranch(first)
      if (commit) await this.commitFirst(first, commit, stash)
      // Fiche 123 : rien ne part sur un dossier principal non commité, sauf à le mettre de côté.
      const dirty = await this.deps.cycle.mainDirty(first)
      if (dirty && !stash) {
        throw new Error(
          t('childrenMerge.error.mainDirty', {
            count: dirty.files.length,
            files: fileList(dirty.files)
          })
        )
      }
      // Revue finale C (le trou de la file) : la mise de côté et sa remise passent par la file du
      // dépôt, comme les fusions, les commits et les poussées.
      const { cycle } = this.deps
      if (dirty) kept = await cycle.inRepoQueue(first.worktree.root, () => cycle.stashMain(first))
    } finally {
      this.starting.delete(motherId)
    }
    const merge: ChildrenMerge = {
      runId: randomUUID(),
      base,
      cleanup,
      status: 'running',
      rows: chosen.map((child, i) => ({
        childId: child.id,
        title: child.title,
        branch: (targets[i] as CycleTarget).worktree.branch,
        state: 'pending'
      })),
      startedAt: this.now(),
      ...(kept ? { stash: { state: 'kept' as const, count: kept.count } } : {})
    }
    const run: Run = {
      merge,
      heads: new Map(),
      stop: false,
      done: Promise.resolve(),
      ...(kept ? { stash: kept } : {})
    }
    this.runs.set(motherId, run)
    this.deps.log?.(motherId, `children merge: ${merge.rows.length} into ${base}`)
    this.emit(motherId, run)
    const initial = structuredClone(merge)
    run.done = this.chain(motherId, run).finally(() => this.runs.delete(motherId))
    return initial
  }

  /**
   * « Committer puis fusionner » (fiche 287) : les refus qui tomberaient après le commit sont lus
   * avant — la base extraite ailleurs, d'autres fichiers que les cochés —, puis le commit. Les
   * travaux au travail ou en relecture, et un tour dans le dossier principal (fiche 300), sont
   * déjà refusés par `start`.
   */
  private async commitFirst(
    first: CycleTarget,
    commit: CommitRequest,
    stash: boolean
  ): Promise<void> {
    const elsewhere = await this.deps.cycle.baseElsewhere(first)
    if (elsewhere) throw new Error(t('worktreeCycle.error.baseElsewhere', { path: elsewhere }))
    await assertOnlyChecked(this.deps.cycle, first, commit.files, stash)
    // E1 revérifié dans la file du dépôt, en chemins réels (seconde revue B, 3).
    await this.deps.cycle.commitMain(first, commit, () =>
      assertIdle(
        this.deps.conversations.state().conversations,
        first.worktree.root,
        undefined,
        this.deps.attention?.() ?? {}
      )
    )
  }

  /**
   * « Arrêter » : la fusion en cours finit, les filles suivantes restent en attente. `runId` : celle
   * d'une carte (fiche 264) ; une autre fusion de la mère n'est jamais arrêtée.
   */
  stop(motherId: string, runId?: string): void {
    const run = this.runs.get(motherId)
    if (!run || run.stop) return
    if (runId && run.merge.runId !== runId) return
    run.stop = true
    if (run.merge.status === 'running') run.merge.status = 'stopping'
    this.deps.log?.(motherId, 'children merge: stop requested')
    this.emit(motherId, run)
  }

  /** La chaîne : chaque fille à son tour, jusqu'au bout, à l'arrêt, ou au premier blocage. */
  private async chain(motherId: string, run: Run): Promise<void> {
    const { merge } = run
    for (const row of merge.rows) {
      if (run.stop) break
      if (!(await this.mergeRow(motherId, run, row))) break
    }
    if (merge.status === 'running' || merge.status === 'stopping') {
      merge.status = merge.rows.some((r) => r.state === 'pending') ? 'stopped' : 'done'
    }
    if (run.stash) await this.restore(motherId, run, run.stash)
    if (merge.cleanup) await this.cleanup(motherId, run)
    merge.endedAt = this.now()
    this.deps.log?.(motherId, `children merge: ${merge.status}`)
    this.emit(motherId, run)
    this.deps.changed?.(motherId)
  }

  /** Fusionne une fille ; `false` : la chaîne s'arrête là (conflit qui reste, erreur). */
  private async mergeRow(motherId: string, run: Run, row: ChildrenMergeRow): Promise<boolean> {
    const set = (patch: Partial<ChildrenMergeRow>) => {
      Object.assign(row, patch)
      this.emit(motherId, run)
    }
    const target = this.target(row.childId)
    if (!target) {
      set({ state: 'failed', error: t('childrenMerge.error.gone') })
      return true
    }
    set({ state: 'merging' })
    try {
      // Ce que la branche apporte (fiche 264), lu avant qu'elle n'entre dans la base.
      const brought = await this.deps.cycle.branchState(target).catch(() => undefined)
      if (brought) {
        Object.assign(row, {
          fileCount: brought.files.length,
          added: brought.added,
          removed: brought.removed
        })
      }
      let outcome = await this.deps.cycle.merge(target)
      // Fiche 289 : le fait est enregistré avant que la consigne parte ; tant qu'il l'est, toute
      // conclusion de cette fusion s'arrête « à relire » (même après un redémarrage). Marqueurs déjà
      // commités (plus de fusion en cours) : rien à confier à l'agent, le conflit est dit.
      if (
        outcome.status === 'conflicts' &&
        (await this.deps.cycle.markAgentResolution(target, outcome.files))
      ) {
        set({ state: 'resolving', files: outcome.files })
        const base = await this.deps.cycle.baseBranch(target)
        try {
          // La fille résout ; `prompt` rend la main à la fin de son tour (fiche 110).
          // Sa provenance dite dans le fil du travail (fiche 264) : pas un message de l'utilisateur.
          await this.deps.conversations.prompt(
            row.childId,
            conflictPrompt(base, target.worktree.branch, outcome.files),
            [],
            { from: { kind: 'merge', id: motherId, title: this.motherTitle(motherId) ?? '' } }
          )
        } catch (error) {
          set({
            state: 'conflict',
            error: t('childrenMerge.error.prompt', { error: messageOf(error) })
          })
          run.merge.status = 'conflict'
          return false
        }
        // Fiche 289 : la résolution de l'agent est commitée dans sa branche (`resolved`), ou il
        // reste des marqueurs ; la base attend un clic de l'utilisateur.
        outcome = await this.deps.cycle.concludeAgent(target)
      }
      if (outcome.status === 'merged') {
        const commit = await this.deps.cycle.shortHead(target, outcome.base).catch(() => undefined)
        if (commit) row.commit = commit
      }
      if (outcome.status === 'merged' || outcome.status === 'nothing') {
        const { head } = await this.deps.cycle
          .worktreeHead(target)
          .catch(() => ({ head: undefined }))
        if (head) run.heads.set(row.childId, head)
      }
      const next = this.settle(run, row, outcome, set)
      // L'arrêt « à relire » est dit : la fusion suivante de ce travail est celle de l'utilisateur.
      if (outcome.status === 'resolved') await this.deps.cycle.markReviewed(target)
      return next
    } catch (error) {
      // Base extraite ailleurs, dépôt principal qui refuse le fast-forward… : rien n'a avancé.
      set({ state: 'failed', error: messageOf(error) })
      run.merge.status = 'failed'
      return false
    }
  }

  private settle(
    run: Run,
    row: ChildrenMergeRow,
    outcome: MergeOutcome,
    set: (patch: Partial<ChildrenMergeRow>) => void
  ): boolean {
    switch (outcome.status) {
      case 'merged':
        delete row.files
        set({ state: 'merged' })
        return true
      case 'nothing':
        set({ state: 'up-to-date' })
        return true
      case 'dirty':
        // Des modifications sont apparues depuis la carte : la fille est sautée, pas commitée.
        set({ state: 'dirty' })
        return true
      case 'conflicts':
        set({ state: 'conflict', files: outcome.files })
        run.merge.status = 'conflict'
        return false
      case 'resolved':
        // Fiche 289 : conflit résolu par l'agent, commité dans sa branche ; la chaîne s'arrête.
        run.merge.status = 'review'
        set({ state: 'resolved', files: outcome.files })
        return false
      case 'main-dirty':
        // Le dossier principal a changé pendant la chaîne (la mère y travaille) : rien n'a avancé.
        set({
          state: 'failed',
          error: t('childrenMerge.error.mainDirty', {
            count: outcome.files.length,
            files: fileList(outcome.files)
          })
        })
        run.merge.status = 'failed'
        return false
    }
  }

  /** Remet ce qui a été mis de côté au départ ; si ça ne revient pas, l'entrée reste et c'est dit. */
  private async restore(motherId: string, run: Run, handle: StashHandle): Promise<void> {
    try {
      const { cycle } = this.deps
      const outcome = await cycle.inRepoQueue(handle.root, () => cycle.restoreMain(handle))
      run.merge.stash = outcome.restored
        ? { state: 'restored', count: outcome.count }
        : { state: 'failed', ...outcome }
    } catch (error) {
      run.merge.stash = {
        state: 'failed',
        count: handle.count,
        ref: handle.hash.slice(0, 7),
        conflicts: []
      }
      this.deps.log?.(motherId, `children merge: stash not restored (${messageOf(error)})`)
    }
  }

  /** « Puis nettoyer » : chaque fille fusionnée est archivée, son worktree et sa branche supprimés. */
  private async cleanup(motherId: string, run: Run): Promise<void> {
    for (const row of mergedRows(run.merge)) {
      try {
        // Jamais de travail détruit (fiche 264) : un travail qui travaille, dont la branche a bougé
        // depuis sa fusion ou dont le dossier a des modifications reste tel quel, et c'est dit.
        const target = this.target(row.childId)
        const child = this.children(motherId).find((c) => c.id === row.childId)
        const now = target ? await this.deps.cycle.worktreeHead(target) : undefined
        const merged = run.heads.get(row.childId)
        if (
          !target ||
          !child ||
          this.busy(child) ||
          this.reviewing(child.id) ||
          !merged ||
          now?.head !== merged ||
          now.dirty
        ) {
          row.error = t('childrenMerge.error.cleanupSkipped', { title: row.title })
          this.deps.log?.(motherId, `children merge: cleanup skipped (${row.childId})`)
          continue
        }
        // Fiche 301 : un worktree qui en contient un autre (petite-fille), ou une branche dont des
        // commits seraient perdus, reste tel quel ; vérifié avant que la fille quitte le sien.
        // Fiche 316 : ni un worktree partagé (« Repartir »), ni celui d'où part une autre fille,
        // ni des fichiers ignorés jamais annoncés ici — refusé, et c'est dit sur la ligne.
        if (target.sharedWith !== undefined) {
          throw new Error(t('worktreeCycle.cleanup.shared', { title: target.sharedWith }))
        }
        // Revue A D4 : supprimé d'abord (garde-fou compris), la fille ne quitte son worktree qu'ensuite ;
        // revue B v3 D5 : seulement si elle pourra le quitter (archivage permis), vérifié avant.
        this.deps.conversations.canLeaveWorktree(row.childId)
        await this.deps.worktrees.remove(target.worktree, {
          by: row.childId,
          // Fiche 316 : relu dans la file du dépôt, juste avant de supprimer.
          idle: () => {
            const again = this.children(motherId).find((c) => c.id === row.childId)
            if (!again || this.busy(again) || this.reviewing(row.childId)) {
              throw new Error(t('childrenMerge.error.cleanupSkipped', { title: row.title }))
            }
          }
        })
        this.deps.conversations.leaveWorktree(row.childId)
        row.cleaned = true
      } catch (error) {
        row.error = messageOf(error)
        this.deps.log?.(motherId, `children merge: cleanup failed (${messageOf(error)})`)
      }
    }
  }

  /** État posé dans le fil de la mère ; mère supprimée entre-temps : la chaîne s'arrête. */
  private emit(motherId: string, run: Run): void {
    const posted = this.deps.conversations.post(motherId, {
      type: 'children-merge',
      merge: structuredClone(run.merge)
    })
    if (!posted) run.stop = true
  }
}
