import { CircleCheck, GitBranch, LoaderCircle, TriangleAlert } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { CommitCheck } from '@shared/commit-check'
import { displayKeys } from '@shared/shortcuts'
import { looksSecret, type CommitFile } from '@shared/worktree-cycle'
import { fallbackText } from '../CommitForm'
import { agentLabelOf, useAgentAvailable } from '../useCommitDraft'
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
 * la poussée (`push`), puis le champ du message (toujours un champ, fiche 327, inc. 3), l'avertissement « secret ? »
 * et « Committer k fichiers » (⌘↵). Rien de coché et rien d'autre à dire : une seule phrase.
 */
export const CommitDock = forwardRef<
  CommitDockHandle,
  {
    conversationId: string
    /** Fichiers cochés, dans l'ordre de la liste. */
    files: readonly CommitFile[]
    /**
     * La vue liste des fichiers (fiche 327, inc. 3) : le champ est là, même rien de coché. Sans
     * changement, ni champ ni phrase.
     */
    listed?: boolean
    /** La branche, après l'étiquette du champ, comme la pastille du haut. */
    branch?: string | undefined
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
    listed = files.length > 0,
    branch,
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
  // Sans agent connecté, aucune rédaction ne part, et « ✦ Rédiger » est grisé (fiche 327, inc. 3).
  const available = useAgentAvailable(conversationId)
  const draft = useCommitMessage(
    conversationId,
    files,
    'conversation',
    DRAFT_DELAY_MS,
    true,
    available
  )
  const fieldId = useId()
  const agent = agentLabelOf(conversationId) || t('worktreeCycle.commit.draft.theAgent')
  const drafting = draft.state?.status === 'drafting'
  // Le texte de l'agent arrive dans le champ, en lecture seule ; un message déjà retouché reste
  // modifiable (la réponse attend alors un clic).
  const locked = drafting && !draft.edited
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
  useDockHeight(box)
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
  const able = files.length > 0 && !!draft.message.trim() && !busy && !blocked && !stop && !locked
  const ready = able && !markers?.length && !detached
  // Grisé, avec sa raison (liste avant relecture, I6) : infobulle et lecteur d'écran.
  const why = commitWhy(t, {
    blocked,
    stop: !!stop,
    nothing: files.length === 0,
    drafting: locked ? agent : undefined,
    empty: !draft.message.trim(),
    markers: !!markers?.length,
    detached
  })
  const commit = () => {
    if (ready) onCommit(draft.message)
  }
  useImperativeHandle(ref, () => ({ commit }))
  const secrets = files.filter((f) => looksSecret(f.path)).map((f) => f.path)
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
  ) : (
    <SoftNotice secrets={secrets} draft={draft} agent={agent} />
  )
  const compose = listed ? (
    <div
      className="git-compose"
      // Où en est la rédaction : pour les essais de bout en bout, la ligne qui le disait est partie.
      data-draft={draftStage(draft.state)}
      data-testid="changes-commit-form"
    >
      <ComposeHead fieldId={fieldId} branch={branch} />
      <textarea
        ref={field}
        id={fieldId}
        className="git-subject"
        value={draft.message}
        rows={3}
        placeholder={t('changes.dock.placeholder')}
        readOnly={locked}
        aria-busy={locked || undefined}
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
        {drafting ? (
          <DraftingNote draft={draft} agent={agent} />
        ) : (
          <WriteButton
            draft={draft}
            agent={agent}
            available={available}
            disabled={files.length === 0 || busy || !!blocked}
          />
        )}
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
          {t('changes.dock.commit')} <kbd>{displayKeys('⌘↩')}</kbd>
        </button>
      </div>
    </div>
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
 * La hauteur du pupitre, posée en `--dock-h` sur l'onglet (revue de l'inc. 2 de la fiche 327, m1) :
 * le `scroll-padding-bottom` de l'onglet la suit, une ligne amenée au clavier n'est pas rognée.
 */
function useDockHeight(box: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = box.current
    const tab = el?.closest<HTMLElement>('.changes-tab')
    if (!el || !tab) return
    const set = () => tab.style.setProperty('--dock-h', `${el.offsetHeight}px`)
    set()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(set)
    observer?.observe(el)
    return () => {
      observer?.disconnect()
      tab.style.removeProperty('--dock-h')
    }
  }, [box])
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

/** L'étiquette du champ, puis la branche comme la pastille du haut (fiche 327, inc. 3). */
function ComposeHead({ fieldId, branch }: { fieldId: string; branch: string | undefined }) {
  const { t } = useTranslation()
  return (
    <div className="git-compose-head">
      <label className="git-compose-label" htmlFor={fieldId}>
        {t('worktreeCycle.commit.message')}
      </label>
      {branch && (
        <span className="git-compose-branch">
          <GitBranch size={13} aria-hidden />
          <span className="git-branch-name" title={branch} data-testid="changes-commit-branch">
            {branch}
          </span>
        </span>
      )}
    </div>
  )
}

/** Pendant la rédaction (fiche 327, inc. 3) : l'indicateur et « Arrêter », sous le champ. */
function DraftingNote({
  draft,
  agent
}: {
  draft: ReturnType<typeof useCommitMessage>
  agent: string
}) {
  const { t } = useTranslation()
  const label = draft.state?.status === 'drafting' ? draft.state.agentLabel : undefined
  return (
    <span className="git-drafting" role="status" data-testid="changes-commit-drafting">
      <LoaderCircle size={13} className="spin" aria-hidden />
      <span>{t('changes.dock.drafting', { agent: label ?? agent })}</span>
      <button
        type="button"
        className="link-button"
        onClick={draft.stop}
        data-testid="changes-commit-draft-stop"
      >
        {t('worktreeCycle.commit.draft.stop')}
      </button>
    </span>
  )
}

/**
 * Les avis qui n'arrêtent rien, le plus important d'abord : un fichier coché qui pourrait contenir un
 * secret, un message retouché pour d'autres cochés, la réponse de l'agent qui attend un clic.
 */
function SoftNotice({
  secrets,
  draft,
  agent
}: {
  secrets: readonly string[]
  draft: ReturnType<typeof useCommitMessage>
  agent: string
}) {
  const { t } = useTranslation()
  return secrets.length > 0 ? (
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
  ) : draft.waiting ? (
    // Retouché avant la réponse : le message de l'agent attend, à reprendre d'un clic.
    <p className="git-reason" data-testid="changes-commit-draft">
      {t('worktreeCycle.commit.draft.keptYours', { agent })}{' '}
      <button
        type="button"
        className="link-button"
        onClick={draft.useAgent}
        data-testid="changes-commit-draft-use"
      >
        {t('worktreeCycle.commit.draft.useAgent')}
      </button>
    </p>
  ) : null
}

/**
 * « ✦ Rédiger » (fiche 327, inc. 3) : l'agent aide sans prendre la place. « ✦ Rédiger à nouveau »
 * après une réponse ; grisé sans agent connecté, la raison en infobulle ; après un échec, la raison
 * dans l'infobulle aussi, au lieu d'un long avis. Absent si la rédaction est coupée dans Réglages.
 */
function WriteButton({
  draft,
  agent,
  available,
  disabled
}: {
  draft: ReturnType<typeof useCommitMessage>
  agent: string
  available: boolean
  disabled: boolean
}) {
  const { t } = useTranslation()
  if (!draft.prefs.draft) return null
  const state = draft.state
  const failed =
    state?.status === 'done' &&
    state.result.source === 'fallback' &&
    state.result.reason !== 'disabled'
      ? state.result
      : undefined
  // Cases changées depuis la réponse (chasse 1.4, F5) : le champ non retouché suit déjà la nouvelle
  // sélection ; retouché, il peut ne plus correspondre. Dit ici, plus dans une ligne.
  const why = !available
    ? t('changes.dock.notConnected', { agent })
    : failed
      ? fallbackText(t, failed, failed.agentLabel || agent)
      : draft.stale
        ? t(
            draft.edited
              ? 'worktreeCycle.commit.draft.changed'
              : 'worktreeCycle.commit.draft.changedFollows'
          )
        : undefined
  return (
    <button
      type="button"
      className="link-button git-write"
      disabled={disabled || !available}
      title={why}
      aria-description={why}
      onClick={draft.restart}
      data-testid="changes-commit-write"
    >
      {t(state?.status === 'done' ? 'changes.dock.writeAgain' : 'changes.dock.write')}
    </button>
  )
}

/** La rédaction : en cours, réponse de l'agent, repli ; rien avant la première. */
function draftStage(
  state: ReturnType<typeof useCommitMessage>['state']
): 'drafting' | 'agent' | 'fallback' | undefined {
  if (state?.status === 'drafting') return 'drafting'
  if (state?.status === 'done') return state.result.source === 'agent' ? 'agent' : 'fallback'
  return undefined
}

/** Pourquoi « Committer » est grisé : la première raison, dans cet ordre. */
function commitWhy(
  t: TFunction,
  state: {
    blocked: string | undefined
    stop: boolean
    nothing: boolean
    /** L'agent qui rédige, le champ en lecture seule. */
    drafting: string | undefined
    empty: boolean
    markers: boolean
    detached: boolean
  }
): string | undefined {
  if (state.blocked) return state.blocked
  if (state.stop) return t('changes.dock.why.conflict')
  if (state.nothing) return t('changes.dock.why.nothing')
  if (state.drafting) return t('changes.dock.why.drafting', { agent: state.drafting })
  if (state.empty) return t('changes.dock.why.empty')
  if (state.markers) return t('changes.dock.why.markers')
  if (state.detached) return t('changes.dock.why.detached')
  return undefined
}
