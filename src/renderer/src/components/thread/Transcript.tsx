import { ReviewCard } from './ReviewCard'
import { useArrivals } from './useArrivals'
import { DocumentCards } from '../discussion/DocumentCards'
import { Brain, ChevronRight, ListChecks } from 'lucide-react'
import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { planVersions } from '@shared/plan-doc'
import { groupTools, type ThreadEntry } from '@shared/tool-groups'
import type { TranscriptItem } from '@shared/transcript'
import type { TerminalState } from '@shared/terminal-output'
import { turnTimes } from '@shared/turn-duration'
import type { ConversationUsage } from '@shared/usage'
import { ReplyFoot, replyFeet, sameFoot, type ReplyFootState } from './TurnSummary'
import { MessageDuration, MessageTime } from './MessageTime'
import { MessageItem, UserMessage } from './UserMessageItem'
import { CopyButton } from '../common/CopyButton'
import { Markdown } from './Markdown'
import { PlanList } from './PlanList'
import { PlanDocument, type PlanActions } from './PlanDocument'
import { ElicitationCard, type RespondElicitation } from './ElicitationCard'
import { ToolCall, WorkspaceContext, type RespondPermission } from './ToolCall'
import { AgentCardContext, type AgentCardInfo } from './agent-card-context'
import { ToolGroupEntry } from './ToolGroupEntry'
import { SubagentsCard } from './SubagentsCard'
import { WorktreeStart } from './WorktreeStart'
import { WorktreeSetup, type WorktreeSetupActions } from './WorktreeSetup'
import {
  ChildInstructionItem,
  ChildRecommendationItem,
  LegacyMergeItem,
  ChildReportItem,
  ChildStarted,
  withLateCost,
  withoutCards,
  type SubtasksInfo
} from './Subtasks'
import type { ProposalsInfo } from './ChildProposals'
import { RoleRequestEntry, WorkCard } from './WorkCard'
import { WorkGroupEntry } from './WorkGroup'
import { workLayout } from '@shared/work-groups'
import { WorkLayoutContext } from './work-layout-context'
import { useTranslation } from 'react-i18next'
import { CostCapCard } from './CostCapCard'
import { TurnLimitCard } from './TurnLimitCard'
import { entryKey, entryKind, ItemBoundary } from '../common/SafeBoundary'
import { Compaction, HandoverDivider } from './ThreadMarkers'
import { useRoundtableThread } from './RoundtableTurn'
import { paginate, TranscriptPage } from './TranscriptPages'

import { useEntryWindow, useSliceSignals, type RevealRequest } from './useEntryWindow'
import { FindQueryContext } from './CappedText'
import { MemoryProposalCard } from './MemoryProposalCard'
import { NoticeEntry } from './NoticeEntry'
import { threadMarks } from './transcript-retry'
import { saveAsRoleAction } from '../../roles/save-as-role'

/** Aucun pied (fil en lecture seule). */
const NO_FEET: ReadonlyMap<number, ReplyFootState> = new Map()
/** Même objet d'un rendu à l'autre quand il n'y a aucun terminal (éléments mémoïsés). */
const NO_TERMINALS: Record<string, TerminalState> = {}
/** Premier élément du fil d'une entrée (fiche 193). */
const entryId = (entry: ThreadEntry) => (entry.kind === 'item' ? entry.item.id : entry.key)

/** Repartir d'un message de l'utilisateur (fiche 023). */
export interface MessageActions {
  /** L'agent travaille : pas de modification pour l'instant. */
  busy: boolean
  /**
   * Tour fini, l'agent travaille encore (sous-agent en arrière-plan, réponse hors tour, fiche
   * 255) : pas encore de bilan pour le dernier tour.
   */
  background?: boolean
  /**
   * Le dernier message a été refusé et sa carte attend (connexion, fiche 210) : pas de « Réessayer »
   * en branche, qui repartirait avec le même refus ; la carte renvoie le message en place.
   */
  refused?: boolean
  /** Nouveau texte pour le message `itemId` : une branche repart de ce point. */
  onEdit: (itemId: number, text: string) => void
  /** Bandeau d'une branche : ouvrir la conversation d'origine. */
  onOpenConversation: (id: string) => void
}

export function Transcript({
  items,
  terminals = NO_TERMINALS,
  onRespondPermission,
  onRespondElicitation,
  planActions,
  messageActions,
  hiddenPlanId,
  subtasks,
  proposals,
  workspace,
  agent,
  onOpenGitView,
  onOpenChanges,
  worktreeSetup,
  usage,
  streaming = false,
  findQuery,
  reveal,
  around,
  toEnd,
  onBounded
}: {
  items: TranscriptItem[]
  /** Sortie des commandes, par terminal. */
  terminals?: Record<string, TerminalState>
  onRespondPermission: RespondPermission
  onRespondElicitation: RespondElicitation
  /** Plan annoté (fiche 040) : remarques et exécution ; absent, les plans sont en lecture seule. */
  planActions?: PlanActions
  /** Modifier / réessayer un message (fiche 023) ; absent, les messages sont en lecture seule. */
  messageActions?: MessageActions
  /** Plan du tour épinglé au-dessus de la zone de saisie (fiche 077) : pas de carte dans le fil. */
  hiddenPlanId?: number
  /** Conversations filles de celle-ci (fiche 097) : carte « Sous-tâches », comptes rendus. */
  subtasks?: SubtasksInfo
  /** Propositions de filles par l'agent (fiche 112) : la mère et les agents, pour la carte. */
  proposals?: ProposalsInfo
  /** Dossier de la conversation : chemins relatifs sur les cartes d'outils (fiche 107). */
  workspace?: string
  /** L'agent de la conversation : nom et portée de son « Toujours » sur les cartes (fiche 214). */
  agent?: AgentCardInfo
  /** « Vue Git » de la carte de départ d'un worktree (fiche 117) : l'onglet Modifications. */
  onOpenGitView?: () => void
  /** Onglet Modifications, vue de la conversation : le nombre de fichiers du pied (fiche 261). */
  onOpenChanges?: () => void
  /** « Autoriser et lancer », « Continuer sans préparer » (préparation du worktree, fiche 175). */
  worktreeSetup?: WorktreeSetupActions
  /** Consommation de la conversation : coût du dernier tour dans son bilan (fiche 185, P4). */
  usage?: ConversationUsage | undefined
  /** L'agent répond : sa dernière réponse s'écrit encore (fiche 192). */
  streaming?: boolean
  /**
   * Recherche dans le fil ouverte (ce qu'on cherche) : tout le fil rendu, et le début masqué des
   * sorties plafonnées qui le contient (fiches 192, 193) ; sinon il s'ouvre par la fin.
   */
  findQuery?: string | undefined
  /** Élément pas encore rendu à rendre et à montrer (sommaire, fiche 193). */
  reveal?: RevealRequest | undefined
  /**
   * Élément sur lequel le fil s'ouvre, au lieu de sa fin (position de lecture reprise au lancement,
   * fiche 319) : seulement à l'ouverture ; le fil est remis à sa place par la reprise.
   */
  around?: number | undefined
  /** Demandes du bas (un compteur) : une tranche bornée en bas passe à la dernière page (fiche 319). */
  toEnd?: number
  /** La tranche rendue s'arrête avant la fin du fil (repère du bas) : dit à l'app (fiche 319). */
  onBounded?: (bounded: boolean) => void
}) {
  const { respondPermission, respondElicitation, editMessage, openChanges, openConversation } =
    useStableActions({ onRespondPermission, onRespondElicitation, messageActions, onOpenChanges })
  // Plans des tours en mode plan : une carte à la fin du tour, ou à la place de la réponse.
  const plans = useMemo(() => planVersions(items), [items])
  // Durée de chaque tour, sous sa dernière réponse (fiche 156) : temps de travail (fiche 255).
  const times = useMemo(() => turnTimes(items), [items])
  // Pied de chaque tour, sous la réponse qui le finit (fiche 261) : son bilan une fois le tour fini
  // (fiches 185, 255), « Travaille encore… » avant. Fil en lecture seule (côte à côte) : aucun.
  const editable = !!messageActions
  const busy = messageActions?.busy === true
  const background = messageActions?.background === true
  const feet = useMemo(
    () => (editable ? replyFeet(items, times, usage, { busy, background }) : NO_FEET),
    [editable, busy, background, items, times, usage]
  )
  const planAt = new Map(plans.map((p) => [p.anchorId, p]))
  const replaced = new Set(plans.flatMap((p) => p.replyIds))
  // L'appel d'outil qui pose une question (ex. AskUserQuestion) est remplacé par la carte de questions.
  const { lastUser, retryOf } = threadMarks(items)
  // Réponse en cours d'écriture : son bloc de code ouvert attend sa clôture pour être coloré.
  const writing = streaming && items.at(-1)?.kind === 'agent' ? items.at(-1)?.id : undefined
  const asking = new Set(
    items.flatMap((item) =>
      item.kind === 'elicitation' && item.prompt.mode === 'form' && item.prompt.toolCallId
        ? [item.prompt.toolCallId]
        : []
    )
  )
  // Travaux confiés (fiches 263, 264) : cartes-réponses des bulles « @Rôle … », cartes de groupe
  // (propositions d'un tour, bulle à plusieurs rôles), cartes seules ; ce qu'elles rendent est caché
  // à sa place, et leurs travaux ne sont pas dans « Sous-tâches » (anciennes conversations).
  const layout = useMemo(() => workLayout(items), [items])
  // Tour de table (fiche 285) : bulle et carte, demandes de l'app, synthèse et décision.
  const roundtables = useRoundtableThread(items, layout, subtasks)
  const listed = useMemo(
    () => subtasks && withoutCards(subtasks, layout.childIds),
    [subtasks, layout.childIds]
  )
  const shown = items.filter(
    (item) =>
      !(
        item.kind === 'tool' &&
        (asking.has(item.toolCallId) || layout.toolCallIds.has(item.toolCallId))
      ) &&
      !(item.kind === 'plan' && item.id === hiddenPlanId) &&
      !layout.hidden.has(item.id)
  )
  // Message envoyé et début de réponse sous les yeux : ils se posent (fiche 311, 6).
  const arrivals = useArrivals(items, streaming)
  // Outils regroupés (fiche 047), sauf ceux auxquels une carte de plan est rattachée ; la narration
  // courte entre deux outils y entre (fiche 313), jamais une réponse encadrée d'un tour de table.
  const standalone = (item: TranscriptItem) =>
    planAt.has(item.id) || replaced.has(item.id) || roundtables.framed(item.id)
  const entries = groupTools(shown, standalone, { live: streaming })
  // Groupe en cours : le dernier du fil, pendant le tour (ligne du groupe, fiche 313).
  const liveGroup = entries.findLast((entry) => entry.kind === 'tools')?.key
  // Long fil ouvert par la fin : les éléments précédents se rendent en remontant (fiche 193).
  const { start, end, sentinel, sentinelBelow } = useEntryWindow(entries, entryId, {
    complete: findQuery !== undefined,
    reveal,
    around,
    toEnd
  })
  const thread = useRef<HTMLDivElement>(null)
  useSliceSignals(thread, reveal, end < entries.length, onBounded)
  // Carte « Sous-tâches » au dernier lancement d'une fille (fiche 097) ; filles lancées par l'agent,
  // dont les comptes rendus partiront à son réveil.
  const lastLaunch = items.findLast(
    (i) => i.kind === 'child-started' && !layout.childIds.has(i.childId)
  )?.id
  const launches = new Map(
    items.flatMap((i) => (i.kind === 'child-started' ? [[i.childId, i] as const] : []))
  )
  // Dernier compte rendu de chaque fille : son coût suit celui de la fille (lu après le tour).
  const lastReports = new Map(
    items.flatMap((i) => (i.kind === 'child-report' ? [[i.childId, i.id] as const] : []))
  )
  const renderEntry = (entry: (typeof entries)[number]) => {
    if (entry.kind === 'tools') {
      return (
        <ToolGroupEntry
          key={entry.key}
          entry={entry}
          live={streaming && entry.key === liveGroup}
          terminals={terminals}
          onRespond={respondPermission}
          feet={feet}
          onOpenChanges={onOpenChanges ? openChanges : undefined}
        />
      )
    }
    if (entry.kind === 'subagents') {
      return <SubagentsCard key={entry.key} items={entry.items} onRespond={respondPermission} />
    }
    const { item } = entry
    const own = roundtables.entry(item)
    if (own) return own
    const plan = planAt.get(item.id)
    const card = plan && (
      <PlanDocument
        key={`plan-${item.id}`}
        plan={plan}
        {...(planActions ? { actions: planActions } : {})}
      />
    )
    if (replaced.has(item.id)) {
      return [
        card,
        <PlanFoot
          key={`plan-foot-${item.id}`}
          item={item}
          foot={feet.get(item.id)}
          onOpenChanges={onOpenChanges ? openChanges : undefined}
        />
      ]
    }
    const group = layout.groups.get(item.id)
    if (group) {
      return (
        <WorkGroupEntry
          key={item.id}
          group={group}
          items={items}
          info={subtasks}
          proposals={proposals}
          onRespond={respondElicitation}
        />
      )
    }
    const solo = layout.solos.get(item.id)
    if (solo) return <WorkCard key={item.id} card={solo} items={items} info={subtasks} />
    if (item.kind === 'child-instruction') {
      return <ChildInstructionItem key={item.id} item={item} />
    }
    if (item.kind === 'review') {
      return (
        <ReviewCard
          key={item.id}
          item={item}
          {...(messageActions ? { onOpen: openConversation } : {})}
          {...(onOpenGitView ? { onShowNotes: onOpenGitView } : {})}
        />
      )
    }
    if (item.kind === 'child-recommendation') {
      return <ChildRecommendationItem key={item.id} item={item} />
    }
    // Ancienne fusion des filles (fiche 329) : une ligne inerte.
    if (item.kind === 'children-merge') {
      return <LegacyMergeItem key={item.id} item={item} />
    }
    if (item.kind === 'role-request') {
      const own = layout.cards.byRequest.get(item.id)
      return (
        <RoleRequestEntry key={item.id} item={item} cards={own} items={items} info={subtasks} />
      )
    }
    if (item.kind === 'child-started') {
      return (
        <ChildStarted
          key={item.id}
          item={item}
          items={items}
          {...(listed ? { info: listed, last: item.id === lastLaunch } : {})}
        />
      )
    }
    if (item.kind === 'worktree-start') {
      return <WorktreeStart key={item.id} item={item} onOpenGit={onOpenGitView} />
    }
    if (item.kind === 'worktree-setup') {
      return <WorktreeSetup key={item.id} item={item} {...worktreeSetup} />
    }
    if (item.kind === 'child-report') {
      const open = subtasks?.children.some((c) => c.id === item.childId)
      return (
        <ChildReportItem
          key={item.id}
          item={withLateCost(item, lastReports, subtasks?.children)}
          pending={lastUser === undefined || item.id > lastUser}
          byAgent={launches.get(item.childId)?.by === 'agent'}
          role={launches.get(item.childId)?.role}
          {...(open && subtasks ? { onOpen: () => subtasks.onOpen(item.childId) } : {})}
          onSaveAsRole={saveAsRoleAction(item, launches.get(item.childId), subtasks?.children)}
        />
      )
    }
    if (item.kind === 'user' || item.kind === 'branch') {
      return (
        <MessageItem
          key={item.id}
          item={item}
          last={item.id === lastUser}
          arrive={arrivals.has(item.id)}
          {...(messageActions
            ? {
                busy: messageActions.busy,
                refused: messageActions.refused === true,
                onEdit: editMessage,
                onOpenConversation: openConversation
              }
            : {})}
        />
      )
    }
    const rendered = (
      <Item
        key={item.id}
        item={item}
        terminal={item.kind === 'tool' && item.terminalId ? terminals[item.terminalId] : undefined}
        duration={times.get(item.id)?.ms}
        foot={feet.get(item.id)}
        onOpenChanges={onOpenChanges ? openChanges : undefined}
        streaming={item.id === writing}
        arrive={arrivals.has(item.id)}
        onRespondPermission={respondPermission}
        onRespondElicitation={respondElicitation}
        letters={roundtables.letters(item.id)}
        {...retryOf(item)}
      />
    )
    return roundtables.frame(item.id, card ? [rendered, card] : rendered)
  }
  return (
    <WorkspaceContext.Provider value={workspace}>
      <AgentCardContext.Provider value={agent}>
        <FindQueryContext.Provider value={findQuery}>
          <WorkLayoutContext.Provider value={layout}>
            <div className="thread" data-testid="thread" ref={thread}>
              {start > 0 && <div ref={sentinel} className="thread-older" aria-hidden />}
              {/* Pages mémoïsées (fiche 349) : seules celles qui changent refont leur rendu. */}
              {paginate(entries.slice(start, end), entryId).map((page) => (
                <TranscriptPage
                  key={page.key}
                  rows={page.entries.map((entry) => (
                    <ItemBoundary key={entryKey(entry)} kind={entryKind(entry)}>
                      {renderEntry(entry)}
                    </ItemBoundary>
                  ))}
                />
              ))}
              {end < entries.length && (
                <div ref={sentinelBelow} className="thread-older thread-newer" aria-hidden />
              )}
            </div>
          </WorkLayoutContext.Provider>
        </FindQueryContext.Provider>
      </AgentCardContext.Provider>
    </WorkspaceContext.Provider>
  )
}

/** Ce que les éléments du fil appellent : fonctions stables d'un rendu à l'autre (fiche 047). */
interface ThreadActions {
  onRespondPermission: RespondPermission
  onRespondElicitation: RespondElicitation
  messageActions: MessageActions | undefined
  onOpenChanges: (() => void) | undefined
}

/**
 * Fonctions stables pour les éléments du fil (fiche 047) : les parents les recréent à chaque
 * rendu, et un élément inchangé ne doit pas refaire son rendu à chaque morceau de réponse.
 */
function useStableActions(actions: ThreadActions) {
  const latest = useRef(actions)
  useLayoutEffect(() => {
    latest.current = actions
  })
  const respondPermission = useCallback<RespondPermission>(
    (requestId, optionId) => latest.current.onRespondPermission(requestId, optionId),
    []
  )
  const respondElicitation = useCallback<RespondElicitation>(
    (requestId, answer) => latest.current.onRespondElicitation(requestId, answer),
    []
  )
  const editMessage = useCallback(
    (itemId: number, text: string) => latest.current.messageActions?.onEdit(itemId, text),
    []
  )
  const openChanges = useCallback(() => latest.current.onOpenChanges?.(), [])
  const openConversation = useCallback(
    (id: string) => latest.current.messageActions?.onOpenConversation(id),
    []
  )
  return { respondPermission, respondElicitation, editMessage, openChanges, openConversation }
}

/**
 * Réponse remplacée par la carte du plan : son pied (heure, durée) reste, sous la carte (fiche 272,
 * recette : le tour du plan n'avait pas « 23:29 · 22 s »).
 */
function PlanFoot({
  item,
  foot,
  onOpenChanges
}: {
  item: TranscriptItem
  foot: ReplyFootState | undefined
  onOpenChanges: (() => void) | undefined
}) {
  if (!foot || item.kind !== 'agent') return null
  const text = item.text
  return (
    <div className="msg-agent-group plan-foot">
      <ReplyFoot foot={foot} text={() => text} at={item.at} onOpenChanges={onOpenChanges} />
    </div>
  )
}

/**
 * Mêmes props d'un élément du fil (fiche 047) ; le pied d'une réponse, recalculé à chaque morceau
 * de réponse, est comparé par sa valeur (fiche 261).
 */
function sameItemProps<P extends { foot?: ReplyFootState | undefined }>(a: P, b: P): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof P)[])
  return [...keys].every((key) =>
    key === 'foot' ? sameFoot(a.foot, b.foot) : Object.is(a[key], b[key])
  )
}

/** Un élément du fil : refait son rendu seulement s'il change (fiche 047). */
const Item = memo(function Item({
  item,
  terminal,
  duration,
  foot,
  onOpenChanges,
  streaming,
  arrive = false,
  onRespondPermission,
  onRespondElicitation,
  letters,
  retry
}: {
  item: TranscriptItem
  /** Erreur de l'agent après le dernier message : ce message, que « Réessayer » renvoie. */
  retry?: string
  /** Premier bloc d'une réponse qui commence sous les yeux : il arrive en fondu (fiche 311, 6). */
  arrive?: boolean
  terminal?: TerminalState
  /** Dernière réponse d'un tour : sa durée (fiche 156). */
  duration?: number | undefined
  /** Réponse qui finit un tour : son pied, bilan ou « Travaille encore… » (fiche 261). */
  foot?: ReplyFootState | undefined
  onOpenChanges?: (() => void) | undefined
  /** Réponse en cours d'écriture (fiche 192). */
  streaming: boolean
  onRespondPermission: RespondPermission
  onRespondElicitation: RespondElicitation
  /** Synthèse d'un tour de table (fiche 285) : lettre → vrai nom. */
  letters?: Readonly<Record<string, string>> | undefined
}) {
  const { t } = useTranslation()
  switch (item.kind) {
    case 'user':
      return (
        <div className="msg-user-group">
          <UserMessage item={item} />
        </div>
      )
    case 'agent':
      return (
        <div className={arrive ? 'msg-agent-group arrive' : 'msg-agent-group'}>
          <div className="msg-agent">
            <Markdown text={item.text} streaming={streaming} letters={letters} />
          </div>
          {foot ? (
            <ReplyFoot
              foot={foot}
              text={() => item.text}
              at={item.at}
              onOpenChanges={onOpenChanges}
            />
          ) : (
            // Autres réponses, tour arrêté ou en erreur : au survol, l'heure et la durée (fiche 156).
            <div className="msg-agent-actions">
              <CopyButton
                text={() => item.text}
                label={t('transcript.copyReply')}
                testId="copy-reply"
              />
              {item.at && <MessageTime at={item.at} />}
              {duration !== undefined && <MessageDuration ms={duration} />}
            </div>
          )}
        </div>
      )
    case 'thought':
      return (
        <details className="thought">
          <summary>
            <Brain size={14} />

            {t('transcript.thought')}
            <ChevronRight size={13} className="chevron" />
          </summary>
          <div className="thought-body">{item.text}</div>
        </details>
      )
    case 'tool':
      // Sous-agent laissé seul (carte de plan rattachée) : sa carte « Sous-agents » quand même.
      return item.subagent ? (
        <SubagentsCard items={[item]} onRespond={onRespondPermission} />
      ) : (
        <ToolCall item={item} terminal={terminal} onRespond={onRespondPermission} />
      )
    case 'plan':
      return (
        <div className="plan">
          <div className="plan-title">
            <ListChecks size={15} /> {t('transcript.plan')}
          </div>
          <PlanList entries={item.entries} />
        </div>
      )
    case 'notice':
      return <NoticeEntry item={item} {...(retry !== undefined ? { retry } : {})} />
    case 'elicitation':
      return <ElicitationCard item={item} onRespond={onRespondElicitation} />
    case 'compaction':
      return <Compaction item={item} />
    case 'handover':
      return <HandoverDivider item={item} />
    case 'documents':
      return <DocumentCards names={item.names} />
    case 'cost-cap':
      return <CostCapCard item={item} />
    case 'turn-limit':
      return <TurnLimitCard item={item} />
    case 'memory-proposal':
      return <MemoryProposalCard item={item} />
  }
}, sameItemProps)
