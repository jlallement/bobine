/**
 * Format des scénarios de l'agent factice et interpréteur qui les joue.
 *
 * Un scénario est une liste d'étapes jouées pendant un tour de prompt. Les étapes émettent des
 * `session/update`, demandent des permissions ou des élicitations au client, et peuvent brancher
 * selon la réponse. Voir docs/mock-agent.md.
 */
import { spawn as spawnChild } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { methods, RequestError } from '../shared/acp-sdk.mts'
import { createTwoFilesPatch, structuredPatch } from 'diff'
import type {
  AgentContext,
  ContentBlock,
  ElicitationSchema,
  McpServer,
  PermissionOption,
  RequestPermissionResponse,
  SessionUpdate,
  StopReason,
  ToolCallUpdate,
  Usage
} from '../shared/acp-sdk.mts'
import { closeStdout } from './close-stdout.mts'
import { waitWhileLocked } from './verrou-fin-de-tour.mts'
import { say, sayAll, type MockLanguage } from './langue.mts'

/** Connexion faite dans un terminal (`touch .mock-agent-logged-in`, comme `opencode auth login`). */
export const LOGIN_MARKER = '.mock-agent-logged-in'

/**
 * Quand l'agent retire sa demande d'autorisation : après `afterTicks` pas, ou dès que le fichier
 * `whenFile` (relatif au dossier de la session) existe. Le second sert aux essais qui doivent voir
 * la carte avant son retrait : le retrait suit alors leur signal, pas une durée devinée (fiche 250).
 */
export type AgentWithdrawal = ({ afterTicks: number } | { whenFile: string }) & { steps: Step[] }

export type Step =
  /** Texte de l'agent, envoyé en plusieurs morceaux (streaming). */
  | {
      kind: 'text'
      text: string
      /** `messageId` d'ACP sur chaque morceau, comme OpenCode 2.3.0 (fiche 232). */
      messageId?: string
    }
  /** Réflexion de l'agent (agent_thought_chunk), en streaming. */
  | { kind: 'thought'; text: string }
  /** N'importe quel `session/update` brut. */
  | { kind: 'update'; update: SessionUpdate }
  /** Pause, en multiples du délai de base (`--delay`). */
  | { kind: 'pause'; ticks: number }
  /**
   * Tenu tant que le verrou `--verrou-fin-de-tour` existe, en plein tour (essais qui ne doivent pas
   * dépendre de la vitesse) ; une interruption l'arrête. Sans verrou : rien.
   */
  | { kind: 'hold' }
  /**
   * Branches jouées en même temps (appels d'outils parallèles, comme OpenCode) ; l'étape se termine
   * quand toutes ont fini (fiche 124).
   */
  | { kind: 'parallel'; branches: Step[][] }
  /** Demande de permission ; on joue la branche correspondant à l'option choisie. */
  | {
      kind: 'permission'
      toolCall: ToolCallUpdate
      options: PermissionOption[]
      branches: Record<string, Step[]>
      /**
       * Comme Bob 2.0.9 (écriture hors du dossier) : l'agent retire sa demande (`$/cancel_request`)
       * sans attendre l'utilisateur ; le tour continue avec `steps` quand le client a répondu
       * (fiche 214). Une réponse de l'utilisateur arrivée avant n'est pas retirée.
       */
      agentCancels?: AgentWithdrawal
    }
  /** Formulaire demandé à l'utilisateur (élicitation, comme Bob avec MCP). */
  | {
      kind: 'elicitation'
      message: string
      /** Formulaire (mode `form`)… */
      schema?: ElicitationSchema
      /** …ou lien à ouvrir dans le navigateur (mode `url`). */
      url?: string
      /** Appel d'outil qui pose la question (comme `AskUserQuestion` de Claude Code). */
      toolCallId?: string
      onAccept: (content: Record<string, unknown>) => Step[]
      onDecline: Step[]
    }
  /** Décrit le prompt reçu (texte, images, fichiers) : utile pour tester l'envoi de contenu. */
  | { kind: 'echo' }
  /** Décrit le contexte caché reçu avant le message (bascule d'agent, fiche 108 ; branche, 023). */
  | { kind: 'context' }
  /** Dit le dossier de travail et les autres dossiers reçus à l'ouverture de session (fiche 179). */
  | { kind: 'folders' }
  /** Décrit l'aparté reçu (fiche 180) : consigne de lecture seule, fil joint ou non, réglages. */
  | { kind: 'aside' }
  /**
   * Message de commit tiré de la demande reçue (fiche 246) : fichiers, notes, contenus retenus.
   * `pauseMs` : un mot à la fois, avec cette pause entre deux (fiche 327, le texte arrive dans le
   * champ du pupitre).
   */
  | { kind: 'commit-message'; pauseMs?: number }
  /**
   * Appelle l'outil `ask_user` du serveur MCP fourni par le client, comme Bob 2.0.6 : carte d'outil
   * « Running Ask User (serveur) », demande d'autorisation, puis `tools/call` en HTTP.
   */
  | {
      kind: 'ask-user'
      args: Record<string, unknown>
      onResult: (text: string) => Step[]
      /**
       * Appel MCP direct, sans carte ni autorisation dans le flux de la session : un sous-agent
       * d'OpenCode 2.3.0 dont le travail n'est plus relayé après le tour du parent (fiche 232).
       */
      silent?: boolean
    }
  /** Appelle un outil du serveur MCP du client avec la même mise en scène (images non relayées). */
  | {
      kind: 'mcp-tool'
      tool: string
      args: Record<string, unknown>
      onResult: (text: string) => Step[]
    }
  /** Demande au serveur MCP du client ses outils (`tools/list`), sans carte : noms séparés par « , ». */
  | { kind: 'mcp-list'; onResult: (names: string) => Step[] }
  /**
   * Comme OpenCode 2 (« Code Mode », fiche 079) : une carte `execute` dont le code appelle des
   * outils du serveur MCP du client, sans demande d'autorisation ; les appels MCP arrivent pendant
   * que la carte est en cours.
   */
  | {
      kind: 'code-mode'
      calls: { tool: string; args: Record<string, unknown> }[]
      onResult: (text: string) => Step[]
    }
  /** Joue des étapes au nom d'une session enfant (sous-agent). */
  | { kind: 'child'; sessionId: string; steps: Step[] }
  /**
   * Travail d'un sous-agent relayé dans le flux de la session, comme OpenCode 2.0.31 (fiche 078) :
   * `_meta["opencode/child-session"]` sur chaque mise à jour, identifiants d'outil préfixés
   * `<session>:`, titres préfixés « <titre> : ».
   */
  | {
      kind: 'opencode-child'
      child: { id: string; parentId: string; depth?: number; title?: string }
      steps: Step[]
    }
  /**
   * Garde une session de sous-agent, rechargeable par `session/load` comme chez OpenCode 1.19
   * (fiche 053) : son échange est mémorisé sans être envoyé.
   */
  | {
      kind: 'child-session'
      sessionId: string
      history: SessionUpdate[]
      /**
       * Sous-agent en arrière-plan (OpenCode 2, fiche 122) : la session est réécrite avec cet
       * échange `afterMs` après, sans attendre (il finit après son outil, voire après le tour).
       */
      later?: { afterMs: number; history: SessionUpdate[] }
      /**
       * Dossier où le sous-agent a déplacé sa session (`session_move` d'OpenCode 2.3.0, chasse 1.4,
       * F1) : `{cwd}` y est le dossier de la session du parent ; créé s'il manque. La session y
       * appartient : avec `session.loadInOwnCwd`, `session/load` d'ailleurs est refusé.
       */
      cwd?: string
    }
  /**
   * Écrit dans la base de Bob (`--bob-db`), comme Bob 2.0.6 pendant un sous-agent (fiche 053) :
   * ligne créée au lancement, coût réécrit à chaque dépense, terminée à la fin. Sans base : rien.
   */
  | { kind: 'bob-subagent'; id: string; title?: string; cost?: number; done?: boolean }
  /**
   * Coût de la tâche écrit **pendant** le tour (`--cout-bob`), comme Bob 2.1.0 qui enregistre sa
   * dépense au fil des requêtes (recette de la 1.2.0-beta.1, « Appliquer ») : l'app le relit à la
   * fin d'un outil, avant la fin du tour. Sans `--cout-bob` : rien.
   */
  | { kind: 'bob-cost'; amount: number }
  /**
   * Modifie un fichier du dossier de la session, comme l'outil d'édition d'un agent : carte d'outil
   * avec le diff (texte complet avant / après), écriture réelle, puis outil terminé.
   * `edit` : remplace un extrait ; sinon `content` est le nouveau contenu complet.
   */
  | {
      kind: 'edit-file'
      path: string
      content?: string
      edit?: { from: string; to: string }
      /**
       * Fichier créé annoncé avec `oldText: ""` au lieu de `null`, directement `in_progress` (sans
       * proposition avant l'écriture) : forme jamais relevée chez Bob, qui propose l'outil puis
       * attend l'autorisation (scénario `creation-bob`). Le main ne peut rien constater : l'app y
       * voit une modification (fiche 203, limite connue).
       */
      emptyOldText?: boolean
    }
  /**
   * Outil « patch » d'OpenCode 2.0.32 (fiche 096) : modifie des fichiers du dossier de la session
   * (`content` : contenu complet ; `edit` : remplace un extrait, fichier absent ignoré), carte
   * terminée avec un diff par fichier et `rawOutput.metadata.files[]`. Le rejeu garde la forme
   * qu'OpenCode renvoie quand le fichier a changé depuis : sans diff, sauf pour un fichier créé.
   */
  | {
      kind: 'opencode-patch'
      files: { path: string; content?: string; edit?: { from: string; to: string } }[]
    }
  /**
   * Outil `write` d'OpenCode 2.2.5 (fiche 202, traces `__traces__/opencode-2.2.5/creation-*`) :
   * annoncé sans rien, puis son entrée (`rawInput: { path, content }`) ; fini par un seul texte,
   * « Created file successfully » ou « Wrote file successfully », SANS diff. `ask` : demande
   * d'autorisation d'abord, seule à porter le diff (permission `edit: ask` d'OpenCode).
   */
  | { kind: 'opencode-write'; path: string; content: string; ask?: boolean }
  /**
   * Écrit un fichier du dossier de la session sans rien dire à l'app (ni carte, ni message) : ce
   * que fait l'outil d'un agent entre son autorisation et sa fin (fiche 203, scénarios Bob).
   */
  | { kind: 'write-file'; path: string; content: string }
  /** Supprime un fichier du dossier de la session sans rien dire à l'app ; absent : rien (fiche 312). */
  | { kind: 'remove-file'; path: string }
  /**
   * Étapes jouées `afterMs` plus tard, hors du tour : le tour finit sans les attendre, comme OpenCode
   * 2.3.0 qui répond de lui-même au rapport d'un sous-agent en arrière-plan, sans `session/prompt`
   * (relevé le 2026-11-16). `--arriere-plan-ms` remplace ce délai, comme pour `child-session`.
   */
  | { kind: 'after-turn'; afterMs: number; steps: Step[] }
  /**
   * Le tour finit en `cancelled` sans que le client l'ait demandé, comme OpenCode 2.3.0 après une
   * question écartée (`decline`), relevé le 2026-11-16 (fiche 232).
   */
  | { kind: 'stop-cancelled' }
  /** Suite différente selon le message reçu (contient `includes`, sans tenir compte de la casse). */
  | { kind: 'when-prompt'; includes: string; then: Step[]; else: Step[] }
  /** Selon qu'un fichier existe dans le dossier de la session (fiche 240 : la fille le voit-elle ?). */
  | { kind: 'when-file'; path: string; then: Step[]; else: Step[] }
  /**
   * Étapes calculées d'après le message reçu (tous ses blocs de texte), le modèle de la session et
   * le nombre de blocs non textuels (pièces jointes) : scénarios du tour de table (fiche 285).
   */
  | {
      kind: 'computed'
      build: (input: {
        text: string
        model?: string
        attachments: number
        language: MockLanguage
      }) => Step[]
    }
  /** Suite différente selon le modèle de la session au moment du message (fiche 210). */
  | { kind: 'when-model'; model: string; then: Step[]; else: Step[] }
  /**
   * Suite écrite dans chaque langue de l'agent (`--langue`), pour des textes longs que le
   * dictionnaire de `langue.mts` ne couvre pas : scénarios « vitrine » (fiche 225).
   */
  | { kind: 'by-language'; fr: Step[]; en: Step[] }
  /**
   * Fait échouer le tour avec une erreur JSON-RPC interne : `message` s'ajoute à « Internal error »,
   * `data` est joint tel quel (Bob y met la cause, dans `details`). `code` : autre code JSON-RPC
   * (le message est alors `message` seul) ; `stderr` : ligne écrite avant sur la sortie d'erreur.
   */
  | { kind: 'fail'; message?: string; data?: unknown; code?: number; stderr?: string }
  /**
   * `authRequired` (comme OpenCode 2.2.5) tant que `.mock-agent-logged-in` n'est pas là, ou que
   * la connexion SSO n'est pas refaite (D10). `error` : l'erreur JSON-RPC envoyée à la place (Bob
   * 2.0.9 : `-32603` « Invalid or expired API key », fiche 200).
   */
  | { kind: 'login-required'; error?: { code: number; message: string; data?: unknown } }
  /**
   * Panne passagère (fiche 142) : `fail` les `failures` premières fois que la session passe par
   * cette étape (une reconnexion renvoie le même message), puis `then`.
   */
  | { kind: 'flaky'; failures: number; fail: Step; then: Step[] }
  /** Le processus s'arrête net (plantage), après un message sur stderr. */
  | { kind: 'crash'; code?: number; stderr?: string }
  /**
   * Ne répond plus du tout : le tour ne se termine jamais, même après `session/cancel`. `text` est
   * envoyé d'un bloc juste avant (aucun moment où « Stop » interromprait encore le tour).
   */
  | { kind: 'hang'; text?: string }
  /**
   * Reprise d'OpenCode 2.3.0 qui ne joint pas son modèle (fiche 275) : `session_info_update` à
   * `_meta["opencode/retry"]`, tentative `attempt`, la suivante dans `inMs` (heure réelle).
   */
  | { kind: 'opencode-retry'; attempt: number; inMs: number; message: string }
  /** Écrit une ligne qui n'est pas du JSON-RPC sur stdout (journal mal placé). */
  | { kind: 'stdout-noise'; text: string }
  /**
   * Notification `auth/status_update` (stable depuis le schéma ACP 1.36, fiche 348) : état de
   * connexion de l'agent, hors session. L'app ne la lit pas encore.
   */
  | { kind: 'auth-status'; state: string; accounts?: { label: string; active?: boolean }[] }
  /**
   * Lance une commande dans le groupe de l'agent, sans l'attendre (fiche 195) : comme la commande
   * d'un vrai agent, qui lui survit s'il meurt (`kill -9`).
   */
  | {
      kind: 'spawn'
      command: string
      args: string[]
      /**
       * Détaché par l'agent (nouvelle session, comme `setsid` ou `nohup … &` dans un shell à part) :
       * hors du groupe de l'agent, Bobine ne le voit pas (fiche 195, M3).
       */
      detached?: boolean
    }
  /** Le processus reçoit un signal (fiche 195) : `SIGKILL`, `SIGSEGV`… mort sans un mot. */
  | { kind: 'signal'; signal: NodeJS.Signals }
  /**
   * Attend `session/cancel`, puis fait échouer le tour avec `fail` au lieu de répondre `cancelled`
   * (fiche 303) : requête déjà en échec réseau quand l'arrêt arrive.
   */
  | { kind: 'fail-after-cancel'; fail: Extract<Step, { kind: 'fail' }> }
  /** Flot sur stderr (fiche 195) : `lines` lignes de `bytes` octets, puis le tour continue. */
  | { kind: 'stderr-flood'; lines: number; bytes: number }
  /**
   * Ferme stdout et ne répond plus (fiche 195) : connexion coupée, processus vivant. Seul son
   * arrêt par l'app le termine.
   */
  | { kind: 'close-stdout' }

export interface Scenario {
  description: string
  steps: Step[]
  /** Raison d'arrêt renvoyée en fin de tour (défaut : `end_turn`). */
  stopReason?: StopReason
  /**
   * Consommation du tour telle que l'agent la rapporte (fiche 245), à la place de la consommation
   * simulée : `usage` de la réponse à `session/prompt` et coût du tour ajouté au coût cumulé
   * annoncé par `usage_update` (forme d'OpenCode 2.3.0 : `inputTokens` hors cache, `totalTokens` =
   * entrée + sortie + cache + réflexion).
   */
  turnUsage?: {
    usage: Usage
    /** Coût du tour en dollars (0 : coût annoncé mais nul, comme les filles de la recette). */
    cost: number
    /** Remplissage du contexte annoncé par `usage_update` (`used` / `size`). */
    context: { used: number; size: number }
  }
  /**
   * Le tour ne chiffre rien (fiche 257) : ni `usage_update` ni `usage` dans la réponse, comme
   * OpenCode 2.3.0 après `/compact`.
   */
  withoutUsage?: true
  /**
   * Scénario joué par `/compact` dans une session lancée avec celui-ci (défaut : `compaction`).
   */
  compactWith?: string
  /**
   * Commandes « / » annoncées en plus à l'ouverture de session par un agent lancé avec ce
   * scénario (`/goal` d'OpenCode 2.5.1, fiche 351) : l'app n'y joint rien de son contexte.
   */
  commands?: { name: string; description: string; input?: { hint: string } }[]
  /**
   * Ce que l'agent annonce à `initialize` à la place de ses valeurs (fiche 198) : version de
   * l'agent (défaut `0.1.0`), version du protocole ACP (défaut : celle du SDK ; `null` : absente).
   */
  announce?: { version?: string; protocolVersion?: number | null }
  /** Comportements de session, pour simuler les particularités de Bob. */
  session?: {
    /** `session/new` échoue tant que `authenticate` n'a pas été appelé. */
    requireAuth?: boolean
    /**
     * SSO fini dans le navigateur mais `authenticate` qui ne répond jamais (fiche 207) : la
     * connexion est notée (`.mock-agent-logged-in` dans le dossier de lancement), un agent relancé
     * ouvre donc sa session.
     */
    ssoNeverAnswers?: boolean
    /** `session/new` échoue : workspace non approuvé. */
    untrustedWorkspace?: boolean
    /**
     * Connexion « dans un terminal » (comme `opencode-login`) : `session/new` échoue tant que le
     * fichier `.mock-agent-logged-in` n'est pas dans le dossier (ou sans `MOCK_AGENT_API_KEY`).
     */
    terminalLogin?: boolean
    /**
     * Connexion expirée (comme OpenCode 2.2.5) : la session s'ouvre ; c'est l'étape
     * `login-required` qui refuse le message. `terminal` : méthode « terminal » annoncée (fichier
     * `.mock-agent-logged-in`) ; `sso` : méthode SSO (`authenticate`, comme Bob).
     */
    expiredLogin?: 'terminal' | 'sso'
    /** `session/load` refusé lui aussi (`authRequired`) tant que la connexion n'est pas refaite. */
    reopenNeedsLogin?: boolean
    /**
     * Comme OpenCode (2.0.31, relevé à nouveau sur 2.3.0 le 2026-12-02, chasse 1.4 F1) :
     * `session/load` d'une session dans un autre dossier que le sien est refusé, `-32602`
     * « Invalid params: session <id> does not belong to cwd: <cwd> », `data: { sessionId, cwd }`.
     */
    loadInOwnCwd?: boolean
    /**
     * Avec `requireAuth` : `session/load` refusé lui aussi (`authRequired`) sans clé d'API ni
     * `authenticate`, comme Bob déconnecté (« session/new (et la réouverture) répond -32000 »,
     * `docs/acp.md`, fiche 200 ; fiche 243).
     */
    reopenNeedsAuth?: boolean
    /**
     * Modèles proposés, en liste plate « fournisseur/Nom » comme OpenCode 2.3.0, et modèle courant
     * d'une session neuve (fiche 245, D16 : l'essai de l'accueil reçoit un autre modèle que celui
     * de la conversation). Un modèle absent de la liste est refusé (`invalidParams`).
     */
    models?: {
      options: { value: string; name: string }[]
      start: string
      /**
       * Hors de tout tour, `correctAfterMs` après `session/new`, l'agent passe au premier modèle de
       * la liste et l'annonce (`config_option_update`, fiche 314).
       */
      correctAfterMs?: number
      /**
       * Modèle de la session rouverte (`session/load`) une fois la connexion refaite (fichier
       * `.mock-agent-logged-in`) : l'agent reconnecté a pris un autre modèle, absent ou non de la
       * liste (chasse 1.4, M1 de la fiche 314).
       */
      afterLogin?: string
      /** Avec `afterLogin` : les modèles que propose alors la session (sinon ceux d'avant). */
      afterLoginOptions?: { value: string; name: string }[]
    }
    /** Licence à accepter (Bob) : `-32600` tant que `.mock-agent-license` n'est pas dans le dossier. */
    requireLicense?: boolean
    /**
     * Limite d'étapes comptée sur toute la session, comme Bob 2.0.9 (fiche 209) : voir
     * `limite-etapes.mts`.
     */
    stepLimit?: StepLimit
  }
}

/** Limite d'étapes d'une session (fiche 209). */
export interface StepLimit {
  /**
   * Compteur enregistré avec la session : il survit à une relance de l'agent (`session/load` ne le
   * remet pas à zéro). Sinon, il vit dans le processus, comme le compte de Bob 2.0.9.
   */
  persistent?: boolean
  /** Étapes jouées quand le message demande de continuer (il contient « continu »). */
  continueSteps: Step[]
}

export interface TurnContext {
  sessionId: string
  prompt: ContentBlock[]
  /** Serveurs MCP fournis par le client pour cette session. */
  mcpServers?: McpServer[]
  signal: AbortSignal
  /** Verrou de `--verrou-fin-de-tour`, que l'étape `hold` attend aussi. */
  turnLock?: string
  /** Délai de base (pauses des scénarios, outils), en millisecondes. 0 = aussi vite que possible. */
  delayMs: number
  /**
   * Délai entre deux morceaux de texte diffusés (réponse, réflexion) ; `delayMs` à défaut. Les
   * essais de bout en bout le réduisent (fiche 279) : le scénario `echo` rediffuse tout le contexte
   * joint par l'app, des centaines de mots, sans que les pauses des scénarios changent.
   */
  chunkDelayMs?: number
  client: AgentContext
  /** Dossier de la session (étape `edit-file`). */
  cwd?: string
  /** `authenticate` (SSO simulé) déjà appelé dans ce processus (étape `login-required`). */
  loggedIn?: boolean
  /** Autres dossiers reçus à l'ouverture de la session (étape `folders`, fiche 179). */
  additionalDirectories?: readonly string[]
  /** Modèle de la session au moment du message (étape `when-model`). */
  model?: string
  /** Résumé des réglages de session (mode, modèle…), affiché par l'étape `echo`. */
  describeSession?: () => string
  /** Transforme chaque update avant l'envoi (travail d'un sous-agent d'OpenCode 2). */
  project?: (update: SessionUpdate) => SessionUpdate
  /**
   * Appelé pour chaque update envoyée, sous la forme que l'agent rejouera (l'agent s'en sert pour
   * mémoriser l'échange).
   */
  onUpdate?: (sessionId: string, update: SessionUpdate) => void
  /** Mémorise une session de sous-agent (étape `child-session`). */
  saveChildSession?: (sessionId: string, history: SessionUpdate[], cwd?: string) => void
  /** Étapes `after-turn` jouées : l'échange, qu'elles ont allongé, est réenregistré. */
  afterTurnPlayed?: () => void
  /** Base de Bob où écrire les sous-agents (étape `bob-subagent`), jamais celle de l'utilisateur. */
  bobDb?: string
  /** Dépense écrite tout de suite dans la base de Bob (étape `bob-cost`, `--cout-bob`). */
  chargeBobNow?: (amount: number) => void
  /** Agent sans plan (`--sans-plan`, fiche 139) : les mises à jour `plan` ne partent pas. */
  withoutPlan?: boolean
  /**
   * Délai de fin des sous-agents en arrière-plan (`--arriere-plan-ms`, fiche 139), à la place de
   * celui du scénario (4 s, 12 s) : la grille de conformité n'attend pas.
   */
  backgroundMs?: number
  /** Langue des textes envoyés (fiche 167) ; français par défaut. */
  language?: MockLanguage
}

/** Levée quand le tour est annulé par le client (`session/cancel`). */
export class TurnCancelled extends Error {}

/** Échec qui passe même après `session/cancel` (étape `fail-after-cancel`, fiche 303). */
export class FailAfterCancel extends Error {
  readonly failure: unknown
  constructor(failure: unknown) {
    super('échec après l’arrêt')
    this.failure = failure
  }
}

export async function playSteps(steps: Step[], ctx: TurnContext): Promise<void> {
  for (const step of steps) {
    await playStep(step, ctx)
  }
}

async function playStep(step: Step, ctx: TurnContext): Promise<void> {
  switch (step.kind) {
    case 'text':
      return streamChunks(ctx, say(step.text, lang(ctx)), 'agent_message_chunk', step.messageId)
    case 'thought':
      return streamChunks(ctx, say(step.text, lang(ctx)), 'agent_thought_chunk')
    case 'update':
      return send(ctx, sayAll(step.update, lang(ctx)))
    case 'pause':
      return tick(ctx, step.ticks)
    case 'hold':
      return ctx.turnLock ? waitWhileLocked(ctx.turnLock, ctx.sessionId, ctx.signal) : undefined
    case 'parallel':
      await Promise.all(step.branches.map((branch) => playSteps(branch, ctx)))
      return
    case 'permission': {
      const withdrawal = new AbortController()
      const stopWatching = step.agentCancels
        ? withdrawWhen(step.agentCancels, ctx, () => withdrawal.abort())
        : undefined
      const response = await ctx.client
        .request(
          methods.client.session.requestPermission,
          {
            sessionId: ctx.sessionId,
            toolCall: inSessionPaths(ctx, sayAll(step.toolCall, lang(ctx))),
            options: sayAll(step.options, lang(ctx))
          },
          // L'annulation envoie `$/cancel_request` ; la réponse du client est attendue quand même.
          { cancellationSignal: withdrawal.signal }
        )
        .finally(() => stopWatching?.())
      if (
        step.agentCancels &&
        withdrawal.signal.aborted &&
        response.outcome.outcome !== 'selected'
      ) {
        return playSteps(step.agentCancels.steps, ctx)
      }
      if (response.outcome.outcome !== 'selected') throw new TurnCancelled()
      const branch = step.branches[response.outcome.optionId]
      if (!branch) throw RequestError.invalidParams({ optionId: response.outcome.optionId })
      return playSteps(branch, ctx)
    }
    case 'elicitation': {
      const response = await ctx.client.request(
        methods.client.elicitation.create,
        step.url
          ? {
              sessionId: ctx.sessionId,
              mode: 'url',
              elicitationId: `elicitation-${Date.now()}`,
              message: step.message,
              url: step.url
            }
          : {
              sessionId: ctx.sessionId,
              mode: 'form',
              message: step.message,
              requestedSchema: step.schema ?? { type: 'object', properties: {} },
              ...(step.toolCallId ? { toolCallId: step.toolCallId } : {})
            }
      )
      if (response.action === 'accept') {
        const content = 'content' in response && response.content ? response.content : {}
        return playSteps(step.onAccept(content as Record<string, unknown>), ctx)
      }
      if (response.action === 'cancel') throw new TurnCancelled()
      return playSteps(step.onDecline, ctx)
    }
    case 'echo': {
      const header = ctx.describeSession ? `${ctx.describeSession()}\n\n` : ''
      const received = describePrompt(ctx.prompt, lang(ctx))
      return streamChunks(ctx, header + received, 'agent_message_chunk')
    }
    case 'context':
      return streamChunks(ctx, describeContext(ctx.prompt), 'agent_message_chunk')
    case 'folders':
      return streamChunks(ctx, describeFolders(ctx), 'agent_message_chunk')
    case 'commit-message':
      if (step.pauseMs === undefined)
        return streamChunks(ctx, describeCommitRequest(ctx.prompt), 'agent_message_chunk')
      {
        // Le sujet un mot à la fois ; le corps d'un coup, une fois la première ligne finie.
        const reply = describeCommitRequest(ctx.prompt)
        const cut = reply.indexOf('\n')
        const subject = cut < 0 ? reply : reply.slice(0, cut)
        for (const word of splitIntoChunks(subject, 1)) {
          await send(ctx, {
            sessionUpdate: 'agent_message_chunk',
            content: { type: 'text', text: word }
          })
          await wait(ctx, step.pauseMs)
        }
        if (cut >= 0) return streamChunks(ctx, reply.slice(cut), 'agent_message_chunk')
        return
      }
    case 'aside':
      return streamChunks(
        ctx,
        describeAside(ctx.prompt, lang(ctx), ctx.describeSession?.()),
        'agent_message_chunk'
      )
    case 'child':
      return playSteps(step.steps, { ...ctx, sessionId: step.sessionId })
    case 'opencode-child':
      return playSteps(step.steps, { ...ctx, project: openCodeChild(step.child) })
    case 'child-session': {
      const cwd = step.cwd && ctx.cwd ? inCwd(ctx.cwd, step.cwd) : undefined
      if (cwd) await mkdir(cwd, { recursive: true })
      ctx.saveChildSession?.(step.sessionId, step.history, cwd)
      const later = step.later
      if (later)
        setTimeout(
          () => ctx.saveChildSession?.(step.sessionId, later.history, cwd),
          ctx.backgroundMs ?? later.afterMs
        )
      return
    }
    case 'stop-cancelled':
      throw new TurnCancelled()
    case 'after-turn': {
      // Hors du tour : un `session/cancel` du tour fini ne les arrête pas.
      const late: TurnContext = { ...ctx, signal: new AbortController().signal }
      setTimeout(() => {
        void playSteps(step.steps, late)
          .catch(() => undefined)
          .then(() => ctx.afterTurnPlayed?.())
      }, ctx.backgroundMs ?? step.afterMs)
      return
    }
    case 'bob-subagent':
      if (ctx.bobDb) writeBobSubagent(ctx.bobDb, ctx.sessionId, step)
      return
    case 'bob-cost':
      ctx.chargeBobNow?.(step.amount)
      return
    case 'ask-user':
      return playSteps(
        step.onResult(
          step.silent
            ? await callMcpToolSilently(ctx, 'ask_user', step.args)
            : await callMcpTool(ctx, 'ask_user', step.args)
        ),
        ctx
      )
    case 'mcp-tool':
      return playSteps(step.onResult(await callMcpTool(ctx, step.tool, step.args)), ctx)
    case 'mcp-list':
      return playSteps(step.onResult(await listMcpTools(ctx)), ctx)
    case 'code-mode':
      return playSteps(step.onResult(await runCodeMode(ctx, step.calls)), ctx)
    case 'edit-file':
      return editFile(ctx, step)
    case 'opencode-patch':
      return openCodePatch(ctx, step)
    case 'opencode-write':
      return openCodeWrite(ctx, step)
    case 'write-file': {
      const path = inSession(ctx, step.path)
      await mkdir(dirname(path), { recursive: true })
      return writeFile(path, step.content)
    }
    case 'remove-file':
      return rm(inSession(ctx, step.path), { force: true })
    case 'when-prompt': {
      const text = ctx.prompt
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('\n')
        .toLowerCase()
      return playSteps(text.includes(step.includes.toLowerCase()) ? step.then : step.else, ctx)
    }
    case 'when-model':
      return playSteps(ctx.model === step.model ? step.then : step.else, ctx)
    case 'computed': {
      const text = ctx.prompt.map((b) => (b.type === 'text' ? b.text : '')).join('\n')
      const attachments = ctx.prompt.filter((b) => b.type !== 'text').length
      return playSteps(
        step.build({
          text,
          ...(ctx.model ? { model: ctx.model } : {}),
          attachments,
          language: lang(ctx)
        }),
        ctx
      )
    }
    case 'when-file':
      return playSteps(existsSync(join(ctx.cwd ?? '.', step.path)) ? step.then : step.else, ctx)
    case 'by-language':
      return playSteps(lang(ctx) === 'en' ? step.en : step.fr, ctx)
    case 'login-required':
      if (
        ctx.loggedIn ||
        existsSync(join(ctx.cwd ?? '.', LOGIN_MARKER)) ||
        existsSync(join(process.cwd(), LOGIN_MARKER))
      )
        return
      if (step.error) throw new RequestError(step.error.code, step.error.message, step.error.data)
      throw RequestError.authRequired({}, 'provider authentication required')
    case 'fail':
      if (step.stderr) process.stderr.write(`${step.stderr}\n`)
      if (step.code !== undefined) throw new RequestError(step.code, step.message ?? '', step.data)
      throw RequestError.internalError(step.data, step.message)
    case 'flaky': {
      const seen = flakyRuns.get(step) ?? new Map<string, number>()
      flakyRuns.set(step, seen)
      const runs = seen.get(ctx.sessionId) ?? 0
      seen.set(ctx.sessionId, runs + 1)
      return runs < step.failures ? playStep(step.fail, ctx) : playSteps(step.then, ctx)
    }
    case 'crash':
      if (step.stderr) process.stderr.write(`${step.stderr}\n`)
      // Laisse partir les updates déjà écrites, puis s'arrête sans répondre au tour.
      await new Promise((resolve) => setTimeout(resolve, 20))
      process.exit(step.code ?? 1)
      return
    case 'hang':
      if (step.text)
        await send(ctx, {
          sessionUpdate: 'agent_message_chunk',
          content: { type: 'text', text: say(step.text, lang(ctx)) }
        })
      // Ignore `session/cancel` : seul l'arrêt du processus termine ce tour.
      return new Promise<void>(() => {})
    case 'opencode-retry':
      return send(ctx, {
        sessionUpdate: 'session_info_update',
        _meta: {
          'opencode/retry': {
            attempt: step.attempt,
            nextRetryAt: new Date(Date.now() + step.inMs).toISOString(),
            error: { type: 'provider.transport', message: step.message }
          }
        }
      })
    case 'stdout-noise':
      process.stdout.write(`${step.text}\n`)
      return
    case 'auth-status':
      return ctx.client.notify(methods.client.auth.statusUpdate, {
        state: step.state,
        ...(step.accounts ? { accounts: step.accounts } : {})
      })
    case 'spawn':
      spawnChild(step.command, step.args, {
        stdio: 'ignore',
        ...(step.detached ? { detached: true } : {})
      }).unref()
      return
    case 'fail-after-cancel': {
      const { signal } = ctx
      if (!signal.aborted) await new Promise((resolve) => signal.addEventListener('abort', resolve))
      throw new FailAfterCancel(await playStep(step.fail, ctx).catch((error: unknown) => error))
    }
    case 'signal':
      // Laisse partir les updates déjà écrites, comme `crash`.
      await new Promise((resolve) => setTimeout(resolve, 20))
      process.kill(process.pid, step.signal)
      return new Promise<void>(() => {})
    case 'stderr-flood': {
      const line = `${'bruit '.repeat(Math.ceil(step.bytes / 6)).slice(0, step.bytes)}\n`
      for (let i = 0; i < step.lines; i++) {
        if (!process.stderr.write(line))
          await new Promise((resolve) => process.stderr.once('drain', resolve))
      }
      return
    }
    case 'close-stdout':
      await new Promise((resolve) => setTimeout(resolve, 20))
      closeStdout()
      // Garde le processus en vie : sans ce minuteur, Node sortirait faute de travail.
      setInterval(() => {}, 60_000)
      return new Promise<void>(() => {})
  }
}

let editCount = 0

/** Passages de chaque étape `flaky`, par session. */
/** Message de Bob quand la licence IBM n'est pas acceptée (code -32600, 2.0.6 et 2.0.9). */
export const LICENSE_MESSAGE =
  'A license agreement is required. Review it with --show-license and accept it with --accept-license.'

/**
 * Connexion refusée au message par Bob 2.0.9 (`pnpm bob-probe`, 07/11, fiche 200) : SSO expiré ou
 * clé refusée, sa passerelle a répondu 401. Telle que reçue, `data` compris.
 */
export const BOB_EXPIRED_LOGIN = {
  code: -32603,
  message: 'Internal error',
  data: {
    details:
      'ApiKeyError: {"id":"harness","title":"Request Failed","description":"Invalid or expired API key."}'
  }
}

/**
 * Modèle refusé par OpenCode 2.3.0 (exploration du 2026-11-19, D6, fiche 259) : l'erreur telle que
 * reçue dans `agents.log`, `-32603` « Internal error: Model unavailable: openai/gpt-6.2-sol ».
 */
export function modelUnavailable(model: string): Step {
  return { kind: 'fail', code: -32603, message: `Internal error: Model unavailable: ${model}` }
}

/**
 * Modèle de la session indisponible, sans être nommé, chez OpenCode 2.3.0 (chasse 1.4 du 2026-12-02,
 * F4, Tidepool Alpha Free) : l'erreur telle que relevée par un essai isolé, code et `data` compris.
 */
export const UPSTREAM_MODEL_UNAVAILABLE: Step = {
  kind: 'fail',
  code: -32603,
  message: 'Internal error: Upstream request failed: Model is unavailable.',
  data: { service: 'session', errorName: 'provider.invalid-request' }
}

/**
 * Quota gratuit épuisé chez OpenCode 2.3.0 (recette du 2026-11-20, N3, fiche 267) : l'erreur telle
 * que reçue dans `agents.log`, au message, pour le modèle gratuit de la session.
 */
export const FREE_USAGE_LIMIT: Step = {
  kind: 'fail',
  code: -32603,
  message:
    'Internal error: Free usage limit reached. Connect a provider or subscribe to OpenCode Go to keep going, or switch models.'
}

/** Formulaire de licence de Bob 2.0.9 au premier message (élicitation `form`, relevé le 05/11). */
export const BOB_LICENSE_FORM_MESSAGE = [
  'Bob Shell requires the IBM license agreement. Review the license files:',
  '- /usr/local/lib/node_modules/@ibm/bob/dist/ibm-licence/license.txt',
  '- /usr/local/lib/node_modules/@ibm/bob/dist/ibm-licence/non_ibm_license.txt',
  '- /usr/local/lib/node_modules/@ibm/bob/dist/ibm-licence/notices.txt'
].join('\n')

const flakyRuns = new WeakMap<Step, Map<string, number>>()

async function editFile(
  ctx: TurnContext,
  step: Extract<Step, { kind: 'edit-file' }>
): Promise<void> {
  const path = inSession(ctx, step.path)
  const oldText = await readFile(path, 'utf8').catch(() => null)
  const newText = step.edit
    ? (oldText ?? '').replace(step.edit.from, step.edit.to)
    : (step.content ?? '')
  const toolCallId = `edit_${++editCount}`
  await send(ctx, {
    sessionUpdate: 'tool_call',
    toolCallId,
    title: `${oldText === null ? 'Création' : 'Modification'} de ${step.path}`,
    kind: 'edit',
    status: 'in_progress',
    locations: [{ path }],
    content: [{ type: 'diff', path, oldText: oldText ?? (step.emptyOldText ? '' : null), newText }]
  })
  await tick(ctx, 1)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, newText)
  await send(ctx, { sessionUpdate: 'tool_call_update', toolCallId, status: 'completed' })
}

/**
 * `{cwd}` dans un emplacement d'outil (`locations[].path`), son titre, une valeur texte de
 * `rawInput` ou le chemin d'un diff (`content[].path`, fiche 203) : le dossier de la session, pour
 * qu'un scénario cite des fichiers du dossier réel (chemins relatifs des cartes, fiche 107 ; titres
 * bruts de Bob, fiche 125). `{cwd:<relatif>}` : ce chemin résolu depuis le dossier de la session,
 * normalisé (`..` compris), comme l'emplacement absolu qu'OpenCode envoie pour un `workdir`
 * relatif (fiche 203, trace `commande-dans-un-sous-dossier`).
 */
function inSessionPaths<T extends SessionUpdate | ToolCallUpdate>(ctx: TurnContext, update: T): T {
  const cwd = ctx.cwd
  if (
    !cwd ||
    ('sessionUpdate' in update &&
      update.sessionUpdate !== 'tool_call' &&
      update.sessionUpdate !== 'tool_call_update')
  ) {
    return update
  }
  const tool = update as ToolCallUpdate
  const resolve = (value: string) => inCwd(cwd, value)
  const locations = tool.locations?.map((location) => ({
    ...location,
    path: resolve(location.path)
  }))
  const content = tool.content?.map((item) =>
    item.type === 'diff'
      ? { ...item, path: resolve(item.path) }
      : // Texte d'un résultat qui cite un dossier (`session_move`, chasse 1.4 F1).
        item.type === 'content' && item.content.type === 'text'
        ? { ...item, content: { ...item.content, text: resolve(item.content.text) } }
        : item
  )
  const raw = tool.rawInput
  const rawInput =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? Object.fromEntries(
          Object.entries(raw as Record<string, unknown>).map(([key, value]) => [
            key,
            typeof value === 'string' ? resolve(value) : value
          ])
        )
      : raw
  const rawOutput = tool.rawOutput !== undefined ? deepResolve(tool.rawOutput, resolve) : undefined
  return {
    ...update,
    ...(tool.title ? { title: resolve(tool.title) } : {}),
    ...(locations ? { locations } : {}),
    ...(content ? { content } : {}),
    ...(rawInput !== undefined ? { rawInput } : {}),
    ...(rawOutput !== undefined ? { rawOutput } : {})
  }
}

/** `{cwd}` et `{cwd:<relatif>}` d'une valeur texte, depuis le dossier `cwd`. */
function inCwd(cwd: string, value: string): string {
  return value
    .replace(/\{cwd:([^}]*)\}/g, (_, rel: string) => join(cwd, rel))
    .replaceAll('{cwd}', cwd)
}

/** Les textes d'une valeur JSON (`rawOutput`), à toute profondeur, passés par `resolve`. */
function deepResolve(value: unknown, resolve: (text: string) => string): unknown {
  if (typeof value === 'string') return resolve(value)
  if (Array.isArray(value)) return value.map((v) => deepResolve(v, resolve))
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepResolve(v, resolve)]))
  }
  return value
}

/** Chemin d'un fichier du dossier de la session ; jamais en dehors. */
function inSession(ctx: TurnContext, file: string): string {
  if (!ctx.cwd) throw RequestError.internalError(undefined, 'Dossier de session inconnu')
  const path = join(ctx.cwd, file)
  const rel = relative(ctx.cwd, path)
  if (rel.startsWith('..') || isAbsolute(rel)) throw RequestError.invalidParams({ path: file })
  return path
}

/**
 * Outil « patch » d'OpenCode 2.0.32, relevé dans l'essai du 2026-10-20 (fiche 096) : carte titrée
 * « patch » (`kind: edit`), `rawInput.patchText`, écriture réelle, puis carte terminée avec un diff
 * par fichier (texte complet) et `rawOutput.metadata.files[]` (`file` relatif, `patch` unifié en
 * `Index: <chemin absolu>`, `additions`, `deletions`, `status`).
 */
async function openCodePatch(
  ctx: TurnContext,
  step: Extract<Step, { kind: 'opencode-patch' }>
): Promise<void> {
  // Plusieurs entrées pour un même fichier s'enchaînent (un bloc du patch chacune).
  const byPath = new Map<
    string,
    { file: string; path: string; oldText: string | null; newText: string }
  >()
  for (const file of step.files) {
    const path = inSession(ctx, file.path)
    const known = byPath.get(path)
    const oldText = known ? known.oldText : await readFile(path, 'utf8').catch(() => null)
    const current = known ? known.newText : oldText
    if (file.edit && current === null) continue
    const newText = file.edit
      ? (current ?? '').replace(file.edit.from, file.edit.to)
      : (file.content ?? '')
    byPath.set(path, { file: file.path, path, oldText, newText })
  }
  const changes = [...byPath.values()].filter((c) => c.newText !== c.oldText)
  const toolCallId = `patch_${++editCount}`
  const mark = (c: (typeof changes)[number]) => (c.oldText === null ? 'A' : 'M')
  await send(ctx, {
    sessionUpdate: 'tool_call',
    toolCallId,
    title: 'patch',
    kind: 'edit',
    status: 'pending',
    rawInput: {}
  })
  await send(ctx, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'in_progress',
    locations: changes.map((c) => ({ path: c.path })),
    rawInput: {
      patchText: [
        '*** Begin Patch',
        ...changes.map((c) => `*** ${c.oldText === null ? 'Add' : 'Update'} File: ${c.file}`),
        '*** End Patch'
      ].join('\n')
    }
  })
  await tick(ctx, 1)
  for (const c of changes) {
    await mkdir(dirname(c.path), { recursive: true })
    await writeFile(c.path, c.newText)
  }
  const files = changes.map((c) => {
    const lines = structuredPatch(c.path, c.path, c.oldText ?? '', c.newText).hunks.flatMap(
      (h) => h.lines
    )
    return {
      file: c.file,
      patch: createTwoFilesPatch(c.path, c.path, c.oldText ?? '', c.newText),
      additions: lines.filter((l) => l.startsWith('+')).length,
      deletions: lines.filter((l) => l.startsWith('-')).length,
      status: c.oldText === null ? 'added' : 'modified'
    }
  })
  const text = {
    type: 'content' as const,
    content: {
      type: 'text' as const,
      text: [
        'Success. Updated the following files:',
        ...changes.map((c) => `${mark(c)} ${c.file}`)
      ].join('\n')
    }
  }
  const diffs = changes.map((c) => ({
    type: 'diff' as const,
    path: c.path,
    oldText: c.oldText,
    newText: c.newText
  }))
  const completed = {
    sessionUpdate: 'tool_call_update' as const,
    toolCallId,
    status: 'completed' as const,
    rawOutput: { metadata: { files } }
  }
  // Rejeu : OpenCode relit le fichier actuel et lui applique le patch à l'envers ; changé depuis,
  // plus de diff. Un fichier créé garde le sien.
  await send(
    ctx,
    { ...completed, content: [text, ...diffs] },
    { ...completed, content: [text, ...diffs.filter((d) => d.oldText === null)] }
  )
}

/** Outil `write` d'OpenCode 2.2.5, message pour message (voir l'étape `opencode-write`). */
async function openCodeWrite(
  ctx: TurnContext,
  step: Extract<Step, { kind: 'opencode-write' }>
): Promise<void> {
  const path = inSession(ctx, step.path)
  const oldText = await readFile(path, 'utf8').catch(() => null)
  const toolCallId = `write_${++editCount}`
  const locations = [{ path }]
  const rawInput = { path, content: step.content }
  await send(ctx, {
    sessionUpdate: 'tool_call',
    toolCallId,
    title: 'write',
    kind: 'edit',
    status: 'pending',
    locations: [],
    rawInput: {}
  })
  await tick(ctx, 1)
  await send(ctx, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'in_progress',
    kind: 'edit',
    title: 'write',
    locations,
    rawInput
  })
  const text = (t: string) => [
    { type: 'content' as const, content: { type: 'text' as const, text: t } }
  ]
  if (step.ask) {
    const answer: RequestPermissionResponse = await ctx.client.request(
      methods.client.session.requestPermission,
      {
        sessionId: ctx.sessionId,
        toolCall: {
          toolCallId,
          title: path,
          kind: 'edit',
          status: 'pending',
          locations,
          rawInput,
          content: [{ type: 'diff', path, oldText, newText: step.content }]
        },
        options: [
          { optionId: 'once', kind: 'allow_once', name: 'Allow once' },
          { optionId: 'always', kind: 'allow_always', name: 'Always allow' },
          { optionId: 'reject', kind: 'reject_once', name: 'Reject' }
        ]
      }
    )
    if (answer.outcome.outcome !== 'selected' || answer.outcome.optionId === 'reject') {
      await send(ctx, {
        sessionUpdate: 'tool_call_update',
        toolCallId,
        status: 'failed',
        content: text('The user rejected permission to use this specific tool call.')
      })
      return
    }
  }
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, step.content)
  const done = `${oldText === null ? 'Created' : 'Wrote'} file successfully: ${step.path}`
  await send(ctx, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'completed',
    locations,
    content: text(done),
    rawOutput: { metadata: { truncated: false } }
  })
}

async function streamChunks(
  ctx: TurnContext,
  text: string,
  sessionUpdate: 'agent_message_chunk' | 'agent_thought_chunk',
  messageId?: string
): Promise<void> {
  for (const chunk of splitIntoChunks(text)) {
    await send(ctx, {
      sessionUpdate,
      content: { type: 'text', text: chunk },
      ...(messageId ? { messageId } : {})
    })
    await wait(ctx, ctx.chunkDelayMs ?? ctx.delayMs)
  }
}

/**
 * Base de Bob d'essai, créée au besoin avec la table `tasks` relevée sur Bob 2.0.6, en mode WAL
 * comme la sienne (`bob.db-wal`, `bob.db-shm` : fiche 048). L'app la lit pendant que l'agent y
 * écrit. En mode journal (le défaut de SQLite, que le mock gardait à tort), une lecture qui croise
 * l'écriture la fait attendre ou échouer (`database is locked`, relevé sur `windows-latest`, fiche
 * 229 ; reproduit sur le Mac : 405 écritures sur 3 000 contre un lecteur en boucle), et chaque
 * transaction crée puis supprime `bob.db-journal`, ce que Windows refuse tant qu'un autre
 * processus tient le fichier. En WAL, les lectures ne bloquent pas l'écrivain (fiche 157, CI
 * Windows du 2026-11-19). Le délai d'attente (5 s, le défaut de better-sqlite3) reste pour deux
 * écrivains.
 */
function openBobDb(file: string): DatabaseSync {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file, { timeout: 5_000 })
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(`CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY, parent_id TEXT, task_type TEXT NOT NULL DEFAULT 'normal',
    title TEXT NOT NULL DEFAULT '', status TEXT, costs TEXT,
    created_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0)`)
  return db
}

/** Écritures d'une même ligne en une seule transaction : jamais lue à moitié écrite. */
function inTransaction(db: DatabaseSync, write: () => void): void {
  db.exec('BEGIN IMMEDIATE')
  try {
    write()
    db.exec('COMMIT')
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // Transaction déjà annulée par SQLite : l'erreur d'origine suffit.
    }
    throw error
  }
}

/**
 * Coût cumulé de la tâche d'une session, comme Bob 2.0.6 l'écrit après chaque réponse
 * (`--cout-bob`, fiche 109) : `{"cost":…,"contextTokens":…}`.
 */
export function writeBobTaskCost(file: string, sessionId: string, cost: number): void {
  const db = openBobDb(file)
  try {
    const now = Date.now()
    inTransaction(db, () => {
      db.prepare(
        `INSERT OR IGNORE INTO tasks (id, task_type, status, created_at, updated_at)
       VALUES (?, 'normal', 'running', ?, ?)`
      ).run(sessionId, now, now)
      db.prepare('UPDATE tasks SET costs = ?, updated_at = ? WHERE id = ?').run(
        JSON.stringify({ cost, contextTokens: 10_000 }),
        now,
        sessionId
      )
    })
  } finally {
    db.close()
  }
}

/**
 * Coût écrit après la réponse (`--cout-bob`), hors de tout tour : une erreur ne doit ni passer
 * inaperçue ni arrêter l'agent (Bob ne s'arrête pas pour ça). L'issue va sur stderr, que l'app
 * recopie dans `agents.log` au niveau Détaillé.
 */
export function writeBobTaskCostLogged(
  file: string,
  sessionId: string,
  cost: number,
  report: (line: string) => void = (line) => process.stderr.write(`${line}\n`)
): boolean {
  const at = new Date().toISOString()
  try {
    writeBobTaskCost(file, sessionId, cost)
    report(`[mock-agent] ${at} coût de Bob écrit : ${cost} (${sessionId})`)
    return true
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    report(`[mock-agent] ${at} coût de Bob PAS écrit (${sessionId}) : ${reason}`)
    return false
  }
}

/**
 * Tâche supprimée de la base de Bob, avec ses sous-agents, comme `session/delete` de Bob (fiche
 * 026) : son coût disparaît avec elle (recette 0.10, D10).
 */
export function deleteBobTask(file: string, sessionId: string): void {
  if (!existsSync(file)) return
  const db = openBobDb(file)
  try {
    db.prepare('DELETE FROM tasks WHERE id = ? OR parent_id = ?').run(sessionId, sessionId)
  } finally {
    db.close()
  }
}

/** Ligne de sous-agent dans la base de Bob, au format relevé sur Bob 2.0.6 (fiche 053). */
function writeBobSubagent(
  file: string,
  parentId: string,
  step: Extract<Step, { kind: 'bob-subagent' }>
): void {
  const db = openBobDb(file)
  try {
    const now = Date.now()
    inTransaction(db, () => {
      db.prepare(
        `INSERT OR IGNORE INTO tasks (id, parent_id, task_type, title, status, created_at, updated_at)
         VALUES (?, ?, 'subagent', ?, 'running', ?, ?)`
      ).run(step.id, parentId, step.title ?? '', now, now)
      if (step.cost !== undefined) {
        db.prepare('UPDATE tasks SET costs = ?, updated_at = ? WHERE id = ?').run(
          JSON.stringify({ cost: step.cost, contextTokens: 1200 }),
          now,
          step.id
        )
      }
      if (step.done) db.prepare(`UPDATE tasks SET status = 'completed' WHERE id = ?`).run(step.id)
    })
  } finally {
    db.close()
  }
}

/** Envoie une update ; `replayed` : autre forme gardée pour le rejeu (défaut : la même). */
async function send(ctx: TurnContext, raw: SessionUpdate, replayed?: SessionUpdate): Promise<void> {
  if (ctx.signal.aborted) throw new TurnCancelled()
  if (ctx.withoutPlan && raw.sessionUpdate === 'plan') return
  const project = (u: SessionUpdate) => (ctx.project ? ctx.project(u) : u)
  const update = project(inSessionPaths(ctx, raw))
  ctx.onUpdate?.(ctx.sessionId, replayed ? project(replayed) : update)
  await ctx.client.notify(methods.client.session.update, { sessionId: ctx.sessionId, update })
}

/** Projection d'OpenCode 2.0.31 (`packages/cli/src/acp/child.ts`, `project`). */
function openCodeChild(child: {
  id: string
  parentId: string
  depth?: number
  title?: string
}): (update: SessionUpdate) => SessionUpdate {
  const marker = {
    'opencode/child-session': {
      id: child.id,
      parentID: child.parentId,
      depth: child.depth ?? 1,
      ...(child.title ? { title: child.title } : {})
    }
  }
  return (update) => {
    const projected = { ...update, _meta: { ...update._meta, ...marker } } as SessionUpdate
    if (projected.sessionUpdate !== 'tool_call' && projected.sessionUpdate !== 'tool_call_update') {
      return projected
    }
    return {
      ...projected,
      toolCallId: `${child.id}:${projected.toolCallId}`,
      ...(projected.title && child.title ? { title: `${child.title}: ${projected.title}` } : {})
    }
  }
}

/**
 * Arme le retrait d'une demande (`agentCancels`) ; rend de quoi le désarmer. Un fichier signal est
 * regardé à chaque pas (`--delay`, au moins 10 ms) : le retrait suit le signal, jamais une durée.
 */
function withdrawWhen(when: AgentWithdrawal, ctx: TurnContext, withdraw: () => void): () => void {
  if ('afterTicks' in when) {
    const timer = setTimeout(withdraw, ctx.delayMs * when.afterTicks)
    return () => clearTimeout(timer)
  }
  const signal = join(ctx.cwd ?? '.', when.whenFile)
  const watch = setInterval(
    () => {
      if (!existsSync(signal)) return
      clearInterval(watch)
      withdraw()
    },
    Math.max(ctx.delayMs, 10)
  )
  return () => clearInterval(watch)
}

/** Attend `ticks` × délai de base, en réagissant à l'annulation. */
function tick(ctx: TurnContext, ticks: number): Promise<void> {
  return wait(ctx, ctx.delayMs * ticks)
}

/** Attend `ms` millisecondes, en réagissant à l'annulation. */
function wait(ctx: TurnContext, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ctx.signal.aborted) return reject(new TurnCancelled())
    const onAbort = () => {
      cancel()
      reject(new TurnCancelled())
    }
    const done = () => {
      ctx.signal.removeEventListener('abort', onAbort)
      resolve()
    }
    // Délai nul sous Windows : `setTimeout(0)` y attend la résolution de l'horloge (~15 ms), et une
    // longue réponse en milliers de morceaux dépassait le délai des essais (fiche 229, lot 7a).
    // Ailleurs, le même minuteur qu'avant.
    let cancel: () => void
    if (ms === 0 && process.platform === 'win32') {
      const immediate = setImmediate(done)
      cancel = () => clearImmediate(immediate)
    } else {
      const timer = setTimeout(done, ms)
      cancel = () => clearTimeout(timer)
    }
    ctx.signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** Découpe un texte en morceaux de quelques mots, en conservant les espaces et retours à la ligne. */
export function splitIntoChunks(text: string, wordsPerChunk = 3): string[] {
  const tokens = text.match(/\S+\s*|\s+/g) ?? []
  const chunks: string[] = []
  for (let i = 0; i < tokens.length; i += wordsPerChunk) {
    chunks.push(tokens.slice(i, i + wordsPerChunk).join(''))
  }
  return chunks
}

/** Langue du tour (français par défaut). */
const lang = (ctx: TurnContext): MockLanguage => ctx.language ?? 'fr'

/** Dossiers que voit la session (étape `folders`, fiche 179), en liste Markdown. */
function describeFolders(ctx: TurnContext): string {
  const others = ctx.additionalDirectories ?? []
  const told = ctx.prompt
    .flatMap((block) => (block.type === 'text' ? block.text.split('\n') : []))
    .find((line) => line.startsWith('Additional working directories'))
  const lines = [
    `${say('Dossier de travail', lang(ctx))} : \`${ctx.cwd ?? '?'}\``,
    others.length > 0
      ? `${say('Autres dossiers', lang(ctx))} :\n${others.map((d) => `- \`${d}\``).join('\n')}`
      : say('Aucun autre dossier reçu.', lang(ctx)),
    // Ligne de contexte de l'app (D13) : une fois par changement de la liste, pas à chaque tour.
    told
      ? `${say('Ligne reçue', lang(ctx))} : ${told}`
      : say('Pas de ligne sur les dossiers dans ce message.', lang(ctx))
  ]
  return lines.join('\n\n')
}

export function describePrompt(prompt: ContentBlock[], language: MockLanguage = 'fr'): string {
  const en = language === 'en'
  const lines = prompt.map((block) => {
    switch (block.type) {
      case 'text':
        return en ? `- text: “${block.text}”` : `- texte : « ${block.text} »`
      case 'image': {
        const bytes = Math.round((block.data.length * 3) / 4)
        return en
          ? `- image: ${block.mimeType}, ${bytes} bytes`
          : `- image : ${block.mimeType}, ${bytes} octets`
      }
      case 'audio':
        return en ? `- audio: ${block.mimeType}` : `- audio : ${block.mimeType}`
      case 'resource_link':
        return en ? `- resource link: ${block.uri}` : `- lien de ressource : ${block.uri}`
      case 'resource':
        return en
          ? `- embedded resource: ${block.resource.uri}`
          : `- ressource intégrée : ${block.resource.uri}`
      default:
        return en ? `- unknown block type` : `- bloc de type inconnu`
    }
  })
  const header = en
    ? `I received ${prompt.length} block(s):`
    : `J'ai reçu ${prompt.length} bloc(s) :`
  return `${header}\n\n${lines.join('\n')}\n`
}

/**
 * Contexte caché reçu avant le message (bascule d'agent, fiche 108 ; branche, fiche 023) : qui l'a
 * commencé, combien de messages de chaque côté, la première demande. Rien de reçu : on le dit.
 */
export function describeContext(prompt: ContentBlock[]): string {
  const text = prompt.find(
    (b): b is Extract<ContentBlock, { type: 'text' }> =>
      b.type === 'text' && b.text.includes('<earlier_conversation>')
  )?.text
  if (!text) return 'Aucun contexte reçu avant ce message.'
  const lines = text.split('\n')
  const users = lines.filter((l) => l.startsWith('User: '))
  const replies = lines.filter((l) => l.startsWith('Assistant: ')).length
  const from = /started with another assistant \(([^)]+)\)/.exec(text)?.[1]
  const first = users[0]?.slice('User: '.length) ?? ''
  return [
    `Contexte reçu${from ? ` de « ${from} »` : ''} : ${users.length} message(s) de l'utilisateur,`,
    `${replies} réponse(s). Première demande : « ${first} ».`
  ].join(' ')
}

/**
 * Demande de message de commit reçue (fiche 246) : un message Conventional Commits en anglais tiré
 * des fichiers listés, et une ligne qui dit ce qui est arrivé (notes de l'utilisateur, demande
 * de départ, contenus retenus, lignes masquées), que les essais vérifient.
 */
export function describeCommitRequest(prompt: ContentBlock[]): string {
  const text = prompt.map((b) => (b.type === 'text' ? b.text : '')).join('\n')
  const files = [...text.matchAll(/^- (\S+) \((?:modified|new|deleted|renamed)[^)]*\)/gm)].map(
    (m) => m[1] ?? ''
  )
  const names = files.map((f) => f.split('/').pop() ?? f)
  const listed =
    names.length === 0
      ? 'files'
      : names.length <= 2
        ? names.join(' and ')
        : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
  const withheld = (text.match(/content withheld/g) ?? []).length
  const facts = [
    `${files.length} file(s)`,
    text.includes('<user_notes>') ? 'user notes received' : 'no user notes',
    text.includes('<first_request>') ? 'first request received' : 'no first request',
    `${withheld} withheld`,
    `${(text.match(/^\[redacted\]$/gm) ?? []).length} redacted`
  ]
  return `feat: update ${listed}\n\nMock agent draft: ${facts.join(', ')}.`
}

/** Aparté reçu (fiche 180) : consigne de Bobine, fin du fil jointe ou non, réglages de session. */
export function describeAside(
  prompt: ContentBlock[],
  language: MockLanguage,
  settings: string | undefined
): string {
  const text = prompt.find(
    (b): b is Extract<ContentBlock, { type: 'text' }> =>
      b.type === 'text' && b.text.includes('<bobine_aside>')
  )?.text
  const en = language === 'en'
  if (!text) return en ? 'No aside instruction received.' : 'Aucune consigne d’aparté reçue.'
  const readOnly = /Read only/.test(text)
  const joined = text.includes('<main_conversation>')
  const users = text.split('\n').filter((l) => l.startsWith('User: ')).length
  const parts = en
    ? [
        `Aside received${readOnly ? ', read only' : ''}.`,
        joined
          ? `Main conversation joined: ${users} user message(s).`
          : 'Nothing from the main conversation.'
      ]
    : [
        `Aparté reçu${readOnly ? ', en lecture seule' : ''}.`,
        joined
          ? `Fil principal joint : ${users} message(s) de l’utilisateur.`
          : 'Rien du fil principal.'
      ]
  return [...parts, ...(settings ? [settings] : [])].join(' ')
}

/** « Running Ask User (bobine) » : le titre que Bob 2.0.6 donne à un appel d'outil MCP. */
const bobToolTitle = (tool: string, server: string) =>
  `Running ${tool
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')} (${server})`

/**
 * Appel d'un outil du serveur MCP HTTP du client, avec la même mise en scène que Bob : carte,
 * autorisation, `tools/call`, puis seulement le texte du résultat (Bob ne relaie pas les images).
 */
/** Un appel `tools/call` au serveur MCP du client : tout le texte du résultat. */
/** Outils que le serveur MCP HTTP du client déclare (`tools/list`, fiche 109). */
async function listMcpTools(ctx: TurnContext): Promise<string> {
  const server = ctx.mcpServers?.find(
    (s): s is Extract<McpServer, { type: 'http' }> => 'type' in s && s.type === 'http'
  )
  if (!server) return '(aucun serveur MCP HTTP)'
  const call = mcpRequest(ctx, server.url)
  await call(1, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'mock-agent', version: '0' }
  })
  const listed = (await call(2, 'tools/list', {})) as { result?: { tools?: { name?: string }[] } }
  return (listed.result?.tools ?? []).map((t) => t.name ?? '?').join(', ')
}

/** Une requête JSON-RPC au serveur MCP du client (transport Streamable HTTP, réponse JSON). */
function mcpRequest(ctx: TurnContext, url: string) {
  return async (id: number, method: string, params: unknown): Promise<unknown> => {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      signal: ctx.signal
    })
    return response.json()
  }
}

async function mcpCall(
  ctx: TurnContext,
  url: string,
  tool: string,
  args: Record<string, unknown>
): Promise<string> {
  const request = mcpRequest(ctx, url)
  const call = async (id: number, method: string, params: unknown) =>
    (await request(id, method, params)) as {
      result?: { content?: { type?: string; text?: string }[] }
      error?: unknown
    }
  await call(1, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'mock-agent', version: '0' }
  })
  const result = await call(2, 'tools/call', { name: tool, arguments: args })
  // Tout le texte du résultat, comme un vrai agent le reçoit (une note peut suivre, fiche 072).
  const texts = (result.result?.content ?? []).flatMap((c) =>
    c.type === 'text' && typeof c.text === 'string' ? [c.text] : []
  )
  return texts.length ? texts.join('\n\n') : JSON.stringify(result.error ?? '(pas de réponse)')
}

/**
 * Comme OpenCode 2.0.32 (relevé de la fiche 079) : carte `execute` sans entrée, puis son code en
 * `in_progress`, les appels MCP pendant qu'elle tourne, et la fin avec les textes des résultats.
 */
async function runCodeMode(
  ctx: TurnContext,
  calls: { tool: string; args: Record<string, unknown> }[]
): Promise<string> {
  const server = ctx.mcpServers?.find(
    (s): s is Extract<McpServer, { type: 'http' }> => 'type' in s && s.type === 'http'
  )
  if (!server) return 'Aucun serveur MCP HTTP fourni par le client.'
  const toolCallId = `execute-${Date.now()}`
  const base = { toolCallId, title: 'execute', kind: 'other' as const }
  await send(ctx, { sessionUpdate: 'tool_call', ...base, status: 'pending', rawInput: {} })
  const code = calls
    .map(
      (c, i) => `const r${i + 1} = await tools.${server.name}.${c.tool}(${JSON.stringify(c.args)});`
    )
    .join('\n')
  await send(ctx, {
    sessionUpdate: 'tool_call_update',
    ...base,
    status: 'in_progress',
    rawInput: { code }
  })
  const results: string[] = []
  for (const c of calls) results.push(await mcpCall(ctx, server.url, c.tool, c.args))
  const text = results.join('\n\n')
  await send(ctx, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'completed',
    content: [{ type: 'content', content: { type: 'text', text } }]
  })
  return text
}

/** Appels MCP du processus : identifiants d'outil distincts même lancés dans la même milliseconde. */
let mcpCalls = 0

/** Appel MCP sans rien dire dans le flux de la session (étape `ask-user` `silent`). */
async function callMcpToolSilently(
  ctx: TurnContext,
  tool: string,
  args: Record<string, unknown>
): Promise<string> {
  const server = ctx.mcpServers?.find(
    (s): s is Extract<McpServer, { type: 'http' }> => 'type' in s && s.type === 'http'
  )
  if (!server) return 'Aucun serveur MCP HTTP fourni par le client.'
  return mcpCall(ctx, server.url, tool, args)
}

async function callMcpTool(
  ctx: TurnContext,
  tool: string,
  args: Record<string, unknown>
): Promise<string> {
  const server = ctx.mcpServers?.find(
    (s): s is Extract<McpServer, { type: 'http' }> => 'type' in s && s.type === 'http'
  )
  if (!server) return 'Aucun serveur MCP HTTP fourni par le client.'
  const toolCallId = `${tool === 'ask_user' ? 'ask' : 'mcp'}-${Date.now()}-${++mcpCalls}`
  const title = bobToolTitle(tool, server.name)
  const toolCall = {
    toolCallId,
    title,
    kind: 'other' as const,
    rawInput: args,
    status: 'pending' as const
  }
  await send(ctx, { sessionUpdate: 'tool_call', ...toolCall })
  const permission: RequestPermissionResponse = await ctx.client.request(
    methods.client.session.requestPermission,
    {
      sessionId: ctx.sessionId,
      toolCall,
      options: [
        { optionId: 'allow', name: 'Allow once', kind: 'allow_once' },
        { optionId: 'allow_always', name: 'Always allow', kind: 'allow_always' },
        { optionId: 'reject', name: 'Reject', kind: 'reject_once' }
      ]
    }
  )
  if (permission.outcome.outcome !== 'selected' || permission.outcome.optionId === 'reject') {
    return 'Outil refusé.'
  }
  await send(ctx, { sessionUpdate: 'tool_call_update', toolCallId, status: 'in_progress' })
  const text = await mcpCall(ctx, server.url, tool, args)
  await send(ctx, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'completed',
    content: [{ type: 'content', content: { type: 'text', text } }]
  })
  return text
}
