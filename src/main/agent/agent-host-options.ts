/**
 * Options de l'hôte d'agent (`AgentHost`), délais et options d'un message : sortis
 * d'`agent-host.ts` pour lui faire de la place (fiche 303). Types seulement, plus `TIMEOUTS`.
 */
import type { AgentEvent, ApiKeyInfo, ControlValue } from '@shared/agent'
import type { CommandRuleVerdict } from '@shared/approval-rules'
import type { MessageOrigin } from '@shared/children'
import type { ContextSource } from '@shared/context-mentions'
import type { TranscriptItem } from '@shared/transcript'
import type { EnvChanges } from '../agent-config/api-keys'
import type { NetworkSource } from '../agent-config/network-env'
import type { AppToolModule } from '../mcp/tools'
import type { NetworkWatch } from '../network-watch'
import { GENTLE_EXIT_MS } from '../process-tree'
import type { SessionDirectories } from './additional-directories'
import type { AppToolsEndpointOptions } from './app-tools-endpoint'
import type { AgentAnnouncement } from './capabilities'
import type { AgentProfile } from './profiles'
import type { SessionContext } from './prompt-content'
import type { RefusedModelsOfProfile } from './refused-models'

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
   * Règles « refusé partout » de l'agent sur une commande (fiche 215 ; enveloppes : fiche 318) :
   * les outils de l'app ne lancent pas une commande refusée, demandent à chaque fois une commande
   * douteuse. Absent : agent sans règles d'approbation.
   */
  commandRule?: (command: string) => CommandRuleVerdict | undefined
  /** « Toujours demander avant que Bobine lance une commande » (fiche 318), lu à chaque appel. */
  askEveryCommand?: () => boolean
  /** Modules d'outils de l'app proposés en plus de `ask_user` (navigateur, simulateur…). */
  toolModules?: readonly AppToolModule[]
  /** Demander l'autorisation même pour les outils de l'app qui n'agissent que dans l'app. */
  confirmAppTools?: boolean
  /** Attente maximale d'une réponse à `ask_user` avant de laisser l'agent finir son tour. */
  askUserWaitMs?: number
  /**
   * La file d'attente ne part pas seule (plafond de coût atteint, fiche 303) : elle reste visible
   * et part quand rien ne la retient plus (`resumeQueue`) ou sur « Envoyer maintenant ».
   */
  holdQueue?: () => boolean
  /**
   * Un plafond de coût suit cette conversation (fiche 317) : la file et les réponses tardives
   * attendent la fin de la lecture du coût du tour (relu après lui, Bob) avant de partir.
   */
  costWatched?: () => boolean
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
  loadSubagentWork?: (sessionId: string, cwd?: string) => Promise<TranscriptItem[]>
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
  replayWaitMs: 2_000,
  /**
   * Réponse à `session/close` (fiche 317) : sans elle, un agent qui ne répond pas à la fermeture
   * n'était jamais arrêté (conversation archivée ou mise en veille). Au-delà, l'appel échoue et
   * l'appelant arrête le processus. Plus court que la suppression : rien n'attend la fermeture
   * (elle précède seulement l'arrêt), et un délai dépassé ne perd rien (la session reste dans
   * l'historique de l'agent, comme après une fermeture réussie).
   */
  sessionCloseMs: 10_000,
  /**
   * Réponse à `session/delete`, par requête : la même borne que la suppression des sessions par
   * un agent de courte durée (`session-list.ts`, qui la reprend). Les suppressions qu'un
   * utilisateur attend gardent une borne d'ensemble plus courte autour de l'appel (20 s pour une
   * conversation, `AGENT_DELETE_TIMEOUT_MS` ; 3 s pour la rédaction du message de commit).
   */
  sessionDeleteMs: 30_000,
  /**
   * Arrêt progressif (fiche 353) : après la fin de son entrée standard, l'agent a ce délai en tout
   * (fermeture de la session comprise, en quittant) pour sortir de lui-même — Bob 2.1.0 lance alors
   * ses hooks `SessionEnd` — avant SIGTERM, puis SIGKILL 3 s plus tard.
   */
  agentExitMs: GENTLE_EXIT_MS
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
