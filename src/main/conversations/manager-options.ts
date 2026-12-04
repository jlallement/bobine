/**
 * Options du gestionnaire de conversations (`ConversationManager`) : sorties de `manager.ts` pour
 * lui faire de la place (fiche 303). Types seulement.
 */
import type { AgentEvent, ConversationEvent, ConversationsState, NoticeLink } from '@shared/agent'
import type { Message } from '@shared/i18n/message'
import type { ApprovalsView } from '@shared/approvals'
import type { ContextSource } from '@shared/context-mentions'
import type { QuickEntryStatus } from '@shared/quick-entry'
import type { TranscriptItem } from '@shared/transcript'
import type { ApiKeyStore } from '../agent-config/api-keys'
import type { ExclusionSource } from '../agent/adapters'
import type { AgentHostOptions } from '../agent/agent-host'
import type { AgentProfile } from '../agent/profiles'
import type { Worktrees } from '../changes/worktrees'
import type { RoleLibrary } from '../roles/library'
import type { SettingsStore } from '../settings-store'
import type { HistoryWriter } from './history-writer'
import type { ConversationStore } from './store'
import type { ConversationTrash } from './trash'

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
  /** Attente d'une réponse à `ask_user` (raccourcie en test, sinon 45 s). */
  askUserWaitMs?: AgentHostOptions['askUserWaitMs']
  /** Relectures des sous-agents en arrière-plan (raccourcies en test, sinon `FOLLOW_MS`). */
  subagentFollowMs?: AgentHostOptions['subagentFollowMs']
  /** Mémoire commune (fiche 182) : index joint au début de chaque session qui a reçu `remember`. */
  memory?: Pick<import('../memory/service').MemoryService, 'sessionContext'>
  /** Skills Office de la Discussion (fiche 296) : posés et vérifiés avant chaque lancement. */
  officeSkills?: Pick<import('../office-skills/service').OfficeSkills, 'prepare'>
  /** Conversation supprimée (pour libérer ce qui lui est attaché : page du navigateur…). */
  onDeleted?: (id: string) => void
  /**
   * Un retour après coup sans conversation où se poser (fiche 316) : avis en haut de la fenêtre
   * (`AppAlerts.notice`), avec la section des Réglages à ouvrir.
   */
  appNotice?: (message: Message, link?: NoticeLink) => void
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
