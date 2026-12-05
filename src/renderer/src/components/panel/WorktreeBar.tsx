import { CircleCheck, GitBranch, TriangleExclamationPoint } from 'lucide-react'
import { CommandText } from '../common/CommandText'
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { currentLocale } from '@shared/i18n/format'
import {
  mergeBlocker,
  prBlocker,
  requestRef,
  proposePr,
  type CommitFile,
  type MainDirty,
  type ResolveOutcome,
  type StashOutcome,
  type WorktreeCycleView
} from '@shared/worktree-cycle'
import { ipcErrorText } from '../../ipc-errors'
import { usePrTrack } from '../../usePrTrack'
import { CommitForm } from './CommitForm'
import { useCommitStop } from './useCommitStop'
import { MainDirtyCard, stashSentence } from './MainDirtyCard'
import { conflictsMode, SidePicker, withoutFile } from './WorktreeConflicts'
import { PrCard } from './PrCard'
import { BranchWarnings } from './WorktreeWarnings'
import { MergeAbortConfirm, useMergeAbort } from './MergeAbort'
import { CleanupQuestion, cleanupSeen, turnReason } from './WorktreeCleanupAsk'
import { WorktreeActions } from './WorktreeActions'
import { useTipsContext } from '../../useTips'
import { TipTab } from '../tips/TipTab'
import {
  forgeKey,
  identityKey,
  prVisibility,
  shownOutcome,
  type Outcome,
  type OutcomeSource,
  type StoredOutcome
} from './worktree-outcome'

/** Ce que la barre a à dire après une action (note sous les boutons). */
type Note =
  | { kind: 'committed'; hash: string; undoable?: false }
  | { kind: 'undone' }
  | { kind: 'merged'; base: string; fastForward: boolean; stash?: StashOutcome }
  | { kind: 'nothing'; base: string }
  | { kind: 'dirty'; count: number }
  | { kind: 'aborted' }
  /** Fiche 289 : conflit résolu par l'agent, commité dans la branche, à relire avant de fusionner. */
  | { kind: 'resolved'; files: string[]; base: string }
  | { kind: 'pr'; url: string; existed: boolean; noun?: 'mr' }

/**
 * « Nettoyer », avec ce que la question a annoncé (fiches 301, 316) : commits perdus,
 * modifications non commitées, fichiers ignorés ; le main recompte et refuse au-delà.
 */
function cleanupCall(id: string, info: WorktreeCycleView) {
  const api = window.api.worktree
  const seen = cleanupSeen(info)
  return seen ? api.cleanup(id, seen) : api.cleanup(id)
}

/** Revue C (G3) : le refus « dossier principal » relu après « Annuler ». */
function rereadMainDirty(id: string, show: (value: MainDirty | null) => void): void {
  void window.api.worktree
    .mainDirty(id)
    .then(show)
    .catch(() => {})
}

/** Recette 1.4 finale (w1) : « Nettoyer » refusé (`undefined`), la question se ferme. */
async function closeOnRefusal(done: Promise<unknown>, close: () => void): Promise<void> {
  if (!(await done)) close()
}

/** Le côté de ce fichier est choisi : il sort du formulaire des conflits (fiche 301). */
function dropConflict(mode: Mode | null, file: string): Mode | null {
  return mode?.kind === 'conflicts' ? { kind: 'conflicts', ...withoutFile(mode, file) } : mode
}

/** Formulaire ou question ouverts sous les boutons. */
type Mode =
  | { kind: 'commit' }
  | { kind: 'pr'; title: string; body: string; noun?: 'mr' }
  /** `undecided` (fiche 301) : conflits sans marqueurs dont l'utilisateur choisit le côté. */
  | { kind: 'conflicts'; files: string[]; undecided?: string[] }
  /** `shown` : la vue figée à l'ouverture de la question, celle qui est confirmée (revue B v3 D2). */
  /** `opened` : la vue de la barre à l'ouverture de la question (`CleanupQuestion`). */
  | { kind: 'cleanup'; opened: WorktreeCycleView }

type Busy = 'commit' | 'pr' | 'merge' | 'resolve' | 'cleanup' | null

/** Ce que les formulaires demandent à la barre. */
interface Actions {
  commit: (message: string) => void
  openPr: (title: string, body: string) => void
  resolve: () => void
  retry: () => void
  abort: (confirmed: boolean) => Promise<unknown>
  runMerge: (action: () => Promise<unknown>) => unknown
  aborted: () => void
  pick: (file: string, side: 'branch' | 'base') => void
  close: () => void
}

/**
 * Barre du worktree en tête de la vue « Git » (fiche 110) : d'où il part, son état, puis
 * Committer (fichiers cochés, message proposé), Ouvrir une PR (`gh` détecté), Fusionner dans la
 * base (conflits listés, « Laisser l'agent résoudre »), Nettoyer après la fusion.
 */
export function WorktreeBar({
  conversationId,
  info,
  selected,
  onChanged,
  resetKey = 0
}: {
  conversationId: string
  info: WorktreeCycleView
  /** Fichiers cochés dans la liste, à committer. */
  selected: CommitFile[]
  /** Après une action git : l'état et la liste des fichiers sont à relire. */
  onChanged: () => void
  /** Compteur de « Actualiser » : l'issue affichée (erreur ou note) est effacée (fiche 189). */
  resetKey?: number
}) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode | null>(info.merging ? conflictsMode(info.merging) : null)
  const { note, error, setNote, setError, current } = useWorktreeOutcome(
    conversationId,
    info,
    resetKey
  )
  const [busy, setBusy] = useState<Busy>(null)
  // Fusion refusée d'avance : dossier principal non commité (fiche 123).
  // Revue finale C (F3) : le refus « dossier principal non commité » vaut pour l'actualisation où il
  // a été dit ; « Actualiser » (`resetKey`) l'efface.
  const [dirtyRefusal, setDirtyRefusal] = useState<{ value: MainDirty; at: number } | null>(null)
  const mainDirty = dirtyRefusal?.at === resetKey ? dirtyRefusal.value : null
  const setMainDirty = (value: MainDirty | null) =>
    setDirtyRefusal(value ? { value, at: resetKey } : null)
  // « Mettre de côté » choisi : vaut aussi pour la reprise après un conflit, sans redemander.
  const [stashed, setStashed] = useState(false)
  // Fiche 176 : la PR de la branche, suivie par le main ; relue à chaque état du worktree.
  const pr = usePrTrack(conversationId, info)
  const prMerged = pr?.status === 'found' && pr.pr.state === 'merged'
  // PR fusionnée depuis la dernière lecture : la vue est relue (ce que « Nettoyer » effacerait
  // change : ses commits ne restent plus que dans la PR, e2e `pr-ci`).
  useEffect(() => {
    if (prMerged) onChanged()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relue au passage à « fusionnée », pas à chaque rendu
  }, [prMerged])
  // Fiche 189 : une forge sans suivi (GitLab) dit seulement si la MR de la branche est ouverte.
  const forgeOpen = info.pr.ok ? info.pr.open : undefined
  const openPr =
    pr?.status === 'found' && pr.pr.state === 'open'
      ? pr.pr
      : forgeOpen
        ? { title: forgeOpen.title ?? info.title }
        : undefined
  // Mot de la forge (« PR » ou « MR ») : contexte des clés de traduction, dit par le main.
  const noun = info.pr.noun
  const nounContext = noun ? { context: noun } : {}

  /** Lance une action git ; `undefined` si elle a échoué (l'erreur est affichée). */
  const run = async <T,>(
    what: NonNullable<Busy>,
    action: () => Promise<T>
  ): Promise<{ value: T } | undefined> => {
    setBusy(what)
    setError(null)
    const started = current()
    try {
      const value = await action()
      // Réponse d'un autre worktree (la conversation a changé entre-temps) : ignorée.
      return current() === started ? { value } : undefined
    } catch (e: unknown) {
      if (current() === started) setError(ipcErrorText(e), what === 'pr' ? 'forge' : 'git')
      return undefined
    } finally {
      setBusy(null)
    }
  }
  const showMerge = (outcome: ResolveOutcome | undefined) => {
    if (!outcome) return
    if (outcome.status === 'resolved') {
      setMainDirty(null)
      setMode(null)
      setNote({ kind: 'resolved', files: outcome.files, base: outcome.base })
      onChanged()
      return
    }
    setMainDirty(outcome.status === 'main-dirty' ? outcome : null)
    if (outcome.status === 'main-dirty') {
      setNote(null)
      setMode(null)
      return
    }
    if (outcome.status === 'conflicts') {
      setNote(null)
      setMode(conflictsMode(outcome))
      if (outcome.stash && !outcome.stash.restored) setError(stashSentence(outcome.stash))
    } else if (outcome.status === 'merged') {
      setMode(null)
      setNote({
        kind: 'merged',
        base: outcome.base,
        fastForward: outcome.kind === 'fast-forward',
        ...(outcome.stash ? { stash: outcome.stash } : {})
      })
    } else if (outcome.status === 'nothing') {
      setNote({ kind: 'nothing', base: outcome.base })
    } else {
      setNote({ kind: 'dirty', count: outcome.count })
    }
    onChanged()
  }
  const api = window.api.worktree
  const actions: Actions = {
    commit: async (message) => {
      const files = selected.map((f) => f.path)
      const done = await run('commit', () => api.commit(conversationId, { message, files }))
      if (!done) return
      setMode(null)
      const { hash, undoable } = done.value
      setNote({ kind: 'committed', hash, ...(undoable === false ? { undoable } : {}) })
      onChanged()
    },
    openPr: async (title, body) => {
      const outcome = await run('pr', () => api.pullRequest(conversationId, { title, body }))
      if (!outcome) return
      setMode(null)
      setNote({ kind: 'pr', ...outcome.value })
      onChanged()
    },
    resolve: async () =>
      showMerge(
        (
          await run('resolve', () =>
            stashed
              ? api.resolveWithAgent(conversationId, { stash: true })
              : api.resolveWithAgent(conversationId)
          )
        )?.value
      ),
    retry: async () =>
      showMerge(
        (
          await run('merge', () =>
            stashed
              ? api.mergeContinue(conversationId, { stash: true })
              : api.mergeContinue(conversationId)
          )
        )?.value
      ),
    // Fiche 316 : « Abandonner » une résolution commencée se confirme (`useMergeAbort`).
    abort: (confirmed) =>
      confirmed
        ? api.mergeAbort(conversationId, { confirmed: true })
        : api.mergeAbort(conversationId),
    runMerge: (action) => run('merge', action),
    aborted: () => {
      setMode(null)
      setNote({ kind: 'aborted' })
      onChanged()
    },
    pick: async (file, side) => {
      if (!(await run('merge', () => api.pickSide(conversationId, file, side)))) return
      setMode((now) => dropConflict(now, file))
      onChanged()
    },
    close: () => setMode(null)
  }
  // Revue C B1, v3 D3 : la question d'abandon remplace la rangée du formulaire des conflits, et la
  // rangée d'actions de la barre n'est plus là pendant qu'elle est posée.
  const abort = useMergeAbort({
    abort: actions.abort,
    run: actions.runMerge,
    onAborted: actions.aborted
  })
  const abortAsking = mode?.kind === 'conflicts' && abort.asking
  const undo = async (hash: string) => {
    if (!(await run('commit', () => api.undoCommit(conversationId, hash)))) return
    setNote({ kind: 'undone' })
    onChanged()
  }

  const tips = useTipsContext()
  const offerReview = () => {
    if (tips?.review) tips.offer('review')
  }
  const prWhy = prBlocker(info)
  const prHint = prWhy
    ? t(`worktreeCycle.pr.${prWhy}`, {
        ...nounContext,
        host: info.pr.host ?? '',
        branch: info.branch
      })
    : undefined
  /*
   * Fiche 189 (verdict UX) : grisé quand l'utilisateur peut y remédier (outil absent, non connecté,
   * hôte injoignable) ; forge inconnue → pas de bouton, la raison seulement si la branche a des
   * commits à proposer ; pas de dépôt distant → ni bouton ni ligne.
   */
  const { button: showPrButton, line: prLine } = prVisibility(info, prWhy, {
    open: !!openPr,
    merged: prMerged
  })
  // Revue finale C (F2) : un commit venu après celui de la note (l'agent) : plus de « Défaire ».
  const shownNote = undoableHere(noteOrReview(note, info), info)
  const mergeHint = mergeReason(info, t)

  const close = () => setMode(null)
  return (
    <div className="worktree-bar" data-testid="worktree-bar">
      {/* Revue C v4 V5 : « Fusionné dans main. » une fois — la note de la fusion le dit déjà. */}
      <WorktreeStart info={info} mergedSaid={shownNote?.kind === 'merged'} />
      {mode?.kind === 'cleanup' ? (
        // Revue C v3 D3 : la question remplace la rangée d'actions, à sa place ; D2 : elle montre
        // la vue figée à son ouverture (`mode.shown`), et redemande si elle a changé.
        <CleanupQuestion
          conversationId={conversationId}
          opened={mode.opened}
          live={info}
          remoteToo={prMerged}
          busy={busy !== null}
          onClose={close}
          confirm={(shown) =>
            closeOnRefusal(
              run('cleanup', () => cleanupCall(conversationId, shown)),
              close
            )
          }
        />
      ) : (
        !abortAsking && (
          <WorktreeActions
            info={info}
            selectedCount={selected.length}
            busy={busy}
            merging={!!info.merging}
            pr={{
              show: showPrButton,
              reason: prHint,
              open: !!openPr,
              noun,
              onClick: () =>
                openPr
                  ? actions.openPr(openPr.title, '')
                  : setMode({
                      kind: 'pr',
                      ...proposePr(info.title, info.commits, []),
                      ...(noun ? { noun } : {})
                    })
            }}
            merge={{
              reason: mergeHint,
              label: mergeLabel(info, t),
              onClick: async () =>
                showMerge((await run('merge', () => api.merge(conversationId)))?.value),
              onOffer: offerReview
            }}
            cleanup={{
              show: info.merged || prMerged || !!info.detachedStart,
              onAsk: () => setMode({ kind: 'cleanup', opened: info })
            }}
            onCommit={() => setMode({ kind: 'commit' })}
          />
        )
      )}
      {tips?.current === 'review' && tips.review && (
        <TipTab
          id="review"
          placement="card"
          actions={[
            {
              label: t('review.action'),
              run: () => {
                tips.used('review')
                tips.review?.()
              },
              testId: 'tip-review'
            }
          ]}
          onNever={() => tips.never('review')}
          onClose={tips.close}
        >
          {t('tips.review.text')}
        </TipTab>
      )}
      {/* Revue C v3 D8 : une raison déjà dite par un avertissement ne l'est pas une seconde fois. */}
      {prLine && !WARNED_PR.has(prWhy ?? '') && (
        <PrBlockerLine unknown={prWhy === 'unknownForge'} host={info.pr.host} hint={prHint} />
      )}
      <PrCard conversationId={conversationId} track={pr} onRefresh={onChanged} />
      {mode && mode.kind !== 'cleanup' && (
        <WorktreeForm
          mode={mode}
          // Fiche 246 : message rédigé par l'agent, d'après les fichiers cochés.
          conversationId={conversationId}
          selected={selected}
          busy={busy}
          base={info.baseBranch}
          actions={actions}
          abort={abort}
        />
      )}
      {mainDirty && (
        <MainDirtyCard
          conversationId={conversationId}
          dirty={mainDirty}
          busy={busy !== null}
          onReread={() => rereadMainDirty(conversationId, setMainDirty)}
          onCommit={async (message, files, left) => {
            // Fiche 244 : les décochés restent ; mis de côté le temps de la fusion, puis remis.
            // Fiche 287 : un seul appel, le main ne committe que si rien ne refuse la fusion.
            const commit = { message, files }
            const merged = await run('merge', () =>
              api.merge(conversationId, left > 0 ? { stash: true, commit } : { commit })
            )
            if (merged && left > 0) setStashed(true)
            showMerge(merged?.value)
          }}
          onStash={async () => {
            setStashed(true)
            showMerge((await run('merge', () => api.merge(conversationId, { stash: true })))?.value)
          }}
        />
      )}
      {error && (
        <div role="alert" className="browser-error git-error" data-testid="worktree-error">
          <CommandText text={error} />
        </div>
      )}
      {/* Le lien de la PR est sur la carte : la note ne le répète pas. */}
      {shownNote && !(shownNote.kind === 'pr' && pr?.status === 'found') && (
        <WorktreeNote note={shownNote} busy={busy} onUndo={undo} />
      )}
    </div>
  )
}

/** D'où part le worktree, l'avertissement sur le dossier d'origine, et son état. */
function WorktreeStart({
  info,
  mergedSaid = false
}: {
  info: WorktreeCycleView
  mergedSaid?: boolean
}) {
  const { t } = useTranslation()
  const date = info.baseDate
    ? new Date(info.baseDate).toLocaleString(currentLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : ''
  const state: string[] = []
  if (info.ahead > 0) state.push(t('worktreeCycle.state.ahead', { count: info.ahead }))
  if (info.behind > 0) {
    state.push(t('worktreeCycle.state.behind', { count: info.behind, base: info.baseBranch }))
  }
  if (info.dirty > 0) state.push(t('worktreeCycle.state.dirty', { count: info.dirty }))
  // Revue C H3 : les commits de la tête détachée ne sont pas dans « sur la branche ».
  const detached =
    info.headDetached && info.detachedCommits
      ? [t('worktreeCycle.state.headDetachedCommits', { count: info.detachedCommits })]
      : []
  state.push(...detached)
  // Fiche 325 : le dossier d'origine relu (le même compte que le refus de fusion) ; une vue sans
  // ce compte (illisible) garde l'instantané de la création.
  const originDirty = info.originDirty ?? info.dirtyAtStart
  return (
    <>
      <div className="worktree-start" data-testid="worktree-start">
        <GitBranch size={13} />
        {info.headDetached ? (
          // Revue C v3 D2 : la phrase en police normale, le seul nom en code, à côté de l'icône.
          <span className="worktree-start-label" data-testid="worktree-start-branch">
            <Trans
              t={t}
              i18nKey="worktreeCycle.start.detachedHead"
              values={{ branch: info.branch }}
              components={{ code: <code /> }}
            />
          </span>
        ) : (
          <span className="mono" data-testid="worktree-start-branch">
            {info.branch}
          </span>
        )}
        <span className="muted">
          {info.baseBranch
            ? t('worktreeCycle.start.from', { branch: info.baseBranch, hash: info.baseShort, date })
            : t('worktreeCycle.start.fromDetached', { hash: info.baseShort, date })}
          {info.baseSubject
            ? ` ${t('worktreeCycle.start.subject', { subject: info.baseSubject })}`
            : ''}
        </span>
      </div>
      {!!originDirty && (
        <div className="worktree-warning" data-testid="worktree-dirty-at-start">
          <TriangleExclamationPoint size={13} />
          {t('worktreeCycle.start.dirty', { count: originDirty })}
        </div>
      )}
      <BranchWarnings info={info} />
      <div className="worktree-state muted" data-testid="worktree-state">
        {info.merging
          ? t('worktreeCycle.state.merging', { count: info.merging.files.length })
          : info.baseMissing
            ? t('worktreeCycle.state.baseMissing', { base: info.baseBranch })
            : info.merged
              ? // Fusionnée, mais des commits restent hors de toute branche : dit aussi.
                [
                  ...(mergedSaid
                    ? []
                    : [t('worktreeCycle.state.merged', { base: info.baseBranch })]),
                  ...detached
                ].join(' · ')
              : state.join(' · ')}
      </div>
    </>
  )
}

/** Le formulaire ouvert : message de commit, PR ou conflits. */
function WorktreeForm({
  mode,
  conversationId,
  selected,
  busy,
  base,
  actions,
  abort
}: {
  mode: Exclude<Mode, { kind: 'cleanup' }>
  conversationId: string
  /** Fichiers cochés en ce moment : d'eux part le message de commit. */
  selected: CommitFile[]
  busy: Busy
  /** Branche de base : le côté « base » d'un conflit sans marqueurs (fiche 301). */
  base: string
  actions: Actions
  /** La question d'abandon (revue C B1, v3 D3), tenue par la barre : elle masque aussi sa rangée. */
  abort: ReturnType<typeof useMergeAbort>
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(mode)
  // Fiche 316 : la règle de la 312 (conflit, marqueurs) avant le commit du worktree.
  // Comme la vue Git (`useCommitGuard`) : sans le canal (essais d'un autre écran), rien à lire.
  const check = (window.api.changes as Window['api']['changes'] | undefined)?.commitCheck as
    Window['api']['changes']['commitCheck'] | undefined
  const guard = useCommitStop(check && ((paths) => check(conversationId, paths)))
  // Seul le formulaire de PR garde une saisie ; les autres suivent `mode` (fiche 301 : la liste des
  // conflits change après « Réessayer » ou un côté choisi).
  const current = draft.kind === 'pr' && mode.kind === 'pr' ? draft : mode
  const cancel = (
    <button className="btn small ghost" onClick={actions.close}>
      {t('worktreeCycle.commit.cancel')}
    </button>
  )
  switch (current.kind) {
    case 'commit':
      return (
        <>
          <CommitForm
            conversationId={conversationId}
            files={selected}
            place="conversation"
            busy={busy !== null}
            testid="worktree-commit"
            onCommit={(message) =>
              void guard.gate(
                selected.map((f) => f.path),
                () => actions.commit(message)
              )
            }
            onCancel={actions.close}
          />
          {guard.stop(busy !== null)}
        </>
      )
    case 'pr':
      return (
        <div className="worktree-form" data-testid="worktree-pr-form">
          <label className="muted" htmlFor="worktree-pr-title">
            {t('worktreeCycle.pr.title')}
          </label>
          <input
            id="worktree-pr-title"
            value={current.title}
            autoFocus
            onChange={(e) => setDraft({ ...current, title: e.target.value })}
            data-testid="worktree-pr-title"
          />
          <label className="muted" htmlFor="worktree-pr-body">
            {t('worktreeCycle.pr.body')}
          </label>
          <textarea
            id="worktree-pr-body"
            value={current.body}
            rows={6}
            onChange={(e) => setDraft({ ...current, body: e.target.value })}
            data-testid="worktree-pr-body"
          />
          <div className="worktree-form-actions">
            {cancel}
            <button
              className="btn small primary"
              disabled={!current.title.trim() || busy !== null}
              onClick={() => actions.openPr(current.title, current.body)}
              data-testid="worktree-pr-confirm"
            >
              {busy === 'pr'
                ? t('worktreeCycle.pr.working', current.noun ? { context: current.noun } : {})
                : t('worktreeCycle.pr.confirm', current.noun ? { context: current.noun } : {})}
            </button>
          </div>
        </div>
      )
    case 'conflicts':
      return (
        <div className="worktree-form worktree-conflicts" data-testid="worktree-conflicts">
          <div>{t('worktreeCycle.merge.conflicts', { count: current.files.length })}</div>
          <ul className="mono">
            {current.files.map((file) => (
              <li key={file} data-testid="worktree-conflict-file">
                {file}
                {current.undecided?.includes(file) && (
                  <SidePicker
                    file={file}
                    base={base}
                    // Revue C B1 : rien d'autre pendant la question d'abandon.
                    disabled={busy !== null || abort.asking}
                    onPick={(side) => actions.pick(file, side)}
                  />
                )}
              </li>
            ))}
          </ul>
          {abort.asking ? (
            <MergeAbortConfirm
              testId="worktree-merge-abort"
              busy={busy !== null}
              confirm={abort.confirm}
              cancel={abort.cancel}
            />
          ) : (
            <div className="worktree-form-actions">
              <button
                // Revue B (M4, I10) : un bouton comme « Réessayer », pas un lien à côté d'un bouton.
                className="btn small"
                disabled={busy !== null}
                onClick={abort.start}
                data-testid="worktree-merge-abort"
              >
                {t('worktreeCycle.merge.abort')}
              </button>
              <button
                className="btn small"
                disabled={busy !== null}
                onClick={actions.retry}
                data-testid="worktree-merge-retry"
              >
                {t('worktreeCycle.merge.retry')}
              </button>
              <button
                className="btn small primary"
                disabled={busy !== null}
                onClick={actions.resolve}
                data-testid="worktree-merge-resolve"
              >
                {busy === 'resolve'
                  ? t('worktreeCycle.merge.resolving')
                  : t('worktreeCycle.merge.resolve')}
              </button>
            </div>
          )}
        </div>
      )
  }
}

/** Raisons de la PR grisée déjà dites par un avertissement de la barre (`WorktreeWarnings`). */
const WARNED_PR: ReadonlySet<string> = new Set([
  // La fusion arrêtée a son bloc de conflits sous la barre (revue finale C, F5).
  'merging',
  'detachedStart',
  'headDetached',
  'moved',
  'renamed'
])

/** « Fusionner dans main », ou « Fusionner » sans branche de base (fiche 316). */
function mergeLabel(info: WorktreeCycleView, t: TFunction): string {
  return info.detachedStart
    ? t('worktreeCycle.merge.actionDetached')
    : t('worktreeCycle.merge.action', { base: info.baseBranch })
}

/** Pourquoi « Fusionner » ne part pas (tour de l'agent, non commité, rien) ; `undefined` : il part. */
function mergeReason(info: WorktreeCycleView, t: TFunction): string | undefined {
  switch (mergeBlocker(info)) {
    case 'turn':
      return turnReason(info, t)
    case 'baseMissing':
      return t('worktreeCycle.merge.baseMissing', { base: info.baseBranch })
    case 'detachedStart':
      return t('worktreeCycle.merge.detachedStart')
    case 'headDetached':
      return t('worktreeCycle.merge.headDetached', { branch: info.branch })
    case 'merging':
      return t('worktreeCycle.merge.stopped')
    case 'dirty':
      return t('worktreeCycle.merge.dirty', { count: info.dirty })
    case 'nothing':
      return t('worktreeCycle.merge.nothing', { base: info.baseBranch })
    default:
      return undefined
  }
}

/**
 * La note de la dernière action ; sinon, une résolution de l'agent à relire dite par le main
 * (fiche 289 : fille, d'où elle survit au redémarrage).
 */
function noteOrReview(note: Note | null, info: WorktreeCycleView): Note | null {
  if (note || !info.review || info.merging) return note
  return { kind: 'resolved', files: info.review.files, base: info.baseBranch }
}

/** Ce que la dernière action a donné ; un commit peut être défait tant qu'il est le dernier. */
function WorktreeNote({
  note,
  busy,
  onUndo
}: {
  note: Note
  busy: Busy
  onUndo: (hash: string) => void
}) {
  const { t } = useTranslation()
  const text = () => {
    switch (note.kind) {
      case 'committed':
        return t('worktreeCycle.commit.done', { hash: note.hash.slice(0, 7) })
      case 'undone':
        return t('worktreeCycle.commit.undone')
      case 'merged': {
        const merged = t(
          note.fastForward ? 'worktreeCycle.merge.fastForward' : 'worktreeCycle.merge.merge',
          { base: note.base }
        )
        return note.stash ? `${merged} ${stashSentence(note.stash)}` : merged
      }
      case 'nothing':
        return t('worktreeCycle.merge.nothing', { base: note.base })
      case 'dirty':
        return t('worktreeCycle.merge.dirty', { count: note.count })
      case 'aborted':
        return t('worktreeCycle.merge.aborted')
      case 'resolved':
        return t('worktreeCycle.merge.resolved', {
          files: new Intl.ListFormat(currentLocale(), { type: 'conjunction' }).format(note.files),
          base: note.base
        })
      case 'pr':
        return (
          <Trans
            t={t}
            i18nKey={
              note.noun
                ? note.existed
                  ? 'worktreeCycle.pr.existed_mr'
                  : 'worktreeCycle.pr.created_mr'
                : note.existed
                  ? 'worktreeCycle.pr.existed'
                  : 'worktreeCycle.pr.created'
            }
            values={{ name: requestRef(note.url) }}
            components={{
              anchor: (
                <a
                  href={note.url}
                  title={note.url}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="worktree-pr-link"
                />
              )
            }}
          />
        )
    }
  }
  return (
    <div
      className={`panel-note worktree-note${note.kind === 'resolved' ? ' review' : ''}`}
      data-testid="worktree-note"
      data-kind={note.kind}
    >
      {note.kind === 'resolved' ? (
        <TriangleExclamationPoint size={13} />
      ) : (
        <CircleCheck size={13} />
      )}
      <span>{text()}</span>
      {/* Un autre commit est venu derrière : « Défaire » viserait le sien (contre-revue v3, 4). */}
      {note.kind === 'committed' && note.undoable !== false && (
        <button
          className="btn small ghost"
          disabled={busy !== null}
          onClick={() => onUndo(note.hash)}
          data-testid="worktree-commit-undo"
        >
          {t('worktreeCycle.commit.undo')}
        </button>
      )}
    </div>
  )
}

/** Raison sous les boutons : outil à installer ou connecter, ou forge inconnue (commande en code). */
function PrBlockerLine({
  unknown,
  host,
  hint
}: {
  unknown: boolean
  host: string | undefined
  hint: string | undefined
}) {
  const { t } = useTranslation()
  return (
    <div className="worktree-hint muted" data-testid="worktree-pr-blocker">
      {unknown && !host ? (
        t('worktreeCycle.pr.unknownForge_nohost')
      ) : unknown ? (
        <Trans
          t={t}
          i18nKey="worktreeCycle.pr.unknownForge"
          values={{ host: host ?? '' }}
          components={{ code: <code /> }}
        />
      ) : (
        hint
      )}
    </div>
  )
}

/**
 * Issue unique de la barre (fiche 189) : rangée avec le worktree, l'état de la forge et le compteur
 * de « Actualiser » du moment où elle est posée (références suivies par le rendu : une réponse
 * tardive est rangée avec l'état du moment). `current()` : le worktree affiché maintenant.
 */
function useWorktreeOutcome(conversationId: string, info: WorktreeCycleView, reset: number) {
  const [stored, setStored] = useState<StoredOutcome<Note> | null>(null)
  const identity = identityKey(conversationId, info)
  const forge = forgeKey(info)
  const now = useRef({ identity, forge, reset })
  useEffect(() => {
    now.current = { identity, forge, reset }
  }, [identity, forge, reset])
  const shown = shownOutcome(stored, identity, forge, reset)
  const store = (value: Outcome<Note> | null, source: OutcomeSource) =>
    setStored(value ? { ...now.current, source, value } : null)
  return {
    note: shown?.kind === 'note' ? shown.note : null,
    error: shown?.kind === 'error' ? shown.text : null,
    setNote: (value: Note | null) =>
      store(value && { kind: 'note', note: value }, value?.kind === 'pr' ? 'forge' : 'git'),
    setError: (text: string | null, source: OutcomeSource = 'git') =>
      store(text ? { kind: 'error', text } : null, source),
    current: () => now.current.identity
  }
}

/** La note d'un commit fait ici ne propose « Défaire » que s'il est encore la tête relue. */
function undoableHere<N extends Note | null | undefined>(note: N, info: WorktreeCycleView): N {
  if (note?.kind !== 'committed' || !info.head || info.head === note.hash) return note
  return { ...note, undoable: false } as N
}
