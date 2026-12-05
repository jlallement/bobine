import { FileDiff, FileText, X } from 'lucide-react'
import { CommandText } from '../common/CommandText'
import { diffFeedback, sameDiff, type DiffNote } from '@shared/diff-notes'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import {
  changesSummary,
  conversationChanges,
  relativeTo,
  type GitChanges,
  type GitFileDiff
} from '@shared/changes'
import type { TranscriptItem } from '@shared/transcript'
import { reviewerOfNote, useDiffNotes } from '../../diff-notes-store'
import type { DiffAnnotations } from '../thread/DiffView'
import { useTranslation } from 'react-i18next'
import { chosenView, rememberView } from '../../changes-view-memory'
import { ipcErrorText } from '../../ipc-errors'
import { useWorktreeCycle } from '../../useWorktreeCycle'
import { GIT_REFRESH_EVENT } from '../../useGitStatus'
import { GitView } from './git/GitView'
import { useChangeActions } from './useChangeActions'
import { TurnEmpty, TurnHead, useTurnScope } from './TurnScope'
import { useEditorAction } from '../../useEditor'
import { WorktreeBar } from './WorktreeBar'
import { ChangesFileList, type Row } from './ChangesList'
import { ChangesViews, DiffNotesBar } from './ChangesBars'
import type { FileTarget } from '@shared/files'
import { noteTarget } from '../../file-notes'
import { ElsewhereNotes } from '../files/FilesParts'
import { useFileRootPaths, workDone } from '../files/useFilesTab'
import { ChildrenView, type ChildWorktreesMerge } from './ChildrenView'
import { ReviewNotes, useReviewImport } from './ReviewNotes'
import { ReviewFileDiff } from './ReviewFileDiff'
import type { DiffTarget } from '@shared/review'
import type { ChildRow } from '@shared/children-rows'
import { LineTotals } from '../common/LineTotals'

/** Ce que montre l'onglet : les modifications de l'agent, ou l'état du dépôt git. */
export type ChangesView = 'conversation' | 'git' | 'children'
/** … ou les worktrees des filles de la conversation (fiche 161). */
type View = ChangesView

/** Filles directes de la conversation (fiche 161) : la vue « Filles », seulement s'il y en a. */
export interface ChildWorktrees {
  rows: ChildRow[]
  /** Fusion des filles (fiche 120) : la vue dit « Fusionnée » comme la carte (fiche 258, D11). */
  merge?: ChildWorktreesMerge
  onOpen: (id: string) => void
  /** « Faire relire… » une fille (fiche 177). */
  onReview?: (id: string) => void
  /** « Parcourir les fichiers » d'une fille : sa conversation, onglet Fichiers (fiche 271, Q7). */
  onBrowse?: (id: string) => void
}

/** La ligne d'un fichier à montrer dans la vue Git (fiche 265). */
const lineFocus = (file: ReviewFileRequest | undefined, seq: number) =>
  file?.line ? { file: file.path, from: file.line, to: file.endLine ?? file.line, seq } : undefined

/** Fichier d'une remarque du Code reviewer à ouvrir (fiche 265). */
type ReviewFileRequest = DiffTarget

/**
 * Au-dessus des fichiers : les remarques en attente et leur envoi, celles d'une relecture
 * (fiche 177), et le diff d'une remarque d'une branche ou d'un commit relus (fiche 265).
 */
function NotesBars({
  conversationId,
  diffNotes,
  onSendNotes,
  onShowNote,
  fileAsked,
  seq,
  refresh,
  onOpenFile,
  rootsKey,
  done
}: {
  conversationId: string
  diffNotes: ReturnType<typeof useDiffNotes>
  onSendNotes: ChangesTabProps['onSendNotes']
  onShowNote: (note: DiffNote) => void
  onOpenFile: ChangesTabProps['onOpenFile']
  fileAsked: ReviewFileRequest | undefined
  seq: number
  /** État du dépôt relu (vue Git) : le diff d'une remarque relu avec lui (fiche 267, N2). */
  refresh: unknown
  rootsKey: string | undefined
  /** Outils finis : les dossiers sont relus à chaque fin, comme dans l'onglet Fichiers. */
  done: number
}) {
  const { t } = useTranslation()
  // Dossiers de la conversation, pour situer ses remarques sur des fichiers (onglet Fichiers).
  const fileNotes = diffNotes.notes.filter((n) => n.view === 'file')
  const hasFileNotes = fileNotes.length > 0
  const rootPaths = useFileRootPaths(conversationId, hasFileNotes, rootsKey, done)
  // Remarques d'une relecture envoyées d'ici : la carte du Code reviewer le sait (`about`) et ne
  // propose plus de les faire corriger une seconde fois (fiche 265, revue UX).
  const sendNotes = () => {
    if (!onSendNotes || diffNotes.notes.length === 0) return
    const reviewer = diffNotes.notes.map(reviewerOfNote).find(Boolean)
    onSendNotes(diffFeedback(diffNotes.notes), reviewer)
    diffNotes.clear()
  }
  return (
    <>
      {onSendNotes && diffNotes.notes.length > 0 && (
        <DiffNotesBar
          count={diffNotes.notes.length}
          fix={diffNotes.notes.every((n) => n.review)}
          onClear={diffNotes.clear}
          onSend={sendNotes}
        />
      )}
      {onSendNotes && fileNotes.length > 0 && (
        // Remarques sur des fichiers (onglet Fichiers) : comptées ici, donc montrées ici, même
        // avant de savoir où sont leurs dossiers (non situées) ; un clic ouvre le fichier à la
        // ligne (3e revue, 4 ; 4e revue, G2, G3).
        <div className="review-notes changes-file-notes" data-testid="changes-file-notes">
          <div className="review-notes-title">
            <FileText size={13} aria-hidden /> {t('files.notesOnFiles')}
          </div>
          <ElsewhereNotes
            notes={fileNotes}
            rootPaths={rootPaths}
            onDelete={diffNotes.remove}
            onOpen={
              onOpenFile &&
              ((note) => {
                const target = rootPaths && noteTarget(note, rootPaths)
                if (target) onOpenFile(target)
              })
            }
          />
        </div>
      )}
      {onSendNotes && (
        <ReviewNotes
          notes={diffNotes.notes.filter((n) => n.review)}
          onShow={onShowNote}
          onRemove={diffNotes.remove}
        />
      )}
      {fileAsked?.since && (
        <ReviewFileDiff
          conversationId={conversationId}
          path={fileAsked.path}
          since={fileAsked.since}
          until={fileAsked.until}
          refresh={refresh}
          focus={lineFocus(fileAsked, seq)}
        />
      )}
    </>
  )
}

interface ChangesTabProps {
  conversationId: string
  workspace?: string
  items: TranscriptItem[]
  /** Vue demandée à l'ouverture (puce de branche : `git`, fiche 049). */
  initialView?: ChangesView
  /** Numéro de la demande d'ouverture : une demande déjà servie n'impose plus sa vue. */
  initialViewSeq?: number
  /**
   * Fichier à ouvrir d'emblée, et sa ligne à montrer et mettre en avant si le diff la contient
   * (remarque du Code reviewer cliquée sur sa carte, fiche 265).
   */
  initialFile?: ReviewFileRequest
  /** Remarques sur les modifications (fiche 085) : envoie le message à l'agent. */
  onSendNotes?: (text: string, about?: string) => void
  /** Filles de la conversation (fiche 161) ; vue « Filles » seulement s'il y en a. */
  childWorktrees?: ChildWorktrees | undefined
  /** « Faire relire… » cette conversation (fiche 177) ; proposé seulement dans un dépôt git. */
  onReview?: (() => void) | undefined
  /** Une remarque sur un fichier cliquée : le fichier dans l'onglet Fichiers, à la ligne. */
  onOpenFile?: ((target: FileTarget) => void) | undefined
  /** Dossiers de la conversation (clé) : les remarques sur des fichiers sont resituées s'ils changent. */
  rootsKey?: string | undefined
  /**
   * Espace Discussion (fiche 224) : ses documents, pas de dépôt (fiche 276, T14) — ni vue Git, ni
   * « depuis le dernier commit ».
   */
  discussion?: boolean
  /**
   * Ce que fait l'agent de la conversation (tour, accord attendu) : la vue Git est relue quand son
   * tour commence ou finit, « Fusionner » grisé pendant un tour ne le reste pas (fiche 289, rc.2).
   */
  agentStatus?: 'busy' | 'request' | undefined
  /** Ouvre le terminal du panneau : sans éditeur réglé, là où passer la main (fiche 312). */
  onShowTerminal?: (() => void) | undefined
}

/** Lignes comptées au total : sans les fichiers remis dans leur état d'avant (fiche 304). */
function countedRows(view: View, rows: Row[], reverted: ReadonlySet<string>): Row[] {
  return view === 'git' ? rows : rows.filter((row) => !reverted.has(row.key) && !row.restored)
}

/**
 * Onglet « Modifications » (fiche 021), comme le panneau de diff de Claude Code Desktop : ce que
 * l'agent a modifié dans la conversation (diffs ACP), ou l'état du dépôt git par rapport au
 * dernier commit.
 */
/**
 * Fiche 312 : l'état du dépôt relu quand un outil finit et au début comme à la fin du tour (E3) ;
 * la lecture de la fin du tour porte le jeton (R7). `key` : outils finis et statut de l'agent.
 */
function useReadOnTurn(read: (turnEnd: boolean) => void, running: boolean, key: string) {
  const wasRunning = useRef(running)
  useEffect(() => {
    const ended = wasRunning.current && !running
    wasRunning.current = running
    read(ended)
  }, [read, key, running])
}

export function ChangesTab({
  conversationId,
  workspace,
  items,
  initialView,
  initialViewSeq,
  initialFile,
  onSendNotes,
  childWorktrees,
  onReview,
  onOpenFile,
  rootsKey,
  discussion = false,
  agentStatus,
  onShowTerminal
}: ChangesTabProps) {
  const { t } = useTranslation()
  const wholeConversation = useMemo(
    () => conversationChanges(items, { keepRestored: true }),
    [items]
  )
  // Fiche 320 : « Toute la conversation | Ce tour » ; jamais mémorisé.
  const turnScope = useTurnScope(items)
  const scope = turnScope.scope
  const conversation = scope === 'turn' ? turnScope.changes : wholeConversation
  const toolsDone = workDone(items)
  const [git, setGit] = useState<GitChanges | null | undefined>(undefined)
  const [gitError, setGitError] = useState<string | null>(null)
  // « Actualiser » : compteur passé à la barre du worktree, qui efface sa dernière issue (fiche 189).
  const [resets, setResets] = useState(0)
  // Vue choisie, gardée par conversation (fiche 185, F5) : le panneau replié faute de place puis
  // rouvert revient sur la même vue.
  // Une demande d'ouverture (puce de branche…) ne vaut qu'une fois : remonté ensuite, l'onglet
  // revient sur le dernier choix.
  // Fichier demandé (remarque du Code reviewer, fiche 265) : une fois par demande, pas à chaque
  // remontage de l'onglet (revue QA).
  const [fileAsked] = useState(() =>
    initialFile && (initialViewSeq ?? 0) > (chosenView<View>(conversationId)?.seq ?? 0)
      ? initialFile
      : undefined
  )
  const [chosen, setChosenState] = useState<View | null>(() => {
    const remembered = chosenView<View>(conversationId)
    const seq = initialViewSeq ?? 0
    if (initialView && seq > (remembered?.seq ?? 0)) {
      rememberView(conversationId, { view: initialView, seq })
      return initialView
    }
    return remembered?.view ?? null
  })
  // Ouvertures de la vue Git par l'utilisateur (fiche 327, seconde revue, R6) : le montage de
  // l'onglet (panneau ouvert, puce de branche), puis chaque choix de « Git ». La liste en prend une
  // une seule fois ; la vue remontée après une erreur de lecture n'en a pas de nouvelle.
  const [openings, setOpenings] = useState(1)
  const claimed = useRef(0)
  const claimOpening = useCallback(() => {
    if (claimed.current >= openings) return false
    claimed.current = openings
    return true
  }, [openings])
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(fileAsked && !fileAsked.since ? [fileAsked.path] : [])
  )
  const [gitDiffs, setGitDiffs] = useState<Record<string, GitFileDiff | { error: string }>>({})
  // Remarques sur les lignes des diffs (fiche 085), gardées par conversation jusqu'à l'envoi.
  const diffNotes = useDiffNotes(conversationId)
  const annotationsFor = (anchor: DiffAnnotations['anchor']): DiffAnnotations | undefined =>
    onSendNotes
      ? {
          anchor,
          notes: diffNotes.notes.filter((n) => sameDiff(n, anchor)),
          onSave: diffNotes.save,
          onDelete: diffNotes.remove
        }
      : undefined
  // Remarques des relectures de ce travail (fiche 177), reprises une fois en remarques de diff ;
  // pas celles d'un travail relu affichées dans ce fil (fiche 265).
  useReviewImport(items, diffNotes.addAll, !!onSendNotes, conversationId)
  // Vue par défaut : la conversation si l'agent a modifié quelque chose, sinon git. La vue des
  // filles se ferme d'elle-même quand la dernière fille disparaît.
  const fallback: View = wholeConversation.length === 0 && git ? 'git' : 'conversation'
  const childCount = childWorktrees?.rows.length ?? 0
  const view: View = chosen === 'children' && childCount === 0 ? fallback : (chosen ?? fallback)
  const setChosen = (next: View) => {
    // Recliquer « Git » quand la vue y est déjà ne monte rien : pas d'ouverture, sinon une remontée
    // ultérieure (erreur de lecture puis succès) la prendrait et volerait le focus (troisième revue, D1).
    if (next === 'git' && view !== 'git') setOpenings((n) => n + 1)
    rememberView(conversationId, {
      view: next,
      seq: chosenView<View>(conversationId)?.seq ?? initialViewSeq ?? 0
    })
    setChosenState(next)
  }

  // Outils terminés : l'état du dépôt a pu changer.
  const finished = items.filter((i) => i.kind === 'tool' && i.status === 'completed').length
  const running = agentStatus === 'busy' || agentStatus === 'request'
  // Conversation en worktree (fiche 110) : barre du cycle ; sinon « Committer » seul (fiche 123).
  // Fichiers à cocher dans la vue git, dans les deux cas.
  const cycle = useWorktreeCycle(conversationId, `${finished}:${agentStatus ?? 'idle'}`)
  const wtInfo = cycle.info
  /**
   * État du dépôt relu : les diffs lus avant ne valent plus, ni ceux encore en route (0.11, M2).
   * Chaque relecture change de génération ; une réponse d'une génération passée est jetée.
   */
  const generation = useRef(0)
  const reads = useRef(0)
  // Jeton de la liste lue pour la fin d'un tour : seule « vue » dans la vue Git (fiche 312, R7).
  const [turnEndRead, setTurnEndRead] = useState(0)
  const read = useCallback(
    (turnEnd: boolean) => {
      // Discussion : son dossier n'est pas un projet, son état git n'est jamais lu ni montré.
      if (discussion) return
      // Une réponse plus ancienne que la dernière demande est jetée (revue B, 11).
      const mine = ++reads.current
      window.api.changes
        .git(conversationId)
        .then((next) => {
          if (reads.current !== mine) return
          generation.current++
          setGit(next)
          if (turnEnd) setTurnEndRead((n) => n + 1)
          setGitError(null)
          setGitDiffs({})
        })
        .catch((e: unknown) => {
          if (reads.current !== mine) return
          setGit(null)
          setGitError(ipcErrorText(e))
        })
    },
    [conversationId, discussion]
  )
  // « Actualiser » relit aussi la puce de branche (HEAD détachée, branche changée au terminal).
  const refresh = useCallback(() => {
    read(false)
    window.dispatchEvent(new Event(GIT_REFRESH_EVENT))
  }, [read])
  useReadOnTurn(read, running, `${finished}:${agentStatus ?? 'idle'}`)
  const actions = useChangeActions(conversationId, scope, turnScope.mark, refresh)
  const { error, setError, note, reverting, setReverting, reverted, act, revert } = actions
  // Fiche 246, D4 : un commit ou une fusion faits par Bobine hors de ce panneau (carte du fil,
  // barre d'une autre conversation du même dépôt) : l'état du dépôt est relu, sans « Actualiser ».
  const cycleRefresh = cycle.refresh
  useEffect(
    () =>
      window.api.changes.onGitChanged?.(({ conversationIds }) => {
        if (!conversationIds.includes(conversationId)) return
        refresh()
        cycleRefresh()
      }),
    [conversationId, refresh, cycleRefresh]
  )

  const rows: Row[] =
    view !== 'git'
      ? conversation.map((file) => {
          const path = relativeTo(workspace, file.path)
          return {
            key: file.path,
            path,
            ...(path !== file.path || !file.path.startsWith('/') ? { openable: file.path } : {}),
            ...(file.created
              ? { badge: { letter: 'A', label: t('changes.badge.created'), tone: 'add' as const } }
              : {}),
            added: file.added,
            removed: file.removed,
            ...(file.unknown ? { unknown: true } : {}),
            ...(file.restored ? { restored: true } : {})
          }
        })
      : []
  const summary = changesSummary(countedRows(view, rows, reverted))

  const showWhole = useGitDiffs(view, git, open, conversationId, generation, [
    gitDiffs,
    setGitDiffs
  ])

  const toggleKey = (key: string) =>
    setOpen((all) => {
      const next = new Set(all)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const toggle = (row: Row) => toggleKey(row.key)
  // L'éditeur réglé (fiche 156) : l'icône de l'en-tête, et la main passée après un refus de poussée.
  const editor = useEditorAction(conversationId, { info: setError, warn: setError })

  /** Remarque de relecture : son fichier ouvert en vue Git (s'il y a des modifications non commitées). */
  const showNote = (note: DiffNote) => {
    setChosen('git')
    setOpen((all) => new Set(all).add(note.file))
  }

  return (
    <div className="changes-tab" data-testid="changes-tab">
      <ChangesViews
        view={view}
        conversationCount={wholeConversation.length}
        {...(git ? { git } : {})}
        childCount={childCount}
        onChoose={setChosen}
        onRefresh={() => {
          // « Actualiser » relit aussi la barre du worktree (fiche 176, D15).
          refresh()
          cycle.refresh(true)
          setResets((n) => n + 1)
        }}
        onReview={onReview}
        editor={editor}
        onShowTerminal={onShowTerminal}
      />
      {view === 'children' && childWorktrees ? (
        <ChildrenView {...childWorktrees} />
      ) : (
        <>
          <NotesBars
            conversationId={conversationId}
            diffNotes={diffNotes}
            onSendNotes={onSendNotes}
            onShowNote={showNote}
            fileAsked={fileAsked}
            seq={initialViewSeq ?? 0}
            refresh={git}
            onOpenFile={onOpenFile}
            rootsKey={rootsKey}
            done={toolsDone}
          />
          {error && (
            <div role="alert" className="browser-error">
              <CommandText text={error} />
            </div>
          )}
          <RevertRefusal
            text={actions.refusal}
            shown={view === 'conversation'}
            onDismiss={actions.dismissRefusal}
          />
          {note && (
            <div className="panel-note" data-testid="changes-note">
              {note}
            </div>
          )}
          {gitError && view === 'git' && (
            <div role="alert" className="browser-error">
              <CommandText text={gitError} />
            </div>
          )}
          {view === 'git' && cycle.error && (
            <div role="alert" className="browser-error">
              {cycle.error}
            </div>
          )}
          {view === 'git' && git ? (
            <GitView
              conversationId={conversationId}
              git={git}
              open={open}
              onToggle={toggleKey}
              gitDiffs={gitDiffs}
              annotationsFor={(path) => annotationsFor({ view: 'git', file: path, path })}
              focus={fileAsked?.since ? undefined : lineFocus(fileAsked, initialViewSeq ?? 0)}
              onAct={act}
              onWhole={showWhole}
              worktree={
                wtInfo
                  ? (selected) => (
                      <WorktreeHead
                        conversationId={conversationId}
                        info={wtInfo}
                        selected={selected}
                        onChanged={() => {
                          refresh()
                          cycle.refresh()
                        }}
                        resetKey={resets}
                      />
                    )
                  : undefined
              }
              dock={cycle.known && !cycle.info}
              agentBusy={agentStatus === 'busy' || agentStatus === 'request'}
              turnEndRead={turnEndRead}
              refreshSeq={resets}
              handoff={{ editor, onShowTerminal }}
              onChanged={refresh}
              opening={claimOpening}
              empty={
                <ChangesEmpty
                  view={view}
                  git
                  compact={!!fileAsked?.since}
                  discussion={discussion}
                />
              }
            />
          ) : (
            <>
              {wholeConversation.length > 0 && (
                <TurnHead
                  turnScope={turnScope}
                  running={running}
                  onSeeGit={git ? () => setChosen('git') : undefined}
                />
              )}
              {rows.length === 0 && scope === 'turn' ? (
                <TurnEmpty running={running} onSeeAll={() => turnScope.setScope('all')} />
              ) : rows.length === 0 ? (
                <ChangesEmpty view={view} git={!!git} compact={false} discussion={discussion} />
              ) : (
                <>
                  <SummaryLine summary={summary} />
                  <ChangesFileList
                    view="conversation"
                    turn={scope === 'turn'}
                    rows={rows}
                    open={open}
                    onToggle={toggle}
                    reverted={reverted}
                    reverting={reverting}
                    setReverting={setReverting}
                    onRevert={revert}
                    onAct={act}
                    conversation={conversation}
                    gitDiffs={gitDiffs}
                    // Remarques : sur « Toute la conversation » seulement ; celles d'un tour
                    // précédent ne sont pas perdues sous « Ce tour » (fiche 320).
                    annotationsFor={scope === 'turn' ? () => undefined : annotationsFor}
                  />
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

/**
 * La barre du cycle d'un worktree (fiche 110), en tête de la vue Git, avec les fichiers cochés ;
 * hors worktree, le pupitre de la vue Git committe (fiche 312).
 */
function WorktreeHead(bar: Parameters<typeof WorktreeBar>[0]) {
  return <WorktreeBar {...bar} />
}

/**
 * Rien à montrer dans la vue ; `compact` : un diff relu est affiché au-dessus (fiche 267, revue
 * UX), l'état vide tient en une ligne discrète.
 */
function ChangesEmpty({
  view,
  git,
  compact,
  discussion
}: {
  view: View
  git: boolean
  compact: boolean
  discussion: boolean
}) {
  const { t } = useTranslation()
  if (compact) {
    return (
      <p className="changes-caption changes-empty-line" data-testid="changes-empty">
        {t('changes.empty.git')}
      </p>
    )
  }
  return (
    <div className="side-panel-empty" data-testid="changes-empty">
      <FileDiff size={22} />
      <p>
        {discussion
          ? t('changes.empty.discussion')
          : view === 'conversation'
            ? git
              ? t('changes.empty.conversation')
              : t('changes.empty.conversationNoGit')
            : t('changes.empty.git')}
      </p>
    </div>
  )
}

/** Le compte en tête de la vue Conversation ; tout remis (F9) : une phrase, pas « 0 fichier +0 −0 ». */
function SummaryLine({ summary }: { summary: ReturnType<typeof changesSummary> }) {
  const { t } = useTranslation()
  return (
    <div className="changes-summary" data-testid="changes-summary">
      {summary.files === 0 ? (
        t('changes.allReverted')
      ) : (
        <>
          {t('changes.files', { count: summary.files })} <LineTotals {...summary} spaced />
        </>
      )}
    </div>
  )
}

/**
 * Diff git de chaque fichier déplié de la vue Git, lu une fois par état du dépôt : déplié, ou
 * encore déplié quand le dépôt est relu (un fichier écrit par l'agent, « Actualiser »). Avant,
 * seul le clic le lisait : un diff déplié pendant une relecture restait sur « Chargement… »
 * jusqu'à être replié et redéplié (0.11, M2).
 */
function useGitDiffs(
  view: View,
  git: GitChanges | null | undefined,
  open: ReadonlySet<string>,
  conversationId: string,
  generation: { current: number },
  [gitDiffs, setGitDiffs]: [
    Record<string, GitFileDiff | { error: string }>,
    Dispatch<SetStateAction<Record<string, GitFileDiff | { error: string }>>>
  ]
) {
  const asked = useRef(new Set<string>())
  // « Afficher quand même » (chasse 1.4, F11) : ces fichiers sont redemandés en entier.
  const [whole, setWhole] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (view !== 'git' || !git) return
    const at = generation.current
    for (const key of open) {
      const file = git.files.find((f) => f.path === key)
      const ask = `${at}\u0000${key}`
      if (!file || gitDiffs[key] || asked.current.has(ask)) continue
      asked.current.add(ask)
      const keep = (diff: GitFileDiff | { error: string }) => {
        asked.current.delete(ask)
        // Réponse d'avant une relecture : jetée, la génération en cours a sa propre demande.
        if (generation.current === at) setGitDiffs((all) => ({ ...all, [key]: diff }))
      }
      // « Afficher quand même » (F11) : demandé en entier.
      ;(whole.has(key)
        ? window.api.changes.gitFileWhole(conversationId, file.path, file.from)
        : window.api.changes.gitFile(conversationId, file.path, file.from)
      )
        .then(keep)
        .catch((e: unknown) => keep({ error: ipcErrorText(e) }))
    }
  }, [view, git, open, gitDiffs, conversationId, whole, generation, setGitDiffs])
  return (key: string) => {
    setWhole((all) => new Set(all).add(key))
    setGitDiffs(({ [key]: _gone, ...rest }) => rest)
  }
}

/** Refus d'une annulation (chasse 1.4, F24) : sous son choix et son tour seulement, à fermer. */
function RevertRefusal({
  text,
  shown,
  onDismiss
}: {
  text: string | null
  /** Vue Conversation seulement : la vue Git n'a rien annulé. */
  shown: boolean
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  if (!text || !shown) return null
  return (
    <div role="alert" className="browser-error revert-refusal" data-testid="changes-revert-refusal">
      <span className="grow">{text}</span>
      <button
        type="button"
        className="icon-button small"
        aria-label={t('changes.dismissRefusal')}
        onClick={onDismiss}
        data-testid="changes-revert-refusal-close"
      >
        <X size={12} />
      </button>
    </div>
  )
}
