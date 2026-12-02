import {
  ArrowUp,
  CircleCheck,
  Copy,
  CloudUpload,
  LoaderCircle,
  SquareArrowUpRightExit,
  SquareTerminal
} from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { publishCommand, type PushAction, type PushOutcome } from '@shared/git-push'
import type { EditorAction } from '../../../useEditor'
import { useCopyFeedback } from '../../common/useCopyFeedback'

/** Ce qui s'est passé au dernier clic sur « Pousser » ou « Publier ». */
export type PushStep =
  | { status: 'idle' }
  | { status: 'busy'; upstream: string }
  | { status: 'done'; outcome: Extract<PushOutcome, { ok: true }> }
  | { status: 'refused'; outcome: Extract<PushOutcome, { ok: false }>; publish: boolean }
  | { status: 'error'; message: string }

/** Où passer la main après un refus : l'éditeur réglé, sinon le terminal du panneau. */
export interface Handoff {
  editor: EditorAction | null
  onShowTerminal?: (() => void) | undefined
}

const Mono = ({ children }: { children?: ReactNode }) => <span className="mono">{children}</span>

/**
 * « Pousser » et « Publier la branche » dans le pupitre (fiche 312, D7, D8, S2 ; ADR-0081) : la
 * phrase, le bouton (sans raccourci), l'avertissement avant le clic, le succès en vert, et tout
 * refus tel que git l'écrit, avec la main passée à l'éditeur. Jamais de forçage ni de `pull`.
 */
export function PushRow({
  action,
  step,
  blocked,
  locked = false,
  undoable = false,
  handoff,
  onPush,
  onPublish
}: {
  action: PushAction
  step: PushStep
  /** Un tour écrit dans ce dossier (E1) : la raison, bouton grisé. */
  blocked?: string | undefined
  /** Un commit ou « Défaire » en cours (revue B, 2) : bouton grisé. */
  locked?: boolean
  /** « Défaire » est montré : la poussée le retirera, c'est dit (chasse 1.4, F7) ; sinon, rien. */
  undoable?: boolean
  handoff: Handoff
  onPush: () => void
  onPublish: (confirmed: boolean) => void
}) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  // Focus (revue C, C) : la confirmation ouverte le prend sur « Annuler » ; refermée, il revient au
  // bouton, qui était grisé pendant ce temps.
  const mainButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)
  useLayoutEffect(() => {
    if (confirming) {
      asked.current = true
      cancelButton.current?.focus()
    } else if (asked.current) {
      asked.current = false
      mainButton.current?.focus()
    }
  }, [confirming])
  if (step.status === 'done') {
    const { outcome } = step
    return (
      <div className="git-push ok" role="status" data-testid="changes-push-done">
        <CircleCheck size={14} aria-hidden />
        <span className="grow">
          <Trans
            t={t}
            i18nKey={outcome.published ? 'changes.push.published' : 'changes.push.pushed'}
            values={{ upstream: outcome.upstream }}
            components={{ mono: <Mono /> }}
          />
        </span>
      </div>
    )
  }
  // Rien (ou plus rien) à pousser : un refus reste dit (« rien à pousser », revue B, 13).
  if (action.kind === 'none') {
    if (step.status === 'refused') {
      return <Refusal outcome={step.outcome} publish={step.publish} upstream="" handoff={handoff} />
    }
    if (step.status === 'error') {
      return (
        <div className="browser-error git-refusal" role="alert" data-testid="changes-push-error">
          {step.message}
        </div>
      )
    }
    return null
  }
  if (action.kind === 'manual') return <ManualPublish action={action} />
  const busy = step.status === 'busy'
  const refused = step.status === 'refused' || step.status === 'error'
  const publish = action.kind === 'publish'
  const label = publish
    ? action.existing
      ? t('changes.push.publish.follow', { remote: action.remote, branch: action.branch })
      : t('changes.push.publish.button', { remote: action.remote })
    : t('changes.push.button')
  const text = busy ? (
    <Trans
      t={t}
      i18nKey="changes.push.busy"
      values={{ upstream: step.upstream }}
      components={{ mono: <Mono /> }}
    />
  ) : publish ? (
    <Trans
      t={t}
      i18nKey={action.existing ? 'changes.push.publish.existing' : 'changes.push.publish.untracked'}
      values={{ remote: action.remote, branch: action.branch }}
      components={{ mono: <Mono /> }}
    />
  ) : (
    <Trans
      t={t}
      i18nKey="changes.push.ahead"
      count={action.ahead}
      values={{ upstream: action.upstream }}
      components={{ mono: <Mono /> }}
    />
  )
  const click = () => {
    if (publish && action.confirm) setConfirming(true)
    else if (publish) onPublish(false)
    else onPush()
  }
  return (
    <>
      <div className="git-push" data-testid="changes-push">
        {busy ? (
          <LoaderCircle size={14} className="spin" aria-hidden />
        ) : publish ? (
          <CloudUpload size={14} aria-hidden />
        ) : (
          <ArrowUp size={14} aria-hidden />
        )}
        <span className="grow">{text}</span>
        <button
          ref={mainButton}
          type="button"
          className={`btn small${refused ? '' : ' primary'}`}
          disabled={busy || locked || !!blocked || confirming}
          onClick={click}
          data-testid={publish ? 'changes-publish' : 'changes-push-button'}
        >
          {label}
        </button>
      </div>
      {blocked ? (
        <p className="git-reason" data-testid="changes-push-blocked">
          {blocked}
        </p>
      ) : (
        !busy && !refused && <PushNote action={action} undoable={undoable} />
      )}
      {confirming && publish && (
        <div className="git-confirm" data-testid="changes-publish-confirm">
          <span>
            <Trans
              t={t}
              i18nKey={
                action.existing
                  ? 'changes.push.publish.confirmExisting'
                  : 'changes.push.publish.confirm'
              }
              values={{ remote: action.remote, branch: action.branch }}
              components={{ strong: <strong />, mono: <Mono /> }}
            />
            {undoable && ` ${t('changes.push.publish.noUndoLater')}`}
          </span>
          <div className="worktree-form-actions">
            <button
              ref={cancelButton}
              type="button"
              className="btn small ghost"
              onClick={() => setConfirming(false)}
              data-testid="changes-publish-cancel"
            >
              {t('worktreeCycle.commit.cancel')}
            </button>
            <button
              type="button"
              className="btn small primary"
              onClick={() => {
                setConfirming(false)
                onPublish(true)
              }}
              data-testid="changes-publish-confirm-button"
            >
              {t(
                action.existing
                  ? 'changes.push.publish.confirmButtonExisting'
                  : 'changes.push.publish.confirmButton',
                { branch: action.branch }
              )}
            </button>
          </div>
        </div>
      )}
      {step.status === 'refused' && (
        <Refusal
          outcome={step.outcome}
          publish={step.publish}
          upstream={action.kind === 'push' ? action.upstream : `${action.remote}/${action.branch}`}
          handoff={handoff}
        />
      )}
      {step.status === 'error' && (
        <div className="browser-error git-refusal" role="alert" data-testid="changes-push-error">
          {step.message}
        </div>
      )}
    </>
  )
}

/**
 * Pas de bouton (revue B, 1 et 6) : plusieurs distants (une commande par distant, Bobine ne
 * choisit pas), ou une poussée que la configuration de git redirige : sa commande, écrite en
 * entier ; une configuration qui forcerait ou viserait une autre branche n'est pas suivie.
 */
function ManualPublish({ action }: { action: Extract<PushAction, { kind: 'manual' }> }) {
  const { t } = useTranslation()
  return (
    <div className="git-push manual" data-testid="changes-push-manual" data-reason={action.reason}>
      <CloudUpload size={14} aria-hidden />
      <span className="grow">
        {action.reason === 'configUnsafe' && action.key ? (
          // La clé réelle en cause, en code, insécable (sixième revue, H2).
          <Trans
            t={t}
            // Un programme lancé à chaque poussée (`remote.<r>.receivepack`, revue finale B de la 316).
            i18nKey={
              action.key.endsWith('.receivepack') || action.key.endsWith('.vcs')
                ? 'changes.push.configProgram'
                : action.commands.length === 0
                  ? 'changes.push.configElsewhere'
                  : 'changes.push.configUnsafe'
            }
            values={{ key: action.key }}
            components={{ code: <code /> }}
          />
        ) : (
          t(
            action.reason === 'remotes'
              ? 'changes.push.manual'
              : action.reason === 'configPublish'
                ? 'changes.push.redirectedPublish'
                : action.reason === 'configUnsafe'
                  ? 'changes.push.configUnsafeAny'
                  : 'changes.push.redirected'
          )
        )}
        {action.commands.map((command) => (
          <CopyLink key={command} text={command} testid="changes-push-copy" />
        ))}
      </span>
    </div>
  )
}

/**
 * Sous « Pousser » ou « Publier » : la commande de la publication, entière, le retard au dernier
 * fetch, et « Défaire » seulement s'il est montré (chasse 1.4, F7) ; rien à dire, pas de ligne.
 */
function PushNote({
  action,
  undoable
}: {
  action: Extract<PushAction, { kind: 'push' | 'publish' }>
  undoable: boolean
}) {
  const { t } = useTranslation()
  const publish = action.kind === 'publish'
  const behind = action.kind === 'push' ? action.behind : 0
  if (!publish && behind === 0 && !undoable) return null
  const noUndo = t(
    publish && !action.existing ? 'changes.push.publish.noUndoPublish' : 'changes.push.noUndo'
  )
  return (
    <p className="git-reason" data-testid="changes-push-note">
      {action.kind === 'publish' ? (
        <Trans
          t={t}
          i18nKey={
            action.existing ? 'changes.push.publish.noteExisting' : 'changes.push.publish.note'
          }
          values={{ remote: action.remote, branch: action.branch }}
          // La commande entière, coupée seulement après `/` et `:`.
          components={{
            mono: <Mono />,
            code: <code>{breakable(publishCommand(action.remote, action.branch))}</code>
          }}
        />
      ) : (
        behind > 0 && t('changes.push.behind', { count: behind, upstream: action.upstream })
      )}
      {undoable && `${publish || behind > 0 ? ' ' : ''}${noUndo}`}
    </p>
  )
}

/** « Copier <commande> », en lien de la couleur du texte (S5). */
/**
 * Une commande montrée en entier, jamais tronquée (sixième revue, H1) : coupure permise après `/`
 * et `:` (`<wbr>`), le texte copié restant celui de `text`.
 */
function breakable(text: string): ReactNode {
  return text.split(/(?<=[/:])/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ))
}

function CopyLink({ text, testid }: { text: string; testid: string }) {
  const { t } = useTranslation()
  const { state, copy } = useCopyFeedback()
  return (
    <button
      type="button"
      className="link-button git-copy"
      onClick={() => copy(text)}
      data-testid={testid}
    >
      <Copy size={11} aria-hidden />{' '}
      {/* Souligné à partir du texte, pas sous l'espace qui suit l'icône (revue C, N). */}
      <span className="git-copy-text">
        {state === 'done' ? (
          t('copy.done')
        ) : (
          <>
            {t('changes.push.copy')} <code>{breakable(text)}</code>
          </>
        )}
      </span>
    </button>
  )
}

/**
 * Carte d'un refus (D7, S3, S4) : une phrase, puis la main passée (« Ouvrir dans <éditeur> », ou le
 * terminal), `git pull` à copier si le distant est en avance, puis la sortie de git en entier.
 */
function Refusal({
  outcome,
  publish,
  upstream,
  handoff
}: {
  outcome: Extract<PushOutcome, { ok: false }>
  publish: boolean
  upstream: string
  handoff: Handoff
}) {
  const { t } = useTranslation()
  const what = t(publish ? 'changes.push.what.publish' : 'changes.push.what.push')
  const { editor, onShowTerminal } = handoff
  return (
    <div
      className="browser-error git-refusal"
      role="alert"
      data-testid="changes-push-refused"
      data-refusal={outcome.refusal}
    >
      <p className="git-refusal-text">
        {outcome.refusal === 'changed' ? (
          outcome.detail
        ) : (
          <Trans
            t={t}
            i18nKey={`changes.push.refusal.${outcome.refusal}`}
            values={{ what, upstream }}
            components={{ strong: <strong />, mono: <Mono />, code: <code /> }}
          />
        )}
      </p>
      {outcome.refusal !== 'changed' && (
        <div className="git-refusal-actions">
          {editor ? (
            <button
              type="button"
              className="btn small primary"
              onClick={() => editor.open('.')}
              data-testid="changes-push-editor"
            >
              <SquareArrowUpRightExit size={13} aria-hidden />{' '}
              {t('editor.open', { editor: editor.name })}
            </button>
          ) : (
            handoff.onShowTerminal && (
              <button
                type="button"
                className="btn small primary"
                onClick={onShowTerminal}
                data-testid="changes-push-terminal"
              >
                <SquareTerminal size={13} aria-hidden /> {t('changes.push.openTerminal')}
              </button>
            )
          )}
          {outcome.refusal === 'behind' && <CopyLink text="git pull" testid="changes-push-pull" />}
        </div>
      )}
      {outcome.output && <RawOutput text={outcome.output} />}
    </div>
  )
}

/**
 * La sortie de git en entier, repliée sous « Sortie de git (N lignes) » ; le fondu du bord droit
 * seulement s'il y a du défilement.
 */
function RawOutput({ text }: { text: string }) {
  const { t } = useTranslation()
  const pre = useRef<HTMLPreElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useLayoutEffect(() => {
    const el = pre.current
    if (!el) return
    const measure = () => setScrolls(el.scrollWidth > el.clientWidth + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text])
  const lines = text.trimEnd().split('\n').length
  // Repliée d'office (chasse 1.4) : la raison et le recours d'abord, la sortie entière à la demande.
  return (
    <details className="git-raw-details" data-testid="changes-push-output-details">
      <summary>{t('changes.push.rawSummary', { count: lines })}</summary>
      <div className={`git-raw-wrap${scrolls ? ' scrolls' : ''}`}>
        {/* Défilable au clavier (revue C, G ; axe `scrollable-region-focusable`). */}
        <pre
          ref={pre}
          className="git-raw"
          tabIndex={0}
          role="region"
          aria-label={t('changes.git.rawLabel')}
          data-testid="changes-push-output"
        >
          {text}
        </pre>
      </div>
    </details>
  )
}
