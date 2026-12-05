import { CircleCheck, Settings2, TriangleAlert } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { CommitCheck } from '@shared/commit-check'
import { formatSample } from '@shared/commit-message'
import { displayKeys } from '@shared/shortcuts'
import { looksSecret, type CommitFile } from '@shared/worktree-cycle'
import { requestSettings } from '../../../open-settings'
import { DraftLine } from '../CommitForm'
import { useCommitMessage, useSelectMachineText } from '../useCommitMessage'
import { MarkersConfirm } from './CommitGuard'
import '../../../commit-draft.css'

/** Délai sans changement des cases avant que la rédaction par l'agent parte (fiche 312). */
const DRAFT_DELAY_MS = 1200

/** Le dernier commit fait d'ici, tant qu'il n'est ni défait ni remplacé. */
export interface Committed {
  hash: string
  message: string
  /** Poussé depuis : « Défaire » n'est plus possible. */
  pushed?: boolean
  /** Entrés dans le commit sans avoir été cochés (crochet `pre-commit`, revue A). */
  extra?: string[]
  /** Les fichiers cochés du commit : vus de nouveau s'il est défait (troisième revue, R3). */
  files?: string[]
  /** Plus `HEAD` (un commit est venu derrière) : pas de « Défaire » (contre-revue v3, 4). */
  undoable?: false
}

export interface CommitDockHandle {
  /** ⌘↵ depuis la liste. */
  commit: () => void
}

/**
 * Zone 4 de la vue Git (fiche 312, V1) : le pupitre, collé en bas. Le dernier commit (« Défaire »),
 * la poussée (`push`), puis le message proposé, la pastille du format, l'avertissement « secret ? »
 * et « Committer k fichiers » (⌘↵). Rien de coché et rien d'autre à dire : une seule phrase.
 */
export const CommitDock = forwardRef<
  CommitDockHandle,
  {
    conversationId: string
    /** Fichiers cochés, dans l'ordre de la liste. */
    files: readonly CommitFile[]
    busy: boolean
    /** Un tour écrit dans ce dossier (E1) : la raison, « Committer » grisé. */
    blocked?: string | undefined
    committed?: Committed | undefined
    /** Le dernier commit vient d'être défait : ses fichiers sont de nouveau à committer. */
    undone?: boolean
    error?: string | undefined
    /** Ligne de « Pousser » ou « Publier » ; rien sans action. */
    push?: ReactNode
    /** Fichiers non fusionnés (chasse dev 1.4, F2) : leur phrase, « Committer » grisé. */
    stop?: ReactNode
    /** Marqueurs de conflit dans les cochés : « Committer quand même » les confirme. */
    markers?: CommitCheck['markers'] | undefined
    /** Renoncer à l'avertissement des marqueurs. */
    onDismissMarkers?: () => void
    /** HEAD détachée (chasse dev 1.4, F6) : dit, et le commit attend « Committer quand même ». */
    detached?: boolean
    onCommit: (message: string, force?: boolean) => void
    onUndo: (hash: string) => void
  }
>(function CommitDock(
  {
    conversationId,
    files,
    busy,
    blocked,
    committed,
    undone,
    error,
    push,
    stop,
    markers,
    onDismissMarkers,
    detached = false,
    onCommit,
    onUndo
  },
  ref
) {
  const { t } = useTranslation()
  // Retouche et réponse de l'agent gardées par conversation (F21) : un aller-retour sur
  // « Conversation » ou le panneau masqué ne les perd pas.
  const draft = useCommitMessage(conversationId, files, 'conversation', DRAFT_DELAY_MS, true)
  useForgetAfterCommit(draft.forget, committed?.hash, !!undone)
  const field = useRef<HTMLTextAreaElement>(null)
  // Texte de la machine sélectionné : la frappe le remplace, sans s'y coller (fiche 325).
  const select = useSelectMachineText(field, draft.message, draft.edited)
  const box = useRef<HTMLDivElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  // Renoncer aux marqueurs : le focus revient à « Committer » dès qu'il n'est plus grisé.
  const focusConfirm = useRef(false)
  useEffect(() => {
    const button = confirmButton.current
    if (focusConfirm.current && button && !button.disabled) {
      focusConfirm.current = false
      button.focus()
    }
  })
  const note = useRef<HTMLDivElement>(null)
  const more = useScrollsMore(box)
  // Focus (seconde revue C, C) : le champ disparaît avec le commit, « Défaire » avec le commit
  // défait ; le focus passe à la ligne qui les remplace, jamais à la saisie de la conversation.
  const lastHash = useRef(committed?.hash)
  useEffect(() => {
    const hash = committed?.hash
    if (hash === lastHash.current) return
    lastHash.current = hash
    if (hash) undoButton.current?.focus()
  }, [committed?.hash])
  const wasUndone = useRef(undone)
  useEffect(() => {
    if (undone && !wasUndone.current) note.current?.focus()
    wasUndone.current = undone
  }, [undone])
  const able = files.length > 0 && !!draft.message.trim() && !busy && !blocked && !stop
  const ready = able && !markers?.length && !detached
  // Grisé, avec sa raison (liste avant relecture, I6) : infobulle et lecteur d'écran.
  const why = commitWhy(t, { blocked, stop: !!stop, markers: !!markers?.length, detached })
  const commit = () => {
    if (ready) onCommit(draft.message)
  }
  useImperativeHandle(ref, () => ({ commit }))
  const secrets = files.filter((f) => looksSecret(f.path)).map((f) => f.path)
  const style = draft.prefs.style
  const format = [
    style.conventional && t('changes.dock.format.conventional'),
    style.gitmoji && t('changes.dock.format.gitmoji')
  ]
    .filter(Boolean)
    .join(', ')
  const card = undone ? (
    <div
      ref={note}
      tabIndex={-1}
      className="git-committed undone"
      data-testid="changes-commit-note"
    >
      <CircleCheck size={14} aria-hidden />
      <span className="git-committed-msg">{t('worktreeCycle.commit.undone')}</span>
    </div>
  ) : (
    committed && (
      <>
        <div className="git-committed" data-testid="changes-commit-note">
          <CircleCheck size={14} aria-hidden />
          <span className="git-hash">{committed.hash.slice(0, 7)}</span>
          <span className="git-committed-msg" title={committed.message}>
            {committed.message.split('\n')[0]}
          </span>
          {!committed.pushed && committed.undoable !== false && (
            <button
              ref={undoButton}
              type="button"
              className="btn small ghost"
              disabled={busy}
              onClick={() => onUndo(committed.hash)}
              data-testid="changes-commit-undo"
            >
              {t('worktreeCycle.commit.undo')}
            </button>
          )}
        </div>
        {committed.extra && committed.extra.length > 0 && (
          <div className="git-warn git-extra" role="status" data-testid="changes-commit-extra">
            <TriangleAlert size={13} aria-hidden />
            <span>
              {t('changes.dock.extra', {
                count: committed.extra.length,
                files: committed.extra.join(', ')
              })}
            </span>
          </div>
        )}
      </>
    )
  )
  // Un seul avis à la fois au-dessus de « Committer », le plus important d'abord (revue de
  // l'utilisateur : « des écrans simples, pas des usines ») : conflit, marqueurs, HEAD détachée,
  // raison du blocage, secret, message retouché pour d'autres cochés, puis la ligne de l'agent.
  const notice = stop ? (
    stop
  ) : markers && markers.length > 0 ? (
    <MarkersConfirm
      markers={markers}
      busy={busy || !!blocked}
      onConfirm={() => onCommit(draft.message, true)}
      onCancel={() => {
        // « Committer » se dégrise au rendu suivant : le focus lui revient alors (effet).
        focusConfirm.current = true
        onDismissMarkers?.()
      }}
    />
  ) : detached ? (
    <DetachedWarn able={able} onCommit={() => onCommit(draft.message)} />
  ) : blocked ? (
    <p className="git-reason" data-testid="changes-commit-blocked">
      {blocked}
    </p>
  ) : secrets.length > 0 ? (
    <div className="git-warn" role="status" data-testid="changes-commit-secret">
      <TriangleAlert size={13} aria-hidden />
      <span>
        {t('changes.dock.secret', {
          count: secrets.length,
          names: secrets.map((p) => p.slice(p.lastIndexOf('/') + 1)).join(', ')
        })}
      </span>
    </div>
  ) : draft.editedStale && !draft.stale ? (
    // Retouché pour d'autres cochés (I8) : le dire, et de quoi reprendre la proposition.
    <p className="git-reason" data-testid="changes-commit-edited-stale">
      {t('changes.dock.editedStale')}{' '}
      <button
        type="button"
        className="link-button"
        onClick={draft.useAgent}
        data-testid="changes-commit-use-proposal"
      >
        {t('changes.dock.useProposal')}
      </button>
    </p>
  ) : (
    <DraftLine draft={draft} testid="changes-commit" />
  )
  const compose =
    files.length > 0 ? (
      <div className="git-compose" data-testid="changes-commit-form">
        <textarea
          ref={field}
          className="git-subject"
          value={draft.message}
          rows={1}
          aria-label={t('worktreeCycle.commit.message')}
          onChange={(e) => draft.setEdited(e.target.value)}
          {...select}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              commit()
            }
          }}
          data-testid="changes-commit-message"
        />
        {notice}
        <div className="git-dock-foot">
          <button
            type="button"
            className="git-format"
            title={t('changes.dock.format.title', {
              format: format || t('changes.dock.format.plain')
            })}
            onClick={() => requestSettings('general')}
            data-testid="changes-commit-format"
          >
            <Settings2 size={11} aria-hidden /> <span className="mono">{formatSample(style)}</span>
          </button>
          <span className="grow" />
          <button
            type="button"
            className="btn small primary"
            disabled={!ready}
            ref={confirmButton}
            title={why}
            aria-description={why}
            onClick={commit}
            data-testid="changes-commit-confirm"
          >
            {t('changes.dock.commit', { count: files.length })} <kbd>{displayKeys('⌘↩')}</kbd>
          </button>
        </div>
      </div>
    ) : !card && !push ? (
      <p className="git-placeholder" data-testid="changes-commit-empty">
        {t('changes.dock.empty')}
      </p>
    ) : null
  // Clés fixes (revue B, 10) : la zone de saisie n'est jamais remontée quand une ligne apparaît.
  const parts = (
    [
      ['card', card],
      // Une seule action principale à la fois (revue C, 1) : avec des fichiers cochés, le message et
      // « Committer » ; « Pousser » ou « Publier » quand rien n'est coché.
      ['push', files.length === 0 ? push : null],
      ['compose', compose]
    ] as const
  ).filter(([, part]) => !!part)
  return (
    <div ref={box} className={`git-dock${more ? ' more' : ''}`} data-testid="changes-commit-bar">
      {error && (
        <div role="alert" className="browser-error git-error" data-testid="changes-commit-error">
          {error}
        </div>
      )}
      {parts.map(([name, part]) => (
        <div key={name} className="git-dock-part">
          {part}
        </div>
      ))}
    </div>
  )
})

/** Le pupitre a-t-il encore à montrer plus bas (seconde revue C, G) ? Relu au défilement. */
function useScrollsMore(box: React.RefObject<HTMLDivElement | null>): boolean {
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 1)
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(el)
    for (const child of el.children) observer?.observe(child)
    return () => {
      el.removeEventListener('scroll', measure)
      observer?.disconnect()
    }
  })
  return more
}

/**
 * Un nouveau commit fait, ou « Défaire » (chasse dev 1.4, F3) : la retouche et la rédaction sont
 * laissées ; la prochaine sélection part de la proposition et a sa propre rédaction.
 */
function useForgetAfterCommit(forget: () => void, hash: string | undefined, undone: boolean) {
  const [seen, setSeen] = useState({ hash, undone })
  if (seen.hash !== hash || seen.undone !== undone) {
    setSeen({ hash, undone })
    if (hash || undone) forget()
  }
}

/** HEAD détachée (chasse dev 1.4, F6) : dit, et « Committer quand même ». */
function DetachedWarn({ able, onCommit }: { able: boolean; onCommit: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="git-warn git-stop" role="status" data-testid="changes-commit-detached">
      <TriangleAlert size={13} aria-hidden />
      <span>{t('changes.dock.detached')}</span>
      <span className="git-warn-actions">
        <button
          type="button"
          className="btn small git-risky"
          disabled={!able}
          onClick={onCommit}
          data-testid="changes-commit-detached-anyway"
        >
          {t('changes.dock.detachedAnyway')}
        </button>
      </span>
    </div>
  )
}

/** Pourquoi « Committer » est grisé, quand une raison l'empêche (autre que rien de coché). */
function commitWhy(
  t: TFunction,
  state: { blocked: string | undefined; stop: boolean; markers: boolean; detached: boolean }
): string | undefined {
  if (state.blocked) return state.blocked
  if (state.stop) return t('changes.dock.why.conflict')
  if (state.markers) return t('changes.dock.why.markers')
  if (state.detached) return t('changes.dock.why.detached')
  return undefined
}
