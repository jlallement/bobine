import { CircleCheck, GitBranch, TriangleExclamationPoint } from 'lucide-react'
import { CommandText } from '../common/CommandText'
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { currentLocale } from '@shared/i18n/format'
import { mergeBlocker, type CommitFile, type WorktreeCycleView } from '@shared/worktree-cycle'
import { ipcErrorText } from '../../ipc-errors'
import { CommitForm } from './CommitForm'
import { useCommitStop } from './useCommitStop'
import { BranchWarnings } from './WorktreeWarnings'
import { CleanupQuestion, cleanupSeen, turnReason } from './WorktreeCleanupAsk'
import { WorktreeActions } from './WorktreeActions'
import { useTipsContext } from '../../useTips'
import { TipTab } from '../tips/TipTab'
import { identityKey, shownOutcome, type Outcome, type StoredOutcome } from './worktree-outcome'

/** Ce que la barre a à dire après une action (note sous les boutons). */
type Note =
  | { kind: 'committed'; hash: string }
  /** Fiche 329 : la consigne de fusion est partie à l'agent. */
  | { kind: 'asked' }

/**
 * « Nettoyer », avec ce que la question a annoncé (fiches 301, 316) : commits perdus,
 * modifications non commitées, fichiers ignorés ; le main recompte et refuse au-delà.
 */
function cleanupCall(id: string, info: WorktreeCycleView) {
  const api = window.api.worktree
  const seen = cleanupSeen(info)
  return seen ? api.cleanup(id, seen) : api.cleanup(id)
}

/** Recette 1.4 finale (w1) : « Nettoyer » refusé (`undefined`), la question se ferme. */
async function closeOnRefusal(done: Promise<unknown>, close: () => void): Promise<void> {
  if (!(await done)) close()
}

/** Formulaire ou question ouverts sous les boutons. */
type Mode =
  | { kind: 'commit' }
  /** `opened` : la vue de la barre à l'ouverture de la question (`CleanupQuestion`). */
  | { kind: 'cleanup'; opened: WorktreeCycleView }

type Busy = 'commit' | 'ask' | 'cleanup' | null

/**
 * Barre du worktree en tête de la vue « Git » (fiche 110) : d'où il part, son état, puis
 * Committer (fichiers cochés, message proposé), « Demander à l'agent de fusionner » (fiche 329 :
 * Bobine ne fusionne plus), « Ouvrir le terminal », Nettoyer une fois fusionné.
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
  const [mode, setMode] = useState<Mode | null>(null)
  const { note, error, setNote, setError, current } = useWorktreeOutcome(
    conversationId,
    info,
    resetKey
  )
  const [busy, setBusy] = useState<Busy>(null)

  /** Lance une action ; `undefined` si elle a échoué (l'erreur est affichée). */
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
      if (current() === started) setError(ipcErrorText(e))
      return undefined
    } finally {
      setBusy(null)
    }
  }
  const api = window.api.worktree
  const commit = async (message: string) => {
    const files = selected.map((f) => f.path)
    const done = await run('commit', () => api.commit(conversationId, { message, files }))
    if (!done) return
    setMode(null)
    setNote({ kind: 'committed', hash: done.value.hash })
    onChanged()
  }
  const askMerge = async () => {
    if (await run('ask', () => api.askMerge([conversationId]))) setNote({ kind: 'asked' })
  }

  const tips = useTipsContext()
  const offerReview = () => {
    if (tips?.review) tips.offer('review')
  }

  const close = () => setMode(null)
  return (
    <div className="worktree-bar" data-testid="worktree-bar">
      <WorktreeStart info={info} />
      {mode?.kind === 'cleanup' ? (
        // Revue C v3 D3 : la question remplace la rangée d'actions, à sa place ; D2 : elle montre
        // la vue figée à son ouverture (`mode.opened`), et redemande si elle a changé.
        <CleanupQuestion
          conversationId={conversationId}
          opened={mode.opened}
          live={info}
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
        <WorktreeActions
          info={info}
          selectedCount={selected.length}
          busy={busy}
          ask={{
            reason: askReason(info, t),
            sent: note?.kind === 'asked',
            onClick: () => void askMerge(),
            onOffer: offerReview
          }}
          onTerminal={() =>
            void window.api.workspace.openTerminal(conversationId).catch((e: unknown) => {
              setError(ipcErrorText(e))
            })
          }
          cleanup={{
            show: info.merged || !!info.detachedStart,
            onAsk: () => setMode({ kind: 'cleanup', opened: info })
          }}
          onCommit={() => setMode({ kind: 'commit' })}
        />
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
      {mode?.kind === 'commit' && (
        <WorktreeCommit
          // Fiche 246 : message rédigé par l'agent, d'après les fichiers cochés.
          conversationId={conversationId}
          selected={selected}
          busy={busy}
          onCommit={commit}
          onClose={close}
        />
      )}
      {error && (
        <div role="alert" className="browser-error git-error" data-testid="worktree-error">
          <CommandText text={error} />
        </div>
      )}
      {/* « Consigne envoyée » : dite par le bouton seul, pas répétée ici. */}
      {note?.kind === 'committed' && <WorktreeNote hash={note.hash} />}
    </div>
  )
}

/** D'où part le worktree, l'avertissement sur le dossier d'origine, et son état. */
function WorktreeStart({ info }: { info: WorktreeCycleView }) {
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
  // Fiche 325 : le dossier d'origine relu ; une vue sans ce compte (illisible) garde l'instantané
  // de la création.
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
        {info.baseMissing
          ? t('worktreeCycle.state.baseMissing', { base: info.baseBranch })
          : info.merged
            ? // Fusionnée (par l'agent, fiche 329), mais des commits restent hors de toute branche.
              [t('worktreeCycle.state.merged', { base: info.baseBranch }), ...detached].join(' · ')
            : state.join(' · ')}
      </div>
    </>
  )
}

/** Le formulaire de commit, avec la règle de la 312 (conflit, marqueurs) avant de committer. */
function WorktreeCommit({
  conversationId,
  selected,
  busy,
  onCommit,
  onClose
}: {
  conversationId: string
  /** Fichiers cochés en ce moment : d'eux part le message de commit. */
  selected: CommitFile[]
  busy: Busy
  onCommit: (message: string) => void
  onClose: () => void
}) {
  // Fiche 316 : la règle de la 312 (conflit, marqueurs) avant le commit du worktree.
  // Comme la vue Git (`useCommitGuard`) : sans le canal (essais d'un autre écran), rien à lire.
  const check = (window.api.changes as Window['api']['changes'] | undefined)?.commitCheck as
    Window['api']['changes']['commitCheck'] | undefined
  const guard = useCommitStop(check && ((paths) => check(conversationId, paths)))
  return (
    <>
      <CommitForm
        conversationId={conversationId}
        files={selected}
        busy={busy !== null}
        testid="worktree-commit"
        onCommit={(message) =>
          void guard.gate(
            selected.map((f) => f.path),
            () => onCommit(message)
          )
        }
        onCancel={onClose}
      />
      {guard.stop(busy !== null)}
    </>
  )
}

/**
 * Pourquoi « Demander à l'agent de fusionner » ne part pas (tour de l'agent, non commité, rien à
 * fusionner, pas de base) ; `undefined` : il part.
 */
function askReason(info: WorktreeCycleView, t: TFunction): string | undefined {
  switch (mergeBlocker(info)) {
    case 'turn':
      return turnReason(info, t)
    case 'baseMissing':
      return t('askMerge.blocked.baseMissing', { base: info.baseBranch })
    case 'detachedStart':
      return t('askMerge.blocked.detachedStart')
    case 'headDetached':
      return t('askMerge.blocked.headDetached', { branch: info.branch })
    case 'dirty':
      return t('askMerge.blocked.dirty', { count: info.dirty })
    case 'nothing':
      return t('askMerge.blocked.nothing', { base: info.baseBranch })
    default:
      return undefined
  }
}

/** Ce que le dernier commit a donné. */
function WorktreeNote({ hash }: { hash: string }) {
  const { t } = useTranslation()
  return (
    <div className="panel-note worktree-note" data-testid="worktree-note" data-kind="committed">
      <CircleCheck size={13} />
      <span>{t('worktreeCycle.commit.done', { hash: hash.slice(0, 7) })}</span>
    </div>
  )
}

/**
 * Issue unique de la barre (fiche 189) : rangée avec le worktree et le compteur
 * de « Actualiser » du moment où elle est posée (références suivies par le rendu : une réponse
 * tardive est rangée avec l'état du moment). `current()` : le worktree affiché maintenant.
 */
function useWorktreeOutcome(conversationId: string, info: WorktreeCycleView, reset: number) {
  const [stored, setStored] = useState<StoredOutcome<Note> | null>(null)
  const identity = identityKey(conversationId, info)
  const now = useRef({ identity, reset })
  useEffect(() => {
    now.current = { identity, reset }
  }, [identity, reset])
  const shown = shownOutcome(stored, identity, reset)
  const store = (value: Outcome<Note> | null) => setStored(value ? { ...now.current, value } : null)
  return {
    note: shown?.kind === 'note' ? shown.note : null,
    error: shown?.kind === 'error' ? shown.text : null,
    setNote: (value: Note | null) => store(value && { kind: 'note', note: value }),
    setError: (text: string | null) => store(text ? { kind: 'error', text } : null),
    current: () => now.current.identity
  }
}
