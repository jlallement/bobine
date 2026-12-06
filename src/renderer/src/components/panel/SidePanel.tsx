import type { DiffTarget } from '@shared/review'
import type { ImageAttachment } from '@shared/attachments'
import { DocumentsTab } from '../discussion/DocumentsPanel'
import { PaneBoundary } from '../common/SafeBoundary'
import { Check, ListChecks, Maximize2, Minimize2, PanelLeft, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { PANEL_TABS, type PanelTab } from '@shared/panel'
import {
  hiddenPanelTabs,
  PANEL_MIN_WIDTH,
  shownPanelTab,
  unavailablePanelTabs
} from '../../panel-tabs'
import { platformFeatures } from '../../platform-features'
import type { Preferences } from '@shared/preferences'
import type { TranscriptItem } from '@shared/transcript'
import { AcpTab } from './AcpTab'
import { AndroidTab } from './AndroidTab'
import { BrowserTab } from './BrowserTab'
import { ChangesTab, type ChangesView, type ChildWorktrees } from './ChangesTab'
import { DocumentTab } from './DocumentTab'
import { SessionTab, type SessionTabData } from './SessionTab'
import type { OpenFileLink } from '../thread/FileLink'
import type { MarkdownDocument } from '@shared/file-links'
import { Tip } from '../common/Menus'
import { PANEL_ICONS } from './PanelIcons'
import { SimulatorTab } from './SimulatorTab'
import { TerminalTab } from './TerminalTab'
import { lastPlan, PlanList } from '../thread/PlanList'
import { useTranslation } from 'react-i18next'
import { useCompactTabs } from './compact-tabs'
import { PanelMoreMenu } from './PanelMoreMenu'
import { FilesTab } from '../files/FilesTab'
import { useFilesTabTitle } from '../files/useFilesTabTitle'
import type { FileTarget } from '@shared/files'
import { useFilesWork, type FilesRequest } from '../files/useFilesTab'
import { mayCloseTab } from './tab-close-guard'
import { moveTabFocus } from '../../tab-keys'

/** Durée de « Page jointe au message » dans l'en-tête du panneau agrandi (fiche 094). */
const ATTACHED_NOTICE_MS = 3000

/** Dernière ouverture déjà animée (P1) : un panneau remonté sans nouvelle ouverture ne glisse pas. */
let animatedOpening = 0

interface Props {
  /** Espace Discussion (fiche 224) : onglet « Documents », pas d'outils de Bobine. */
  discussion?: boolean
  /** Numéro de l'ouverture réelle du panneau (`usePanel`) : il glisse en arrivant (fiche 185, P1). */
  opening?: number
  /** Conversation affichée (son navigateur, sa liste de tâches). */
  conversationId: string | null
  /** Dossier de la conversation (chemins des modifications). */
  workspace?: string
  tab: PanelTab
  /** Onglets affichés, dans l'ordre (fiche 082) ; les autres sont dans le menu « + ». */
  tabs: PanelTab[]
  /**
   * Fil de la conversation pas encore arrivé (lancement, fiche 319) : la barre d'onglets attend,
   * sans basculer d'« Session » en toutes lettres aux icônes quand les onglets arrivent avec le fil.
   */
  loading?: boolean
  /** Compte affiché après le nom d'un onglet (« 2 » modifications, « 3/5 » tâches). */
  counts?: Partial<Record<PanelTab, string>>
  width: number
  /** Largeur maximale à la poignée : la conversation garde sa place (fiches 113, 173). */
  maxWidth: number
  /** Agrandi : le panneau prend la place de la conversation (fiche 082). */
  maximized: boolean
  onMaximize: (maximized: boolean) => void
  /** Agrandi : ce que fait l'agent de la conversation, qu'on ne voit plus. */
  agentStatus?: 'busy' | 'request'
  /**
   * Recette 1.4 finale : une demande qui n'est qu'un blocage (connexion, quota) n'écrit rien ;
   * la vue Git ne la compte pas comme un tour.
   */
  agentBlocked?: boolean
  /** Ouvre le terminal du panneau (vue Git : passer la main sans éditeur, fiche 312). */
  onShowTerminal?: () => void
  /** Réduit le panneau pour revenir au fil (clic sur l'état de l'agent). */
  onShowConversation?: () => void
  /** Agrandi, barre latérale masquée : le bouton pour la rouvrir est dans l'en-tête du panneau. */
  onShowSidebar?: () => void
  /** ✕ d'un onglet (ou clic molette) : il quitte le panneau, l'outil continue (fiche 082). */
  onCloseTab: (tab: PanelTab) => void
  /** Remarques sur les modifications (fiche 085) : message envoyé à l'agent. */
  onSendDiffNotes?: (text: string, about?: string) => void
  /** Filles de la conversation : vue « Filles » des Modifications (fiche 161). */
  childWorktrees?: ChildWorktrees
  /** « Faire relire… » la conversation (fiche 177). */
  onReview?: () => void
  /** Remarques sur la page du navigateur (fiche 132) : message et capture annotée. */
  onSendPageNotes?: (text: string, images: ImageAttachment[]) => void
  items: TranscriptItem[]
  /** Terminal ouvert par l'utilisateur (bouton « >_ ») : il prend le clavier. */
  /** Onglet qui doit prendre le clavier en s'affichant (terminal, navigateur). */
  focusTab?: PanelTab | null
  onTabFocused?: () => void
  /** Police du terminal (réglages, fiche 027). */
  preferences?: Preferences
  /** « Modifications » ouvert par la puce de branche : sur l'état git (fiche 049). */
  changesRequest?: { view: ChangesView; seq: number; file?: DiffTarget }
  /** Image de l'onglet (page, écran d'un simulateur) jointe au message (fiche 066). */
  onAttachImage?: (image: ImageAttachment) => void
  /** Document Markdown en aperçu (fiche 052) : l'onglet « Aperçu » n'existe que s'il y en a un. */
  preview?: {
    conversationId: string
    document: MarkdownDocument
    onDocument: (document: MarkdownDocument) => void
    onOpenLink: OpenFileLink
    onClose: () => void
  }
  /** Onglet « Session » (fiche 166) : ce qu'il montre de la conversation active. */
  session?: SessionTabData
  /** Onglet « Fichiers » (fiche 271) : dernière demande (⌘P, lien du fil), liens, mention. */
  files?: {
    request?: FilesRequest | undefined
    onRequestDone?: (seq: number) => void
    openLink: OpenFileLink
    onMention?: (paths: string[]) => void
    onShowDiff?: (absolutePath: string) => void
    onShowChanges?: () => void
    onFocusComposer?: () => void
    onChooseFolder?: () => void
    onOpenFile?: (target: FileTarget) => void
  }
  onTab: (tab: PanelTab) => void
  onClose: () => void
  onResize: (width: number) => void
  /** Double-clic sur le bord : largeur par défaut (fiche 226). */
  onResetWidth: () => void
}

/** Vue demandée de l'onglet Modifications, et le fichier à ouvrir (fiche 265). */
function changesOpening(request: { view: ChangesView; seq: number; file?: DiffTarget }) {
  return {
    initialView: request.view,
    initialViewSeq: request.seq,
    ...(request.file ? { initialFile: request.file } : {})
  }
}

/** Barre d'onglets en attente du fil (fiche 319) : cachée, sans basculer. */
const waiting = (loading: boolean | undefined) =>
  loading ? { 'data-loading': true, 'aria-busy': true } : {}

/**
 * Panneau latéral à onglets (fiche 029) : ce que l'agent fait avec les outils de l'app, à côté de
 * la conversation. Premier onglet : la session en un coup d'œil (fiche 166), puis la liste de
 * tâches de l'agent (fiche 035). Onglets nommés pour
 * les outils qui servent, les autres dans le menu « + » ; agrandi à la place de la conversation
 * (fiche 082).
 */
export function SidePanel({
  discussion,
  conversationId,
  workspace,
  tab: wantedTab,
  tabs,
  loading,
  counts,
  width,
  maxWidth,
  maximized,
  onMaximize,
  agentStatus,
  agentBlocked,
  onShowTerminal,
  onShowConversation,
  onShowSidebar,
  onCloseTab,
  onSendDiffNotes,
  childWorktrees,
  onReview,
  onSendPageNotes,
  items,
  focusTab,
  onTabFocused,
  preferences,
  changesRequest,
  preview,
  onAttachImage,
  session,
  files,
  onTab,
  onClose,
  onResize,
  onResetWidth,
  opening = 0
}: Props) {
  // Onglet qui n'existe pas dans cet espace (le Navigateur, en Discussion) : le panneau montre le
  // premier onglet affiché, jamais un contenu sans onglet (fiche 272, recette).
  const tab = shownPanelTab(wantedTab, tabs, unavailablePanelTabs(platformFeatures(), discussion))
  const { t } = useTranslation()
  // Pas de glissé pour un panneau ouvert agrandi (pas d'animation, donc pas de fin pour la retirer).
  const [entering, setEntering] = useState(() => opening > animatedOpening && !maximized)
  if (entering && maximized) setEntering(false)
  useEffect(() => {
    animatedOpening = Math.max(animatedOpening, opening)
  }, [opening])
  const dragging = useRef(false)
  // Agrandi, la zone de saisie est cachée : l'image jointe se signale dans l'en-tête (fiche 094).
  const [attached, setAttached] = useState<{ kind: 'page' | 'screen'; at: number } | null>(null)
  useEffect(() => {
    if (!attached) return
    const timer = setTimeout(() => setAttached(null), ATTACHED_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [attached])
  const attach =
    onAttachImage &&
    ((image: ImageAttachment) => {
      onAttachImage(image)
      if (maximized) setAttached({ kind: tab === 'browser' ? 'page' : 'screen', at: Date.now() })
    })
  const attachedText = maximized && attached ? t(`sidePanel.attached.${attached.kind}`) : ''
  // Panneau étroit : les onglets défilent, l'onglet actif reste visible.
  const tabList = useRef<HTMLDivElement>(null)
  useEffect(() => {
    tabList.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab, width, maximized])
  // Onglets que la rangée n'a pas la place de montrer : dans le menu « + » (fiche 185, maquette 7).
  const overflow = useCompactTabs(
    tabList,
    `${tabs.join(',')}|${JSON.stringify(counts ?? {})}`,
    tab
  ) as PanelTab[]
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return
    onResize(Math.min(maxWidth, Math.max(PANEL_MIN_WIDTH, window.innerWidth - event.clientX)))
  }
  const stopDrag = () => (dragging.current = false)

  const hidden = hiddenPanelTabs(tabs, unavailablePanelTabs(platformFeatures(), discussion))
  // Onglet Fichiers : nom et icône du fichier ouvert (fiche 271, Q9) ; son ✕ ramène d'abord à
  // l'arbre (point 3).
  const filesTab = useFilesTabTitle(conversationId)
  // Le fil ne parvient à l'onglet Fichiers que par ses chemins modifiés et ses fins d'outil (C7),
  // et l'agent par ce qu'on sait de ses autres dossiers (relus quand on l'apprend).
  const filesWork = useFilesInput(items, session)
  const label = (id: PanelTab) =>
    (id === 'files' && filesTab.name) || (PANEL_TABS.find((entry) => entry.id === id)?.label ?? id)
  const closeTab = (id: PanelTab) => {
    if (id === 'files' && filesTab.backToTree()) return
    onCloseTab(id)
  }
  const sizeLabel = maximized ? t('sidePanel.restore') : t('sidePanel.maximize')

  return (
    <aside
      className={`side-panel${maximized ? ' maximized' : ''}${entering ? ' entering' : ''}`}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setEntering(false)
      }}
      style={maximized ? undefined : { width }}
      data-testid="side-panel"
    >
      {!maximized && (
        <div
          className="side-panel-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('sidePanel.resize')}
          title={t('sidePanel.resizeHint')}
          data-testid="side-panel-resize"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          // Double-clic sur la poignée : largeur par défaut, comme la barre latérale (fiche 226 ;
          // il agrandissait le panneau, fiche 082 : le bouton et le menu Affichage le font).
          onDoubleClick={onResetWidth}
        />
      )}
      <header className={`side-panel-head drag${onShowSidebar ? ' with-lights' : ''}`}>
        {onShowSidebar && (
          <Tip label={t('app.showSidebar')} command="toggle-sidebar">
            <button
              className="icon-button no-drag"
              onClick={onShowSidebar}
              aria-label={t('app.showSidebar')}
            >
              <PanelLeft size={18} />
            </button>
          </Tip>
        )}
        <div
          className="side-panel-tabs no-drag"
          role="tablist"
          ref={tabList}
          onKeyDown={moveTabFocus}
          {...waiting(loading)}
        >
          {tabs.map((id) => {
            const Icon = (id === 'files' && filesTab.icon) || PANEL_ICONS[id]
            const count = counts?.[id]
            const closeLabel =
              id === 'files' && filesTab.name
                ? t('files.back')
                : t('sidePanel.closeTab', { tab: label(id) })
            return (
              <div
                key={id}
                className={`side-panel-tab${id === tab ? ' active' : ''}`}
                data-tab={id}
                // Clic molette : ferme l'onglet, comme dans un navigateur.
                onAuxClick={(event) => {
                  if (event.button === 1) closeTab(id)
                }}
              >
                <Tip label={label(id)}>
                  <button
                    role="tab"
                    aria-selected={id === tab}
                    // Un seul arrêt de Tab : l'onglet choisi ; les flèches pour les autres (fiche 321).
                    tabIndex={id === tab ? 0 : -1}
                    aria-label={label(id)}
                    className="side-panel-tab-main"
                    onClick={() => onTab(id)}
                    data-tab={id}
                    // L'onglet Modifications ouvre la vue : sa liste peut y prendre le clavier (327).
                    data-opens-changes={id === 'changes' || undefined}
                  >
                    <Icon size={15} />
                    <span className="side-panel-tab-label">{label(id)}</span>
                    {count && <span className="side-panel-tab-count">{count}</span>}
                  </button>
                </Tip>
                <Tip label={closeLabel}>
                  <button
                    className="side-panel-tab-close"
                    aria-label={closeLabel}
                    onClick={(event) => {
                      // Jamais au second clic d'un double clic (fiche 272).
                      if (mayCloseTab(event)) closeTab(id)
                    }}
                    data-testid="panel-tab-close"
                  >
                    <X size={13} />
                  </button>
                </Tip>
              </div>
            )
          })}
        </div>
        <PanelMoreMenu
          overflow={overflow}
          closed={hidden}
          {...(counts ? { counts } : {})}
          label={label}
          onTab={onTab}
          onCloseTab={closeTab}
        />
        <span className="grow" />
        <span className="sr-only" aria-live="polite">
          {attachedText}
        </span>
        {attachedText && onShowConversation && (
          <Tip label={t('sidePanel.agent.back')}>
            <button
              className="side-panel-agent attached no-drag"
              onClick={onShowConversation}
              data-testid="panel-attached"
            >
              <Check size={13} />
              {attachedText}
            </button>
          </Tip>
        )}
        {maximized && agentStatus && onShowConversation && (
          <Tip label={t('sidePanel.agent.back')}>
            <button
              className={`side-panel-agent no-drag ${agentStatus}`}
              onClick={onShowConversation}
              data-testid="panel-agent-status"
            >
              <span className="side-panel-agent-dot" />
              {t(`sidePanel.agent.${agentStatus}`)}
            </button>
          </Tip>
        )}
        <Tip label={sizeLabel} command="maximize-panel">
          <button
            className="icon-button no-drag"
            onClick={() => onMaximize(!maximized)}
            aria-label={sizeLabel}
            aria-pressed={maximized}
            data-testid="panel-maximize"
          >
            {maximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </Tip>
        <Tip label={t('sidePanel.close')}>
          <button
            className="icon-button no-drag"
            onClick={onClose}
            aria-label={t('sidePanel.close')}
          >
            <X size={16} />
          </button>
        </Tip>
      </header>
      <div className={`side-panel-body${tab === 'tasks' || tab === 'session' ? '' : ' flush'}`}>
        {/* Un onglet qui ne s'affiche pas n'emporte ni les autres ni la conversation (fiche 194). */}
        <PaneBoundary what="panel" resetKey={`${tab}:${String(conversationId)}`}>
          {tab === 'tasks' && <TasksTab items={items} />}
          {tab === 'session' && conversationId && session && (
            <SessionTab key={conversationId} conversationId={conversationId} data={session} />
          )}
          {tab === 'changes' && conversationId && (
            <ChangesTab
              // Nouvelle demande (puce de branche, pastille des modifications) : vue demandée.
              key={`${conversationId}:${changesRequest?.seq ?? 0}`}
              conversationId={conversationId}
              items={items}
              {...(changesRequest ? changesOpening(changesRequest) : {})}
              {...(workspace ? { workspace } : {})}
              {...(onSendDiffNotes ? { onSendNotes: onSendDiffNotes } : {})}
              childWorktrees={childWorktrees}
              agentStatus={writingStatus(agentStatus, agentBlocked)}
              onShowTerminal={onShowTerminal}
              onReview={onReview}
              onOpenFile={openFileOf(files)}
              rootsKey={filesWork.rootsKey}
              discussion={!!discussion}
            />
          )}
          {tab === 'document' && preview && (
            <DocumentTab
              conversationId={preview.conversationId}
              document={preview.document}
              items={items}
              onDocument={preview.onDocument}
              onOpenLink={preview.onOpenLink}
              onClose={preview.onClose}
            />
          )}
          <DocumentsTab
            tab={tab}
            conversationId={conversationId}
            items={items}
            openLink={files?.openLink}
          />
          {conversationId && (
            <ToolTab
              tab={tab}
              conversationId={conversationId}
              focusTab={focusTab}
              onTabFocused={onTabFocused}
              onSendPageNotes={onSendPageNotes}
              files={filesTabProps(files, filesWork, maximized, onSendDiffNotes, discussion)}
              filesTitle={filesTab}
              {...(preferences ? { preferences } : {})}
              {...(attach ? { onAttach: attach } : {})}
            />
          )}
        </PaneBoundary>
      </div>
    </aside>
  )
}

/**
 * Dossiers de la conversation et ce qu'en sait l'agent (pas encore prêt, il les prend, ou non) :
 * l'onglet Fichiers et Modifications relisent les racines quand cela change (4e revue, G1).
 */
function rootsKeyOf(session: Props['session']): string {
  const snapshot = session?.snapshot
  const agent = !snapshot ? 'unknown' : snapshot.additionalDirectories ? 'yes' : 'no'
  return [agent, session?.workspace ?? '', ...(session?.additionalDirectories ?? [])].join('\n')
}

/** Ce que l'onglet Fichiers reçoit du fil et de l'agent, stable entre deux fins d'outil. */
function useFilesInput(items: readonly TranscriptItem[], session: Props['session']) {
  const work = useFilesWork(items)
  const rootsKey = rootsKeyOf(session)
  const { changes, done } = work
  return useMemo(() => ({ changes, done, rootsKey }), [changes, done, rootsKey])
}

/** Remarque sur un fichier cliquée dans Modifications : vers l'onglet Fichiers (3e revue, 4). */
const openFileOf = (files: Props['files']) => files?.onOpenFile

/** Ce que l'onglet Fichiers reçoit du panneau (fiche 271) ; rien sans `files`. */
function filesTabProps(
  files: Props['files'],
  work: ReturnType<typeof useFilesWork> & { rootsKey: string },
  maximized: boolean,
  onSendNotes: Props['onSendDiffNotes'],
  discussion: boolean | undefined
) {
  // L'onglet Fichiers n'existe qu'en espace Code (Q4).
  if (discussion) return undefined
  return files && { ...files, ...work, maximized, onSendNotes }
}

/** Outils de l'app d'une conversation (un par onglet), montés seulement s'ils sont affichés. */
function ToolTab({
  tab,
  conversationId,
  focusTab,
  onTabFocused,
  preferences,
  onAttach,
  onSendPageNotes,
  files,
  filesTitle
}: {
  tab: PanelTab
  conversationId: string
  focusTab: PanelTab | null | undefined
  onTabFocused: (() => void) | undefined
  preferences?: Preferences
  onAttach?: (image: ImageAttachment) => void
  /** Remarques sur la page, envoyées à l'agent (fiche 132). */
  onSendPageNotes?: ((text: string, images: ImageAttachment[]) => void) | undefined
  /** Onglet Fichiers (fiche 271). */
  files?:
    | (NonNullable<Props['files']> & {
        changes: readonly string[]
        done: number
        rootsKey: string
        maximized: boolean
        onSendNotes?: ((text: string, about?: string) => void) | undefined
      })
    | undefined
  filesTitle: ReturnType<typeof useFilesTabTitle>
}) {
  const attach = onAttach ? { onAttach } : {}
  switch (tab) {
    case 'browser':
      return (
        <BrowserTab
          key={conversationId}
          conversationId={conversationId}
          {...attach}
          onSendNotes={onSendPageNotes}
          focusRequested={focusTab === 'browser'}
          onFocused={onTabFocused}
        />
      )
    case 'simulator':
      return <SimulatorTab key={conversationId} conversationId={conversationId} {...attach} />
    case 'android':
      return <AndroidTab key={conversationId} conversationId={conversationId} {...attach} />
    case 'terminal':
      return (
        <TerminalTab
          key={conversationId}
          conversationId={conversationId}
          focusRequested={focusTab === 'terminal'}
          {...(preferences ? { preferences } : {})}
          onFocused={onTabFocused}
        />
      )
    case 'acp':
      return <AcpTab key={conversationId} conversationId={conversationId} />
    case 'files':
      return files ? (
        <FilesTab
          key={conversationId}
          conversationId={conversationId}
          changes={files.changes}
          done={files.done}
          rootsKey={files.rootsKey}
          maximized={files.maximized}
          request={files.request}
          onRequestDone={files.onRequestDone}
          openLink={files.openLink}
          onSendNotes={files.onSendNotes}
          onMention={files.onMention}
          onShowDiff={files.onShowDiff}
          onShowChanges={files.onShowChanges}
          onFocusComposer={files.onFocusComposer}
          onChooseFolder={files.onChooseFolder}
          onTitle={filesTitle.changed}
          closeRef={filesTitle.close}
        />
      ) : null
    default:
      return null
  }
}

export function TasksTab({ items }: { items: TranscriptItem[] }) {
  const { t } = useTranslation()
  const plan = lastPlan(items)
  if (!plan || plan.entries.length === 0) {
    return (
      <div className="side-panel-empty" data-testid="tasks-empty">
        <ListChecks size={22} aria-hidden />
        <b className="side-panel-empty-title">{t('sidePanel.noTasksTitle')}</b>
        <p>{t('sidePanel.noTasks')}</p>
      </div>
    )
  }
  return (
    <div className="tasks-tab" data-testid="tasks">
      <PlanProgress entries={plan.entries} />
      <PlanList entries={plan.entries} />
    </div>
  )
}

/** « 2 / 5 tâches faites » avec une barre de progression. */
export function PlanProgress({ entries }: { entries: { status: string }[] }) {
  const { t } = useTranslation()
  const done = entries.filter((e) => e.status === 'completed').length
  return (
    <div className="plan-progress">
      <span>{t('sidePanel.progress', { done, count: entries.length })}</span>
      <div className="plan-progress-bar">
        <div style={{ width: `${(done / entries.length) * 100}%` }} />
      </div>
    </div>
  )
}

/** Ce que la vue Git compte comme un tour : pas la « demande » d'un agent bloqué (connexion). */
function writingStatus(
  status: 'busy' | 'request' | undefined,
  blocked: boolean | undefined
): 'busy' | 'request' | undefined {
  return status === 'request' && blocked ? undefined : status
}
