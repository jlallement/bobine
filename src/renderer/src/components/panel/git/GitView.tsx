import { Keyboard, TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { GitChanges, GitFileDiff } from '@shared/changes'
import {
  appeared as appearedSince,
  foldedByDefault,
  pruneChecked,
  sectionsByFolder,
  sectionsByState,
  setChecked,
  stateOf
} from '@shared/git-sections'
import { pushAction, type PushState } from '@shared/git-push'
import { countText } from '@shared/i18n/format'
import { displayKeys } from '@shared/shortcuts'
import type { CommitFile } from '@shared/worktree-cycle'
import { LineTotals } from '../../common/LineTotals'
import type { DiffAnnotations, DiffFocus } from '../../thread/DiffView'
import { ipcErrorText } from '../../../ipc-errors'
import { agentLabelOf } from '../useCommitDraft'
import { useCommitPrefs } from '../useCommitMessage'
import { CommitDock, type CommitDockHandle, type Committed } from './CommitDock'
import { GitList, shownPaths } from './GitList'
import { PushRow, type Handoff, type PushStep } from './PushRow'
import '../../../git-view.css'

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
  worktree,
  dock: withDock,
  agentBusy,
  handoff,
  onChanged,
  onChecked,
  empty
}: {
  conversationId: string
  git: GitChanges
  open: ReadonlySet<string>
  onToggle: (path: string) => void
  gitDiffs: Record<string, GitFileDiff | { error: string }>
  annotationsFor: (path: string) => DiffAnnotations | undefined
  focus?: ({ file: string } & DiffFocus) | undefined
  onAct: (action: 'open' | 'reveal', path: string) => void
  /** Conversation en worktree : sa barre, à la place du pupitre (elle reçoit les cochés). */
  worktree?: ((selected: CommitFile[]) => ReactNode) | undefined
  /** Le pupitre : seulement hors worktree, une fois le cycle connu. */
  dock: boolean
  /** Le tour de la conversation elle-même (E1). */
  agentBusy: boolean
  handoff: Handoff
  /** Après un commit, « Défaire », une poussée : le dépôt est à relire. */
  onChanged: () => void
  /** Fichiers cochés, pour qui en a besoin à côté (barre du worktree). */
  onChecked?: (files: CommitFile[]) => void
  /** Rien de changé : ce que la vue dit à la place de la liste. */
  empty: ReactNode
}) {
  const { t } = useTranslation()
  const files = git.files
  // La bascule n'est jamais mémorisée : la vue s'ouvre toujours sur « État » (D10).
  const [mode, setMode] = useState<'state' | 'folder'>('state')
  const [checkedState, setCheckedState] = useState<ReadonlySet<string>>(new Set())
  // Un fichier parti (commité ailleurs, remis en état) sort des cases : revenu, il n'est pas
  // recoché. Ajusté pendant le rendu, à chaque nouvelle liste (pas dans un effet).
  const [listed, setListed] = useState(files)
  if (listed !== files) {
    setListed(files)
    setCheckedState((before) => pruneChecked(before, files))
  }
  const checked = pruneChecked(checkedState, files)
  // E3 : les fichiers vus à l'ouverture (et à chaque commit) ; les autres sont « apparus depuis ».
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(files.map((f) => f.path)))
  const appeared = useMemo(() => appearedSince(files, seen), [files, seen])
  const sections = useMemo(
    () => (mode === 'state' ? sectionsByState(files) : sectionsByFolder(files)),
    [files, mode]
  )
  // Repli de chaque section : d'office au-delà de 20 lignes, puis celui que l'utilisateur choisit.
  const [foldChoice, setFoldChoice] = useState<Record<string, boolean>>({})
  const folded = useMemo(
    () =>
      new Set(sections.filter((s) => foldChoice[s.key] ?? foldedByDefault(s)).map((s) => s.key)),
    [sections, foldChoice]
  )
  const truncated = (git.total ?? files.length) > files.length
  const chosen: CommitFile[] = files
    .filter((f) => checked.has(f.path))
    .map((f) => ({ path: f.path, status: f.status }))
  const chosenKey = chosen.map((f) => f.path).join('\n')
  useEffect(() => {
    onChecked?.(chosen)
    // `chosen` suit `chosenKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relu seulement quand les cochés changent
  }, [chosenKey, onChecked])
  const check = useCallback((paths: readonly string[], on: boolean) => {
    setCheckedState((before) => setChecked(before, paths, on))
  }, [])

  // Pousser (hors worktree) : l'état de la branche, relu avec le dépôt et à chaque tour.
  const [pushState, setPushState] = useState<PushState | null>(null)
  const [step, setStep] = useState<PushStep>({ status: 'idle' })
  const readPush = useCallback(() => {
    if (worktree || !withDock) return
    window.api.changes
      .pushState?.(conversationId)
      .then(setPushState)
      .catch(() => setPushState(null))
  }, [conversationId, worktree, withDock])
  useEffect(() => readPush(), [readPush, git, agentBusy])

  const [committed, setCommitted] = useState<Committed | undefined>()
  const [undone, setUndone] = useState(false)
  const [busy, setBusy] = useState(false)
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
  const commit = (message: string) =>
    void run(async () => {
      const done = await window.api.changes.commit(conversationId, {
        message,
        files: chosen.map((f) => f.path)
      })
      setCommitted({ hash: done.hash, message })
      setUndone(false)
      setStep({ status: 'idle' })
      setCheckedState(new Set())
      // Ce qui est listé à présent a été vu : plus « apparu depuis » après le commit (E3).
      setSeen((before) => new Set([...before, ...files.map((f) => f.path)]))
    })
  const undo = (hash: string) =>
    void run(async () => {
      await window.api.changes.undoCommit(conversationId, hash)
      setCommitted(undefined)
      setUndone(true)
    })
  const pushNow = (publish: boolean, confirmed = false) => {
    const action = pushAction(pushState)
    const upstream =
      action.kind === 'push'
        ? action.upstream
        : action.kind === 'publish'
          ? `${action.remote}/${action.branch}`
          : ''
    setStep({ status: 'busy', upstream })
    setError(undefined)
    const request =
      publish && action.kind === 'publish'
        ? window.api.changes.publish(conversationId, {
            remote: action.remote,
            branch: action.branch,
            confirmed
          })
        : window.api.changes.push(conversationId)
    request
      .then((outcome) => {
        if (outcome.ok) {
          setStep({ status: 'done', outcome })
          setCommitted((c) => (c ? { ...c, pushed: true } : c))
        } else setStep({ status: 'refused', outcome, publish })
      })
      .catch((e: unknown) => setStep({ status: 'error', message: ipcErrorText(e) }))
      .finally(() => {
        readPush()
        onChanged()
      })
  }

  // E1 : un tour écrit dans ce dossier (la conversation, ou une autre du même dépôt).
  const turnName = agentBusy
    ? agentLabelOf(conversationId) || t('worktreeCycle.commit.draft.theAgent')
    : pushState?.turn
  const dockRef = useRef<CommitDockHandle>(null)
  const dock = withDock && !worktree
  const action = pushAction(pushState)
  const push =
    withDock && !worktree && (action.kind !== 'none' || step.status === 'done') ? (
      <PushRow
        action={action}
        step={step}
        blocked={turnName ? t('changes.dock.turnPush', { name: turnName }) : undefined}
        handoff={handoff}
        onPush={() => pushNow(false)}
        onPublish={(confirmed) => pushNow(true, confirmed)}
      />
    ) : undefined
  const total = git.total ?? files.length
  // « Tout cocher » : ce qui est affiché seulement (sections dépliées, 500 fichiers au plus),
  // comme ⌘A (D3) ; « Tout décocher » quand tout ce qui est affiché l'est.
  const shown = shownPaths(sections, folded)
  const allShown = shown.length > 0 && shown.every((p) => checked.has(p))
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
                {chosen.length > 0 ? (
                  <Trans
                    t={t}
                    i18nKey="changes.git.picked"
                    count={chosen.length}
                    values={{ checked: countText(chosen.length), total: countText(total) }}
                    components={{ b: <b /> }}
                  />
                ) : (
                  t('changes.git.nothingPicked')
                )}
                {' · '}
                <button
                  type="button"
                  className="link-button git-all"
                  disabled={shown.length === 0 || !!turnName}
                  title={turnName ? t('changes.git.turn', { name: turnName }) : undefined}
                  onClick={() => check(shown, !allShown)}
                  data-testid="git-check-shown"
                >
                  {t(allShown ? 'changes.git.uncheckShown' : 'changes.git.checkShown')}
                </button>
              </span>
            </div>
            <div className="git-sub" data-testid="changes-summary">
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
              {mode === 'folder' && news > 0 && (
                <>
                  {' · '}
                  <span className="git-news">{t('changes.git.news', { count: news })}</span>
                </>
              )}
            </div>
            <KeysOnce />
            {turnName && (
              <p className="git-note" data-testid="git-turn">
                {t('changes.git.turn', { name: turnName })}
              </p>
            )}
            {appeared.size > 0 && (
              <p className="git-note" data-testid="git-appeared-note">
                {t('changes.git.appearedNote', { count: appeared.size })}
              </p>
            )}
            {truncated && (
              <p className="git-note warn" data-testid="git-truncated">
                <TriangleAlert size={11} aria-hidden />{' '}
                {t('changes.git.truncated', {
                  shown: countText(files.length),
                  total: countText(total)
                })}
              </p>
            )}
          </div>
          <GitList
            sections={sections}
            mode={mode}
            checked={checked}
            onCheck={check}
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
            onCommitKey={() => dockRef.current?.commit()}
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
          onCommit={commit}
          onUndo={undo}
        />
      )}
    </div>
  )
}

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
      <span className="grow">
        <kbd>↑</kbd>
        <kbd>↓</kbd> {t('changes.git.keys.browse')} · <kbd>{t('changes.git.keys.space')}</kbd>{' '}
        {t('changes.git.keys.check')} · <kbd>→</kbd> {t('changes.git.keys.diff')} ·{' '}
        <kbd>{displayKeys('⌘↩')}</kbd> {t('changes.git.keys.commit')}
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
