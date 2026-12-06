import { LoaderCircle, Sparkles, TriangleAlert } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { DRAFT_TIMEOUT_MS, type CommitDraftResult } from '@shared/commit-draft'
import type { CommitFile } from '@shared/worktree-cycle'
import { agentLabelOf, useAgentAvailable, useElapsed } from './useCommitDraft'
import { useCommitMessage, useSelectMachineText } from './useCommitMessage'
import '../../commit-draft.css'

/**
 * Formulaire de commit (fiche 110, partagé par la fiche 123) : message proposé, modifiable, puis
 * « Committer ». Celui de la barre d'un worktree et de la carte « fusion refusée » (« Committer
 * d'abord ») ; la vue Git d'une conversation ordinaire a son pupitre (fiche 312), qui partage le
 * même message (`useCommitMessage`). `testid` préfixe les identifiants d'essai.
 *
 * Fiche 312 : la proposition de Bobine (le sujet seul, au format réglé) est là tout de suite. La
 * rédaction par l'agent (fiche 246, ADR-0056) ne part qu'au clic sur « ✦ Rédiger » (décision du
 * 2026-12-06) ; sa réponse remplace la proposition tant que l'utilisateur n'y a pas touché. Un
 * message retouché n'est jamais remplacé sans un clic (« Rédiger à nouveau », « Réessayer »,
 * « Utiliser sa proposition »).
 */
export function CommitForm({
  conversationId,
  files,
  busy,
  testid,
  confirmLabel,
  blocked,
  onCommit,
  onCancel
}: {
  /** Conversation dont l'agent rédige le message. */
  conversationId: string
  /** Fichiers cochés en ce moment. */
  files: readonly CommitFile[]
  busy: boolean
  testid: string
  /** Libellé du bouton ; « Committer » par défaut. */
  confirmLabel?: string
  /** Raison de ne pas committer (aucun fichier coché, fiche 244) : bouton désactivé, raison écrite. */
  blocked?: string
  onCommit: (message: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const draft = useCommitMessage(conversationId, files)
  const { message } = draft
  const field = useRef<HTMLTextAreaElement>(null)
  // Texte de la machine sélectionné : la frappe le remplace, sans s'y coller (fiche 325).
  const select = useSelectMachineText(field, message, draft.edited)
  return (
    <div className="worktree-form" data-testid={`${testid}-form`}>
      <label className="muted" htmlFor={id}>
        {t('worktreeCycle.commit.message')}
      </label>
      <textarea
        id={id}
        ref={field}
        value={message}
        rows={3}
        autoFocus
        onChange={(e) => draft.setEdited(e.target.value)}
        {...select}
        data-testid={`${testid}-message`}
      />
      <DraftLine
        draft={draft}
        testid={testid}
        conversationId={conversationId}
        empty={files.length === 0}
        busy={busy}
        blocked={blocked}
        focusField={() => field.current?.focus()}
      />
      {blocked && (
        <p className="commit-blocked" role="status" data-testid={`${testid}-blocked`}>
          {blocked}
        </p>
      )}
      <div className="worktree-form-actions">
        <button className="btn small ghost" onClick={onCancel} data-testid={`${testid}-cancel`}>
          {t('worktreeCycle.commit.cancel')}
        </button>
        <button
          className="btn small primary"
          disabled={!message.trim() || busy || !!blocked}
          onClick={() => onCommit(message)}
          data-testid={`${testid}-confirm`}
        >
          {confirmLabel ?? t('worktreeCycle.commit.confirm')}
        </button>
      </div>
    </div>
  )
}

/**
 * Sous le message : « ✦ Rédiger » avant toute rédaction, la rédaction en cours, son issue, ou la
 * proposition de l'agent qui attend.
 */
function DraftLine({
  draft,
  testid,
  conversationId,
  empty,
  busy,
  blocked,
  focusField
}: {
  draft: ReturnType<typeof useCommitMessage>
  testid: string
  conversationId: string
  /** Aucun fichier coché : rien à rédiger. */
  empty: boolean
  /** Commit en cours, ou refusé d'avance (`blocked`, sa raison) : rien à rédiger non plus. */
  busy: boolean
  blocked: string | undefined
  /**
   * Chaque bouton de cette ligne la change à son clic (« ✦ Rédiger » laisse place à « Arrêter »…) :
   * le focus irait au corps de la page, il passe au champ du message, qui reste.
   */
  focusField: () => void
}) {
  const andFocus = (action: () => void) => () => {
    action()
    focusField()
  }
  const { t } = useTranslation()
  const available = useAgentAvailable(conversationId)
  const { state } = draft
  // Comme « ✦ Rédiger » du pupitre (`CommitDock`) : grisé sans agent, sans fichier coché, pendant
  // un commit ou quand le commit est refusé d'avance ; la raison en infobulle.
  const writeDisabled = !available || empty || busy || !!blocked
  const writeWhy = !available
    ? t('changes.dock.notConnected', {
        agent: agentLabelOf(conversationId) || t('worktreeCycle.commit.draft.theAgent')
      })
    : empty
      ? t('changes.dock.why.nothing')
      : blocked
  if (!state) {
    return draft.prefs.draft ? (
      <WriteLine
        testid={testid}
        disabled={writeDisabled}
        why={writeDisabled ? writeWhy : undefined}
        onWrite={andFocus(draft.restart)}
      />
    ) : null
  }
  if (state?.status === 'drafting') {
    return (
      <Drafting
        agent={state.agentLabel ?? t('worktreeCycle.commit.draft.theAgent')}
        startedAt={state.startedAt}
        testid={testid}
        onStop={andFocus(draft.stop)}
      />
    )
  }
  if (state?.status !== 'done') return null
  // Rédaction coupée, ou format changé depuis la réponse : le champ montre la proposition de
  // Bobine, la ligne de l'agent n'a plus rien à dire (seconde revue C, B). Les fichiers cochés qui
  // ont changé gardent la leur : « Rédiger à nouveau » y reste.
  if (!draft.prefs.draft) return null
  if (state.result.source === 'agent' && !draft.stale && !draft.edited && !draft.agentShown) {
    return null
  }
  if (draft.waiting) {
    const agent =
      (state.result.source === 'agent' && state.result.agentLabel) ||
      t('worktreeCycle.commit.draft.theAgent')
    return (
      <div
        className="commit-draft received"
        role="status"
        data-state="waiting"
        data-testid={`${testid}-draft`}
      >
        <Sparkles size={13} />
        <span>{t('worktreeCycle.commit.draft.keptYours', { agent })}</span>
        <button
          className="link-button"
          onClick={andFocus(draft.useAgent)}
          data-testid={`${testid}-draft-use`}
        >
          {t('worktreeCycle.commit.draft.useAgent')}
        </button>
      </div>
    )
  }
  // Revue B (B1) : le message n'est plus celui de l'agent (retouché, remplacé) : « Rédigé par »
  // mentirait. ⌘Z, qui le rend, fait revenir la ligne.
  if (state.result.source === 'agent' && !draft.stale && draft.message !== state.result.message) {
    return null
  }
  return (
    <DraftOutcome
      result={state.result}
      count={state.count}
      stale={draft.stale}
      edited={draft.edited}
      testid={testid}
      againDisabled={writeDisabled}
      onAgain={andFocus(draft.restart)}
    />
  )
}

/** « ✦ Rédiger » : la rédaction par l'agent ne part qu'à ce clic (fiche 246, 2026-12-06). */
function WriteLine({
  testid,
  disabled,
  why,
  onWrite
}: {
  testid: string
  disabled: boolean
  why: string | undefined
  onWrite: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="commit-draft" data-state="idle">
      <button
        type="button"
        className="link-button"
        disabled={disabled}
        title={why}
        aria-description={why}
        onClick={onWrite}
        data-testid={`${testid}-draft-write`}
      >
        {t('changes.dock.write')}
      </button>
    </div>
  )
}

function Drafting({
  agent,
  startedAt,
  testid,
  onStop
}: {
  agent: string
  startedAt: number
  testid: string
  onStop: () => void
}) {
  const { t } = useTranslation()
  const seconds = useElapsed(startedAt, true)
  return (
    <div
      className="commit-draft"
      role="status"
      data-state="drafting"
      data-testid={`${testid}-draft`}
    >
      <LoaderCircle size={13} className="spin" />
      <span>
        {t('worktreeCycle.commit.draft.drafting', { agent })}{' '}
        <span className="commit-draft-time">
          {seconds < 1
            ? t('transcript.duration.underSecond')
            : t('worktreeCycle.commit.draft.seconds', { count: seconds })}
        </span>
      </span>
      <button className="link-button" onClick={onStop} data-testid={`${testid}-draft-stop`}>
        {t('worktreeCycle.commit.draft.stop')}
      </button>
    </div>
  )
}

/**
 * Pourquoi la rédaction n'a pas donné de message (repli) : dit sous le message du formulaire de
 * commit, et dans l'infobulle de « ✦ Rédiger à nouveau » du pupitre (fiche 327, inc. 3).
 */
export function fallbackText(
  t: TFunction,
  result: Extract<CommitDraftResult, { source: 'fallback' }>,
  agent: string
): string {
  const seconds = Math.round((result.timeoutMs ?? DRAFT_TIMEOUT_MS) / 1000)
  switch (result.reason) {
    case 'timeout':
      return t('worktreeCycle.commit.draft.reason.timeout', { agent, seconds })
    case 'stopped':
      return t('worktreeCycle.commit.draft.reason.stopped')
    case 'refused':
      return t('worktreeCycle.commit.draft.reason.refused', { agent })
    case 'needs-action':
      return t('worktreeCycle.commit.draft.reason.needsAction', { agent })
    case 'empty':
      return t('worktreeCycle.commit.draft.reason.empty', { agent })
    case 'too-long':
      return t('worktreeCycle.commit.draft.reason.tooLong', { agent })
    default:
      return result.detail
        ? t('worktreeCycle.commit.draft.reason.failedDetail', { agent, detail: result.detail })
        : t('worktreeCycle.commit.draft.reason.failed', { agent })
  }
}

/** Ligne sous le message : rédigé par l'agent, ou pourquoi le repli ; rien si c'est voulu. */
function DraftOutcome({
  result,
  count,
  stale,
  edited,
  testid,
  againDisabled,
  onAgain
}: {
  result: CommitDraftResult
  count: number
  stale: boolean
  /** Le message est celui de l'utilisateur : il peut ne plus correspondre aux cases. */
  edited: boolean
  testid: string
  /** Comme « ✦ Rédiger » : grisé sans agent, sans fichier, pendant ou avant un commit refusé. */
  againDisabled: boolean
  onAgain: () => void
}) {
  const { t } = useTranslation()
  if (result.source === 'fallback' && result.reason === 'disabled') return null
  const agent = result.agentLabel || t('worktreeCycle.commit.draft.theAgent')
  const fallback = result.source === 'fallback'
  let text: string
  if (result.source === 'agent') {
    // Cases changées (chasse 1.4, F5) : le champ non retouché suit déjà la nouvelle sélection,
    // c'est dit ; retouché, il peut ne plus correspondre.
    text = stale
      ? t(
          edited
            ? 'worktreeCycle.commit.draft.changed'
            : 'worktreeCycle.commit.draft.changedFollows'
        )
      : t(
          result.withMemory
            ? 'worktreeCycle.commit.draft.received'
            : 'worktreeCycle.commit.draft.receivedNoMemory',
          { agent, count, seconds: Math.max(1, Math.round(result.ms / 1000)) }
        )
  } else {
    text = fallbackText(t, result, agent)
  }
  return (
    <div
      className={`commit-draft ${fallback ? 'fallback' : 'received'}`}
      role="status"
      data-state={fallback ? 'fallback' : 'agent'}
      data-reason={fallback ? result.reason : undefined}
      data-testid={`${testid}-draft`}
    >
      {fallback ? <TriangleAlert size={13} /> : <Sparkles size={13} />}
      <span>{text}</span>
      <button
        className="link-button"
        disabled={againDisabled}
        onClick={onAgain}
        data-testid={`${testid}-draft-again`}
      >
        {fallback ? t('worktreeCycle.commit.draft.retry') : t('worktreeCycle.commit.draft.again')}
      </button>
    </div>
  )
}
