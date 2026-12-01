/**
 * La question de « Nettoyer » (fiches 301, 316), sortie de `WorktreeBar.tsx` : tout ce qui serait
 * effacé est dit avant — modifications non commitées, commits gardés nulle part ailleurs, fichiers
 * ignorés (`.env.local`, base locale…) —, « Garder » par défaut s'il y a quelque chose à perdre. La
 * branche distante n'est jamais supprimée (ADR-0083). Worktree partagé (« Repartir ») : seule la
 * conversation est archivée, le worktree reste à l'autre.
 */
import { useEffect, useRef } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { WorktreeCycleView } from '@shared/worktree-cycle'

/** Les comptes vus, envoyés avec la confirmation : au-delà, le main refuse (fiche 316). */
export function cleanupSeen(
  info: Pick<WorktreeCycleView, 'lost' | 'dirty' | 'ignored' | 'sharedWith'>
): { lost?: number; dirty?: number; ignored?: number } | undefined {
  if (info.sharedWith !== undefined) return undefined
  const seen = {
    ...((info.lost ?? 0) > 0 ? { lost: info.lost } : {}),
    ...(info.dirty > 0 ? { dirty: info.dirty } : {}),
    ...((info.ignored ?? 0) > 0 ? { ignored: info.ignored } : {})
  }
  return Object.keys(seen).length > 0 ? seen : undefined
}

export function WorktreeCleanupAsk({
  info,
  remoteToo,
  busy,
  onKeep,
  onConfirm
}: {
  info: WorktreeCycleView
  /** PR fusionnée : la question dit que la branche distante reste. */
  remoteToo: boolean
  busy: boolean
  onKeep: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const shared = info.sharedWith !== undefined
  const lost = shared ? 0 : (info.lost ?? 0)
  const dirty = shared ? 0 : info.dirty
  const ignored = shared ? 0 : (info.ignored ?? 0)
  const losing = dirty > 0 || lost > 0 || ignored > 0
  // « Garder » prend le focus, même si le compte arrive après l'ouverture (relecture, N1).
  const keepRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (losing) keepRef.current?.focus()
  }, [losing])
  const key = shared
    ? 'worktreeCycle.cleanup.askShared'
    : remoteToo
      ? 'worktreeCycle.cleanup.askRemote'
      : 'worktreeCycle.cleanup.ask'
  const lines: { id: string; text: string }[] = [
    ...(dirty > 0 ? [{ id: 'loss', text: t('worktreeCycle.cleanup.loss', { count: dirty }) }] : []),
    ...(lost > 0 ? [{ id: 'lost', text: t('worktreeCycle.cleanup.lost', { count: lost }) }] : []),
    ...(ignored > 0
      ? [{ id: 'ignored', text: t('worktreeCycle.cleanup.ignored', { count: ignored }) }]
      : [])
  ]
  return (
    <div className="worktree-form" data-testid="worktree-cleanup-ask">
      <span>
        <Trans
          t={t}
          i18nKey={key}
          values={{ branch: info.moved?.from ?? info.branch, title: info.sharedWith ?? '' }}
          components={{ code: <code /> }}
        />
      </span>
      {lines.map((line) => (
        <span
          key={line.id}
          className="worktree-cleanup-loss"
          role="alert"
          data-testid={`worktree-cleanup-${line.id}`}
        >
          {line.text}
        </span>
      ))}
      <div className="worktree-form-actions">
        <button
          className={`btn small ${losing ? 'primary' : 'ghost'}`}
          onClick={onKeep}
          ref={keepRef}
          data-testid="worktree-cleanup-keep"
        >
          {t('worktreeCycle.cleanup.keep')}
        </button>
        <button
          className="btn small danger"
          disabled={busy}
          onClick={onConfirm}
          data-testid="worktree-cleanup-confirm"
        >
          {t('worktreeCycle.cleanup.confirm')}
        </button>
      </div>
    </div>
  )
}
