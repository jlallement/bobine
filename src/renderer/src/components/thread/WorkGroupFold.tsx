import { ChevronDown, ChevronRight } from 'lucide-react'
import { useRef, useState, type AnimationEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { TranscriptItem } from '@shared/transcript'
import type { WorkGroupData } from '@shared/work-groups'
import { ipcErrorText } from '../../ipc-errors'
import { outcomeOf } from './ChildProposals'
import { rowMerge } from './Subtasks'
import type { ChildrenMergeState } from './SubtasksMerge'
import type { RowWork } from './WorkGroupRow'
import '../../work-group-fold.css'

/**
 * La carte de groupe se replie après une fusion réussie (fiche 306) : ses travaux lancés (deux au
 * moins) sont dans la base par la même fusion finie, et le sont encore. Ses lignes passent sous
 * « Afficher les N travaux » ; le bilan de la fusion reste au pied de la carte.
 */
export function mergedIn(
  group: WorkGroupData,
  works: readonly RowWork[],
  merging: ChildrenMergeState,
  items: readonly TranscriptItem[],
  /** Lignes encore à décider : la carte attend, elle ne se replie pas. */
  pending = 0
): boolean {
  const merge = merging.merge
  if (pending > 0 || merge?.status !== 'done' || works.length < 2) return false
  // Chaque ligne est un travail lancé, ou une proposition réglée autrement (refusée, faite ici,
  // expirée) ; une ligne qui démarre encore, ou dont le lancement a échoué, garde la carte ouverte.
  const settled = group.rows.every((row) => {
    if (row.work) return true
    const outcome = row.proposal ? outcomeOf(row.proposal) : undefined
    return outcome === 'refuse' || outcome === 'here' || outcome === 'expired'
  })
  if (!settled) return false
  return works.every((w) => {
    const id = w.card.childId
    const row = merge.rows.find((r) => r.childId === id)
    const now = rowMerge(merging, id, items).mergeState
    return (
      (row?.state === 'merged' || row?.state === 'up-to-date') &&
      (now === 'merged' || now === 'up-to-date')
    )
  })
}

/**
 * Travaux fusionnés qu'on peut nettoyer sans rien perdre : pas encore nettoyés, leur branche
 * entièrement dans la base et leur dossier sans modification (lu dans le plan des branches).
 */
export function cleanableWorks(
  works: readonly RowWork[],
  merging: ChildrenMergeState,
  items: readonly TranscriptItem[]
): string[] {
  return works.flatMap((w) => {
    const id = w.card.childId
    if (rowMerge(merging, id, items).cleaned) return []
    const candidate = merging.plan?.children.find((c) => c.id === id)
    return candidate?.state === 'merged' && candidate.dirty === 0 ? [id] : []
  })
}

/**
 * Repli de la carte : replié tant que l'utilisateur n'a pas demandé à voir les lignes ; `flash` à
 * l'instant où la fusion réussit sous les yeux (pas à l'ouverture d'une conversation déjà fusionnée).
 */
export type MergeFold = ReturnType<typeof useMergeFold>

export function useMergeFold(merged: boolean) {
  const [shown, setShown] = useState(false)
  const [flash, setFlash] = useState(false)
  // État du rendu d'avant, ajusté pendant le rendu (pas d'effet) : seul un passage à « fusionné »
  // fait l'éclair.
  const [before, setBefore] = useState(merged)
  if (before !== merged) {
    setBefore(merged)
    setFlash(merged)
  }
  const folded = merged && !shown
  return {
    folded,
    merged,
    shown,
    toggle: () => setShown((s) => !s),
    flash,
    /** Ce que la carte porte : l'éclair, sa fin, l'état replié. */
    card: {
      className: flash ? ' merged-in' : '',
      onAnimationEnd: (event: AnimationEvent<HTMLElement>) => {
        if (event.animationName === 'diff-flash') setFlash(false)
      },
      folded: folded ? '' : undefined
    }
  }
}

/**
 * Ligne de la carte repliée : « Afficher les N travaux » (ou « Replier »), et « Nettoyer » quand des
 * travaux fusionnés peuvent l'être sans rien perdre (archiver la conversation, supprimer le
 * dossier de travail et la branche) : le même canal que « Nettoyer » de l'onglet Git
 * (`worktree:cleanup`), qui le dit aussi dans le fil de la conversation d'origine.
 */
export function WorkGroupFoldLine({
  fold,
  count,
  cleanable,
  cleanup,
  onCleaned
}: {
  fold: Pick<MergeFold, 'merged' | 'shown' | 'toggle'>
  count: number
  cleanable: readonly string[]
  cleanup: ((childId: string) => Promise<unknown>) | undefined
  onCleaned: () => void
}) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Deux clics rapides ne lancent pas deux fois la même suite (l'état n'est pas encore rendu).
  const running = useRef(false)
  const clean = async () => {
    if (!cleanup || running.current) return
    running.current = true
    setBusy(true)
    setError(null)
    try {
      // Un par un, dans l'ordre des lignes : un refus arrête la suite, et il est dit.
      for (const id of cleanable) await cleanup(id)
    } catch (e: unknown) {
      setError(ipcErrorText(e))
    } finally {
      running.current = false
      setBusy(false)
      onCleaned()
    }
  }
  if (!fold.merged) return null
  const { shown, toggle: onToggle } = fold
  const Chevron = shown ? ChevronDown : ChevronRight
  return (
    <>
      <div className="work-group-fold" data-testid="work-group-fold">
        <button
          type="button"
          className="link-button work-group-fold-toggle"
          aria-expanded={shown}
          onClick={onToggle}
          data-testid="work-group-fold-toggle"
        >
          <Chevron size={13} aria-hidden />
          {shown ? t('workGroup.fold.hide') : t('workGroup.fold.show', { count })}
        </button>
        {cleanup && cleanable.length > 0 && (
          <>
            <span className="work-group-fold-sep" aria-hidden>
              ·
            </span>
            <button
              type="button"
              className="link-button work-group-fold-clean"
              title={t('childrenMerge.cleanupHint')}
              disabled={busy}
              onClick={() => void clean()}
              data-testid="work-group-fold-clean"
            >
              {t('workGroup.fold.clean')}
            </button>
          </>
        )}
      </div>
      {error && (
        <div className="browser-error git-error" data-testid="work-group-fold-error">
          {error}
        </div>
      )}
    </>
  )
}
