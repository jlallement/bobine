import { Keyboard, TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { GitChanges, GitFileChange, GitFileDiff } from '@shared/changes'
import { foldedByDefault, sectionsByFolder, sectionsByState, stateOf } from '@shared/git-sections'
import type { GitSection } from '@shared/git-sections'
import { pushAction } from '@shared/git-push'
import { countText } from '@shared/i18n/format'
import type { CommitFile } from '@shared/worktree-cycle'
import { LineTotals } from '../../common/LineTotals'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { ipcErrorText } from '../../../ipc-errors'
import { agentLabelOf } from '../useCommitDraft'
import { useCommitPrefs } from '../useCommitMessage'
import { CommitDock, type CommitDockHandle, type Committed } from './CommitDock'
import { IDLE, usePush } from './usePush'
import { GitList, shownPaths } from './GitList'
import type { RepoAt } from './last-commit'
import { useLastCommit, useStepFollowsRepo } from './useGitMemory'
import { DroppedNote, useSelection } from './useSelection'
import { ConflictStop, useCommitGuard } from './CommitGuard'
import { PushRow, type Handoff } from './PushRow'
import '../../../git-view.css'

/** Sections repliées : d'office ou au choix ; « En conflit » jamais, il n'a pas de chevron
 *  (troisième revue de l'inc. 1). */
function foldedOf(
  sections: readonly GitSection<GitFileChange>[],
  choice: Record<string, boolean>
): Set<string> {
  return new Set(
    sections
      .filter((s) => s.state !== 'conflict' || s.kind !== 'state')
      .filter((s) => choice[s.key] ?? foldedByDefault(s))
      .map((s) => s.key)
  )
}

/**
 * Vue Git de Modifications (fiche 312, V1 « le pupitre », ADR-0081). Zone 2 : la bascule
 * « État | Dossier » (jamais mémorisée), « k sur N cochés », ce qui a changé, et les alertes E1, E3,
 * E4. Zone 3 : les sections. Zone 4, hors worktree : le pupitre, collé en bas. Rien n'est coché à
 * l'ouverture ; un fichier apparu pendant la relecture n'est jamais coché.
 */
export function GitView({
  conversationId,
  git,
  open,
  onToggle,
  gitDiffs,
  annotationsFor,
  focus,
  onAct,
  onWhole,
  worktree,
  dock: withDock,
  agentBusy,
  turnEndRead = 0,
  refreshSeq = 0,
  handoff,
  onChanged,
  onChecked,
  empty,
  opening
}: {
  conversationId: string
  git: GitChanges
  open: ReadonlySet<string>
  onToggle: (path: string) => void
  gitDiffs: Record<string, GitFileDiff | { error: string }>
  annotationsFor: (path: string) => DiffAnnotations | undefined
  focus?: ({ file: string } & DiffFocus) | undefined
  onAct: (action: 'open' | 'reveal', path: string) => void
  /** « Afficher quand même » un gros fichier (chasse 1.4, F11). */
  onWhole?: ((path: string) => void) | undefined
  /** Conversation en worktree : sa barre, à la place du pupitre (elle reçoit les cochés). */
  worktree?: ((selected: CommitFile[]) => ReactNode) | undefined
  /** Le pupitre : seulement hors worktree, une fois le cycle connu. */
  dock: boolean
  /** Le tour de la conversation elle-même (E1). */
  agentBusy: boolean
  /** Jeton de la liste lue pour la fin du tour de la conversation (R7) : elle seule devient « vue ». */
  turnEndRead?: number
  /** Compteur d'« Actualiser » : l'état de poussée est relu aussi (septième revue, C5). */
  refreshSeq?: number
  handoff: Handoff
  /** Après un commit, « Défaire », une poussée : le dépôt est à relire. */
  onChanged: () => void
  /** Fichiers cochés, pour qui en a besoin à côté (barre du worktree). */
  onChecked?: (files: CommitFile[]) => void
  /** Rien de changé : ce que la vue dit à la place de la liste. */
  empty: ReactNode
  /**
   * Une vraie ouverture de la vue par l'utilisateur, prise une seule fois (fiche 327, M3 et R6) :
   * vrai la première fois seulement. Tenue par `ChangesTab`, au-dessus des remontées de la vue.
   */
  opening?: (() => boolean) | undefined
}) {
  const { t } = useTranslation()
  const files = git.files
  // La bascule n'est jamais mémorisée : la vue s'ouvre toujours sur « État » (D10).
  const [mode, setMode] = useState<'state' | 'folder'>('state')
  const sections = useMemo(
    () => (mode === 'state' ? sectionsByState(files) : sectionsByFolder(files)),
    [files, mode]
  )
  // Repli de chaque section : d'office au-delà de 20 lignes, puis celui que l'utilisateur choisit.
  const [foldChoice, setFoldChoice] = useState<Record<string, boolean>>({})
  const folded = useMemo(() => foldedOf(sections, foldChoice), [sections, foldChoice])
  const truncated = (git.total ?? files.length) > files.length
  const filesKey = files.map((f) => `${f.status}:${f.path}`).join('\n')
  const {
    pushState,
    step,
    setStep,
    readPush,
    push: pushRequest
  } = usePush(
    conversationId,
    !worktree && withDock,
    `${git.branch}|${git.total}|${filesKey}|${agentBusy}|${refreshSeq}`
  )

  // E1 : un tour écrit dans ce dossier (la conversation, ou une autre du même dépôt).
  const turnName = agentBusy
    ? agentLabelOf(conversationId) || t('worktreeCycle.commit.draft.theAgent')
    : pushState?.turn
  const { checked, check, checkRead, clear, dropped, conflicted, appeared, markSeen } =
    useSelection(conversationId, files, !!turnName, turnEndRead)
  const claimOpening = useOpening(opening, files.length === 0)
  const chosen: CommitFile[] = files
    .filter((f) => checked.has(f.path))
    .map((f) => ({ path: f.path, status: f.status }))
  const chosenKey = chosen.map((f) => f.path).join('\n')
  useEffect(() => {
    onChecked?.(chosen)
    // `chosen` suit `chosenKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relu seulement quand les cochés changent
  }, [chosenKey, onChecked])
  // Conflits (chasse dev 1.4, F2) : listés, ou trouvés au clic ; marqueurs des cochés.
  const guard = useCommitGuard(
    files.filter((f) => f.conflict).map((f) => f.path),
    chosenKey,
    conversationId,
    chosen.map((f) => f.path),
    files
  )
  const repoAt: RepoAt = { branch: git.branch, head: git.head }
  const [last, setLast] = useLastCommit(conversationId, repoAt)
  useStepFollowsRepo(repoAt, step, setStep)
  const { committed, undone } = last
  const [working, setBusy] = useState(false)
  // Un seul état occupé (revue B, 2) : commit, « Défaire » et poussée s'excluent.
  const busy = working || step.status === 'busy'
  const [error, setError] = useState<string | undefined>()
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(undefined)
    try {
      await action()
    } catch (e: unknown) {
      setError(ipcErrorText(e))
    } finally {
      setBusy(false)
      onChanged()
      readPush()
    }
  }
  const commit = (message: string, force = false) =>
    void run(async () => {
      if (
        !(await guard.passes(
          conversationId,
          chosen.map((f) => f.path),
          force
        ))
      )
        return
      const done = await window.api.changes.commit(conversationId, {
        message,
        files: chosen.map((f) => f.path)
      })
      const made: Committed = {
        hash: done.hash,
        message,
        files: chosen.map((f) => f.path),
        ...(done.undoable === false ? { undoable: false as const } : {}),
        ...(done.extra ? { extra: done.extra } : {})
      }
      setLast(() => ({ committed: made, undone: false, from: repoAt }))
      setStep(IDLE)
      clear()
      // Ce qui est listé à présent a été vu : plus « apparu depuis » après le commit (E3).
      markSeen(files.map((f) => f.path))
    })
  const undo = (hash: string) =>
    void run(async () => {
      await window.api.changes.undoCommit(conversationId, hash)
      // Les fichiers du commit défait reviennent : déjà vus, jamais « apparus depuis » (R3).
      const back = [...(committed?.files ?? []), ...(committed?.extra ?? [])]
      markSeen(back)
      setLast(() => ({ undone: true, undoneHash: hash, from: { ...repoAt, head: hash } }))
    })
  const pushNow = (publish: boolean, confirmed = false) => {
    if (busy) return
    setError(undefined)
    pushRequest(publish, confirmed, () => {
      setLast((l) => (l.committed ? { ...l, committed: { ...l.committed, pushed: true } } : l))
    }).finally(onChanged)
  }

  const dockRef = useRef<CommitDockHandle>(null)
  const dock = withDock && !worktree
  const action = pushAction(pushState)
  const push =
    withDock && !worktree && (action.kind !== 'none' || step.status !== 'idle') ? (
      <PushRow
        action={action}
        step={step}
        blocked={turnName ? t('changes.dock.turnPush', { name: turnName }) : undefined}
        locked={working}
        undoable={!!committed && !committed.pushed && committed.undoable !== false}
        handoff={handoff}
        onPush={() => pushNow(false)}
        onPublish={(confirmed) => pushNow(true, confirmed)}
      />
    ) : undefined
  const total = git.total ?? files.length
  // « k sur N » : N ne compte que ce qui se coche, sans les conflits (seconde revue, mineur 4).
  const checkable = total - files.filter((f) => f.conflict).length
  // « Tout cocher » : ce qui est affiché seulement (sections dépliées, 500 fichiers au plus),
  // comme ⌘A (D3) ; « Tout décocher » quand tout ce qui est affiché l'est.
  const shown = truncated ? [] : shownPaths(sections, folded, appeared)
  const all = allGesture(shown, checked, files, appeared)
  const allWhy = turnName ? t('changes.git.turn', { name: turnName }) : all.why && t(all.why)
  const news = files.filter((f) => stateOf(f) === 'new').length
  return (
    <div className="git-view" data-testid="git-view">
      {worktree?.(chosen)}
      {files.length === 0 ? (
        empty
      ) : (
        <>
          <div className="git-head">
            <div className="git-toolbar">
              <div
                className="segmented small"
                role="tablist"
                aria-label={t('changes.git.mode.label')}
              >
                {(['state', 'folder'] as const).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={mode === m}
                    className={mode === m ? 'active' : ''}
                    onClick={() => setMode(m)}
                    data-testid={`git-mode-${m}`}
                  >
                    {t(`changes.git.mode.${m}`)}
                  </button>
                ))}
              </div>
              <span className="grow" />
              <span className="git-picked" data-testid="git-picked">
                <span className="git-nowrap">
                  {chosen.length > 0 ? (
                    <Trans
                      t={t}
                      i18nKey="changes.git.picked"
                      count={chosen.length}
                      values={{ checked: countText(chosen.length), total: countText(checkable) }}
                      components={{ b: <b /> }}
                    />
                  ) : (
                    t('changes.git.nothingPicked')
                  )}
                </span>
                {!truncated && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="link-button git-all"
                      disabled={all.disabled || !!turnName}
                      title={allWhy}
                      onClick={() =>
                        all.uncheck ? check([...checked], false) : check(shown, true)
                      }
                      data-testid="git-check-shown"
                    >
                      {t(all.uncheck ? 'changes.git.uncheckShown' : 'changes.git.checkShown')}
                    </button>
                  </>
                )}
              </span>
            </div>
            <SubLine
              branch={git.branch}
              files={files}
              total={total}
              news={mode === 'folder' ? news : 0}
            />
            <KeysOnce />
            <HeadNotes
              turnName={turnName}
              appeared={appeared.size}
              dropped={dropped}
              conflicted={conflicted}
              truncated={truncated ? { shown: files.length, total } : undefined}
            />
          </div>
          <GitList
            sections={sections}
            mode={mode}
            checked={checked}
            onCheck={checkRead}
            folded={folded}
            onFold={(key) => setFoldChoice((all) => ({ ...all, [key]: !folded.has(key) }))}
            truncated={truncated}
            appeared={appeared}
            open={open}
            onToggle={onToggle}
            gitDiffs={gitDiffs}
            annotationsFor={annotationsFor}
            focus={focus}
            onAct={onAct}
            onWhole={onWhole}
            marked={guard.marked}
            onCommitKey={() => dockRef.current?.commit()}
            locked={turnName ? t('changes.git.turn', { name: turnName }) : undefined}
            claimOpening={claimOpening}
          />
        </>
      )}
      {dock && (files.length > 0 || committed || undone || push || error) && (
        <CommitDock
          ref={dockRef}
          conversationId={conversationId}
          files={chosen}
          busy={busy}
          blocked={turnName ? t('changes.dock.turnCommit', { name: turnName }) : undefined}
          committed={committed}
          undone={undone}
          error={error}
          push={push}
          stop={
            guard.unmerged.length > 0 ? (
              <ConflictStop
                paths={guard.unmerged}
                editor={handoff.editor}
                takeFocus={guard.foundAtClick}
              />
            ) : undefined
          }
          markers={guard.markers}
          onDismissMarkers={guard.dismissMarkers}
          detached={isDetached(git)}
          onCommit={commit}
          onUndo={undo}
        />
      )}
    </div>
  )
}

/**
 * L'ouverture de la vue quand personne ne la tient (essais de `GitView` seule) : une, au montage.
 * Dans l'app, `ChangesTab` la tient (`opening`), pour qu'une remontée ne soit pas une ouverture.
 */
function useOpening(held: (() => boolean) | undefined, empty: boolean) {
  const own = useRef(true)
  const ownClaim = useCallback(() => {
    const opened = own.current
    own.current = false
    return opened
  }, [])
  const claim = held ?? ownClaim
  // Ouverte sans fichier : l'ouverture est prise ici, une liste qui apparaît ensuite ne l'a plus.
  const [emptyAtOpen] = useState(empty)
  useEffect(() => {
    if (emptyAtOpen) claim()
  }, [emptyAtOpen, claim])
  return claim
}

/**
 * « Tout cocher » de l'en-tête : « Tout décocher » quand tout ce qui se coche d'un geste l'est, même
 * coché à la main (troisième revue, R2) ; grisé avec sa raison quand rien n'est à cocher d'un geste.
 */
function allGesture(
  shown: readonly string[],
  checked: ReadonlySet<string>,
  files: readonly GitFileChange[],
  appeared: ReadonlySet<string>
): {
  uncheck: boolean
  disabled: boolean
  why?: 'changes.git.allAppearedHint' | 'changes.git.unfoldToCheck' | 'changes.git.conflictHint'
} {
  // `shown` ne compte ni les conflits ni les « apparus » (revue de l'inc. 1, M1).
  const uncheck = checked.size > 0 && shown.every((p) => checked.has(p))
  if (uncheck || shown.length > 0) return { uncheck, disabled: false }
  const allAppeared = files.length > 0 && appeared.size === files.length
  const allConflicts = files.length > 0 && files.every((f) => f.conflict)
  return {
    uncheck,
    disabled: true,
    why: allConflicts
      ? 'changes.git.conflictHint'
      : allAppeared
        ? 'changes.git.allAppearedHint'
        : 'changes.git.unfoldToCheck'
  }
}

/** Ce que la tête de la vue dit sous le compte : tour en cours, apparus, cochés partis, E4. */
function HeadNotes({
  turnName,
  appeared,
  dropped,
  conflicted,
  truncated
}: {
  turnName: string | undefined
  appeared: number
  dropped: readonly string[]
  conflicted: readonly string[]
  truncated: { shown: number; total: number } | undefined
}) {
  const { t } = useTranslation()
  return (
    <>
      {turnName && (
        <p className="git-note" data-testid="git-turn">
          {t('changes.git.turn', { name: turnName })}
        </p>
      )}
      {appeared > 0 && (
        <p className="git-note" data-testid="git-appeared-note">
          {t('changes.git.appearedNote', { count: appeared })}
        </p>
      )}
      <DroppedNote paths={dropped} conflicted={conflicted} />
      {truncated && (
        <p className="git-note warn" data-testid="git-truncated">
          <TriangleAlert size={11} aria-hidden />{' '}
          {t('changes.git.truncated', {
            shown: countText(truncated.shown),
            total: countText(truncated.total)
          })}
        </p>
      )}
    </>
  )
}

/** Sous la barre : la branche (panneau étroit, F3), le compte depuis le dernier commit, les lignes. */
function SubLine({
  branch,
  files,
  total,
  news
}: {
  branch: string | undefined
  files: GitChanges['files']
  total: number
  /** Nouveaux fichiers, dits en mode Dossier seulement (0 sinon). */
  news: number
}) {
  const { t } = useTranslation()
  return (
    <div className="git-sub" data-testid="changes-summary">
      {branch && (
        <span className="git-sub-branch" data-testid="git-sub-branch">
          {branch} ·{' '}
        </span>
      )}
      {t('changes.git.since', { count: total })}
      {' · '}
      <span className="git-nowrap">
        <LineTotals
          files={files.length}
          added={files.reduce((n, f) => n + (f.added ?? 0), 0)}
          removed={files.reduce((n, f) => n + (f.removed ?? 0), 0)}
          binary={files.filter((f) => f.added === null).length}
          spaced
        />
      </span>
      {news > 0 && (
        <>
          {' · '}
          <span className="git-news">{t('changes.git.news', { count: news })}</span>
        </>
      )}
    </div>
  )
}

/** HEAD détachée : un commit n'irait sur aucune branche (chasse dev 1.4, F6). */
const isDetached = (git: GitChanges): boolean => !git.branch && !!git.head

/** La légende du clavier, à la première ouverture seulement (D9) ; ensuite dans les Réglages. */
function KeysOnce() {
  const { t } = useTranslation()
  const prefs = useCommitPrefs()
  const [closed, setClosed] = useState(false)
  if (!prefs.known || prefs.keysSeen || closed) return null
  return (
    <div className="git-once" data-testid="git-keys">
      <span className="git-once-icon">
        <Keyboard size={12} aria-hidden />
      </span>
      {/* Chaque geste d'un bloc (chasse 1.4, F1) : jamais « diff » seul sur la ligne suivante. */}
      <span className="grow">
        <span className="git-nowrap">
          <kbd>↑</kbd>
          <kbd>↓</kbd> {t('changes.git.keys.browse')}
        </span>{' '}
        ·{' '}
        <span className="git-nowrap">
          <kbd>{t('changes.git.keys.space')}</kbd> {t('changes.git.keys.check')}
        </span>{' '}
        ·{' '}
        <span className="git-nowrap">
          <kbd>→</kbd> {t('changes.git.keys.diff')}
        </span>
      </span>
      <button
        type="button"
        className="icon-button small"
        aria-label={t('changes.git.keys.close')}
        onClick={() => {
          setClosed(true)
          void window.api.settings.setPreferences({ gitKeysSeen: true }).catch(() => {})
        }}
        data-testid="git-keys-close"
      >
        <X size={11} />
      </button>
    </div>
  )
}
