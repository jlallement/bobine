/**
 * Bilan de la dernière fusion des filles ou des travaux d'une carte (fiches 120, 264), sorti de
 * `SubtasksMerge.tsx` (plafond de 800 lignes, fiche 089) quand la fiche 307 y a ajouté le bilan
 * d'une carte entrée dans la base en plusieurs fusions.
 */
import { Check, CircleExclamationPoint } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { mergedRows, type ChildrenMerge, type ChildrenMergeRow } from '@shared/children-merge'
import type { StashOutcome } from '@shared/worktree-cycle'
import { stashSentence } from '../panel/MainDirtyCard'
import type { MergeTexts } from './SubtasksMerge'

/** Clés des phrases du bilan, selon la carte (« travaux » ou « filles »). */
type ResultTexts = Pick<MergeTexts, 'done' | 'stopped' | 'interrupted'>

/** Bilan d'une carte de groupe entrée dans la base par plusieurs fusions (fiche 307). */
export interface MergeTally {
  merged: number
  upToDate: number
  merges: number
}

/** Durée d'une fusion : « < 1 s », « 12 s », « 1 min 5 s ». */
function useDuration(): (ms: number) => string {
  const { t } = useTranslation()
  return (ms) => {
    // Jamais « 0 s » ni « 1 s » pour une fusion éclair : « < 1 s » (fiche 266).
    if (ms < 1000) return t('transcript.duration.underSecond')
    const total = Math.round(ms / 1000)
    if (total < 60) return t('childrenMerge.duration.seconds', { count: total })
    return t('childrenMerge.duration.minutes', {
      minutes: Math.floor(total / 60),
      seconds: total % 60
    })
  }
}

/** Issue de la dernière fusion : fusionnées et durée, arrêt, conflit ou échec. */
export function MergeResult({
  merge,
  conflict,
  review,
  gone,
  titles,
  texts,
  tally
}: {
  merge: ChildrenMerge & { interrupted?: true }
  conflict: ChildrenMergeRow | undefined
  /** Conflit résolu par son agent, à relire avant de fusionner (fiche 289). */
  review: ChildrenMergeRow | undefined
  /** Le même, mais son dossier de travail ou sa branche n'existent plus (fiche 289). */
  gone: ChildrenMergeRow | undefined
  titles: (list: readonly string[]) => string
  /** Textes de la carte : « travaux » ou « filles ». */
  texts: ResultTexts
  tally?: MergeTally | undefined
}) {
  const { t } = useTranslation()
  const duration = useDuration()
  const merged = merge.rows.filter((r) => r.state === 'merged').length
  const upToDate = tally?.upToDate ?? merge.rows.filter((r) => r.state === 'up-to-date').length
  const cleaned = mergedRows(merge).filter((r) => r.cleaned).length
  const failed = merge.rows.find((r) => r.state === 'failed' && merge.status === 'failed')
  const sentences: string[] = []
  if (conflict) {
    sentences.push(
      t('childrenMerge.result.conflict', {
        title: titles([conflict.title]),
        files: (conflict.files ?? []).join(', ')
      })
    )
  } else if (failed) {
    sentences.push(
      t('childrenMerge.result.failed', { title: titles([failed.title]), error: failed.error ?? '' })
    )
  } else if (gone) {
    sentences.push(t('childrenMerge.result.reviewGone', { title: titles([gone.title]) }))
  } else if (review) {
    // L'action d'abord (revue UX/BA) : la ligne à relire, puis ce qui est déjà entré dans la base.
    sentences.push(
      t('childrenMerge.result.review', {
        title: titles([review.title]),
        files: (review.files ?? []).join(', '),
        base: merge.base
      })
    )
    if (merged > 0) {
      sentences.push(t('childrenMerge.result.reviewMerged', { count: merged, base: merge.base }))
    }
  } else if (merge.status === 'done' && tally) {
    sentences.push(
      t('workGroup.merge.result.doneInSteps', {
        count: tally.merged,
        base: merge.base,
        merges: tally.merges
      })
    )
  } else if (merge.status === 'done') {
    sentences.push(
      t(texts.done, {
        count: merged,
        base: merge.base,
        duration: duration((merge.endedAt ?? merge.startedAt) - merge.startedAt)
      })
    )
  } else {
    sentences.push(
      t(merge.interrupted ? texts.interrupted : texts.stopped, {
        count: merged,
        base: merge.base
      })
    )
  }
  if (upToDate > 0) sentences.push(t('childrenMerge.result.upToDate', { count: upToDate }))
  if (cleaned > 0) sentences.push(t('childrenMerge.result.cleaned', { count: cleaned }))
  const stash = stashOutcome(merge)
  if (stash) sentences.push(stashSentence(stash))
  const ok = merge.status === 'done'
  return (
    <div
      className={`subtasks-merge-result${ok ? ' ok' : conflict || failed || gone ? ' err' : review ? ' warn' : ''}`}
      data-testid="subtasks-merge-result"
      data-status={merge.status}
    >
      {ok ? (
        <Check size={13} />
      ) : conflict || failed || review || gone ? (
        <CircleExclamationPoint size={13} />
      ) : null}
      {review ? (
        <span>
          <strong>{sentences[0]}</strong> {sentences.slice(1).join(' ')}
        </span>
      ) : (
        <span>{sentences.join(' ')}</span>
      )}
    </div>
  )
}

/** Issue de la mise de côté d'une fusion finie (fiche 123), telle que la barre du worktree la dit. */
export function stashOutcome(merge: ChildrenMerge): StashOutcome | undefined {
  const { stash } = merge
  if (stash?.state === 'failed') {
    return {
      restored: false,
      count: stash.count,
      ref: stash.ref,
      conflicts: stash.conflicts,
      ...(stash.command ? { command: stash.command } : {}),
      ...(stash.dirty ? { dirty: stash.dirty } : {})
    }
  }
  return stash?.state === 'restored' ? { restored: true, count: stash.count } : undefined
}
