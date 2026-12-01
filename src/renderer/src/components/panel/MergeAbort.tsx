/**
 * « Abandonner » une fusion arrêtée sur des conflits (fiche 316, audit de la 1.3.0, n° 6) : si la
 * résolution a commencé (à la main ou par l'agent), le main ne touche à rien et demande une
 * confirmation ; elle s'affiche ici, sur place, avec ce qui serait perdu. Utilisé par la vue Git et
 * les cartes des travaux.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Réponse du main : `needsConfirm`, rien n'a été touché. */
const needsConfirm = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (value as { needsConfirm?: unknown }).needsConfirm === true

export function MergeAbortButton({
  label,
  testId,
  disabled,
  abort,
  run,
  onAborted
}: {
  label: string
  testId: string
  disabled: boolean
  /** `git merge --abort` par le main ; `confirmed` : l'utilisateur a confirmé la perte. */
  abort: (confirmed: boolean) => Promise<unknown>
  /** L'action dans l'enveloppe du parent (occupé, erreur dite). */
  run: (action: () => Promise<unknown>) => unknown
  onAborted?: () => void
}) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const go = (confirmed: boolean) =>
    run(async () => {
      const done = await abort(confirmed)
      if (needsConfirm(done)) return setAsking(true)
      setAsking(false)
      onAborted?.()
    })
  if (asking) {
    return (
      <span className="worktree-abort-ask" role="alert" data-testid={`${testId}-ask`}>
        <span>{t('worktreeCycle.merge.abortAsk')}</span>
        <button
          type="button"
          className="btn small primary"
          disabled={disabled}
          onClick={() => setAsking(false)}
          data-testid={`${testId}-keep`}
        >
          {t('worktreeCycle.merge.abortKeep')}
        </button>
        <button
          type="button"
          className="btn small danger"
          disabled={disabled}
          onClick={() => void go(true)}
          data-testid={`${testId}-confirm`}
        >
          {t('worktreeCycle.merge.abortConfirm')}
        </button>
      </span>
    )
  }
  return (
    <button
      type="button"
      className="btn small ghost"
      disabled={disabled}
      onClick={() => void go(false)}
      data-testid={testId}
    >
      {label}
    </button>
  )
}
