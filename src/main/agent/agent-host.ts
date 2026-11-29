/**
 * AgentHost : cycle de vie d'un agent ACP (processus + connexion + session) côté main process.
 * N'importe pas `electron` : testable sous Vitest contre l'agent factice.
 */
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { homedir } from 'node:os'
import { client, methods, ndJsonStream } from '../../shared/acp-sdk.mts'
import type {
  ClientConnection,
  ContentBlock,
  InitializeResponse,
  McpServer,
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionConfigOption,
  SessionModeState,
  SessionNotification,
  SessionUpdate
} from '../../shared/acp-sdk.mts'
import type {
  AgentBlocker,
  AgentCommand,
  ApiKeyInfo,
  AgentEvent,
  AgentSnapshot,
  AgentStatus,
  ControlValue,
  ElicitationAnswer,
  QueuedMessage,
  TerminalStep
} from '@shared/agent'
import type { PromptAttachment, PromptCapabilities } from '@shared/attachments'
import type { ContextSource } from '@shared/context-mentions'
import type { TranscriptItem } from '@shared/transcript'
import type { Handover } from '@shared/handover'
import { rememberableTool } from '@shared/permissions'
import { appToolsServers, type AppToolModule } from '../mcp/tools'
import type { EnvChanges } from '../agent-config/api-keys'
import type { NetworkSource } from '../agent-config/network-env'
import type { NetworkWatch } from '../network-watch'
import { log, type LogScope } from '../log'
import { formatDuration, hostScope, scopeText } from './acp-log'
import { TurnQuiet, watchSilence } from './silence-watch'
import type { ChildSession, SubagentStream } from './adapters'
import { launchAgent, launchInputs, turnErrorMessage, type AgentProcess } from './agent-process'
import { agentInfo } from './agent-info'
import { AppToolsBridge } from './app-tools-bridge'
import { AppToolsEndpoint, type AppToolsEndpointOptions } from './app-tools-endpoint'
import { announcementOf, type AgentAnnouncement } from './capabilities'
import { AgentIncompatible, refuseIncompatible } from './version-check'
import {
  applyInitialSettings,
  settingsOf,
  raceControl,
  openWithStartMode,
  opensSession,
  sendControl
} from './initial-controls'
import { MessageQueue } from './message-queue'
import { PendingRequests } from './pending-requests'
import { askReadOnly, automaticAnswer, hostRules, withKnownLocations } from './permission-answers'
import { permissionRisks } from './permission-risk'
import { errorMessage, isDirectory, killTree, race, settleNotifications } from './process-utils'
import { StopWatch } from './stop-watch'
import type { SessionDirectories } from './additional-directories'
import { buildPrompt, sessionContextOf, withContext, type SessionContext } from './prompt-content'
import { CHILDREN_REQUEST, originContext, type MessageOrigin } from '@shared/children'
import type { AgentProfile } from './profiles'
import { markRefused, noteAnswered, type RefusedModelsOfProfile } from './refused-models'
import { buildControls, isValidValue, MODE_CONTROL_ID, sessionChoices } from './session-controls'
import { routeUpdate, speaks } from './session-updates'
import { SessionCost } from './session-cost'
import { ReplayBuffer } from './replay-buffer'
import { SubagentTracker, subagentTrackerOptions } from './subagent-tracker'
import { ProfileUpdates } from './profile-updates'
import { compactCommandOf, isCompactionRequest } from './compaction'
import { TurnRetry } from './turn-retry'
import { TurnLimitWatch } from './turn-limit'
import {
  NO_SESSION_SUPPORT,
  initializeParams,
  authMethodsOf,
  promptCapabilitiesOf,
  sessionSupportOf,
  type SessionSupport
} from './announced'
import { sessionBlocker } from './session-blocker'
import { TurnAuth, authExpiredNotice, turnAuthBlocker, type BlockedTurn } from './turn-auth'
import { t } from 'i18next'

export interface AgentHostOptions {
  profile: AgentProfile
  /** Dossier de travail de la session (`cwd` de `session/new`). */
  workspace: string
  /** Autres dossiers de la conversation (fiche 179) : à l'ouverture de session, puis au message. */
  directories?: SessionDirectories
  emit: (event: AgentEvent) => void
  clientVersion?: string
  /** Ouvre un lien dans le navigateur système (élicitation en mode URL). */
  openExternal?: (url: string) => void
  /**
   * Réglages à appliquer à l'ouverture d'une session, relus à chaque ouverture (fiche 256) :
   * `reopened` quand c'est la session rouverte elle-même, `new` pour une session neuve.
   */
  initialControls?: (session: 'new' | 'reopened') => Record<string, ControlValue> | undefined
  /**
   * Réglage que l'agent ne propose plus (fiche 266, D32) : nom retenu de la valeur, et valeur à ne
   * plus renvoyer une fois l'avis donné (un seul avis par conversation).
   */
  controlNotices?: import('./initial-controls').ControlNotices
  /**
   * Session existante à rouvrir (conversation de l'historique) : `session/load` si l'agent sait la
   * rejouer, sinon `session/resume`, sinon une session neuve qui reçoit l'échange d'avant au
   * prochain message (ADR-0030). Absent : nouvelle session.
   */
  reopen?: {
    sessionId: string
    /**
     * Garder le fil de l'app tel quel (« Relancer » après une panne) : `session/resume` si l'agent
     * le permet, sinon `session/load` dont le rejeu est ignoré. Le fil de l'app contient aussi ce
     * que l'agent n'a pas enregistré (tour interrompu, avis de panne).
     */
    keepTranscript?: boolean
  }
  /** Serveur MCP de l'app qui fournit ses outils à l'agent (fiches 028, 029). */
  toolServer?: AppToolsEndpointOptions['server']
  /** Conversation servie par cet agent (outils de l'app : un navigateur par conversation…). */
  conversationId?: string
  /**
   * Partie d'une commande que les règles de l'agent refusent partout (fiche 215) : les outils de
   * l'app ne la lancent pas. Absent : agent sans règles d'approbation.
   */
  deniedCommand?: (command: string) => string | undefined
  /** Modules d'outils de l'app proposés en plus de `ask_user` (navigateur, simulateur…). */
  toolModules?: readonly AppToolModule[]
  /** Demander l'autorisation même pour les outils de l'app qui n'agissent que dans l'app. */
  confirmAppTools?: boolean
  /** Attente maximale d'une réponse à `ask_user` avant de laisser l'agent finir son tour. */
  askUserWaitMs?: number
  /**
   * Outils autorisés d'office pour cet agent (« Toujours autoriser » retenu par l'app, fiche 042) :
   * consultés à chaque demande, enrichis quand l'utilisateur choisit « Toujours autoriser ».
   */
  rememberedTools?: { has: (title: string) => boolean; add: (title: string) => void }
  /** Modèles refusés faute de connexion avec ce profil (fiche 210), partagés par ses hôtes. */
  refusedModels?: RefusedModelsOfProfile
  /**
   * Mode d'une nouvelle session (réglage « Nouvelle conversation ») : le mode plan de l'agent, ou
   * son mode de travail ; appliqué après les réglages initiaux.
   */
  initialMode?: 'plan' | 'execute'
  /**
   * Fille d'un rôle en lecture seule (fiche 223) : demandes d'écriture refusées d'office ;
   * `participant` (tour de table, fiche 285) : les commandes aussi.
   */
  readOnly?: boolean | 'participant'
  /** Tour d'une étape du tour de table en cours (synthèse, décision, fiche 285) : relu à chaque demande. */
  stepReadOnly?: () => boolean
  /** Discussion (fiche 224) : écritures accordées dans ce dossier, refusées ailleurs. */
  writeArea?: string
  /** Délais de démarrage et d'arrêt (remplaçables pour les tests) ; voir `TIMEOUTS`. */
  timeouts?: Partial<typeof TIMEOUTS>
  /**
   * Clés d'API enregistrées dans l'app (fiche 022) : variables posées ou retirées dans
   * l'environnement de l'agent, relues à chaque lancement.
   */
  credentials?: () => Promise<EnvChanges>
  /**
   * Juste avant chaque lancement de l'agent (fiche 296, Discussion) : prépare son dossier (skills
   * Office) et rend les variables ajoutées à son environnement (`PATH` des outils), sans secret.
   */
  beforeLaunch?: () => Promise<EnvChanges>
  /** État de la clé d'API de l'agent, proposée dans « Connexion requise » (sans sa valeur). */
  apiKeyInfo?: () => ApiKeyInfo | undefined
  /** Contenu de `@git-changes` / `@terminal` (fiche 057), lu à l'envoi du message. */
  contextText?: (source: ContextSource) => Promise<string>
  /**
   * Texte joint avant le prochain message envoyé, lu à l'envoi (file d'attente comprise) :
   * nouvelles des conversations filles (fiche 097).
   */
  /** `about` : travail visé par ce message (fiche 263). */
  extraContext?: (text: string, tools: readonly string[], about?: string) => string | undefined
  /**
   * Texte joint au premier message de chaque session ouverte (nouvelle, rouverte, après un
   * redémarrage) et après une compaction, d'après les outils de l'app qu'elle a reçus et le moment
   * (fiche 223) : ce que l'app offre (fiche 118), index de la mémoire (fiche 182, asynchrone).
   */
  sessionContext?: SessionContext
  /** Ce que l'agent annonce à `initialize` (fiche 054), à chaque démarrage. */
  onAnnounced?: (announcement: AgentAnnouncement) => void
  /**
   * Session d'essai du diagnostic (fiche 061) : `if-deletable`, pas de session si l'agent ne sait
   * pas la supprimer ensuite (elle resterait dans son historique) — prêt, sans session ; `never`
   * (profil jetable sur les vrais agents, fiche 242) : jamais de session, l'agent est initialisé.
   */
  newSession?: 'always' | 'if-deletable' | 'never'
  /** Relit la session d'un sous-agent (profil `subagentReplay`) : suit ceux en arrière-plan (fiche 122). */
  loadSubagentWork?: (sessionId: string) => Promise<TranscriptItem[]>
  /** Retour du réseau et sortie de veille : un tour en attente réessaie tout de suite (fiche 142). */
  network?: NetworkWatch
  /** Réseau d'entreprise d'un agent lancé maintenant, et ses changements (fiche 276). */
  networkNow?: NetworkSource
  /** Attentes avant chaque nouvelle tentative (remplaçables en test) ; voir `RETRY_DELAYS_MS`. */
  retryDelaysMs?: readonly number[]
  /** Attentes avant chaque relecture d'un sous-agent en arrière-plan (remplaçables en test) ; voir `FOLLOW_MS`. */
  subagentFollowMs?: readonly number[]
  /** Silence qui clôt le travail après le tour (remplaçable en test) ; voir `BACKGROUND_QUIET_MS`. */
  backgroundQuietMs?: number
}

/**
 * Délais au-delà desquels l'agent est considéré comme bloqué. Larges : Bob met quelques secondes à
 * démarrer, et rejouer une longue conversation (`session/load`) peut prendre du temps.
 */
/** Aucun agent lancé : rien ne peut le faire tomber. */
const NEVER = new Promise<never>(() => {})

export const TIMEOUTS = {
  /** Réponse à `initialize`. */
  initializeMs: 60_000,
  /** Réponse à `session/new`, `session/load` ou `session/resume`. */
  sessionMs: 120_000,
  /**
   * Réponse à `session/set_mode` ou `session/set_config_option` (fiche 253) : sans elle, un agent
   * vivant mais muet bloquait le démarrage et le sélecteur sans fin. Changer un réglage est
   * immédiat chez les agents connus ; 30 s laissent de la marge à un agent chargé.
   */
  controlMs: 30_000,
  /** Après « Stop », le tour doit se terminer dans ce délai ; sinon le processus est arrêté. */
  cancelGraceMs: 8_000,
  /**
   * Un message envoyé dès la relance attend au plus ce délai le rejeu de `session/load` (fil
   * gardé, fiche 121) ; au-delà, il part quand même.
   */
  replayWaitMs: 2_000
}

export interface PromptOptions {
  /** Texte envoyé à l'agent avant le message, sans apparaître dans le fil (branche, fiche 023). */
  context?: string
  /** Message d'une autre conversation, ou réveil de la mère (fiche 097). */
  from?: MessageOrigin
  /** `/split` (fiche 118) : demander de découper le message en conversations filles. */
  askChildren?: boolean
  /** Travail visé par ce message (fiche 263) : marqué dans le contexte joint (`extraContext`). */
  about?: string
  /**
   * Question d'un participant de tour de table (fiche 285) : lue seulement par la garde du plafond,
   * pour l'oublier si elle est retenue puis le tour arrêté, et la nommer sur la carte.
   */
  roundtableQuestion?: string
}

/** Session à rouvrir (option `reopen`). */
type Reopen = NonNullable<AgentHostOptions['reopen']>

/** Session ouverte, avec l'état que l'agent annonce (`session/new`, `load`, `resume`). */
interface OpenedSession {
  sessionId: string
  modes?: SessionModeState | null
  configOptions?: SessionConfigOption[] | null
}

export class AgentHost {
  private status: AgentStatus = 'idle'
  private detail: string | undefined
  private child: ChildProcessWithoutNullStreams | undefined
  private connection: ClientConnection | undefined
  private sessionId: string | undefined
  private starting: Promise<void> | undefined
  /** Lancement en cours (le temps de lire les clés d'API) ; retiré par `stop`. */
  private launchToken: object | undefined
  /** Arrêté pour de bon (`stop({ forGood: true })`) : `start` refusé. */
  private closed = false
  /** Processus de l'agent et son journal : fin de la sortie d'erreur, relevé ACP (fiche 080). */
  private launched: AgentProcess | undefined
  /** Silence, modèle injoignable et proxy de l'agent : les bandeaux du tour (fiches 194, 275). */
  private readonly quiet: TurnQuiet
  private readonly options: AgentHostOptions
  /** Autorisations, formulaires et questions en attente de l'utilisateur. */
  private readonly requests: PendingRequests
  /** Outils de l'app fournis à l'agent (fiches 028, 029). */
  private readonly appTools: AppToolsBridge
  private readonly appEndpoint: AppToolsEndpoint
  /** Sous-agents suivis en direct : durée, coût (fiche 053). */
  private readonly subagents: SubagentTracker
  /** Mises à jour remises en forme générique d'après le profil (fiches 096, 122, 140). */
  private readonly updates: ProfileUpdates
  /** Modes et options de configuration de la session, tels que l'agent les annonce. */
  private modes: SessionModeState | undefined
  private configOptions: SessionConfigOption[] | undefined
  private commands: AgentCommand[] = []
  /** Coût de la session lu hors protocole (fiche 157). */
  private readonly cost: SessionCost
  /** Messages pour l'agent à envoyer dès qu'il est prêt (réponse tardive à une question…). */
  private readonly lateAnswers: string[] = []
  /** Messages écrits pendant une réponse (fiche 020) : envoyés ensemble à la fin du tour. */
  private readonly queue = new MessageQueue()
  /** « Envoyer maintenant » : le tour en cours est annulé, puis la file part. */
  private sendNowPending = false
  /** Un message est en préparation (pièces jointes lues) : l'agent est encore « prêt ». */
  private preparing = false
  /**
   * Fin de tour en cours (`afterTurn`) : « prêt » est déjà dit, mais coût du tour, réponse tardive
   * et file d'attente ne sont pas encore partis (fiche 296, revue).
   */
  private settling = false
  /**
   * « Arrêter » pendant cette préparation (fiche 278) : le tour n'est pas encore chez l'agent ;
   * l'arrêt part juste après le message, au lieu d'être perdu.
   */
  private stopRequested = false
  /**
   * Contexte de session dû au prochain message (fiche 118), et à quel moment (fiche 223) : session
   * neuve, rouverte, ou compaction ; absent : rien à joindre.
   */
  private sessionContextDue?: Parameters<SessionContext>[1]
  private promptCaps: PromptCapabilities = { image: false, embeddedContext: false }
  private support: SessionSupport = NO_SESSION_SUPPORT
  /** Rejeu en cours (`session/load`) : seuls moments où les messages utilisateur viennent de l'agent. */
  private replaying = false
  /** Rejeu à réconcilier avec le fil de l'app gardé (fiche 103), jusqu'au prochain message envoyé. */
  private ignoreReplay = false
  /** Rejeu tenu à part pendant que le fil de l'app est gardé, réconcilié une fois calme (fiche 103). */
  private readonly replay = new ReplayBuffer((items) =>
    this.options.emit({ type: 'replayed', items })
  )
  /** Rejet à la mort du processus courant (pour les requêtes lancées après le démarrage). */
  private failed: Promise<never> | undefined
  private authMethods: { id: string; name: string; description?: string }[] = []
  /** Ce qui bloque l'ouverture de session (`needs-action`). */
  private blocker: AgentBlocker | undefined
  /** Message refusé faute de connexion (D10), jusqu'à son renvoi. */
  private readonly turnAuth = new TurnAuth()
  /** Limite d'étapes de l'agent (fiche 209) : refus vu, réouverture, session neuve. */
  private readonly turnLimit = new TurnLimitWatch()
  /** Arguments ajoutés pour ce seul hôte (ex. `--trust` choisi par l'utilisateur). */
  private extraArgs: string[] = []
  /** Délai de grâce après « Stop », et pourquoi l'app a arrêté le processus (fiche 195). */
  private readonly stopWatch = new StopWatch()
  /** Reconnexion progressive après une panne réseau ou une limite de débit (fiche 142). */
  private readonly retry: TurnRetry

  constructor(options: AgentHostOptions) {
    this.options = options
    // Hors tour (arrêt, fin), l'instantané suivant le dira : pas de statut réémis (fiche 194).
    const changed = () => void (this.is('busy') && this.emitSnapshot())
    this.quiet = new TurnQuiet({ retryStatus: options.profile.retryStatus, changed })
    this.retry = new TurnRetry({
      resend: (blocks) => this.resendTurn(blocks),
      changed: () => this.emitSnapshot(),
      network: options.network,
      delaysMs: options.retryDelaysMs,
      agentProcess: () => this.launched,
      transientError: options.profile.transientError,
      scope: () => scopeText(this.logScope())
    })
    this.requests = new PendingRequests(options.emit, options.openExternal)
    this.cost = new SessionCost(options.profile.costSource, () => this.sessionId, options.emit)
    this.updates = new ProfileUpdates(options.profile, options.workspace)
    this.subagents = new SubagentTracker(
      subagentTrackerOptions(options, this.cost.subagentOptions(), () => this.is('busy'))
    )
    this.appTools = new AppToolsBridge({
      workspace: options.workspace,
      conversationId: options.conversationId,
      toolModules: options.toolModules,
      confirmAppTools: options.confirmAppTools,
      askUserWaitMs: options.askUserWaitMs,
      emit: options.emit,
      requests: this.requests,
      connected: () => this.connection !== undefined,
      tellAgent: (text) => {
        this.lateAnswers.push(text)
        this.flushLateAnswer()
      },
      ...(options.deniedCommand ? { deniedCommand: options.deniedCommand } : {}),
      readOnly: !!options.readOnly
    })
    this.appEndpoint = new AppToolsEndpoint({
      bridge: this.appTools,
      server: options.toolServer,
      scope: () => this.logScope(),
      emit: options.emit
    })
  }

  snapshot(): AgentSnapshot {
    return {
      status: this.status,
      detail: this.detail,
      info: agentInfo(this.options.profile, this.options.workspace),
      controls: markRefused(
        buildControls(this.modes, this.configOptions),
        this.options.refusedModels
      ),
      commands: this.commands,
      ...(this.compactCommand() ? { compactCommand: this.compactCommand() } : {}),
      promptCapabilities: this.promptCaps,
      ...(this.support.additionalDirectories ? { additionalDirectories: true } : {}),
      queued: this.queue.views(),
      blocker: this.status === 'needs-action' ? this.blocker : undefined,
      retry: this.retry.view(),
      ...this.quiet.view()
    }
  }

  /** Commande de compaction : celle que l'agent annonce, sinon celle du profil (fiche 039). */
  private compactCommand(): string | undefined {
    return compactCommandOf(this.commands, this.options.profile.compactCommand)
  }

  /** Outils de l'app que la session ouverte a reçus (fiche 099) ; `undefined` sans session. */
  get appToolNames(): string[] | undefined {
    return this.sessionId ? this.appEndpoint.names() : undefined
  }

  /** Identifiant de la session ACP en cours (à mémoriser pour la rouvrir plus tard). */
  get currentSessionId(): string | undefined {
    return this.sessionId
  }

  get sessionSupport(): SessionSupport {
    return this.support
  }

  /** Ferme la session côté agent (s'il le permet) ; l'agent la garde dans son historique. */
  async closeSession(): Promise<void> {
    const { connection, sessionId } = this
    if (!connection || !sessionId || !this.support.close) return
    await connection.agent.request(methods.agent.session.close, { sessionId })
  }

  /** Supprime la session de l'historique de l'agent (s'il le permet) ; rend vrai si c'est fait. */
  async deleteSession(): Promise<boolean> {
    const { connection, sessionId } = this
    if (!connection || !sessionId || !this.support.delete) return false
    return connection.agent.request(methods.agent.session.delete, { sessionId }).then(() => true)
  }

  /**
   * Change un réglage de session (mode, modèle…) à la demande de l'utilisateur. Autre modèle choisi
   * sur la carte d'un message refusé faute de connexion (fiche 210) : le message repart avec lui.
   */
  async setControl(id: string, value: ControlValue): Promise<void> {
    const { connection, sessionId, blocker } = this
    const refused =
      this.is('needs-action') && TurnAuth.retriesWithModel(blocker, this.snapshot().controls, id)
    if ((this.status !== 'ready' && !refused) || !connection || !sessionId) {
      throw new Error(t('agentHost.control.unavailable', { status: this.status }))
    }
    await this.applyControl(connection, sessionId, id, value)
    // Renvoi du message refusé avec ce modèle : même session, sans relancer l'agent. Seulement si
    // rien n'a bougé pendant l'appel (même agent, même carte) : sinon le message est déjà ailleurs
    // (« Réessayer », connexion) et n'est pas pris ici.
    const same = this.connection === connection && this.blocker === blocker
    if (!refused || !same || !this.is('needs-action')) return
    const turn = this.turnAuth.resendNow(blocker)
    if (!turn) return
    this.blocker = undefined
    await this.resendBlocked(connection, sessionId, turn)
  }

  /** Valide puis envoie le réglage à l'agent, et met à jour l'état local. */
  private async applyControl(
    connection: ClientConnection,
    sessionId: string,
    id: string,
    value: ControlValue
  ): Promise<void> {
    const control = this.snapshot().controls.find((c) => c.id === id)
    if (!control) throw new Error(t('agentHost.control.unknown', { id }))
    if (!isValidValue(control, value)) {
      throw new Error(t('agentHost.control.badValue', { name: control.name, value: String(value) }))
    }
    const fromModes = id === MODE_CONTROL_ID && !this.configOptions?.some((o) => o.id === id)
    // État mis à jour par la réponse, même arrivée après le délai (même agent, même session).
    const current = () => this.connection === connection && this.sessionId === sessionId
    const call = sendControl(connection, { sessionId, id, value, fromModes }).then((options) => {
      if (!current()) return
      if (options) this.configOptions = options
      else if (this.modes) this.modes = { ...this.modes, currentModeId: String(value) }
      this.emitSnapshot()
    })
    // Délai dépassé : erreur dite ; réglage appliqué après le délai : l'avis le corrige.
    const sent = { control, value }
    await raceControl(call, this.failed ?? NEVER, this.timeout('controlMs'), this.options, sent)
  }

  /** Démarre l'agent si besoin. Idempotent : des appels concurrents partagent le même démarrage. */
  start(): Promise<void> {
    if (this.closed) return Promise.reject(new Error(t('agentHost.notReady', { status: 'idle' })))
    // Carte d'action : l'agent est là et attend l'utilisateur, jamais un second processus.
    if (this.is('ready') || this.is('busy') || this.is('needs-action')) return Promise.resolve()
    return this.starting ?? this.tracked(this.doStart())
  }

  /**
   * Démarrage ou réouverture en cours (`this.starting`) : un `start()` demandé entre-temps l'attend
   * au lieu de lancer un second agent (D10, N1 : message écrit pendant le renvoi après une
   * connexion par SSO).
   */
  private tracked(work: Promise<void>): Promise<void> {
    const starting = work.finally(() => {
      if (this.starting === starting) this.starting = undefined
    })
    this.starting = starting
    return starting
  }

  async restart(): Promise<void> {
    this.stop()
    await this.start()
  }

  /**
   * Message de l'utilisateur : envoyé tout de suite si l'agent est prêt, sinon mis en file
   * d'attente pendant une réponse (envoyé à la fin du tour).
   */
  async send(
    text: string,
    attachments: PromptAttachment[] = [],
    options: PromptOptions = {}
  ): Promise<void> {
    // Un message en préparation compte comme une réponse (messages d'autres conversations).
    if (this.status !== 'busy' && !this.preparing) return this.prompt(text, attachments, options)
    if (options.context) throw new Error(t('agentHost.busy'))
    this.queue.add(text, attachments, options.from, options.askChildren, options.about)
    this.emitSnapshot()
  }

  /** Messages en attente retirés de cet hôte, pour le suivant (« Relancer », fiche 043). */
  takeQueued(): QueuedMessage[] {
    return this.queue.drain()
  }

  /** Messages en attente repris d'un hôte précédent ; ils partent à la demande de l'utilisateur. */
  restoreQueued(messages: readonly QueuedMessage[]): void {
    this.queue.restore(messages)
    this.emitSnapshot()
  }

  /** Retire un message de la file et le rend ; `edit` : sa place est gardée (fiche 247, D12). */
  unqueue(id: string, edit = false): QueuedMessage {
    const message = this.queue.remove(id, edit)
    this.emitSnapshot()
    return message
  }

  /**
   * Envoie la file sans attendre la fin du tour : le tour en cours est annulé, puis ce message part
   * en premier avec les autres.
   */
  async sendNow(id: string): Promise<void> {
    this.queue.promote(id)
    if (this.status !== 'busy') {
      this.flushQueue()
      return
    }
    this.sendNowPending = true
    this.emitSnapshot()
    await this.cancel()
  }

  /** Envoie un prompt texte. Se résout à la fin du tour ; les erreurs sont émises, pas levées. */
  async prompt(
    text: string,
    attachments: PromptAttachment[] = [],
    options: PromptOptions = {}
  ): Promise<void> {
    const { connection, sessionId } = this
    if (this.status !== 'ready' || !connection || !sessionId) {
      throw new Error(t('agentHost.notReady', { status: this.status }))
    }
    this.turnAuth.clear()
    const agentLabel = this.options.profile.label
    // Pièces jointes refusées (format non accepté, fichier absent…) : erreur avant tout envoi.
    // Pendant la préparation, un autre message attend dans la file (`send`, `flushQueue`).
    this.preparing = true
    let built: Awaited<ReturnType<typeof buildPrompt>>
    let session: string | undefined
    let stopAtOnce = false
    try {
      ;[built, , session] = await Promise.all([
        buildPrompt(text, attachments, this.promptCaps, agentLabel, this.options.contextText),
        // Relance avec fil gardé (fiche 121, D21) : le rejeu tardif ne doit pas croiser le tour.
        this.replay.waitCalm(this.timeout('replayWaitMs'), scopeText(this.logScope())),
        sessionContextOf(this.options, this.appToolNames, this.sessionContextDue)
      ])
    } finally {
      this.preparing = false
      stopAtOnce = this.stopRequested
      this.stopRequested = false
    }
    // Arrêté ou relancé pendant l'attente du rejeu : ce message n'est plus pour cette session.
    if (this.connection !== connection || this.status !== 'ready') {
      throw new Error(t('agentHost.notReady', { status: this.status }))
    }
    const { views } = built
    // Tout ce que l'app joint part après le message (fiche 125 : un agent titre sa session d'après
    // le début du premier message, Bob) ; le contexte de session, au premier message de la session
    // seulement (fiche 118), et après une compaction (fiche 182 : l'index a pu être résumé), qui
    // n'emporte pas ce qui attend le prochain message (réponses des travaux… : fiche 272).
    const compaction = isCompactionRequest(text, this.compactCommand())
    this.sessionContextDue = compaction ? 'compacted' : undefined
    const blocks = withContext(built.blocks, [
      options.askChildren && CHILDREN_REQUEST,
      !compaction && this.options.extraContext?.(text, this.appToolNames ?? [], options.about),
      this.options.directories?.context(sessionId),
      options.from && originContext(options.from),
      options.context,
      session
    ])
    // D'abord « répond… », puis le message : l'UI ne voit jamais le message avec un agent « prêt ».
    this.replay.finish()
    this.ignoreReplay = false
    this.setStatus('busy')
    this.options.emit({
      type: 'user-message',
      text,
      ...(views.length > 0 ? { attachments: views } : {}),
      ...sessionChoices(this.snapshot().controls),
      at: Date.now(),
      ...(options.from ? { from: options.from } : {}),
      ...(compaction ? { compaction: true } : {}),
      ...(options.about ? { about: options.about } : {})
    })
    await this.runTurn(connection, sessionId, blocks, stopAtOnce)
  }

  /**
   * Envoie le message du tour et attend la réponse. Rappelée par la reconnexion (fiche 142) avec
   * les mêmes blocs : le message est déjà dans le fil.
   */
  private async runTurn(
    connection: ClientConnection,
    sessionId: string,
    blocks: ContentBlock[],
    stopAtOnce = false
  ): Promise<void> {
    this.retry.begin(blocks)
    this.turnLimit.turnStarted(sessionId, blocks)
    this.appTools.turnStarted()
    // La file part seule après un tour terminé normalement ; après un arrêt ou une erreur, elle
    // attend que l'utilisateur la renvoie. Une tentative prévue garde le tour en cours.
    let resumeQueue = false
    let retrying = false
    // Journal (fiche 080) : durée du tour, et un agent qui se tait pendant le tour.
    const turnStarted = Date.now()
    let stopReason = 'erreur'
    const silence = watchSilence({
      activity: this.quiet.activity,
      waiting: () => this.requests.waiting(),
      scope: scopeText(this.logScope()),
      onSilent: (since) => this.quiet.setSilent(since)
    })
    try {
      const sent = connection.agent.request(methods.agent.session.prompt, {
        sessionId,
        prompt: blocks
      })
      // Arrêt demandé avant le départ du message (fiche 278) : `session/cancel` le suit aussitôt,
      // dans l'ordre d'écriture de la connexion.
      if (stopAtOnce) {
        this.options.emit({ type: 'cancel-requested' })
        void this.cancel().catch(() => {})
      }
      const response = await sent
      stopReason = response.stopReason
      // Limite d'étapes (fiche 209) : la file attend l'utilisateur, comme après un arrêt ; elle
      // serait refusée de la même façon.
      resumeQueue = stopReason !== 'cancelled' && stopReason !== 'max_turn_requests'
      // Le modèle a répondu : plus « connexion à faire » (fiche 210).
      noteAnswered(this.options.refusedModels, buildControls(this.modes, this.configOptions))
      // La réponse et les `session/update` arrivent par des files distinctes du SDK : les derniers
      // morceaux déjà reçus passent avant la fin du tour (fil complet, notification exacte).
      await settleNotifications()
      const limit = this.turnLimit.ended(stopReason, this.support.load)
      this.options.emit({
        type: 'turn-end',
        at: Date.now(),
        stopReason: response.stopReason,
        ...(response.usage ? { usage: response.usage } : {}),
        ...(limit ? { limit } : {})
      })
    } catch (error) {
      // Comme à la fin d'un tour : les mises à jour reçues avant l'erreur passent avant elle, sinon
      // un outil annoncé juste avant resterait « en cours » après l'avis d'échec (fiche 139).
      await settleNotifications()
      retrying = this.turnFailed(connection, error, { sessionId, blocks })
    } finally {
      clearInterval(silence)
      this.quiet.calm()
      this.launched?.acpLog.flush()
      log.info(
        `Tour fini ${scopeText(this.logScope())} : ${stopReason} en ${formatDuration(Date.now() - turnStarted)}`
      )
      // Un tour en échec coûte aussi (Bob 2.1.0, contre-recette du 2026-11-25) : coût relu de même.
      if (!retrying) this.afterTurn(connection, resumeQueue, true)
    }
  }

  /**
   * Échec d'un tour : avis dans le fil, sauf connexion coupée (la sortie de l'agent l'explique) ou
   * panne passagère (fiche 142), réessayée plus tard : `true`, le tour reste en cours.
   */
  private turnFailed(connection: ClientConnection, error: unknown, turn: BlockedTurn): boolean {
    // Connexion coupée : le processus est mort ou va l'être (`killIfConnectionLost`, fiche 195). Sa
    // sortie (statut `exited`, avec la fin de stderr) explique mieux qu'un « connection closed ».
    if (!connection.signal.aborted && this.connection === connection && this.is('busy')) {
      if (this.retry.failed(error) === 'waiting') {
        this.options.emit({ type: 'attempt-failed' })
        return true
      }
      // Connexion refusée au tour (D10) : carte de connexion, statut « action requise ».
      const controls = buildControls(this.modes, this.configOptions)
      const auth = turnAuthBlocker(error, (e) => this.blockerFor(e), this.options.profile, controls)
      if (auth) {
        this.blocker = this.turnAuth.block(auth, turn, this.appTools.toolCallsInTurn)
        // « Connexion à faire » dans le sélecteur : pas pour un modèle indisponible (fiche 259).
        if (auth.model && !auth.model.unavailable) this.options.refusedModels?.add(auth.model.id)
        this.options.emit(authExpiredNotice(this.options.profile.label, auth.model))
        this.setStatus('needs-action')
        return false
      }
      this.options.emit({
        type: 'turn-error',
        message: turnErrorMessage(error, this.options.profile)
      })
    }
    return false
  }

  /**
   * Prêt et aucun message en préparation (pièces jointes, rejeu, contexte) : un « Relancer » ne
   * perdrait rien (fiche 296 : relance des discussions à l'interrupteur des skills Office).
   */
  get idle(): boolean {
    return this.is('ready') && !this.preparing
  }

  /**
   * Relance automatique sans rien perdre ni changer (skills Office, fiche 296) : au repos, fin de
   * tour finie (`afterTurn`), file d'attente et réponses tardives vides. Le « prêt » d'une fin de
   * tour part avant la file ; une relance à ce moment l'aurait passée au nouvel hôte, où elle
   * attend l'utilisateur (fiche 043), et aurait arrêté l'hôte en pleine fin de tour. Fin de tour
   * réglée sans rien envoyer : « prêt » est redit (`afterTurn`), la relance a lieu alors. Travail
   * encore en cours après le tour (sous-agent en arrière-plan d'OpenCode, fiche 255) : la relance
   * l'arrêterait ; elle attend sa fin (évènement `background-work` retombé).
   */
  get restartable(): boolean {
    const drained = this.queue.length === 0 && this.lateAnswers.length === 0
    return this.idle && !this.settling && drained && !this.subagents.workingAfterTurn
  }

  /** Nouvelle tentative du tour (fiche 142) : l'agent répond de nouveau au même message. */
  private resendTurn(blocks: ContentBlock[]): void {
    const { connection, sessionId } = this
    if (!connection || !sessionId || !(this.is('busy') || this.idle)) return this.retry.clear()
    if (this.idle) this.setStatus('busy')
    void this.runTurn(connection, sessionId, blocks)
  }

  /** « Réessayer maintenant », ou « Réessayer » une fois les tentatives épuisées (fiche 142). */
  retryTurn(): void {
    this.retry.now()
  }

  /**
   * Après un tour fini, arrêté ou en échec : l'agent redevient prêt, puis partent la réponse
   * tardive et, si `resumeQueue` ou « Envoyer maintenant », la file d'attente.
   */
  private afterTurn(connection: ClientConnection, resumeQueue: boolean, readCost = false): void {
    // Sans `finally` : une exception ici laisse `settling` levé, et bloque seulement la relance
    // automatique (rien n'est perdu) ; le « prêt » redit à la fin ne part pas non plus.
    this.settling = true
    this.stopWatch.clearCancel()
    // Tour fini, arrêté ou en échec : ses sous-agents aussi, et ses cartes en cours.
    this.subagents.settle()
    this.appTools.turnEnded()
    void this.appEndpoint.turnEnded() // Projet apparu pendant le tour (fiche 241).
    if (this.connection === connection && this.is('busy') && !connection.signal.aborted) {
      this.setStatus('ready')
    }
    if (readCost) this.cost.turnEnded() // Une fois prêt : plafond franchi hors tour (fiches 157, 235).
    const sendQueue = resumeQueue || this.sendNowPending
    this.sendNowPending = false
    this.flushLateAnswer()
    if (sendQueue) this.flushQueue()
    this.settling = false
    // Rien n'est parti (ni file, ni réponse tardive) : le « prêt » de fin de tour est redit, pour
    // qui l'attendait sans pouvoir agir pendant la fin de tour (relance des skills Office).
    if (this.restartable) this.emitSnapshot()
  }

  /**
   * Envoie la file d'attente en un seul message (comme Claude Code), dans la limite des pièces
   * jointes d'un message ; le reste part au tour suivant.
   */
  private flushQueue(): void {
    if (!this.is('ready') || this.preparing) return
    const batch = this.queue.takeBatch()
    if (!batch) return
    // Provenance, `/split`, travail visé (fiche 263) : ceux du premier message, tels quels.
    const { text, attachments, restore: _restore, ...options } = batch
    this.prompt(text, attachments, options).catch((error: unknown) => {
      // Rien n'est parti (pièce jointe refusée…) : les messages restent en attente.
      batch.restore()
      this.emitSnapshot()
      this.options.emit({ type: 'notice', level: 'error', message: errorMessage(error) })
    })
  }

  async cancel(): Promise<void> {
    const { connection, child, sessionId } = this
    // Message en préparation : l'arrêt attend qu'il parte (`runTurn`).
    if (this.preparing) {
      this.stopRequested = true
      return
    }
    if (this.status !== 'busy' || !connection || !sessionId) return
    // Une tentative attendait (fiche 142) : rien n'est en cours chez l'agent, le tour s'arrête là.
    if (this.retry.cancel()) {
      this.options.emit({ type: 'turn-end', stopReason: 'cancelled', at: Date.now() })
      return this.afterTurn(connection, false)
    }
    // ACP : en annulant un tour, le client répond `cancelled` à toutes les permissions en attente.
    this.requests.cancelAll()
    // Agent figé qui ignore `session/cancel` : arrêté passé le délai de grâce (« Relancer » reprend).
    if (child) {
      this.stopWatch.armCancel(child, this.timeout('cancelGraceMs'), () => {
        return this.connection === connection && this.child === child && this.is('busy')
      })
    }
    await connection.agent.notify(methods.agent.session.cancel, { sessionId })
  }

  private timeout(name: keyof typeof TIMEOUTS): number {
    return this.options.timeouts?.[name] ?? TIMEOUTS[name]
  }

  /** Réponse de l'utilisateur à une demande de permission (`null` = annuler). */
  respondPermission(requestId: string, optionId: string | null): void {
    const choice = this.requests.permissionChoice(requestId, optionId)
    this.requests.respondPermission(requestId, optionId)
    // « Toujours autoriser » sur un outil sans effet sur les fichiers : retenu pour les prochaines
    // conversations (l'agent, lui, ne le garde que pour la tâche). Jamais une carte à risque.
    const title = choice && choice.risks.length === 0 && rememberableTool(choice.toolCall)
    if (title && choice.option?.kind === 'allow_always') this.options.rememberedTools?.add(title)
  }

  /** Réponse de l'utilisateur à un formulaire ou une page demandés par l'agent. */
  respondElicitation(requestId: string, answer: ElicitationAnswer): void {
    this.requests.respondElicitation(requestId, answer)
  }

  /**
   * Arrête l'agent sans émettre d'erreur. `forGood` (fermeture de l'app, `stopAll`) : plus aucun
   * lancement ensuite. Sans cela, un démarrage en cours rendait la main comme réussi à qui
   * l'attendait, et son envoi suivant relançait l'agent : un processus né après la fermeture, qui
   * faisait encore son tour (CI Windows du 2026-11-21, `children-review`).
   */
  stop({ forGood = false } = {}): void {
    if (forGood) this.closed = true
    const { child, connection } = this
    this.launchToken = undefined
    this.child = undefined
    this.connection = undefined
    this.sessionId = undefined
    this.starting = undefined
    this.stopWatch.clearCancel()
    this.cost.stopWatching()
    this.replay.clear()
    this.retry.clear()
    this.quiet.clear()
    this.turnAuth.clear()
    this.requests.cancelAll()
    this.appEndpoint.close()
    this.appTools.clear()
    this.subagents.reset()
    this.updates.clear()
    connection?.close()
    if (child) killTree(child)
    if (this.status !== 'idle') this.setStatus('idle')
  }

  /**
   * Mise à jour d'un sous-agent : sous sa carte quand on la connaît ; sinon ses outils restent
   * visibles dans le fil (titrés « <tâche> : <outil> » par l'agent), et son texte, qui n'est pas
   * celui de la conversation, est écarté.
   */
  private routeChildUpdate(
    stream: SubagentStream,
    child: ChildSession,
    update: SessionUpdate
  ): void {
    const toolCallId = this.replaying ? undefined : this.subagents.cardFor(child)
    if (toolCallId) {
      this.options.emit({
        type: 'subagent-update',
        toolCallId,
        update: stream.forCard(update, child)
      })
      return
    }
    if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
      this.options.emit({ type: 'update', update })
    }
  }

  /**
   * Demande d'autorisation de l'agent : accordée d'office pour les outils de l'app qui n'agissent
   * que dans l'app et pour les outils « toujours autorisés » ; sinon posée à l'utilisateur.
   */
  private onPermissionRequest(
    params: RequestPermissionRequest,
    signal?: AbortSignal
  ): RequestPermissionResponse | Promise<RequestPermissionResponse> {
    // Écriture hors du dossier, droits d'administrateur… : dits sur la carte (fiche 211).
    const place = { workspace: this.options.workspace, home: homedir() }
    // Genre retenu des mises à jour de l'outil : une demande peut venir sans `kind` (relecture 223).
    const toolCall = this.updates.permission(params.toolCall)
    const known = this.updates.knownLocations(toolCall.toolCallId)
    const automatic = automaticAnswer(
      { ...params, toolCall },
      {
        ...hostRules(this.options, known),
        autoAllowed: (call) => this.appTools.autoAllowed(call),
        place
      }
    )
    if (automatic) return automatic
    // Emplacements du `tool_call` aussi (Bob 2.1.0 n'en met pas dans la demande) : une écriture
    // d'une discussion reposée pour un lien physique dit pourquoi (fiche 230).
    const risks = permissionRisks(withKnownLocations(toolCall, known), place)
    const ask = (asked: RequestPermissionRequest) => this.requests.permission(asked, risks, signal)
    return askReadOnly({ ...params, toolCall }, !!this.options.readOnly, ask)
  }

  /**
   * Mise à jour de session de l'agent : notée pour les outils de l'app, puis triée
   * (`routeUpdate`) — commandes, sous-agent, mode et options, fil.
   */
  private onSessionUpdate(notification: SessionNotification): void {
    // Diffs, échecs et sous-agents que l'agent décrit à sa façon, avant le reste.
    const update = this.updates.adapt(notification.update, !this.replaying)
    const params = { ...notification, update }
    if (params.sessionId === this.sessionId) {
      this.appTools.noteUpdate(update)
      if (this.is('busy') && !this.replaying) {
        this.turnLimit.note(update)
        // Reprise annoncée par l'agent qui ne joint pas son modèle (fiche 275).
        this.quiet.noteUpdate(update)
      }
    }
    const route = routeUpdate(params, {
      sessionId: this.sessionId,
      busy: this.is('busy'),
      replaying: this.replaying,
      ignoreReplay: this.ignoreReplay,
      subagentStream: this.options.profile.subagentStream
    })
    switch (route.kind) {
      case 'drop':
        return
      case 'replayed':
        this.replay.note(update)
        return
      case 'commands':
        this.commands = route.commands
        this.emitSnapshot()
        return
      case 'subagent':
        this.routeChildUpdate(route.stream, route.child, update)
        return
      case 'thread':
        if (route.mode !== undefined && this.modes) {
          this.modes = { ...this.modes, currentModeId: route.mode }
          this.emitSnapshot()
        } else if (route.configOptions) {
          this.configOptions = route.configOptions
          this.emitSnapshot()
        }
        this.options.emit({ type: 'update', update })
        // L'agent parle hors de tout tour : rapport d'un sous-agent en arrière-plan (OpenCode 2.3.0) ;
        // il travaille encore, la conversation reste « en cours » (fiche 255).
        if (!this.is('busy') && !this.replaying && speaks(update)) this.subagents.nudge()
        // Compaction faite par l'agent (fiche 182) : le contexte de session repart au message suivant.
        if (update.sessionUpdate === 'compaction_update') this.sessionContextDue = 'compacted'
        if (route.trackSubagents) this.subagents.note(update)
        // Coût hors protocole relu à la fin d'un outil : le plafond le voit pendant le tour.
        this.cost.noteUpdate(update)
    }
  }

  private async doStart(): Promise<void> {
    const { profile, workspace } = this.options
    this.launched = undefined
    this.modes = undefined
    this.configOptions = undefined
    this.commands = []
    this.cost.reset()
    this.stopWatch.reset()
    this.ignoreReplay = false
    this.replay.clear()
    this.setStatus('starting')

    if (!isDirectory(workspace)) {
      this.setStatus('error', t('agentHost.workspaceMissing', { folder: workspace }))
      return
    }
    // Clés d'API déchiffrées (trousseau, asynchrone) : un arrêt pendant ce temps annule le lancement.
    const token = {}
    this.launchToken = token
    // Puis l'environnement du lancement (fiche 296), même annulation.
    const { credentials, env } = await launchInputs(this.options)
    if (this.launchToken !== token) return
    const launched = launchAgent({
      profile,
      cwd: workspace,
      extraArgs: this.extraArgs,
      credentials,
      env,
      scope: this.logScope(),
      label: scopeText(this.logScope()),
      onActivity: (progress) => this.quiet.note(progress)
    })
    this.quiet.launch(profile.env, credentials, this.options.networkNow)
    const { child, failed } = launched
    this.child = child
    this.launched = launched
    this.quiet.activity.reset(launched.startedAt)

    child.on('exit', (code, signal) => this.onAgentExit(child, code, signal))
    const connection = this.connect(launched)
    this.connection = connection
    this.stopWatch.watchConnection(connection.signal, child, () => this.child === child)

    this.failed = failed
    try {
      const init = await this.initializeRequest(connection, failed)
      this.readAnnouncement(init)
      if (!this.options.reopen && !opensSession(this.options.newSession, this.support.delete)) {
        this.setStatus('ready')
        return
      }
      await this.openSession(connection, child, failed)
    } catch (error) {
      if (this.child !== child) return // Arrêté pendant le démarrage.
      this.abandon(connection, child)
      this.setStatus('error', `${errorMessage(error)}${this.stderrHint(error)}`)
    }
  }

  /** Sortie du processus de l'agent : une panne, sauf s'il a été arrêté ou abandonné par l'app. */
  private onAgentExit(
    child: ChildProcessWithoutNullStreams,
    code: number | null,
    signal: NodeJS.Signals | null
  ): void {
    if (this.child !== child) return // Arrêt volontaire.
    // Sortie inattendue : ce que l'agent avait lancé (commande en cours) reste dans son groupe.
    killTree(child)
    this.child = undefined
    this.requests.cancelAll()
    this.connection?.close()
    this.connection = undefined
    this.sessionId = undefined
    this.stopWatch.clearCancel()
    this.retry.clear()
    this.quiet.clear()
    this.setStatus('exited', this.stopWatch.exitReason(code, signal, this.stderrHint()))
  }

  /** Connexion ACP sur les flux de l'agent, avec les gestionnaires de ses demandes. */
  private connect(launched: AgentProcess): ClientConnection {
    return (
      client({ name: 'bobine' })
        // `signal` : l'agent peut retirer sa demande (`$/cancel_request`, fiche 214). Les demandes
        // et les `session/update` ont des files distinctes : le `tool_call` reçu avant passe
        // d'abord (genre de l'outil retenu pour la lecture seule d'un rôle, fiche 223).
        .onRequest(methods.client.session.requestPermission, ({ params, signal }) =>
          settleNotifications().then(() => this.onPermissionRequest(params, signal))
        )
        .onRequest(methods.client.elicitation.create, ({ params }) =>
          this.requests.fromAgent(params)
        )
        // Fin d'une élicitation par URL : rien à faire de plus côté app.
        .onNotification(methods.client.elicitation.complete, () => {})
        .onNotification(methods.client.session.update, ({ params }) => this.onSessionUpdate(params))
        .connect(ndJsonStream(launched.toAgent, launched.fromAgent))
    )
  }

  /** `initialize`, avec ce que l'app sait faire ; rend la réponse attendue, sans l'attendre. */
  private initializeRequest(
    connection: ClientConnection,
    failed: Promise<never>
  ): Promise<InitializeResponse> {
    return race(
      failed,
      this.timeout('initializeMs'),
      t('agentHost.timeout.initialize'),
      connection.agent.request(
        methods.agent.initialize,
        initializeParams(this.options.clientVersion)
      )
    )
  }

  /** Ce que l'agent annonce à `initialize` : nom, capacités, outils de l'app, connexions. */
  private readAnnouncement(init: InitializeResponse): void {
    // Protocole ou version refusés (fiche 198) : expliqué, avant toute annonce (pas d'avis).
    refuseIncompatible(this.options.profile, init, scopeText(this.logScope()))
    this.options.onAnnounced?.(announcementOf(init, new Date().toISOString()))
    const caps = init.agentCapabilities
    this.appEndpoint.open(caps?.mcpCapabilities?.http === true)
    this.promptCaps = promptCapabilitiesOf(init)
    this.support = sessionSupportOf(init)
    this.authMethods = authMethodsOf(init)
  }

  /**
   * Ouvre (ou rouvre) la session. Un refus « connexion requise » ou « dossier non approuvé » met la
   * conversation en attente d'une action (`needs-action`) sans arrêter l'agent ; les autres erreurs
   * remontent à l'appelant.
   */
  private async openSession(
    connection: ClientConnection,
    child: ChildProcessWithoutNullStreams,
    failed: Promise<never>
  ): Promise<void> {
    // Renvoi d'un message refusé (D10) : sa session, pour cette ouverture seulement.
    const reopen = this.turnAuth.reopen() ?? this.options.reopen
    // Agent qui ne sait pas reprendre, ou limite d'étapes de la session (fiche 209) : session
    // neuve dans la même conversation (ADR-0030).
    const limitRenewal = this.turnLimit.takeRenewal()
    const renew = reopen && (limitRenewal || (!this.support.load && !this.support.resume))
    const reopening = renew ? undefined : reopen
    await this.options.directories?.prepare() // fiche 290 : dossiers vérifiés sans bloquer

    // Les réponses sont attendues ici même : le rejeu se termine (`finally`) dès qu'elles arrivent.
    let session: OpenedSession | undefined
    try {
      if (reopening) {
        const reopened = await this.reopenRequest(connection, failed, reopening)
        // La réponse peut être vide (le SDK la type `void` possible).
        session = { sessionId: reopening.sessionId, ...(reopened ?? {}) }
      } else {
        session = await this.newSessionRequest(connection, failed, true)
      }
    } catch (error) {
      if (this.child !== child) return
      this.sessionId = undefined
      // Pas de session rouverte : aucun rejeu à attendre avant le prochain message (fiche 121).
      this.replay.clear()
      const blocker = this.blockerFor(error)
      if (blocker) {
        this.blocker = blocker
        this.setStatus('needs-action')
        return
      }
      if (!reopening) throw error
      session = await this.recoverLostSession(connection, child, failed, reopening, error)
    } finally {
      this.replaying = false
      // Fil gardé : le rejeu (tardif chez Bob) est réconcilié une fois calme (fiche 103).
      if (reopening?.keepTranscript) this.replay.loaded()
    }
    if (session && renew) this.renewed(limitRenewal ? 'turn-limit' : 'no-resume')
    if (session) await this.applySession(connection, child, failed, session, reopen)
  }

  /**
   * `session/new` dans le dossier de travail, avec les outils de l'app ; `withMode` : mode de
   * départ dans `_meta` si le profil le permet (fiche 163).
   */
  private newSessionRequest(
    connection: ClientConnection,
    failed: Promise<never>,
    withMode = false
  ): Promise<OpenedSession> {
    const open = (meta?: Record<string, string>) =>
      race(
        failed,
        this.timeout('sessionMs'),
        t('agentHost.timeout.session'),
        connection.agent.request(methods.agent.session.new, {
          cwd: this.options.workspace,
          ...this.options.directories?.param(this.support.additionalDirectories),
          mcpServers: this.mcpServers(),
          ...(meta ? { _meta: meta } : {})
        })
      )
    const wanted = withMode ? this.options.initialMode : undefined
    return openWithStartMode(open, this.options.profile.initialModeMeta, wanted)
  }

  /**
   * Rouvre une session de l'agent : `session/load`, dont le rejeu refait le fil (ou est ignoré si
   * le fil de l'app est gardé), sinon `session/resume`. Rend la réponse attendue (parfois vide), sans l'attendre.
   */
  private reopenRequest(connection: ClientConnection, failed: Promise<never>, reopen: Reopen) {
    // L'identifiant doit être connu avant le rejeu, qui arrive en notifications.
    this.sessionId = reopen.sessionId
    const request = {
      sessionId: reopen.sessionId,
      cwd: this.options.workspace,
      ...this.options.directories?.param(this.support.additionalDirectories),
      mcpServers: this.mcpServers()
    }
    // Fil de l'app gardé (fiche 103) : `session/load` quand même si l'agent sait rejouer, son
    // rejeu (sans appel au modèle) sert à retrouver ce qui a pu se passer ailleurs ; sinon
    // `session/resume`. Sans fil gardé, le rejeu refait le fil.
    if (this.support.load) {
      if (reopen.keepTranscript) {
        this.ignoreReplay = true
        this.replay.expect()
      } else this.options.emit({ type: 'reset' })
      this.replaying = true
    }
    const call = this.support.load
      ? connection.agent.request(methods.agent.session.load, request)
      : connection.agent.request(methods.agent.session.resume, request)
    return race(failed, this.timeout('sessionMs'), t('agentHost.timeout.resume'), call)
  }

  /**
   * « Relancer » : l'agent a perdu la session (plantage avant qu'il ne l'enregistre…). Le fil de
   * l'app est gardé et une nouvelle session continue la conversation, avec l'échange d'avant au
   * prochain message (ADR-0030) ; sinon, lecture seule.
   * Rend la nouvelle session, ou `undefined` s'il n'y a plus rien à ouvrir.
   */
  private async recoverLostSession(
    connection: ClientConnection,
    child: ChildProcessWithoutNullStreams,
    failed: Promise<never>,
    reopen: Reopen,
    error: unknown
  ): Promise<OpenedSession | undefined> {
    const fresh = reopen.keepTranscript
      ? await this.newSessionRequest(connection, failed).catch(() => undefined)
      : undefined
    if (this.child !== child) return undefined
    if (!fresh) {
      this.abandon(connection, child)
      this.setStatus('read-only', t('agentHost.resumeFailed', { error: errorMessage(error) }))
      return undefined
    }
    log.warn(`Session ${reopen.sessionId} perdue, nouvelle session :`, errorMessage(error))
    this.renewed('session-lost')
    return fresh
  }

  /**
   * La conversation continue dans une session neuve du même agent (ADR-0030) : repère dans le fil,
   * d'où se déduit l'échange d'avant joint au prochain message, comme après une bascule (fiche 108).
   */
  private renewed(reason: NonNullable<Handover['reason']>): void {
    const agent = { profileId: this.options.profile.id, label: this.options.profile.label }
    this.options.emit({ type: 'handover', handover: { from: agent, to: agent, reason } })
  }

  /** D'où viennent les lignes du journal : la conversation et l'agent. */
  private logScope(): LogScope {
    return hostScope(this.options.conversationId, this.options.profile.id)
  }

  /** Session ouverte : son état et ses réglages de départ, puis prête (sauf arrêt entre-temps). */
  private async applySession(
    connection: ClientConnection,
    child: ChildProcessWithoutNullStreams,
    failed: Promise<never>,
    session: OpenedSession,
    reopen: Reopen | undefined
  ): Promise<void> {
    if (this.child !== child) return // Arrêté pendant l'ouverture.
    this.blocker = undefined
    this.sessionId = session.sessionId
    // Session rouverte (même identifiant) : son historique a déjà le contexte complet (fiche 223).
    const reopened = session.sessionId === reopen?.sessionId
    this.sessionContextDue = reopened ? 'resumed' : 'opened'
    this.cost.report()
    this.modes = session.modes ?? undefined
    this.configOptions = session.configOptions ?? undefined
    this.appEndpoint.sessionOpened()
    await applyInitialSettings({
      controls: () => this.snapshot().controls,
      apply: (id, value) => this.applyControl(connection, session.sessionId, id, value),
      failed,
      ...settingsOf(this.options, reopened, reopen !== undefined)
    })
    if (this.child !== child) return
    const resend = this.turnAuth.opened()
    if (resend) return this.resendBlocked(connection, session.sessionId, resend)
    this.setStatus('ready')
  }

  /**
   * Message refusé faute de connexion (D10), renvoyé une fois la session rouverte, sans passer par
   * « prêt » (rien d'autre ne peut partir entre-temps). Session neuve (ADR-0030) : l'échange d'avant
   * et le contexte de session le suivent ; sinon, il les avait déjà.
   */
  private async resendBlocked(
    connection: ClientConnection,
    sessionId: string,
    turn: BlockedTurn
  ): Promise<void> {
    await this.replay.waitCalm(this.timeout('replayWaitMs'), scopeText(this.logScope()))
    if (this.connection !== connection || this.sessionId !== sessionId) return
    this.replay.finish()
    this.ignoreReplay = false
    const fresh = sessionId !== turn.sessionId ? ('opened' as const) : undefined
    const session = await sessionContextOf(this.options, this.appToolNames, fresh)
    if (this.connection !== connection || this.sessionId !== sessionId) return
    const contexts = fresh
      ? [this.options.extraContext?.('', this.appToolNames ?? []), session]
      : []
    this.sessionContextDue = undefined
    this.options.emit(TurnAuth.resentEvent(fresh !== undefined, this.snapshot().controls))
    this.setStatus('busy')
    void this.runTurn(connection, sessionId, withContext(turn.blocks, contexts))
  }

  /** Refus de session qui appelle une action de l'utilisateur, ou `undefined`. */
  private blockerFor(error: unknown): AgentBlocker | undefined {
    return sessionBlocker(error, {
      profile: this.options.profile,
      authMethods: this.authMethods,
      apiKey: this.options.apiKeyInfo?.(),
      step: (id) => this.step(id),
      extraArgs: this.extraArgs.length > 0
    })
  }

  /** Commande du profil proposée dans le terminal de l'app (connexion, licence). */
  step(id: string): TerminalStep | undefined {
    const step = this.options.profile.terminalSteps?.[id]
    return step ? { id, ...step } : undefined
  }

  /** Lance la connexion proposée par l'agent (ex. SSO de Bob), puis réessaie d'ouvrir la session. */
  async authenticate(methodId: string): Promise<void> {
    const { connection, child, failed, blocker } = this
    if (
      this.status !== 'needs-action' ||
      blocker?.kind !== 'auth' ||
      !connection ||
      !child ||
      !failed
    ) {
      throw new Error(t('agentHost.auth.none'))
    }
    const method = blocker.methods.find((m) => m.id === methodId)
    if (!method) throw new Error(t('agentHost.auth.unknownMethod', { method: methodId }))
    // Connexion dans un terminal : jamais par `authenticate` (elle n'y ferait rien).
    if (method.step) throw new Error(t('agentHost.auth.inTerminal'))
    if (blocker.authenticating) return
    this.blocker = { ...blocker, authenticating: true, error: undefined }
    this.emitSnapshot()
    try {
      // Pas de délai : l'utilisateur peut prendre son temps dans le navigateur.
      await Promise.race([
        connection.agent.request(methods.agent.authenticate, { methodId }),
        failed
      ])
    } catch (error) {
      if (this.connection !== connection) return
      this.blocker = { ...blocker, authenticating: false, error: errorMessage(error) }
      this.emitSnapshot()
      return
    }
    // Refusé au tour (D10) : la même session est rouverte, et le message renvoyé.
    this.options.refusedModels?.clear()
    this.turnAuth.expect(this.turnAuth.take(blocker))
    await this.reopenAfterAction(connection, child, failed)
  }

  /**
   * Réessaie d'ouvrir la session (ex. après avoir approuvé le dossier dans Bob). Après une connexion
   * ou une licence acceptée dans un terminal, l'agent est relancé : il relit ses identifiants et sa
   * licence au démarrage.
   */
  async retrySession(): Promise<void> {
    const { connection, child, failed } = this
    if (this.status !== 'needs-action' || !connection || !child || !failed) {
      throw new Error(t('agentHost.noBlocker'))
    }
    if (this.blocker?.kind === 'auth' || this.blocker?.kind === 'license') {
      // Refusé au tour (D10) : la même session, rouverte, reçoit de nouveau le message, une fois.
      // Reconnecté peut-être : plus aucun modèle « connexion à faire » (refusé de nouveau, remarqué).
      if (this.blocker.kind === 'auth') this.options.refusedModels?.clear()
      return this.restartWith(this.turnAuth.take(this.blocker))
    }
    await this.reopenAfterAction(connection, child, failed)
  }

  /**
   * Limite d'étapes de la session (fiche 209) : l'agent est relancé, puis le message refusé renvoyé
   * une fois (comme D10), dans la même session rechargée (`reopen` : `session/load` reconstruit sa
   * tâche chez Bob 2.0.9) ou dans une session neuve avec l'échange d'avant (`renew`, ADR-0030).
   */
  async afterTurnLimit(answer: 'reopen' | 'renew'): Promise<void> {
    // Un message en préparation compte comme une réponse : rien n'est relancé sous lui.
    const { sessionId, support } = this
    const status = this.preparing ? 'busy' : this.status
    await this.restartWith(this.turnLimit.prepare(answer, { status, sessionId, support }))
  }

  /** Relance l'agent ; le message est renvoyé une fois la session ouverte (D10). */
  private async restartWith(turn: BlockedTurn | undefined): Promise<void> {
    this.stop()
    this.turnAuth.expect(turn)
    await this.start()
  }

  /**
   * Relance l'agent avec son flag de confiance (`--trust` pour Bob), pour cette session seulement.
   * Jamais par défaut ni mémorisé : la doc de Bob le réserve aux dossiers jetables.
   */
  async trustForSession(): Promise<void> {
    const flag = this.options.profile.trust?.flag
    if (this.blocker?.kind !== 'trust' || !flag) {
      throw new Error(t('agentHost.noSessionTrust'))
    }
    this.extraArgs = [flag]
    await this.restart()
  }

  private reopenAfterAction(
    connection: ClientConnection,
    child: ChildProcessWithoutNullStreams,
    failed: Promise<never>
  ): Promise<void> {
    // Suivie avant d'annoncer « démarrage » : un `start()` en réponse à ce statut l'attend.
    const reopening = this.tracked(
      this.openSession(connection, child, failed).catch((error: unknown) => {
        if (this.child !== child) return
        this.abandon(connection, child)
        this.setStatus('error', `${errorMessage(error)}${this.stderrHint()}`)
      })
    )
    this.setStatus('starting')
    return reopening
  }

  /**
   * Abandonne l'agent courant (échec du démarrage, lecture seule) : il n'est plus l'agent de cet
   * hôte avant d'être arrêté, et sa sortie n'est donc pas signalée comme une panne.
   */
  private abandon(connection: ClientConnection, child: ChildProcessWithoutNullStreams): void {
    this.child = undefined
    this.connection = undefined
    connection.close()
    killTree(child)
  }

  /** Lecture non rétrécie par TypeScript : le statut change pendant les `await`. */
  private is(status: AgentStatus): boolean {
    return this.status === status
  }

  /** Fin de la sortie d'erreur de l'agent ; rien après un refus déjà expliqué (fiche 198). */
  private stderrHint(error?: unknown): string {
    return error instanceof AgentIncompatible ? '' : (this.launched?.stderrHint() ?? '')
  }

  /** Serveurs MCP fournis à l'agent : les outils de l'app, si l'agent accepte le HTTP. */
  private mcpServers(): McpServer[] {
    return appToolsServers(this.appEndpoint.url)
  }

  private flushLateAnswer(): void {
    if (!this.is('ready') || this.preparing) return
    const next = this.lateAnswers.shift()
    if (!next) return
    this.prompt(next).catch((error: unknown) => {
      this.options.emit({ type: 'notice', level: 'error', message: errorMessage(error) })
    })
  }

  private emitSnapshot(): void {
    this.options.emit({ type: 'status', snapshot: this.snapshot() })
  }

  private setStatus(status: AgentStatus, detail?: string): void {
    this.status = status
    this.detail = detail
    this.options.emit({ type: 'status', snapshot: this.snapshot() })
  }
}

export type { SessionSupport } from './announced'
