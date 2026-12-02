/**
 * « Abandonner » une fusion arrêtée sur des conflits (fiche 316, audit de la 1.3.0 n° 6, revue C
 * B1) : si la résolution a commencé (à la main ou par l'agent), le main ne touche à rien et demande
 * une confirmation. Elle **remplace** la rangée d'actions (`ConfirmBlock`) : pendant la question,
 * les autres actions ne sont plus là. Vue Git et cartes des travaux.
 */
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmBlock } from './ConfirmBlock'

/** Réponse du main : `needsConfirm`, rien n'a été touché. */
const needsConfirm = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (value as { needsConfirm?: unknown }).needsConfirm === true

/** L'état de la question d'abandon : `asking` remplace la rangée d'actions du parent. */
export function useMergeAbort(options: {
  /** `git merge --abort` par le main ; `confirmed` : l'utilisateur a confirmé la perte. */
  abort: (confirmed: boolean) => Promise<unknown>
  /** L'action dans l'enveloppe du parent (occupé, erreur dite). */
  run: (action: () => Promise<unknown>) => unknown
  onAborted?: () => void
}) {
  const [asking, setAsking] = useState(false)
  const go = (confirmed: boolean) =>
    options.run(async () => {
      const done = await options.abort(confirmed)
      if (needsConfirm(done)) return setAsking(true)
      setAsking(false)
      options.onAborted?.()
    })
  return {
    asking,
    start: () => void go(false),
    confirm: () => void go(true),
    cancel: () => setAsking(false)
  }
}

/** La question, à la place de la rangée d'actions. */
export function MergeAbortConfirm({
  testId,
  busy,
  confirm,
  cancel
}: {
  testId: string
  busy: boolean
  confirm: () => void
  cancel: () => void
}) {
  const { t } = useTranslation()
  return (
    <ConfirmBlock
      testId={`${testId}-ask`}
      idPrefix={testId}
      question={<b>{t('worktreeCycle.merge.abortAsk')}</b>}
      losses={[{ id: 'loss', text: t('worktreeCycle.merge.abortLoss') }]}
      refuse={t('worktreeCycle.merge.abortKeep')}
      action={t('worktreeCycle.merge.abortConfirm')}
      busy={busy}
      onRefuse={cancel}
      onAction={confirm}
      // Revue C v3 D1 : le focus revient au bouton « Abandonner » remis à sa place.
      returnFocus={() => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)}
    />
  )
}

/**
 * Une rangée d'actions avec « Abandonner » (cartes des travaux) : pendant la question, la rangée
 * entière laisse place à la confirmation (revue C, B1).
 */
export function AbortableActions({
  className,
  label,
  testId,
  busy,
  abort,
  run,
  before,
  after
}: {
  className: string
  label: string
  testId: string
  busy: boolean
  abort: (confirmed: boolean) => Promise<unknown>
  run: (action: () => Promise<unknown>) => unknown
  /** Les autres actions de la rangée, avant et après « Abandonner ». */
  before?: ReactNode
  after?: ReactNode
}) {
  const state = useMergeAbort({ abort, run })
  if (state.asking) {
    return (
      <MergeAbortConfirm
        testId={testId}
        busy={busy}
        confirm={state.confirm}
        cancel={state.cancel}
      />
    )
  }
  return (
    <div className={className}>
      {before}
      <button
        type="button"
        className="btn small ghost"
        disabled={busy}
        onClick={state.start}
        data-testid={testId}
      >
        {label}
      </button>
      {after}
    </div>
  )
}
