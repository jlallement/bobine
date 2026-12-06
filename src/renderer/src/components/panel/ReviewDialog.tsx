import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { HelpFooterLink } from '../help/HelpLink'
import { useTipsContext } from '../../useTips'
import type { ConversationSummary, ProfileSummary } from '@shared/agent'
import { ipcErrorText } from '../../ipc-errors'
import { isFreeModel } from '@shared/usage'
import type { ReviewScopeView } from '@shared/review'
import {
  ChildOptions,
  childChoiceRequest,
  childModelAllowed,
  useMotherModel,
  type ChildChoice
} from '../sidebar/child-options'

/**
 * « Faire relire… » (fiche 177) : ce que relit la relecture, les points à surveiller, l'agent et
 * le modèle — ceux de la conversation relue, suggérés et à confirmer (règle de la fiche 160) ; un
 * autre modèle choisi est dit (« un regard neuf », fiche 265) —, et ce qu'elle coûte. Rien ne part sans
 * « Lancer la relecture » ; la conversation affichée ne change pas : le rôle Code reviewer répond
 * dans le fil (fiche 265). Ce qui sera relu est demandé au main à l'ouverture et dit avant le clic ;
 * rien à relire : le bouton est désactivé (fiche 330).
 */
export function ReviewDialog({
  author,
  profiles,
  onClose
}: {
  author: ConversationSummary
  profiles: ProfileSummary[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [focus, setFocus] = useState('')
  // Le modèle de la conversation (`null`), qui vient de répondre ; jamais un autre d'office
  // (recette du 2026-11-25 : un modèle annoncé par l'agent mais fermé au compte était proposé).
  const [choice, setChoice] = useState<ChildChoice>({
    profileId: author.profileId,
    modelValue: null
  })
  const model = useMotherModel(author.id, childModelAllowed(profiles, author))
  const current = model ? String(model.currentValue) : undefined
  const option = (value: string | null | undefined) => model?.options.find((o) => o.value === value)
  const currentName = option(current)?.name
  // Un modèle gratuit remplacé par un modèle qui ne l'est pas : dit (revue QA).
  const chosen = option(choice.modelValue)
  const was = option(current)
  const costChanges = !!chosen && !!was && isFreeModel(was) && !isFreeModel(chosen)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tips = useTipsContext()
  // `undefined` : en cours de calcul ; `null` : illisible (l'erreur est dite, le clic reste permis).
  const [scope, setScope] = useState<ReviewScopeView | null | undefined>(undefined)
  // Portée relue à l'ouverture, puis après un lancement refusé (elle a pu changer, fiche 330).
  const [asked, setAsked] = useState(0)
  useEffect(() => {
    let live = true
    window.api.conversations.reviewScope(author.id).then(
      (view) => live && setScope(view),
      (e: unknown) => {
        if (!live) return
        setScope(null)
        setError(ipcErrorText(e))
      }
    )
    return () => {
      live = false
    }
  }, [author.id, asked])
  const nothing = scope?.files === 0

  const launch = async () => {
    if (busy || scope === undefined || nothing) return
    setBusy(true)
    setError(null)
    try {
      await window.api.conversations.startReview(author.id, {
        ...(focus.trim() ? { focus } : {}),
        ...(scope?.key ? { expect: scope.key } : {}),
        ...childChoiceRequest(author, model, choice)
      })
      // Une relecture lancée : l'astuce « Faire relire » n'a plus lieu d'être (fiche 191).
      tips?.used('review')
      onClose()
    } catch (e) {
      setError(ipcErrorText(e))
      setBusy(false)
      setScope(undefined)
      setAsked((n) => n + 1)
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      void launch()
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="dialog confirm-dialog child-dialog review-dialog"
          data-testid="review-dialog"
        >
          <Dialog.Title className="confirm-title">
            {t('review.dialog.title', { title: author.title })}
          </Dialog.Title>
          <Dialog.Description className="confirm-text">
            {t('review.dialog.description')}
          </Dialog.Description>
          <p className="field-help" data-testid="review-scope">
            {scopeText(t, author, scope)}
          </p>
          <label className="form-field">
            <span className="field-label">{t('review.dialog.focus')}</span>
            <textarea
              className="field-input"
              rows={3}
              autoFocus
              value={focus}
              placeholder={t('review.dialog.placeholder')}
              onChange={(e) => setFocus(e.target.value)}
              onKeyDown={onKeyDown}
              data-testid="review-focus"
            />
          </label>
          <ChildOptions
            mother={author}
            profiles={profiles}
            model={model}
            choice={choice}
            onChange={setChoice}
            testId="review"
          />
          <p className="field-help" data-testid="review-suggested">
            {choice.modelValue !== null && model && currentName && choice.modelValue !== current
              ? t('review.dialog.suggestedOther', { model: currentName })
              : t('review.dialog.suggested')}
          </p>
          {costChanges && (
            <p className="field-help review-cost-change" data-testid="review-cost-change">
              {t('review.dialog.costChanges')}
            </p>
          )}
          <p className="field-help" data-testid="review-cost">
            {t('review.dialog.cost')}
          </p>
          {error && (
            <p className="field-error" role="alert" data-testid="review-error">
              {error}
            </p>
          )}
          <div className="confirm-actions">
            {/* En bas à gauche, loin des boutons (fiche 186). */}
            <span className="confirm-actions-start">
              <HelpFooterLink topic="review" />
            </span>
            <Dialog.Close className="btn ghost" disabled={busy}>
              {t('common.cancel')}
            </Dialog.Close>
            <button
              className="btn primary"
              disabled={busy || scope === undefined || nothing}
              onClick={() => void launch()}
              data-testid="review-launch"
            >
              {busy ? t('review.dialog.launching') : t('review.dialog.launch')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Ce que relira la relecture, tel que le main l'a calculé (fiche 330). */
function scopeText(
  t: TFunction,
  author: Pick<ConversationSummary, 'branch'>,
  scope: ReviewScopeView | null | undefined
): string {
  if (scope === undefined) return t('review.dialog.scopeLoading')
  const why = scope?.skipped
    ? ` ${t(scope.skipped === 'mixed' ? 'review.dialog.skippedMixed' : 'review.dialog.skippedNoEmail')}`
    : ''
  if (scope?.files === 0) return t('review.error.nothing') + why
  const files = scope ? t('review.card.files', { count: scope.files }) : ''
  const branch = scope?.branch ?? author.branch
  if (scope?.scope === 'commits')
    return t(
      scope.withUncommitted ? 'review.dialog.scopeCommitsDirty' : 'review.dialog.scopeCommits',
      {
        count: scope.commits ?? 1,
        since: t(scope.sinceReview ? 'review.dialog.sinceReview' : 'review.dialog.sinceStart'),
        files
      }
    )
  if (branch && (!scope || scope.scope === 'branch'))
    return scope?.commits !== undefined
      ? t('review.dialog.scopeBranchCounted', {
          branch,
          commits: t('review.scope.commits', { count: scope.commits }),
          files
        })
      : t('review.dialog.scopeBranch', { branch })
  return t('review.dialog.scopeUncommitted') + why
}
