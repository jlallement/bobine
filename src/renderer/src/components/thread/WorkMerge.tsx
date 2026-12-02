import { Check, CircleExclamationPoint, GitMerge, LoaderCircle } from 'lucide-react'
import { AbortableActions } from '../panel/MergeAbort'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConversationSummary } from '@shared/agent'
import { childState } from '@shared/children'
import {
  mergeActive,
  mergeSummary,
  type ChildrenMerge,
  type ChildrenMergePlan,
  type ChildrenMergeRow,
  type MergeCandidate
} from '@shared/children-merge'
import { currentLocale } from '@shared/i18n/format'
import { translate } from '@shared/i18n/message'
import type { WorkCardData } from '@shared/role-request'
import type { TranscriptItem } from '@shared/transcript'
import { useWorkFacts } from './work-layout-context'
import { ipcErrorText } from '../../ipc-errors'
import { MainDirtyCard, stashSentence } from '../panel/MainDirtyCard'
import { stashOutcome } from './SubtasksMergeResult'
import { ReasonButton } from '../common/ReasonButton'
import { FileStats, type SubtasksInfo } from './Subtasks'
import {
  planReadAfter,
  useChildrenMerge,
  type ChildrenMergeActions,
  type ChildrenMergeState
} from './SubtasksMerge'

/**
 * Fusion d'un travail qui écrit, dans sa carte (fiche 264, écran C) : « Fusionner dans main »,
 * puis les étapes que la fusion fait réellement (fusion de la branche, conflit que le travail
 * résout), « Arrêter », et le résultat (« Fusionné dans main · branche supprimée ») ; un conflit
 * qui reste se reprend comme dans « Sous-tâches » (Réessayer, Abandonner, Voir le conflit). Rien
 * d'inventé : ni « main n'a pas bougé », ni « tests de la branche » (décision 8 de la fiche 260).
 *
 * C'est la fusion enchaînée de la fiche 120, sur ce seul travail et avec « Puis nettoyer » : le
 * main la fait, son état arrive dans le fil (élément `children-merge`), la carte le lit.
 */

/** Ce que la carte sait de la fusion de son travail. */
export interface WorkMergeControl {
  motherId: string
  actions: ChildrenMergeActions
  state: ChildrenMergeState
  /** Ce que le main a lu de sa branche ; absent : pas lue, ou pas en worktree. */
  candidate: MergeCandidate | undefined
  /** Sa ligne dans la dernière fusion qui le touche. */
  row: ChildrenMergeRow | undefined
  /** Une fusion qui le touche avance. */
  active: boolean
  /**
   * Ses branches ont été lues depuis que la carte en a besoin (fiche 250) : avant, le pied ne sait
   * pas encore s'il proposera « Fusionner dans main », qui arriverait en tête de ses boutons.
   */
  read: boolean
  /** « Fusionner dans main » se propose : branche prête, rien ne bloque, aucune fusion en cours. */
  startable: boolean
  busy: boolean
  error: string | null
  /** Lance la fusion (`stash` : le dossier principal mis de côté le temps de la fusion). */
  start: (stash?: true) => void
  run: (action: () => Promise<unknown>) => void
}

/**
 * Fusion du travail d'une carte : lue seulement pour un rôle qui écrit (ou un travail sans rôle)
 * dans sa branche, hors d'une carte de groupe (qui a son pied), et seulement si l'app sait fusionner.
 */
export function useWorkMerge(
  card: WorkCardData,
  child: ConversationSummary | undefined,
  info: SubtasksInfo | undefined,
  items: readonly TranscriptItem[],
  enabled: boolean
): WorkMergeControl | undefined {
  const motherId = info?.motherId
  const actions = info?.merge
  // Une fusion déjà faite reste dite après le nettoyage (plus de branche, conversation archivée).
  const merged = !!useWorkFacts(card.childId).merge
  const on =
    enabled && !card.role?.readOnly && (!!child?.branch || merged) && !!motherId && !!actions
  // Toutes les filles de la conversation : la même clé que les autres cartes, un seul plan lu.
  const rows = useMemo(
    () =>
      (info?.children ?? []).map((c) => ({
        child: c,
        state: childState(c, info?.attention[c.id])
      })),
    [info?.children, info?.attention]
  )
  const state = useChildrenMerge(on ? motherId : undefined, on ? actions : undefined, rows, items, [
    card.childId
  ])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Lu une fois pour cet état du travail, le reste : un autre travail qui change d'état fait relire
  // les branches, et les boutons déjà montrés ne disparaissent pas le temps de cette lecture.
  const [read, setRead] = useState(false)
  if (read !== (on && (read || state.read))) setRead(on && (read || state.read))
  if (!on || !motherId || !actions) return undefined
  const candidate = state.plan?.children.find((c) => c.id === card.childId)
  const row = state.merge?.rows.find((r) => r.childId === card.childId)
  const active = !!state.merge && mergeActive(state.merge) && !!row
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    void action()
      .catch((e: unknown) => setError(ipcErrorText(e)))
      .finally(() => {
        setBusy(false)
        state.refresh()
      })
  }
  const startable =
    candidate?.state === 'ready' && !state.plan?.blocked && !state.plan?.running && !active
  return {
    motherId,
    actions,
    state,
    candidate,
    row,
    active,
    read,
    startable,
    busy,
    error,
    // Une seule branche, puis nettoyée : « Fusionné dans main · branche supprimée » (maquette C).
    start: (stash) => run(() => actions.start(motherId, [card.childId], true, stash)),
    run
  }
}

/** « Fusionner dans main » au pied de la carte. */
export function WorkMergeButton({
  control,
  secondary = false,
  reviewing = false
}: {
  control: WorkMergeControl
  /** Une remarque haute ou moyenne de sa relecture attend sa correction (fiche 265). */
  secondary?: boolean
  /** Sa relecture tourne : la fusion attend sa fin (revue QA de la fiche 265). */
  reviewing?: boolean
}) {
  const { t } = useTranslation()
  if (!control.startable || !control.candidate) return null
  return (
    // Fiche 287 : en relecture, la raison au survol et au clavier (pas un `title` sur un bouton
    // désactivé, que ni le pointeur ni le clavier n'atteignent).
    <ReasonButton
      className={`btn small${secondary ? '' : ' primary'}`}
      disabled={control.busy}
      reason={reviewing ? t('workMerge.reviewing') : undefined}
      onClick={() => control.start()}
      data-testid="work-merge-start"
    >
      <GitMerge size={13} aria-hidden />
      {t('workMerge.action', { base: control.candidate.base })}
    </ReasonButton>
  )
}

/** Fichiers cités, dans la langue : « a.ts, b.ts et c.ts ». */
const fileList = (files: readonly string[] | undefined): string =>
  new Intl.ListFormat(currentLocale(), { type: 'conjunction' }).format(files ?? [])

/**
 * La boîte de fusion de la carte : progression, résultat, conflit ou ce qui bloque. Rien tant que
 * la fusion n'a pas été demandée et que rien ne la bloque.
 */
export function WorkMergeBox({
  control,
  card,
  name
}: {
  control: WorkMergeControl
  card: WorkCardData
  /** Nom du travail, dit pendant qu'il résout un conflit. */
  name: string
}) {
  const { t } = useTranslation()
  const { state, row, candidate, motherId, actions } = control
  const merge = state.merge
  const errorLine = control.error && (
    <div role="alert" className="browser-error git-error" data-testid="work-merge-error">
      {control.error}
    </div>
  )
  if (merge && row && control.active) {
    return (
      <div className="work-merge-box" data-testid="work-merge" data-status="running">
        <MergeSteps row={row} base={merge.base} name={name} />
        <div className="work-merge-actions">
          <button
            type="button"
            className="btn ghost small"
            disabled={merge.status === 'stopping' || control.busy}
            onClick={() => control.run(() => actions.stop(motherId, merge.runId))}
            data-testid="work-merge-stop"
          >
            {merge.status === 'stopping' ? t('childrenMerge.stopping') : t('childrenMerge.stop')}
          </button>
        </div>
        {errorLine}
      </div>
    )
  }
  // Conflit encore là (la branche le dit, lue après l'arrêt de la fusion) : reprise, abandon, ou le
  // voir.
  if (merge && row && conflictStays(row, candidate, state.plan, merge)) {
    return (
      <div className="work-merge-box err" data-testid="work-merge" data-status="conflict">
        <div className="work-merge-row">
          <CircleExclamationPoint size={13} aria-hidden />
          <span>{t('workMerge.conflict', { files: fileList(row.files) })}</span>
        </div>
        <AbortableActions
          className="work-merge-actions"
          label={t('childrenMerge.abort')}
          testId="work-merge-abort"
          busy={control.busy}
          abort={(confirmed) =>
            confirmed
              ? actions.abort(card.childId, { confirmed: true })
              : actions.abort(card.childId)
          }
          run={control.run}
          before={
            <button
              type="button"
              className="btn small primary"
              disabled={control.busy || !!state.plan?.running}
              onClick={() => control.start()}
              data-testid="work-merge-retry"
            >
              {t('childrenMerge.retry')}
            </button>
          }
          after={
            <button
              type="button"
              className="btn small"
              onClick={() => actions.openGit(card.childId)}
              data-testid="work-merge-show"
            >
              {t('childrenMerge.showConflict')}
            </button>
          }
        />
        {errorLine}
      </div>
    )
  }
  const stale = staleOutcome(row, candidate)
  const outcome =
    merge && row && !stale ? (
      <MergeOutcome
        row={row}
        merge={merge}
        name={name}
        onShow={() => actions.openGit(card.childId, 'conversation')}
      />
    ) : null
  // Avant toute fusion (ou après une issue) : ce qui empêcherait « Fusionner dans main ».
  const blocked = candidate?.state === 'ready' && !control.active && state.plan?.blocked
  const otherRunning = candidate?.state === 'ready' && state.plan?.running && !control.active
  if (!outcome && !blocked && !otherRunning && !errorLine) return null
  return (
    <>
      {outcome}
      {otherRunning && (
        <div className="work-merge-note" data-testid="work-merge-busy">
          {t('workMerge.busy')}
        </div>
      )}
      {blocked && state.plan && (
        <div className="work-merge-box" data-testid="work-merge-blocked">
          {state.plan.blocked?.reason === 'main-dirty' ? (
            <MainDirtyCard
              conversationId={motherId}
              dirty={{ ...state.plan.blocked, root: state.plan.blocked.path }}
              onReread={state.refresh}
              busy={control.busy || state.plan.running}
              onCommit={(message, files, left) =>
                // Fiche 244 : les décochés restent ; mis de côté le temps de la fusion. Fiche 287 :
                // un seul appel, le main ne committe que si rien ne refuse la fusion.
                control.run(() =>
                  actions.start(motherId, [card.childId], true, left > 0 ? true : undefined, {
                    message,
                    files
                  })
                )
              }
              onStash={() => control.start(true)}
            />
          ) : (
            <div className="work-merge-row">
              {mergeSummary(state.plan, (titles) => titles.join(', '))
                .filter((m) => m.key === 'childrenMerge.summary.baseElsewhere')
                .map(translate)
                .join(' ')}
            </div>
          )}
        </div>
      )}
      {errorLine}
    </>
  )
}

/** Les étapes réelles d'une fusion en cours : la branche, puis le conflit que le travail résout. */
function MergeSteps({ row, base, name }: { row: ChildrenMergeRow; base: string; name: string }) {
  const { t } = useTranslation()
  const branch = row.branch ?? ''
  if (row.state === 'pending') {
    return (
      <div className="work-merge-row" data-testid="work-merge-step" data-step="pending">
        <LoaderCircle size={13} className="spin" aria-hidden />
        <span>{t('workMerge.step.pending')}</span>
      </div>
    )
  }
  const resolving = row.state === 'resolving'
  return (
    <>
      <div
        className={`work-merge-row${resolving ? ' done' : ''}`}
        data-testid="work-merge-step"
        data-step="merge"
      >
        {resolving ? (
          <CircleExclamationPoint size={13} aria-hidden />
        ) : (
          <LoaderCircle size={13} className="spin" aria-hidden />
        )}
        <span>
          {resolving
            ? t('workMerge.step.conflict', { files: fileList(row.files) })
            : t('workMerge.step.merging', { branch, base })}
        </span>
      </div>
      {resolving && (
        <div className="work-merge-row" data-testid="work-merge-step" data-step="resolving">
          <LoaderCircle size={13} className="spin" aria-hidden />
          <span>{t('workMerge.step.resolving', { name })}</span>
        </div>
      )}
    </>
  )
}

/** Issue de la dernière fusion de ce travail. */
function MergeOutcome({
  row,
  merge,
  name,
  onShow
}: {
  row: ChildrenMergeRow
  merge: NonNullable<ChildrenMergeState['merge']>
  name: string
  /** « Voir la résolution » d'un conflit résolu par son agent (fiche 289) : sa vue Git. */
  onShow: () => void
}) {
  const { t } = useTranslation()
  const ok = row.state === 'merged' || row.state === 'up-to-date'
  const lines: string[] = []
  if (row.state === 'merged') {
    lines.push(t(row.cleaned ? 'workMerge.doneCleaned' : 'workMerge.done', { base: merge.base }))
  } else if (row.state === 'up-to-date') lines.push(t('workMerge.upToDate', { base: merge.base }))
  else if (row.state === 'dirty') lines.push(t('workMerge.dirty'))
  else if (row.state === 'failed') lines.push(t('workMerge.failed', { error: row.error ?? '' }))
  else if (row.state === 'conflict') {
    lines.push(t('workMerge.conflict', { files: fileList(row.files) }))
  } else if (row.state === 'resolved') {
    lines.push(t('workMerge.resolved', { name, files: fileList(row.files), base: merge.base }))
  } else if (row.state === 'pending') {
    lines.push(t(merge.interrupted ? 'workMerge.interrupted' : 'workMerge.stopped'))
  }
  if (ok && row.cleaned) lines.push(t('workMerge.archived'))
  if (ok && !row.cleaned && row.error) {
    lines.push(t('workMerge.cleanupFailed', { error: row.error }))
  }
  if (lines.length === 0) return null
  const [first, ...rest] = lines
  const review = row.state === 'resolved'
  // La mise de côté vaut pour toute la fusion : dite sur la dernière ligne qui a fusionné.
  const stash = ok ? stashOutcome(merge) : undefined
  return (
    <div
      className={`work-merge-box${ok ? ' ok' : review ? ' review' : ' err'}`}
      data-testid="work-merge-result"
      data-state={row.state}
    >
      <div className="work-merge-row strong">
        {ok ? <Check size={13} aria-hidden /> : <CircleExclamationPoint size={13} aria-hidden />}
        <span>{first}</span>
      </div>
      {ok && row.commit && (
        // Ce que la fusion a fait (fiche 264, revue UX) : le commit de la base, et ce qu'elle a apporté.
        <div className="work-merge-row muted" data-testid="work-merge-commit">
          {t('workMerge.commit', { commit: row.commit })}
          {row.fileCount !== undefined && (
            <>
              {' · '}
              <FileStats
                report={{
                  fileCount: row.fileCount,
                  added: row.added ?? 0,
                  removed: row.removed ?? 0
                }}
              />
            </>
          )}
        </div>
      )}
      {rest.map((line) => (
        <div key={line} className="work-merge-row muted">
          {line}
        </div>
      ))}
      {stash && (
        // Chasse 1.4 dev (F2) : ce que « Mettre de côté » est devenu, toujours dit — revenu, ou
        // resté dans git stash avec la commande qui le reprend.
        <div
          className={`work-merge-row${stash.restored ? ' muted' : ' warn'}`}
          data-testid="work-merge-stash"
          data-restored={stash.restored ? 'true' : 'false'}
        >
          {stashSentence(stash)}
        </div>
      )}
      {review && (
        <div className="work-merge-actions">
          <button
            type="button"
            className="btn small"
            onClick={onShow}
            data-testid="work-merge-resolution"
          >
            {t('childrenMerge.showResolution')}
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * L'issue d'avant n'est plus d'actualité : branche de nouveau prête (nouveaux commits, conflit
 * abandonné, fusion arrêtée avant elle). Un échec reste (il dit pourquoi) ; un conflit résolu par son
 * agent reste à relire, sa branche prête, tant qu'il n'est pas fusionné (fiche 289).
 */
function staleOutcome(
  row: ChildrenMergeRow | undefined,
  candidate: MergeCandidate | undefined
): boolean {
  // Son dossier ou sa branche ont disparu (`error`) : plus rien à relire ni à fusionner.
  if (row?.state === 'resolved')
    return candidate?.state === 'merged' || candidate?.state === 'error'
  return candidate?.state === 'ready' && row?.state !== 'failed' && row?.state !== 'dirty'
}

/** Le conflit de ce travail reste : sa branche le dit encore, lue après l'arrêt de la fusion. */
function conflictStays(
  row: ChildrenMergeRow,
  candidate: MergeCandidate | undefined,
  plan: ChildrenMergePlan | undefined,
  merge: ChildrenMerge
): boolean {
  return row.state === 'conflict' && candidate?.state === 'conflict' && planReadAfter(plan, merge)
}
