/**
 * ConversationManager : l'historique des conversations et leurs agents.
 *
 * - Une conversation = un enregistrement persisté + son fil + (si elle est vivante) un AgentHost
 *   lancé dans son dossier. Un brouillon (conversation vide) n'entre dans l'historique qu'au
 *   premier message.
 * - Le fil est tenu à jour ici, avec le réducteur partagé : c'est la source de vérité.
 * - Au plus N agents vivants (réglage « Conversations gardées actives », `live-agents.ts`) : les
 *   conversations inactives les plus anciennes sont mises en veille et rouvertes à la demande
 *   (`session/load` / `session/resume`, sinon lecture seule).
 *
 * N'importe pas `electron` : testable sous Vitest contre l'agent factice.
 */
import type { ApprovalsView } from '@shared/approvals'
import { attachmentName, type PromptAttachment } from '@shared/attachments'
import { randomUUID } from 'node:crypto'
import { join, relative } from 'node:path'
import { ConversationTrash, TrashLink } from './trash'
import { archiveMembers, busyArchiveError, descendants, memberOf, repairOrphans } from './family'
import type { FamilyMember } from '@shared/children'
import type { ExclusionSource } from '../agent/adapters'
import type {
  AgentConfigureRequest,
  AgentEvent,
  AgentSessionView,
  AgentSettingsView,
  AgentStatus,
  ControlValue,
  ConversationEvent,
  ElicitationAnswer,
  ConversationsState,
  ConversationSummary,
  ConversationView,
  BranchPreview,
  QueuedMessage,
  WorktreeStatusView
} from '@shared/agent'
import {
  emptyTranscript,
  reduceTranscript,
  settleTranscript,
  type TranscriptItem,
  type TranscriptState
} from '@shared/transcript'
import { AgentHost, type AgentHostOptions, type PromptOptions } from '../agent/agent-host'
import { isDirectory } from '../agent/process-utils'
import { folderNeededSnapshot, hasFolder, retiredSnapshot } from './agentless'
import { folderGoneMessage, usableFolder } from './folder-fallback'
import { guardSendFolder } from './send-folder'
import { SendOrder } from './send-order'
import { settingsViewOf } from './settings-view'
import { addAsideSession, agentSessions, checkAgentIn } from './agent-outside'
import { SubagentWorks } from '../agent/subagent-works'
import { readRuleDocument } from '../agent-config/rules'
import { readMarkdown } from '../files/file-links'
import type { MarkdownDocument } from '@shared/file-links'
import type { RuleFileView } from '@shared/rules'
import type { ContextSource } from '@shared/context-mentions'
import type { AgentProfile } from '../agent/profiles'
import { loadSettings } from '../settings'
import { SettingsStore } from '../settings-store'
import type { ContentHit } from '@shared/conversation-search'
import type { RevertOutcome } from '@shared/changes'
import type { WorktreeInfo, Worktrees } from '../changes/worktrees'
import type { CycleTarget } from '../changes/worktree-cycle'
import { log } from '../log'
import { notifyAll } from './notify-safely'
import { ContentSearch } from './content-search'
import { HistoryWriter } from './history-writer'
import { prepareBranch, previewBranch, revertChange } from './branching'
import { ConversationStore, type ConversationRecord } from './store'
import {
  loadedEvents,
  proposedTitle,
  trackDraftDrop,
  profileOrDefault,
  warnIfStopped,
  resumedRecord,
  sharesWorktree,
  draftRecord,
  setStartingHeld,
  summaryOf,
  titleFrom,
  AGENT_DELETE_TIMEOUT_MS,
  deleteAtAgent,
  subagentWorkOf,
  worktreeStartEvent,
  rulesOf,
  childDetachedRequest,
  reopenOf,
  noteRecordChanges,
  noteSession,
  draftSessionsOpen,
  dropAllDraftSessions,
  stepCommandOf,
  shownMother,
  type ChildLink,
  type DetachedRequest,
  type Origin
} from './helpers'
import { hostOptions } from './host-options'
import { discardDraft } from './draft-discard'
import { draftConversation, type Conversation, type ConversationListeners } from './conversation'
import * as ds from './discussion-space'
import { answerTurnLimit, type TurnLimitAnswer } from './turn-limit'
import { agentsToStop, releaseAgent } from './live-agents'
import type { ApiKeyStore } from '../agent-config/api-keys'
import type { AgentCheck, AgentCheckRequest } from '../diagnostics'
import type { QuickEntryStatus } from '@shared/quick-entry'
import { t } from 'i18next'
import type { Message } from '@shared/i18n/message'
import { messageOf } from '@shared/errors'
import { settleFreeDigests, syncDigest } from './free-digests'
import type { AppToolFamily, ConversationAppTools } from '@shared/mcp'
import { appToolsCatalog, conversationAppTools, switchedOff } from '../mcp/catalog'
import type { AppToolModule } from '../mcp/tools'
import type { RoleLibrary } from '../roles/library'
import { conversationToReopen, launchDraftTarget, shownToRemember } from './shown-at-launch'

export interface ConversationManagerOptions {
  profiles: AgentProfile[]
  settingsFile: string
  conversationsDir: string
  /**
   * Dossier d'une conversation quand rien n'est choisi, ou si le dossier choisi a disparu : pour les
   * essais seulement. Absent (l'app), la conversation attend que l'utilisateur en choisisse un, sans
   * démarrer d'agent (fiche 093).
   */
  defaultWorkspace?: string
  /**
   * Dossier neutre où lancer un agent hors conversation (diagnostic, sessions à reprendre) quand la
   * conversation active n'a pas de dossier ; jamais celui d'une conversation (fiche 093).
   */
  neutralFolder: string
  /** Sessions de l'agent à ne jamais proposer (essais du premier lancement, fiche 188). */
  hiddenSessions?: (profileId: string) => readonly string[]
  /** Dossier personnel où les agents rangent leurs fichiers (règles, fiche 056) ; `~` par défaut. */
  agentHome?: string
  /** Contenu de `@git-changes` / `@terminal` d'une conversation (fiche 057), lu à l'envoi. */
  contextText?: (
    conversationId: string,
    workspace: string,
    source: ContextSource,
    /** Fichiers d'exclusion de l'agent (fiche 155), que `@git-changes` respecte. */
    exclusions?: ExclusionSource
  ) => Promise<string>
  /**
   * Réglages de l'app (fiche 089) ; absents, le gestionnaire les lit dans `settingsFile` et les fait
   * écrire par son écrivain.
   */
  settings?: SettingsStore
  /**
   * Historique déjà ouvert (fiche 089) : son index et l'écrivain partagé avec les réglages ;
   * absent, le gestionnaire les ouvre d'après `conversationsDir` et `settingsFile`.
   */
  history?: { store: ConversationStore; writer: HistoryWriter }
  /** Clés d'API des agents, chiffrées (fiche 022) ; pour les réglages créés ici. */
  apiKeys?: ApiKeyStore
  /** Environnement de l'app (clés fournies hors de l'app) ; pour les réglages créés ici. */
  env?: NodeJS.ProcessEnv
  /** Valeurs imposées au lancement (variables d'environnement), prioritaires sur les réglages. */
  overrides?: { profileId?: string; workspace?: string }
  pathEnv: () => string | undefined
  /** Évènement d'une conversation ; on peut aussi s'abonner (`subscribe`). */
  emit?: (payload: ConversationEvent) => void
  /** Liste des conversations changée ; on peut aussi s'abonner (`subscribe`). */
  emitList?: (state: ConversationsState) => void
  clientVersion?: string
  /** Ouvre un lien https dans le navigateur système (élicitation en mode URL). */
  openExternal?: (url: string) => void
  /**
   * Nombre maximal d'agents vivants imposé (`BOBINE_MAX_LIVE`, essais) : prioritaire sur le réglage
   * « Conversations gardées actives » (fiche 102), qui vaut sinon.
   */
  maxLive?: number
  /**
   * Fils gardés en mémoire en plus de ceux des conversations affichées ou vivantes (défaut : 4,
   * fiche 046) ; les autres sont relus sur le disque à la demande.
   */
  maxIdleTranscripts?: number
  /** Serveur MCP de l'app et modules d'outils fournis aux agents (fiches 028, 029). */
  toolServer?: AgentHostOptions['toolServer']
  toolModules?: AgentHostOptions['toolModules']
  /** Rôles actifs d'un dossier (fiche 223), pour le contexte de session et `@rôle`. */
  roles?: Pick<RoleLibrary, 'active'>
  /** Retour du réseau, pour les tours qui attendent de réessayer (fiche 142). */
  networkWatch?: AgentHostOptions['network']
  /** Attentes entre les tentatives (raccourcies en test, sinon `RETRY_DELAYS_MS`). */
  retryDelaysMs?: AgentHostOptions['retryDelaysMs']
  /** Relectures des sous-agents en arrière-plan (raccourcies en test, sinon `FOLLOW_MS`). */
  subagentFollowMs?: AgentHostOptions['subagentFollowMs']
  /** Mémoire commune (fiche 182) : index joint au début de chaque session qui a reçu `remember`. */
  memory?: Pick<import('../memory/service').MemoryService, 'sessionContext'>
  /** Skills Office de la Discussion (fiche 296) : posés et vérifiés avant chaque lancement. */
  officeSkills?: Pick<import('../office-skills/service').OfficeSkills, 'prepare'>
  /** Conversation supprimée (pour libérer ce qui lui est attaché : page du navigateur…). */
  onDeleted?: (id: string) => void
  /**
   * Conversation qui n'a plus d'agent (archivée, ou évincée pour faire de la place, fiche 043) :
   * pour libérer ce qui lui est attaché (pages du navigateur, terminaux…).
   */
  onReleased?: (id: string, reason: 'archived' | 'evicted') => void
  /** Réglage des notifications changé (fiche 024). */
  onSettingsChanged?: () => void
  /** Raccourci global de la fenêtre rapide, accepté ou non par macOS (fiche 062). */
  quickEntryStatus?: () => QuickEntryStatus
  /** Worktrees git des conversations en parallèle (fiche 036). */
  worktrees?: Pick<Worktrees, 'create' | 'status' | 'remove' | 'removeIfUntouchedSync'>
  /** Sites et commandes « toujours autorisés » de l'app, pour les Réglages (fiche 072). */
  approvals?: () => ApprovalsView
  /**
   * Conversation à ne pas évincer (fiche 097) : une fille en cours, ou une mère qui attend ses
   * filles (rouverte par `session/load`, elle perdrait les comptes rendus de son fil). `maxLive`
   * reste une limite souple : ce sont les conversations ordinaires au repos qui laissent la place.
   */
  keepLive?: (id: string) => boolean
  /** Demande d'un tour de table en cours dans cette conversation : son tour est en lecture seule. */
  roundtableStep?: (id: string) => boolean
  /** Fil lu du disque : évènements qui le règlent (tour de table interrompu, fiche 285). */
  settleLoaded?: (id: string, items: readonly TranscriptItem[]) => AgentEvent[]
  /** Corbeille des conversations supprimées (fiche 196) ; celle de `conversationsDir` sinon. */
  trash?: ConversationTrash
  /** Fichiers commités depuis un message, pour « Repartir de ce message » (fiche 286). */
  committedSince?: import('./branching').CommittedSince
}

const MAX_IDLE_TRANSCRIPTS = 4
/** Démarrage d'un agent arrêté, puis `session/delete` : au-delà, on abandonne. */

export class ConversationManager {
  private readonly options: ConversationManagerOptions
  private readonly store: ConversationStore
  /** Réglages de l'app (fiche 089, ADR-0016). */
  readonly settings: SettingsStore
  private readonly conversations = new Map<string, Conversation>()
  /** Sessions de conversations vides quittées, en cours de suppression chez leur agent. */
  private readonly dropping = new Set<Promise<void>>()
  private activeId = ''
  private readonly writer: HistoryWriter
  private readonly trashed: TrashLink
  private readonly contentSearch: ContentSearch
  /** Conversations ouvertes à côté de l'active (vue côte à côte, fiche 036). */
  private readonly beside = new Set<string>()
  /** Avis à montrer dans la première conversation affichée (dossier disparu, fichier abîmé…). */
  private readonly pendingNotices: Message[] = []
  private readonly listeners = new Set<ConversationListeners>()
  /** Travail des sous-agents déjà rejoué (fiche 053), par profil et session ; les plus récents. */
  private readonly subagentWorks = new SubagentWorks()
  private readonly sendOrder = new SendOrder()
  /**
   * Numéro du dernier évènement émis, toutes conversations confondues : il ne recule jamais pour
   * un même identifiant, même quand la conversation renaît (restaurée de la corbeille), car le
   * renderer écarte ce qui n'est pas plus récent que ce qu'il a déjà vu (rc.4, T1).
   */
  private eventSeq = 0

  /** Modules d'outils des sessions, sans les familles coupées par l'utilisateur (fiche 109). */
  private readonly toolModules: AppToolModule[]

  constructor(options: ConversationManagerOptions) {
    this.options = options
    this.toolModules = switchedOff(options.toolModules ?? [], () => this.settings.appToolsOff())
    this.settings =
      options.settings ??
      new SettingsStore({
        initial: loadSettings(options.settingsFile),
        // Même écrivain que l'historique (créé juste après, avant toute écriture).
        save: (settings) => this.writer.settings(settings),
        profiles: options.profiles,
        ...(options.apiKeys ? { apiKeys: options.apiKeys } : {}),
        ...(options.env ? { env: options.env } : {})
      })
    // Plafond des agents vivants baissé (fiche 102) : les agents en trop sont mis en veille aussitôt.
    let liveLimit = this.liveLimit()
    this.settings.onChange(() => {
      options.onSettingsChanged?.()
      const lowered = this.liveLimit() < liveLimit
      liveLimit = this.liveLimit()
      if (lowered && this.evict()) this.emitList()
    })
    this.store = options.history?.store ?? new ConversationStore(options.conversationsDir)
    this.contentSearch = new ContentSearch(this.store)
    this.writer =
      options.history?.writer ??
      new HistoryWriter({ store: this.store, settingsFile: options.settingsFile })
    // Un fil enfin à jour sur le disque peut être libéré (fiche 046).
    this.writer.onIdle(() => this.releaseTranscripts())
    // Dans le fil affiché (même chemin que les autres évènements) ; l'écriture qui en découle
    // échouera aussi, sans nouvel avis tant que l'échec dure.
    this.writer.onFailure((message) => {
      const shown = this.conversations.get(this.activeId)
      if (shown) this.onEvent(shown, { type: 'notice', level: 'error', message })
    })

    // Chaque fil écrit garde une copie de son enregistrement (fiche 197).
    this.store.attachRecords((id) => this.conversations.get(id)?.record)
    const trash = options.trash ?? new ConversationTrash(options.conversationsDir)
    this.trashed = new TrashLink(trash, this.store, this.writer)
    // Suppressions laissées en route par un arrêt brutal : finies (fiche 196).
    const records = trash.settle(this.store.loadIndex(), (id) => this.store.fileOf(id))
    // Filles d'une mère supprimée par une version précédente : liens morts retirés (fiche 228).
    if (repairOrphans(records).length) this.writer.index(records)
    // Seul l'index est lu au démarrage ; chaque fil l'est à sa première demande (fiche 043).
    for (const record of records) {
      this.conversations.set(record.id, { record, lastUsed: 0, readAt: 0, draft: false })
    }
    // Fichiers d'historique abîmés : dits par l'état du profil (fiche 196), pas dans le fil.
    if (this.store.damaged.length > 0) {
      log.warn('Fichiers d’historique illisibles mis de côté :', this.store.damaged)
    }
    if (!options.profiles.length) throw new Error(t('conversations.error.noProfile'))
    // Au lancement : la dernière conversation affichée, sinon une nouvelle (fiche 243).
    const saved = this.settings.shownConversation()
    this.activeId = conversationToReopen(saved, records, options.overrides) ?? this.launchDraft()
  }

  /** Nouvelle conversation du lancement : agent et dossier imposés, réglés ou retenus. */
  private launchDraft(): string {
    const { profileId, wanted, fallback } = launchDraftTarget(this.settings.current, this.options)
    const { workspace, gone } = usableFolder(wanted, [fallback])
    if (gone) this.pendingNotices.push(folderGoneMessage(gone, workspace))
    return this.createDraft(this.profileOrDefault(profileId).id, workspace).record.id
  }

  /** Suit les évènements, la liste et les suppressions (fiche 089) ; rend le désabonnement. */
  subscribe(listeners: ConversationListeners): () => void {
    this.listeners.add(listeners)
    return () => this.listeners.delete(listeners)
  }

  /* ---------- Lecture ---------- */

  state(): ConversationsState {
    const conversations = [...this.conversations.values()]
      .filter((c) => !c.draft || c.record.id === this.activeId)
      .sort((a, b) => b.record.updatedAt.localeCompare(a.record.updatedAt))
      .map((c) => this.summary(c))
    return { conversations, activeId: this.activeId }
  }

  /** `light` : sans son fil (fiche 267 : l'état d'un travail bloqué, pour sa carte). */
  view(id: string, light = false): ConversationView {
    const conversation = this.get(id)
    return {
      summary: this.summary(conversation),
      snapshot: conversation.snapshot ?? null,
      transcript: light ? emptyTranscript : this.transcriptOf(conversation),
      seq: conversation.seq ?? 0
    }
  }

  /** Réglages globaux pour les menus, rapportés à la conversation active. */
  settingsView(): AgentSettingsView {
    return settingsViewOf(this.get(this.activeId).record, this.settings, this.options)
  }

  /** Où partirait une « Nouvelle conversation » : agent et dossier (fenêtre rapide, fiche 062). */
  newConversationTarget(): { profileId: string; profileLabel: string; workspace: string } {
    const active = this.get(this.activeId)
    const defaults = this.settings.current.newConversation
    const profile = this.profileOrDefault(defaults?.profileId ?? active.record.profileId)
    return {
      profileId: profile.id,
      profileLabel: profile.label,
      // Depuis une discussion (fiche 224) : pas son dossier, comme `create` (`inheritedFolder`).
      workspace: defaults?.workspace ?? ds.inheritedFolder(active.record, this.settings.current)
    }
  }

  /** Clé d'API saisie dans « Connexion requise » : enregistrée, puis l'agent relancé avec. */
  async useApiKey(id: string, env: string, value: string): Promise<void> {
    await this.settings.setApiKey(this.get(id).record.profileId, env, value)
    await this.liveHost(id).restart()
  }

  /** Commande d'une étape du profil (connexion, licence), à lancer dans le terminal de l'app. */
  stepCommand = (id: string, stepId: string): string => stepCommandOf(this.profileOf(id), stepId)

  /* ---------- Navigation ---------- */

  /** Affiche une conversation et (re)démarre son agent si besoin. */
  select(id: string): ConversationView {
    const conversation = this.get(id)
    const previous = this.conversations.get(this.activeId)
    this.activeId = id
    // Un brouillon vide quitté n'a pas d'intérêt : on le jette.
    if (previous && previous !== conversation && previous.draft) this.discard(previous)
    if (this.startable(conversation)) this.ensureLive(conversation)
    this.emitList()
    const view = this.view(id)
    this.releaseTranscripts()
    return view
  }

  /**
   * Nouvelle conversation. Si la conversation active est encore vide, elle est simplement
   * reconfigurée (pas de brouillons qui s'accumulent).
   */
  async create(request: AgentConfigureRequest = {}): Promise<ConversationView> {
    const active = this.get(this.activeId)
    // « Nouvelle conversation » (rien de demandé) : réglages par défaut, sinon comme l'active.
    const fresh = request.profileId === undefined && request.workspace === undefined
    const defaults = fresh ? this.settings.current.newConversation : undefined
    const profileId = this.profileOrDefault(
      request.profileId ?? defaults?.profileId ?? active.record.profileId
    ).id
    const plan = ds.folderPlan(
      request,
      active.record,
      this.settings.current,
      this.fallbackFolders()
    )
    const { discussion, wanted, workspace } = plan
    // Toujours pas de dossier (agent changé avant d'en choisir un) : rien à retenir (fiche 093).
    if (!discussion && hasFolder(workspace)) this.settings.rememberWorkspace(profileId, workspace)
    // Déjà une conversation vide.
    if (active.draft && ds.sameDraft(active.record, profileId, plan))
      return this.view(active.record.id)
    if (active.draft) this.discard(active)
    const conversation = discussion
      ? this.adopt(ds.discussionDraft(profileId, this.options.conversationsDir))
      : this.createDraft(profileId, wanted)
    return this.activate(conversation)
  }

  /**
   * Rend `conversation` active, démarre son agent s'il le peut et l'attend. Rend la vue de l'active
   * (une autre, choisie pendant le démarrage : celle-là).
   */
  private async activate(conversation: Conversation): Promise<ConversationView> {
    this.activeId = conversation.record.id
    if (this.startable(conversation)) this.ensureLive(conversation)
    this.emitList()
    await conversation.host?.start()
    return this.view(this.activeId)
  }

  /**
   * Continuer une discussion dans un projet (fiche 224) : nouvelle conversation de l'espace Code
   * dans `workspace`, même agent ; le fil de la discussion y est repris, suivi d'une bascule
   * (`handover`, raison `discussion`) : il part en texte avec le premier message (ADR-0024). La
   * discussion reste telle quelle.
   */
  async continueInProject(id: string, workspace: string): Promise<ConversationView> {
    const source = this.get(id)
    if (!isDirectory(workspace))
      throw new Error(t('conversations.error.folderMissing', { folder: workspace }))
    const { profileId, title } = source.record
    this.settings.rememberWorkspace(profileId, workspace)
    const agent = { profileId, label: this.profileOrDefault(profileId).label }
    const transcript = ds.continuedTranscript(this.transcriptOf(source), agent)
    return this.activate(this.openNew(profileId, workspace, transcript, { title }))
  }

  /**
   * Nouvelle conversation de l'historique (pas un brouillon : jetée sinon quand on va ailleurs
   * pendant que l'agent démarre), avec son fil ; le brouillon actif est jeté. Titre venu de l'app :
   * l'agent ne le remplace pas (fiche 125).
   */
  private openNew(
    profileId: string,
    workspace: string,
    transcript: TranscriptState,
    fields: Partial<ConversationRecord>
  ): Conversation {
    const active = this.get(this.activeId)
    if (active.draft) this.discard(active)
    const conversation = this.createDraft(profileId, workspace)
    conversation.transcript = transcript
    Object.assign(conversation.record, { titleSource: 'app' }, fields)
    conversation.draft = false
    this.touch(conversation)
    this.flush(conversation)
    return conversation
  }

  /**
   * Nouvelle conversation dans un worktree git (fiche 036) : nouvelle branche depuis le commit
   * courant du dossier de `fromId`, même agent. Le dossier n'entre pas dans les dossiers récents.
   */
  async createInWorktree(fromId: string): Promise<ConversationView> {
    const conversation = await this.inNewWorktree(this.get(fromId).record)
    const active = this.get(this.activeId)
    if (active.draft) this.discard(active)
    return this.activate(conversation)
  }

  /**
   * Conversation fille (fiche 097) : dans un nouveau worktree depuis le dossier de la mère (ou ce
   * dossier, fiche 262). Son agent démarre ; la consigne est envoyée par `children.ts`.
   */
  async createChild(
    motherId: string,
    text: string,
    profileId?: string,
    onCreated?: (child: ConversationSummary) => void,
    link: ChildLink = {}
  ): Promise<ConversationSummary> {
    const author = link.of ? this.get(link.of).record : undefined
    return this.createDetached(
      // Rôle et place (dossier sans worktree possible, fiche 262) passent tels quels.
      childDetachedRequest(this.get(motherId).record, author, {
        ...link,
        text,
        ...(profileId ? { profileId } : {}),
        ...(onCreated ? { onCreated } : {})
      })
    )
  }

  /**
   * Conversation hors de l'active (filles, relecteurs, tâches planifiées de la fiche 178) : dans
   * le dossier de départ ou un nouveau worktree de ce dossier, dans l'historique tout de suite (un
   * brouillon serait jeté quand on va ailleurs). Son agent démarre sans être attendu (`ready`).
   */
  async createDetached(request: DetachedRequest): Promise<ConversationSummary> {
    const conversation = request.worktree
      ? await this.inNewWorktree(request.from, request.profileId)
      : this.createDraft(this.profileById(request.from.profileId).id, request.from.workspace)
    Object.assign(conversation.record, request.record, { title: request.title })
    conversation.draft = false
    request.onCreated?.(this.summary(conversation))
    this.touch(conversation)
    this.ensureLive(conversation)
    this.emitList()
    return this.summary(conversation)
  }

  /**
   * Fille lancée (fiche 223) : « démarre » dans la liste tant que sa consigne n'est pas partie
   * (`held`), avant le lancement de son agent comme une fois prêt (`listedStatus`). Posé et levé
   * par le module des filles (`children.ts`). `failed` : sa consigne ne partira pas (lancement en
   * échec), un « Arrêter » retenu pour elle est oublié (fiche 278).
   */
  holdStarting(id: string, held: boolean, failed = false): void {
    if (failed) this.sendOrder.forget(id)
    if (setStartingHeld(this.conversations.get(id), held)) this.emitList()
  }

  /** Démarre l'agent d'une conversation s'il le faut, et attend qu'il soit prêt (filles). */
  ready = (id: string): Promise<void> => this.ensureLive(this.get(id)).start()

  /**
   * Continuer avec un autre agent (fiche 108, ADR-0024, orchestré par `handover.ts`) : même
   * conversation et même fil, l'agent d'avant arrêté, une nouvelle session chez `profileId`. La
   * bascule est posée dans le fil ; l'échange d'avant part avec le prochain message.
   */
  switchAgent(id: string, profileId: string, handover: AgentEvent): void {
    const conversation = this.get(id)
    if (conversation.snapshot?.status === 'busy') throw new Error(t('handover.error.busy'))
    releaseAgent(conversation)
    // Le titre que l'utilisateur reconnaît reste : le nouvel agent ne le remplace pas (fiche 125).
    if (conversation.record.titleSource !== 'user') conversation.record.titleSource = 'app'
    conversation.record.profileId = this.profileById(profileId).id
    // Réglages de l'ancien agent (`record.controls`) : relevés pour lui, jamais appliqués au
    // nouveau (fiche 256), remplacés à la première session prête de celui-ci.
    delete conversation.record.sessionId
    this.onEvent(conversation, handover)
    this.touch(conversation)
    if (this.startable(conversation)) this.ensureLive(conversation)
    this.emitList()
  }

  /**
   * Évènement de l'app posé dans le fil d'une conversation (fiche 097). Conversation partie entre-temps
   * (mère supprimée…) : écarté et consigné, jamais levé (fiche 228) ; rend s'il a été posé.
   */
  post(id: string, event: AgentEvent): boolean {
    const conversation = this.conversations.get(id)
    if (conversation) this.onEvent(conversation, event)
    else log.warn(`Évènement « ${event.type} » écarté : conversation ${id.slice(0, 8)} inconnue`)
    return !!conversation
  }

  /** Options d'hôte d'une conversation, pour son aparté (fiche 180, `aside.ts` les restreint). */
  asideHost(id: string, emit: AgentHostOptions['emit']): AgentHostOptions {
    const conversation = this.get(id)
    return hostOptions({
      profile: this.profileOrDefault(conversation.record.profileId),
      record: conversation.record,
      app: this.options,
      settings: this.settings,
      items: () => [],
      emit
    })
  }

  /** Session d'aparté gardée par l'agent (fiche 180) : retenue pour ne pas la proposer. */
  noteAsideSession(id: string, profileId: string, sessionId: string): void {
    addAsideSession(this.get(id).record, profileId, sessionId)
    this.saveIndex()
  }

  /**
   * Ouvre une conversation à côté de l'active (vue côte à côte) : son agent démarre si besoin et
   * n'est pas arrêté pour faire de la place tant qu'elle reste affichée.
   */
  open(id: string): ConversationView {
    const conversation = this.get(id)
    this.beside.add(id)
    if (this.startable(conversation)) this.ensureLive(conversation)
    this.emitList()
    const view = this.view(id)
    this.releaseTranscripts()
    return view
  }

  /** Agent au repos d'un participant d'un tour fini, arrêté proprement (fiche 285, G1). */
  releaseIdle(id: string): void {
    if (this.evict(undefined, id)) this.emitList()
  }

  /** Conversation d'à côté refermée. */
  release(id: string): void {
    this.beside.delete(id)
    this.releaseTranscripts()
  }

  /** Conversations sous les yeux de l'utilisateur : l'active et celles ouvertes à côté. */
  shownIds(): string[] {
    return [this.activeId, ...[...this.beside].filter((id) => id !== this.activeId)]
  }

  /** Conversation en worktree (fiche 110) : dossier et worktree ; `null` sinon ou partagé. */
  worktreeOf(id: string): CycleTarget | null {
    const conversation = this.get(id)
    const { worktree, workspace, title } = conversation.record
    return worktree && !sharesWorktree(conversation, this.conversations.values())
      ? { id, title, workspace, worktree }
      : null
  }

  /** Worktrees que des conversations tiennent encore, archivées comprises. */
  worktreePaths(): WorktreeInfo[] {
    return [...this.conversations.values()].flatMap((c) => c.record.worktree ?? [])
  }

  /**
   * Nettoyage après fusion (fiche 110) : la conversation est archivée et repart dans le dossier
   * principal ; l'appelant supprime le worktree et la branche une fois l'agent arrêté.
   */
  leaveWorktree(id: string): WorktreeInfo {
    const conversation = this.get(id)
    const { worktree, workspace } = conversation.record
    if (!worktree) throw new Error(t('worktreeCycle.error.noWorktree'))
    // Ressortie d'abord, archivée ensuite : la nouvelle conversation affichée à sa place part du
    // dépôt principal, pas du worktree qui va être supprimé (0.9.1, D21).
    conversation.record.workspace = join(worktree.root, relative(worktree.path, workspace))
    delete conversation.record.worktree
    if (!conversation.record.archived) this.setArchived(id, true)
    this.indexChanged()
    return worktree
  }

  /** Ce qui serait perdu en supprimant le worktree d'une conversation ; `null` sans worktree. */
  async worktreeStatus(id: string): Promise<WorktreeStatusView | null> {
    const target = this.worktreeOf(id)
    return target && this.options.worktrees ? this.options.worktrees.status(target.worktree) : null
  }

  /**
   * Changer d'agent ou de dossier : sur une conversation vide, elle est reconfigurée ; sur une
   * conversation commencée, une nouvelle conversation est ouverte (l'ancienne est conservée).
   */
  configure(id: string, request: AgentConfigureRequest): Promise<ConversationView> {
    if (id !== this.activeId) this.select(id)
    return this.create(request)
  }

  /* ---------- Actions sur une conversation ---------- */

  /** Garde avant chaque envoi (plafond de coût, fiche 157) : vrai si le message est retenu. */
  promptGate?: (...args: Parameters<ConversationManager['prompt']>) => boolean

  async prompt(
    id: string,
    text: string,
    attachments: PromptAttachment[] = [],
    options: PromptOptions = {}
  ): Promise<void> {
    if (this.promptGate?.(id, text, attachments, options)) return
    // Deux envois rapprochés gardent leur ordre : la préparation attend la précédente (fiche 272).
    const sending = await this.sendOrder.run(id, async () => {
      const conversation = this.get(id)
      // Dossier disparu : dit avant l'envoi ; discussion : recréé (fiche 272, `send-folder.ts`).
      await guardSendFolder(conversation.record, this.options.conversationsDir)
      // Agent arrêté (panne) ou en échec au démarrage : relancé avant d'envoyer, fil gardé.
      const status = conversation.snapshot?.status
      if (conversation.host && (status === 'exited' || status === 'error')) await this.restart(id)
      const host = this.ensureLive(conversation)
      await host.start()
      if (conversation.record.archived) {
        // Écrire dans une conversation archivée la ressort.
        delete conversation.record.archived
        delete conversation.record.archivedWith
        this.indexChanged()
      }
      // Premier message : la conversation entre dans l'historique.
      if (conversation.draft) this.enterHistory(conversation, text, attachments)
      // `/split` (fiche 118) : sans `start_child` dans la session, rien ne part.
      const tools = host.appToolNames
      if (options.askChildren && tools && !tools.includes('start_child')) {
        throw new Error(t('children.error.noStartChild'))
      }
      // Contexte d'une branche (fiche 023), message d'une autre conversation (fiche 097).
      // « Arrêter » pendant la préparation (fiche 278) : le message part, son tour s'arrête aussitôt.
      return { done: this.sendOrder.follow(id, host.send(text, attachments, options), host) }
    })
    await sending.done
  }

  /** Règles actives de la conversation (fiche 056) : selon le profil et le mode actif. */
  rules(id: string): Promise<RuleFileView[]> {
    const { record, snapshot } = this.get(id)
    const profile = this.profileOf(id)
    const version = profile && this.settings.current.agentsSeen?.[profile.id]?.version
    return rulesOf(record.workspace, profile, snapshot, version, this.options.agentHome)
  }

  /**
   * Document en aperçu (fiche 052) : un `.md` du dossier de la conversation, ou une de ses règles
   * actives, même hors du dossier (fiche 056). Rien d'autre.
   */
  async readDocument(id: string, path: string): Promise<MarkdownDocument> {
    const rule = (await this.rules(id)).find((r) => !r.url && r.path === path)
    if (rule) return readRuleDocument(rule)
    return readMarkdown(this.get(id).record.workspace, path)
  }

  /**
   * Essai d'un agent pour le diagnostic (fiche 061), hors de toute conversation, dans le dossier de
   * la conversation affichée (`agent-check.ts`).
   */
  async checkAgent(profileId: string, options: AgentCheckRequest = {}): Promise<AgentCheck> {
    const workspace = this.get(this.activeId).record.workspace || this.options.neutralFolder
    const { settings, options: app } = this
    const env = { settings, pathEnv: app.pathEnv(), clientVersion: app.clientVersion }
    return checkAgentIn(this.profileById(profileId), workspace, env, options)
  }

  /**
   * Sessions que l'agent `profileId` garde et que l'historique ne connaît pas (fiche 055) : celles
   * du dossier `only`, ou toutes (`agent-check.ts`).
   */
  async agentSessions(profileId: string, only?: string): Promise<AgentSessionView[]> {
    return agentSessions({
      profile: this.profileById(profileId),
      only,
      records: [...this.conversations.values()].map((c) => c.record),
      settings: this.settings,
      neutralFolder: this.options.neutralFolder,
      clientVersion: this.options.clientVersion,
      hidden: this.options.hiddenSessions?.(profileId) ?? []
    })
  }

  /**
   * Reprend une session de l'agent (fiche 055) : nouvelle conversation de l'historique, que l'agent
   * rejoue en s'ouvrant (`session/load`, sinon `session/resume`). Déjà reprise : elle est ouverte.
   */
  resumeSession(profileId: string, session: AgentSessionView): ConversationView {
    const existing = [...this.conversations.values()].find(
      (c) => c.record.profileId === profileId && c.record.sessionId === session.sessionId
    )
    if (existing) return this.select(existing.record.id)
    this.profileById(profileId)
    if (!isDirectory(session.cwd))
      throw new Error(t('conversations.error.folderMissing', { folder: session.cwd }))
    const conversation = this.adopt(resumedRecord(randomUUID(), profileId, session))
    conversation.draft = false
    this.saveIndex()
    log.info(`Session reprise (${profileId}) : ${session.sessionId} dans ${session.cwd}`)
    return this.select(conversation.record.id)
  }

  /**
   * Travail d'un sous-agent dont l'agent garde la session (profil `subagentReplay`, fiche 053) :
   * rejoué dans un agent à part, sans appel au modèle ; la consigne, déjà sur la carte, est retirée.
   */
  subagentWork(id: string, toolCallId: string): Promise<TranscriptItem[]> {
    const conversation = this.get(id)
    const profile = this.profileOf(id) as AgentProfile
    const context = {
      profile,
      workspace: conversation.record.workspace,
      clientVersion: this.options.clientVersion,
      credentials: () => this.settings.credentials(profile)
    }
    const load = (sessionId: string, fresh: boolean) =>
      this.subagentWorks.load({ ...context, sessionId }, { fresh })
    return subagentWorkOf(this.transcriptOf(conversation).items, toolCallId, profile, load)
  }

  /**
   * Avant de repartir d'un message (fiche 023) : fichiers modifiés par l'agent depuis ce point et
   * ce qu'il adviendrait de chacun, commandes lancées depuis.
   */
  async branchPreview(id: string, itemId: number): Promise<BranchPreview> {
    const conversation = this.get(id)
    const { workspace } = conversation.record
    const { items } = this.transcriptOf(conversation)
    return previewBranch(items, itemId, workspace, this.options.committedSince)
  }

  /**
   * Repartir d'un message de l'utilisateur avec un nouveau texte (fiche 023). ACP ne sait pas
   * couper une session : une nouvelle conversation (même agent, même dossier) reprend l'échange
   * antérieur, que l'agent reçoit en contexte. L'originale reste intacte. `restoreFiles` : les
   * fichiers modifiés par l'agent depuis ce point sont remis dans leur état d'alors.
   */
  async branch(
    id: string,
    itemId: number,
    text: string,
    options: { restoreFiles?: boolean } = {}
  ): Promise<ConversationView> {
    const source = this.get(id)
    if (source.host && source.snapshot?.status === 'busy') {
      throw new Error(t('conversations.error.busyBranch'))
    }
    const prepared = await prepareBranch(
      {
        id: source.record.id,
        title: source.record.title,
        workspace: source.record.workspace,
        transcript: this.transcriptOf(source)
      },
      itemId,
      text,
      options
    )

    const { profileId, workspace, worktree, space } = source.record
    // Même worktree que l'originale : il reste à elle (voir `sharesWorktree`). Même espace : une
    // branche de discussion a son propre dossier, documents copiés (fiche 224).
    const conversation = this.openNew(profileId, workspace, prepared.transcript, {
      title: prepared.title,
      branchedFrom: { id: source.record.id, title: source.record.title },
      // Une branche continue l'originale : mêmes réglages (une conversation en Plan le reste).
      ...(source.record.controls ? { controls: structuredClone(source.record.controls) } : {}),
      ...(worktree ? { worktree } : {}),
      ...(space ? { space } : {})
    })
    ds.forkDiscussionFolder(this.options.conversationsDir, conversation.record, workspace)
    this.activeId = conversation.record.id
    this.ensureLive(conversation)
    this.emitList()

    // Le tour part sans être attendu : l'interface affiche la branche tout de suite.
    void this.prompt(conversation.record.id, prepared.text, prepared.attachments, {
      context: prepared.context
    }).catch((error: unknown) => {
      this.onEvent(conversation, {
        type: 'notice',
        level: 'error',
        message: messageOf(error)
      })
    })
    return this.view(conversation.record.id)
  }

  /** Retire un message de la file d'attente (fiche 020) et le rend à la zone de saisie. */
  unqueue(id: string, messageId: string, edit = false): QueuedMessage {
    const host = this.get(id).host
    if (!host) throw new Error(t('conversations.error.queuedMissing'))
    return host.unqueue(messageId, edit)
  }

  /** Envoie la file d'attente tout de suite (interrompt la réponse en cours). */
  sendNow(id: string, messageId: string): Promise<void> {
    const host = this.interrupting(id)
    if (!host) throw new Error(t('conversations.error.queuedMissing'))
    return host.sendNow(messageId)
  }

  cancel(id: string): Promise<void> {
    return this.interrupting(id, true)?.cancel() ?? Promise.resolve()
  }

  /** L'utilisateur arrête la réponse : un outil qui échoue ensuite est interrompu (fiche 126). */
  private interrupting(id: string, stop = false): AgentHost | undefined {
    const conversation = this.get(id)
    const busy = conversation.host?.snapshot().status === 'busy'
    if (busy) this.onEvent(conversation, { type: 'cancel-requested' })
    // « Arrêter » sans tour en cours, message en route (démarrage, dossier) ou fille qui démarre
    // avant que sa consigne parte (modèle, worktree) : l'arrêt le suit (fiche 278), sinon il serait
    // perdu et le tour irait à son terme.
    else if (stop) this.sendOrder.stopPending(id, !!conversation.startingHeld)
    return conversation.host
  }

  /** « Réessayer » un tour après une panne réseau ou une limite de débit (fiche 142). */
  retryTurn(id: string): void {
    this.liveHost(id).retryTurn()
  }

  /**
   * Relance automatique sans rien perdre possible maintenant (skills Office, fiche 296) : agent
   * prêt, aucun message en préparation, fin de tour finie, file d'attente vide (`restartable`).
   */
  restartable = (id: string): boolean => !!this.conversations.get(id)?.host?.restartable

  /** « Relancer » après une panne : même session, fil de l'app gardé tel quel. */
  async restart(id: string): Promise<void> {
    const conversation = this.get(id)
    // La file d'attente passe au nouvel hôte (fiche 043) ; elle repart à la demande de l'utilisateur.
    const old = conversation.host
    const queued = old?.takeQueued() ?? []
    conversation.host = undefined
    // Avant le premier message, la session rouverte est neuve : l'ancienne, vide, est supprimée.
    if (old && conversation.draft) trackDraftDrop(this.dropping, old, AGENT_DELETE_TIMEOUT_MS)
    else old?.stop()
    const host = this.ensureLive(conversation, { keepTranscript: true })
    if (queued.length > 0) host.restoreQueued(queued)
    await host.start()
  }

  /**
   * Annule une modification de l'agent (fiche 021, levée par la 043) : le fichier revient à son
   * état d'avant la conversation si rien ne l'a modifié depuis ; sinon il n'est pas touché. Le fil
   * le dit dans les deux cas.
   */
  async revertFile(id: string, path: string): Promise<RevertOutcome> {
    const conversation = this.get(id)
    const { outcome, notice } = await revertChange(
      this.transcriptOf(conversation).items,
      path,
      conversation.record.workspace
    )
    this.onEvent(conversation, { type: 'notice', ...notice })
    return outcome
  }

  respondPermission(id: string, requestId: string, optionId: string | null): void {
    this.liveHost(id).respondPermission(requestId, optionId)
  }

  respondElicitation(id: string, requestId: string, answer: ElicitationAnswer): void {
    this.liveHost(id).respondElicitation(requestId, answer)
  }

  /** Connexion demandée par l'agent (ex. SSO de Bob). */
  authenticate(id: string, methodId: string): Promise<void> {
    return this.liveHost(id).authenticate(methodId)
  }

  /** Réponse à la carte « limite d'étapes » (fiche 209). */
  answerTurnLimit(id: string, itemId: number, answer: TurnLimitAnswer): Promise<void> {
    return answerTurnLimit(this, (how) => this.liveHost(id).afterTurnLimit(how), id, itemId, answer)
  }

  /** Réessaie d'ouvrir la session (ex. dossier approuvé entre-temps dans Bob). */
  retrySession(id: string): Promise<void> {
    return this.liveHost(id).retrySession()
  }

  /** Confiance ponctuelle au dossier (`--trust`), pour cette conversation seulement. */
  trustForSession(id: string): Promise<void> {
    return this.liveHost(id).trustForSession()
  }

  /** Profil d'agent d'une conversation (absent si la conversation ou le profil n'existe plus). */
  profileOf(id: string): AgentProfile | undefined {
    return this.options.profiles.find((p) => p.id === this.conversations.get(id)?.record.profileId)
  }

  /**
   * Dossier de travail d'une conversation (terminal, fichiers, git) ; refusé sans dossier choisi
   * (fiche 093) : rien ne doit partir du dossier courant du processus.
   */
  workspaceOf(id: string): string {
    const { workspace } = this.get(id).record
    if (!hasFolder(workspace)) throw new Error(t('conversations.error.noFolder'))
    return workspace
  }

  /** Lecture en tâche de fond du dossier : `none` tant qu'aucun n'est choisi, sans erreur. */
  readFolder<T>(id: string, read: (folder: string) => T | Promise<T>, none: T): Promise<T> {
    const { workspace } = this.get(id).record
    return Promise.resolve(hasFolder(workspace) ? read(workspace) : none)
  }

  /** Outils de Bobine, par famille (Réglages › Serveurs MCP, fiches 099 et 109). */
  appToolsCatalog(): AppToolFamily[] {
    return appToolsCatalog(this.options.toolModules ?? [], this.settings.appToolsOff())
  }

  /** Outils de Bobine que reçoit la conversation : ceux de sa session, sinon ceux de son dossier. */
  appToolNames(id: string): ConversationAppTools {
    const { host, record } = this.get(id)
    return conversationAppTools(this.toolModules, record.workspace, id, host?.appToolNames)
  }

  /**
   * Change un réglage et le mémorise pour ce profil (appliqué aux nouvelles conversations) ; la
   * conversation garde le sien, relevé avec sa session (fiche 256).
   */
  async setControl(
    id: string,
    controlId: string,
    value: ControlValue,
    { remember = true }: { remember?: boolean } = {}
  ): Promise<void> {
    const conversation = this.get(id)
    if (!conversation.host) throw new Error(t('conversations.error.noLiveAgent'))
    await conversation.host.setControl(controlId, value)
    // Mode d'un rôle, modèle d'une fille (fiche 223) : pour cette conversation seulement.
    if (remember) this.settings.rememberControl(conversation.record.profileId, controlId, value)
  }

  rename(id: string, title: string): void {
    const clean = title.trim().slice(0, 200)
    if (!clean) throw new Error(t('conversations.error.emptyTitle'))
    const renamed: Partial<ConversationRecord> = { title: clean, titleSource: 'user' }
    this.updateRecord(id, (record) => Object.assign(record, renamed))
  }

  /**
   * Change la fiche d'une conversation, enregistrée (sauf conversation vide, gardée en mémoire)
   * puis la liste prévenue. `change` reçoit le statut de son agent (`undefined` sans agent), qu'il
   * rend ; une erreur levée par `change` laisse tout tel quel, `false` rendu aussi (rien changé :
   * rien d'écrit ni de prévenu, une simple lecture — fiche 290).
   */
  updateRecord(
    id: string,
    change: (record: ConversationRecord, status: AgentStatus | undefined) => unknown
  ): AgentStatus | undefined {
    const conversation = this.get(id)
    const status = conversation.host?.snapshot().status
    if (change(conversation.record, status) === false) return status
    if (!conversation.draft) this.saveIndex()
    this.emitList()
    return status
  }

  /**
   * Brouillon gardé dans l'historique sans rien envoyer à l'agent : un `@rôle` tapé en premier
   * message y rattache ses filles (fiche 223). Titre tiré de la demande.
   */
  keepDraft(id: string, text: string): void {
    if (this.get(id).draft) this.enterHistory(this.get(id), text, [])
  }

  /** Un brouillon entre dans l'historique, titré d'après son premier message. */
  private enterHistory(conversation: Conversation, text: string, files: PromptAttachment[]): void {
    conversation.draft = false
    const title = titleFrom(text || files.map(attachmentName).join(', '))
    Object.assign(conversation.record, { title, titleSource: 'message' })
    conversation.record.sessionId = conversation.host?.currentSessionId
    this.touch(conversation)
    this.emitList()
  }

  /**
   * Supprime une conversation. `fromAgent` (par défaut) : la session est aussi supprimée de
   * l'historique de l'agent (`session/delete`, s'il l'annonce) ; un agent arrêté est démarré
   * brièvement pour cela.
   */
  async delete(
    id: string,
    options: { fromAgent?: boolean; removeWorktree?: boolean; deletedWith?: string } = {}
  ): Promise<ConversationsState> {
    // Lecture seule (fiche 196) : refusé avant tout (rien chez l'agent, worktree gardé).
    this.trashed.writable()
    const conversation = this.get(id)
    const { sessionId } = conversation.record
    const asked = options.fromAgent !== false && !!sessionId && !conversation.draft
    const agentDeleted =
      asked &&
      (await deleteAtAgent(
        () =>
          conversation.host ??
          (this.retired(conversation) ? undefined : this.ensureLive(conversation))
      ))
    conversation.host?.stop()
    // Worktree supprimé à la demande, une fois l'agent arrêté (il y travaillait).
    const { worktree } = conversation.record
    if (
      options.removeWorktree &&
      worktree &&
      this.options.worktrees &&
      !sharesWorktree(conversation, this.conversations.values())
    ) {
      await this.options.worktrees.remove(worktree, { force: true }).catch((error: unknown) => {
        log.warn('Worktree non supprimé :', error)
      })
    }
    this.conversations.delete(id)
    this.beside.delete(id)
    this.options.onDeleted?.(id)
    for (const listener of [...this.listeners]) listener.deleted?.(id)
    // Corbeille (fiche 196) : plus aucune écriture du fil, celles en vol finies, puis il y part.
    if (!conversation.draft) await this.trashed.put(conversation, agentDeleted, options.deletedWith)
    this.contentSearch.forget(id)
    this.saveIndex()
    if (id === this.activeId) this.replaceActive(conversation.record, true)
    this.emitList()
    return this.state()
  }

  /** Descendance d'une conversation (fiche 228), des plus profondes aux plus proches, archivées comprises. */
  family(id: string): FamilyMember[] {
    return descendants(
      [...this.conversations.values()].map((c) => c.record),
      id
    ).map(memberOf)
  }

  /**
   * Archive une conversation (hors des « Récents », son agent est arrêté) ou la ressort. La
   * conversation affichée archivée laisse place à une nouvelle conversation.
   */
  setArchived(id: string, archived: boolean): ConversationsState {
    if (this.get(id).draft) return this.state()
    // Sa descendance suit (fiche 228) : archivée avec elle, ressortie si elle l'a été avec elle.
    const records = [...this.conversations.values()].map((c) => c.record)
    const members = archiveMembers(records, id, archived).map((r) => this.get(r.id))
    const busy = archived && members.find((c) => c.snapshot?.status === 'busy')
    if (busy) throw new Error(busyArchiveError(busy.record, id))
    for (const member of members) this.archiveOne(member, archived, id)
    this.indexChanged()
    this.releaseTranscripts()
    return this.state()
  }

  /** Épingle une conversation en tête de la barre latérale, ou la détache. */
  setPinned(id: string, pinned: boolean): void {
    if (this.get(id).draft) return
    this.updateRecord(id, (record) => (pinned ? (record.pinned = true) : delete record.pinned))
  }

  /**
   * Recherche dans le contenu des conversations (messages de l'utilisateur et de l'agent), des plus
   * récentes aux plus anciennes ; tous les mots, sans casse ni accents. Ne charge aucun fil : ceux
   * qui ne sont pas en mémoire sont lus sur le disque sans être gardés (fiche 046).
   */
  search(query: string): Promise<ContentHit[]> {
    return this.contentSearch.searchConversations(this.conversations.values(), query)
  }

  /** Conversations de l'historique dont le fil est en mémoire (tests). */
  loadedTranscripts(): string[] {
    return [...this.conversations.values()]
      .filter((c) => !c.draft && c.transcript)
      .map((c) => c.record.id)
  }

  /**
   * Sort une conversation de la corbeille (fiche 196). Sa session supprimée chez l'agent : elle
   * continuera dans une session neuve, et son fil le dit.
   */
  restoreFromTrash(id: string): ConversationsState {
    // Lecture seule : la corbeille refuse elle-même (`ConversationTrash`).
    if (this.conversations.has(id)) throw new Error(t('profile.trash.alreadyThere'))
    // Sa descendance supprimée avec elle revient avec elle (fiche 228). `eventSeq` : voir le champ.
    const label = (profileId: string) => this.profileOrDefault(profileId).label
    const back = this.trashed.restoreFamily(id, label, this.conversations, this.eventSeq)
    for (const { conversation, notice } of back) if (notice) this.onEvent(conversation, notice)
    this.indexChanged()
    return this.state()
  }

  /** Arrête tous les agents (fermeture de l'app) et écrit les fils en attente. */
  stopAll(): void {
    for (const listener of [...this.listeners]) listener.stopped?.()
    this.writer.cancelPending()
    for (const conversation of this.conversations.values()) {
      // Pour de bon : un travail commencé avant (premier message d'une fille ou d'un relecteur
      // qui attendait son agent) ne le relance pas ensuite.
      conversation.host?.stop({ forGood: true })
      // Plus de boucle d'évènements après : écriture synchrone.
      this.flush(conversation, { sync: true })
      // Conversation en worktree jamais commencée : son worktree ne doit pas survivre à l'app.
      const { worktree } = conversation.record
      if (conversation.draft && worktree) this.options.worktrees?.removeIfUntouchedSync(worktree)
    }
  }

  /**
   * Des conversations vides ont une session chez leur agent (ou en ouvrent une), ou une session de
   * conversation vide quittée est en cours de suppression.
   */
  hasDraftSessions(): boolean {
    return draftSessionsOpen(this.conversations.values(), this.dropping)
  }

  /**
   * Avant de quitter : la session de chaque conversation vide est supprimée chez son agent (voir
   * `dropDraftSession`), dans la limite de `timeoutMs` en tout.
   */
  dropDraftSessions(timeoutMs: number): Promise<void> {
    return dropAllDraftSessions(this.conversations.values(), this.dropping, timeoutMs)
  }

  /** Avis montré dans la conversation de l'accueil au lancement (avant `startActive`). */
  addStartupNotice(message: Message): void {
    this.pendingNotices.push(message)
  }

  /**
   * Démarre l'agent de la conversation active (au lancement de l'app). `agent` faux : un dossier
   * est demandé au lancement (`bobine <dossier>`), la conversation affichée sera une autre ; son
   * agent ne démarre pas pour rien (fiche 272, recette). Les avis du lancement sont posés.
   */
  async startActive(agent = true): Promise<ConversationView> {
    const conversation = this.get(this.activeId)
    for (const message of this.pendingNotices.splice(0)) {
      this.onEvent(conversation, { type: 'notice', level: 'warning', message })
    }
    // Pas de dossier choisi : l'agent attend ce choix (fiche 093).
    if (agent && this.startable(conversation)) await this.ensureLive(conversation).start()
    return this.view(this.activeId)
  }

  /* ---------- Interne ---------- */

  private get(id: string): Conversation {
    const conversation = this.conversations.get(id)
    if (!conversation) throw new Error(t('conversations.error.unknown', { id }))
    return conversation
  }

  private liveHost(id: string): AgentHost {
    const host = this.get(id).host
    if (!host) throw new Error(t('conversations.error.noLiveAgent'))
    return host
  }

  /** Profil demandé par son identifiant ; erreur s'il n'est pas (ou plus) proposé. */
  private profileById(id: string): AgentProfile {
    const profile = this.options.profiles.find((p) => p.id === id)
    if (!profile) throw new Error(t('conversations.error.unknownAgent', { agent: id }))
    return profile
  }

  private profileOrDefault(id: string | undefined): AgentProfile {
    return profileOrDefault(this.options.profiles, id, this.options.pathEnv())
  }

  /** Brouillon dans un nouveau worktree depuis le dossier de `fromId`, son agent ou `profileId`. */
  private async inNewWorktree(from: Origin, profileId?: string): Promise<Conversation> {
    const worktrees = this.options.worktrees
    if (!worktrees) throw new Error(t('conversations.error.noWorktrees'))
    const profile = profileId ? this.profileById(profileId) : this.profileOrDefault(from.profileId)
    const { workspace, ...worktree } = await worktrees.create(from.workspace)
    const conversation = this.createDraft(profile.id, workspace)
    conversation.record.worktree = worktree
    // Départ explicite (fiche 110) : d'où part le worktree, et ce qui n'y est pas.
    this.onEvent(conversation, worktreeStartEvent(worktree))
    return conversation
  }

  /**
   * Dossier par défaut, d'où repartir quand celui d'une nouvelle conversation a disparu ; jamais
   * un dossier récent pris au hasard (un autre projet) : sinon, l'app demande le dossier.
   */
  private fallbackFolders(): (string | undefined)[] {
    return [this.settings.current.newConversation?.workspace, this.options.defaultWorkspace]
  }

  /**
   * Brouillon qui remplace l'active supprimée (`gone`) ou archivée : même agent, même espace ; dans
   * l'espace Code, même dossier (le dépôt principal pour un worktree supprimé, fiche 036).
   */
  private replaceActive(record: ConversationRecord, gone: boolean): void {
    // Une fille rangée (« Nettoyer », archivée, supprimée) : sa conversation d'origine (E3).
    const mother = shownMother(record, (id) => this.conversations.get(id))
    if (mother) return void this.select(mother)
    const profileId = this.profileOrDefault(record.profileId).id
    const draft =
      record.space === 'discussion'
        ? this.adopt(ds.discussionDraft(profileId, this.options.conversationsDir))
        : this.createDraft(profileId, ds.nextFolder(record, gone, this.options.defaultWorkspace))
    this.activeId = draft.record.id
    if (this.startable(draft)) this.ensureLive(draft)
  }

  /** Brouillon tenu par le gestionnaire. */
  private adopt(record: ConversationRecord): Conversation {
    const conversation = draftConversation(record)
    this.conversations.set(record.id, conversation)
    return conversation
  }

  private createDraft(profileId: string, wanted: string): Conversation {
    const { workspace, gone } = usableFolder(wanted, this.fallbackFolders())
    const conversation = this.adopt(draftRecord(profileId, workspace, t('conversations.newTitle')))
    this.awaitsFolder(conversation)
    const message = gone && folderGoneMessage(gone, workspace)
    if (message) this.onEvent(conversation, { type: 'notice', level: 'warning', message })
    return conversation
  }

  private discard(conversation: Conversation): void {
    const { conversations, dropping, options } = this
    const { worktrees, conversationsDir } = options
    discardDraft(conversation, { conversations, dropping, worktrees, conversationsDir })
  }

  /** Agent vivant pour cette conversation (créé si besoin), puis éviction des plus anciens. */
  /**
   * Conversation dont l'agent n'est plus proposé (profil retiré, ex. Codex) : jamais rouverte avec un
   * autre agent, mais affichée en lecture seule.
   */
  private retired(conversation: Conversation): boolean {
    const { profileId, workspace } = conversation.record
    if (this.options.profiles.some((p) => p.id === profileId)) return false
    conversation.snapshot = retiredSnapshot(profileId, workspace)
    return true
  }

  /** Conversation sans dossier (fiche 093) : pas d'agent, la carte « Choisissez le dossier… ». */
  private awaitsFolder(conversation: Conversation): boolean {
    const { profileId, workspace } = conversation.record
    if (hasFolder(workspace)) return false
    conversation.snapshot = folderNeededSnapshot(this.profileOrDefault(profileId))
    return true
  }

  /** Son agent peut démarrer : profil encore proposé, dossier choisi. */
  private startable(conversation: Conversation): boolean {
    return !this.retired(conversation) && !this.awaitsFolder(conversation)
  }

  private ensureLive(
    conversation: Conversation,
    options: { keepTranscript?: boolean } = {}
  ): AgentHost {
    conversation.lastUsed = Date.now()
    if (!conversation.host) {
      if (this.retired(conversation)) {
        throw new Error(t('conversations.retired.error', { agent: conversation.record.profileId }))
      }
      if (this.awaitsFolder(conversation)) throw new Error(t('conversations.error.noFolder'))
      const profile = this.profileOrDefault(conversation.record.profileId)
      const { sessionId } = conversation.record
      const host: AgentHost = new AgentHost(
        hostOptions({
          profile,
          record: conversation.record,
          // Modules d’outils sans les familles coupées par l’utilisateur (fiche 109).
          app: { ...this.options, toolModules: this.toolModules },
          settings: this.settings,
          works: this.subagentWorks,
          items: () => this.transcriptOf(conversation).items,
          exists: (id) => this.conversations.has(id), // travail à la corbeille : fiche 272
          reopen: reopenOf(
            sessionId,
            conversation.draft,
            !!options.keepTranscript || this.transcriptOf(conversation).items.length > 0
          ),
          // Un hôte remplacé ou arrêté ne doit plus rien émettre.
          emit: (event) => {
            if (conversation.host === host) this.onEvent(conversation, event)
          }
        })
      )
      conversation.host = host
      void host.start()
      // Jamais elle-même : son agent vient de démarrer (une fille lancée en arrière-plan, fiche 097).
      this.evict(conversation)
    }
    return conversation.host
  }

  /** Agents vivants au plus : celui imposé au lancement, sinon le réglage (fiche 102). */
  private liveLimit(): number {
    return this.options.maxLive ?? this.settings.preferences().maxLive
  }

  /**
   * Met en veille les agents en trop (fiche 043), jamais une conversation gardée ; rend s'il y en a.
   * `only` : l'agent de cette conversation seulement, s'il n'est pas gardé (`releaseIdle`).
   */
  private evict(starting?: Conversation, only?: string): boolean {
    const live = [...this.conversations.values()].filter((c) => c.host)
    const max = only ? live.length - 1 : this.liveLimit()
    const stopped = agentsToStop(live, max, (conversation) => {
      const id = conversation.record.id
      if (id === this.activeId || this.beside.has(id) || (only && id !== only)) return true
      if (conversation.snapshot?.status === 'busy' || conversation === starting) return true
      return this.options.keepLive?.(id) ?? false
    })
    for (const conversation of stopped) {
      releaseAgent(conversation)
      this.options.onReleased?.(conversation.record.id, 'evicted')
    }
    this.releaseTranscripts()
    return stopped.length > 0
  }

  /**
   * Libère les fils dont rien n'a besoin (fiche 046) : conversation ni affichée, ni rattachée à un
   * agent, et fil à jour sur le disque (aucune écriture prévue, en cours ou en échec). Les
   * `maxIdleTranscripts` lus le plus récemment restent en mémoire ; les autres seront relus à la
   * demande.
   */
  private releaseTranscripts(): void {
    const max = this.options.maxIdleTranscripts ?? MAX_IDLE_TRANSCRIPTS
    const shown = new Set(this.shownIds())
    const idle = [...this.conversations.values()]
      .filter((c) => c.transcript && !c.draft && !c.host && !shown.has(c.record.id))
      .sort((a, b) => b.readAt - a.readAt)
    for (const conversation of idle.slice(max)) {
      if (this.writer.idle(conversation.record.id)) conversation.transcript = undefined
    }
  }

  private onEvent(conversation: Conversation, event: AgentEvent): void {
    conversation.transcript = reduceTranscript(this.transcriptOf(conversation), event)
    let listChanged = this.syncUsage(conversation)

    if (event.type === 'status') {
      const before = conversation.snapshot?.status
      conversation.snapshot = event.snapshot
      this.settings.noteModels(conversation.record.profileId, event.snapshot.controls)
      // L'identifiant de session est connu une fois la session ouverte ; ses réglages, relevés à
      // chaque état stable, sont réappliqués à la réouverture de la conversation (fiche 256).
      if (noteSession(conversation, conversation.host?.currentSessionId, event.snapshot)) {
        this.saveIndex()
      }
      listChanged = before !== event.snapshot.status
      if (listChanged) warnIfStopped(conversation.record, event.snapshot)
    }
    // Tour réussi : son modèle entre dans les récents du profil, jamais au seul choix (E7).
    if (event.type === 'turn-end' && event.stopReason !== 'cancelled' && conversation.snapshot)
      this.settings.noteModels(conversation.record.profileId, conversation.snapshot.controls, true)
    if (event.type === 'turn-error')
      log.warn('Tour en échec :', conversation.record.id, event.message)
    // Cartes de mémoire en attente ; tour arrêté par ■, gardé au redémarrage (fiches 182, 258).
    if (noteRecordChanges(conversation, event)) {
      listChanged = true
      if (!conversation.draft) this.saveIndex()
    }
    const proposed = proposedTitle(conversation.record, event, conversation.transcript)
    if (proposed) {
      conversation.record.title = proposed
      conversation.record.titleSource = 'agent'
      listChanged = true
    }
    if (!conversation.draft) {
      // Travail après le tour (fiche 255) : la ligne passe « en cours », puis revient.
      if (['user-message', 'turn-end', 'background-work'].includes(event.type)) {
        this.touch(conversation)
        listChanged = true
      }
      this.scheduleSave(conversation, event.type === 'turn-end' || event.type === 'turn-error')
    }

    conversation.seq = ++this.eventSeq
    const payload = { conversationId: conversation.record.id, event, seq: conversation.seq }
    // Le renderer puis chaque abonné ; un abonné qui lève ne prive pas les suivants (fiche 263).
    notifyAll(this.options.emit, this.listeners, payload)
    if (listChanged) this.emitList()
  }

  /**
   * Résumé de consommation de l'index (fiche 109), recalculé depuis le fil ; écrit s'il a changé.
   * Vrai si la liste est à renvoyer.
   */
  private syncUsage(conversation: Conversation): boolean {
    if (!syncDigest(conversation.record, conversation.transcript?.usage)) return false
    if (!conversation.draft) this.saveIndex()
    return true
  }

  /** Résumés d'avant la fiche 266 complétés depuis leur fil (`free-digests.ts`) ; rend leur nombre. */
  settleFreeDigests(): Promise<number> {
    return settleFreeDigests(this.conversations.values(), this.store, () => this.indexChanged())
  }

  private touch(conversation: Conversation): void {
    conversation.record.updatedAt = new Date().toISOString()
    this.saveIndex()
  }

  /** Écrit le fil tout de suite (fin de tour) ou un peu plus tard (pendant le streaming). */
  private scheduleSave(conversation: Conversation, now: boolean): void {
    this.writer.transcript(conversation.record.id, () => this.saveable(conversation), now)
  }

  private flush(conversation: Conversation, options: { sync?: boolean } = {}): void {
    const transcript = this.saveable(conversation)
    if (transcript) this.writer.transcript(conversation.record.id, () => transcript, true, options)
  }

  /**
   * Fil à écrire, sauf brouillon, conversation supprimée entre-temps, ou fil jamais chargé (il est
   * intact sur le disque).
   */
  private saveable(conversation: Conversation): TranscriptState | undefined {
    if (conversation.draft || !this.conversations.has(conversation.record.id)) return undefined
    return conversation.transcript
  }

  /** Attend les écritures asynchrones en cours (tests). */
  settled = (): Promise<void> => this.writer.settled()

  /**
   * Fil de la conversation, lu du disque à la première demande. Un fichier abîmé est mis de côté
   * (jamais écrasé) et la conversation le dit, puis repart vide.
   */
  private transcriptOf(conversation: Conversation): TranscriptState {
    conversation.readAt = Date.now()
    if (conversation.transcript) return conversation.transcript
    const before = this.store.damaged.length
    const loaded = this.store.loadTranscript(conversation.record.id)
    // Tel que sur le disque : pas réécrit en quittant s'il ne change pas (fiche 253).
    if (loaded) this.writer.loaded(conversation.record.id, loaded)
    conversation.transcript = settleTranscript(loaded ?? emptyTranscript)
    // Conversation d'avant la fiche 109 : son résumé vient du fil, à sa première lecture.
    if (this.syncUsage(conversation)) this.emitList()
    // Fil illisible mis de côté ; tour de table d'avant un redémarrage, réglé (fiche 285).
    for (const event of loadedEvents(conversation, this.store.damaged.slice(before), this.options))
      this.onEvent(conversation, event)
    // Un fil de plus en mémoire : les plus anciens dont rien n'a besoin laissent la place.
    const transcript = conversation.transcript
    this.releaseTranscripts()
    return transcript
  }

  private indexChanged(): void {
    this.saveIndex()
    this.emitList()
  }

  private saveIndex(): void {
    this.writer.index([...this.conversations.values()].filter((c) => !c.draft).map((c) => c.record))
  }

  /** Archive une conversation (agent arrêté), ou la ressort ; `top` : celle que l'on archive. */
  private archiveOne(conversation: Conversation, archived: boolean, top: string): void {
    const { record } = conversation
    delete record.archivedWith
    if (!archived) return void delete record.archived
    record.archived = true
    if (record.id !== top) record.archivedWith = top
    delete record.pinned
    releaseAgent(conversation)
    this.options.onReleased?.(record.id, 'archived')
    this.beside.delete(record.id)
    if (record.id === this.activeId) this.replaceActive(record, false)
  }

  private summary(conversation: Conversation): ConversationSummary {
    const seen = this.settings.current.agentsSeen
    return summaryOf(conversation, this.options.profiles, (id) => this.conversations.get(id), seen)
  }

  private emitList(): void {
    // Retenue pour le lancement suivant (fiche 243) : écrite si elle change.
    this.settings.rememberShown(shownToRemember(this.conversations.get(this.activeId)))
    const state = this.state()
    this.options.emitList?.(state)
    for (const listener of [...this.listeners]) listener.list?.(state)
  }
}

export type { ConversationListeners } from './conversation'
