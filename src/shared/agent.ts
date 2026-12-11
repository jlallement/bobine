/**
 * Événements émis par le main process (AgentHost) vers le renderer.
 * Les types ACP sont importés en `import type` uniquement : aucun code du SDK dans le renderer.
 */
import type { ApprovalsView } from './approvals'
import type {
  ElicitationSchema,
  PermissionOption,
  SessionUpdate,
  StopReason,
  ToolCallUpdate,
  Usage
} from './acp-sdk.mts'
import type { AppToolLabel } from './app-tools'
import type { CommandFootnote, CommandNote } from './ask-user'
import type { Message } from './i18n/message'
import type { AttachmentView, PromptAttachment, PromptCapabilities } from './attachments'
import type { PanelTab } from './panel'
import type { PermissionRisk } from './permissions'
import type { Preferences } from './preferences'
import type { QuickEntryStatus } from './quick-entry'
import type { SubagentRun } from './subagent'
import type { LossDetail, WorktreeStart } from './worktree-cycle'
import type { RoleExportFormat } from './role-export'
import type { TranscriptItem } from './transcript'
import type {
  ChildInstruction,
  ChildProposal,
  ChildRecommendation,
  ChildReport,
  ChildStart,
  MessageOrigin
} from './children'
import type { LegacyChildrenMerge } from './legacy-merge'
import type { ConversationCap, CostCapReached } from './cost-cap'
import type { CustomAgent } from './custom-agents'
import type { Handover } from './handover'
import type { WorktreeSetup } from './worktree-setup'

import type { UserCommand } from './user-commands'

export type AgentStatus =
  | 'idle'
  | 'starting'
  | 'ready'
  | 'busy'
  | 'error'
  | 'exited'
  /** L'agent tourne mais la session attend une action de l'utilisateur (voir `blocker`). */
  | 'needs-action'
  /** Conversation consultable mais impossible à reprendre avec cet agent (voir `detail`). */
  | 'read-only'

/** Commande que l'app propose de lancer dans son terminal (l'utilisateur y répond lui-même). */
export interface TerminalStep {
  id: string
  label: string
  /** Commande affichée, telle qu'elle sera tapée dans le terminal. */
  command: string
}

/**
 * Marque de l'erreur « le trousseau n'a pas répondu à temps » (fiche 207) : le renderer y propose
 * « Réessayer » en gardant la valeur saisie.
 */
export const KEYCHAIN_TIMEOUT_ERROR = 'BOBINE_KEYCHAIN_TIMEOUT'

/** Refus attendu (fiche 316) : voir `@shared/errors`. */
export { REFUSAL_NOTICE } from './errors'

/** Clé d'API qu'un agent accepte (variable d'environnement), sans jamais sa valeur. */
export interface ApiKeyInfo {
  env: string
  label: string
  /** Où l'obtenir. */
  help?: string
  /** Enregistrée dans l'app (chiffrée). */
  stored: boolean
  /**
   * Enregistrée, mais le trousseau n'a pas su la déchiffrer au lancement de l'agent (nom de l'app
   * changé) : à ressaisir. Inconnu tant qu'aucun agent ne l'a lue (fiche 100).
   */
  unreadable?: boolean
  /**
   * Enregistrée en clair (Linux sans trousseau de session, fiche 145, D4) : dit à l'utilisateur,
   * avec de quoi la chiffrer.
   */
  plaintext?: boolean
  /** Présente dans l'environnement de l'app (sous ce nom ou un ancien nom). */
  fromEnvironment: boolean
}

/** Ce qui empêche d'ouvrir la session (Bob : SSO, dossier non approuvé, licence). */
export type AgentBlocker =
  | {
      kind: 'auth'
      /**
       * Connexions proposées par l'agent. `step` : elle se fait dans un terminal (OpenCode :
       * `opencode auth login`) ; sinon l'agent s'en charge (`authenticate`, ex. SSO de Bob).
       */
      methods: { id: string; name: string; description?: string; step?: TerminalStep }[]
      /** Clé d'API acceptée à la place (Bob : `BOB_API_KEY`). */
      apiKey?: ApiKeyInfo
      /** Authentification en cours (ex. navigateur SSO ouvert). */
      authenticating: boolean
      error?: string
      /**
       * Refusée à un message, la session déjà ouverte (connexion expirée, recette 0.9 D10) :
       * « Réessayer » renvoie ce message.
       */
      atTurn?: true
      /** Le tour refusé avait déjà lancé des outils : « Réessayer » le reprend depuis le début. */
      toolsRan?: true
      /**
       * Modèle de la session refusé au tour (réglage de catégorie `model`, fiche 210) : la carte le
       * nomme et propose d'en choisir un autre. `unavailable` : l'agent dit ce modèle indisponible
       * (fiche 259), ce n'est pas une connexion à faire ; `quota` : parce que son quota gratuit est
       * épuisé (fiche 267, N3).
       */
      model?: { id: string; name: string; unavailable?: true; quota?: true }
    }
  | {
      kind: 'license'
      /** Message de l'agent, tel quel. */
      message: string
      /** Pour lire la licence (Bob : `bob --show-license`) ; l'acceptation reste à l'utilisateur. */
      steps: TerminalStep[]
    }
  | {
      kind: 'trust'
      /** Message de l'agent, tel quel. */
      message: string
      /** Le profil a un flag de confiance (`--trust` pour Bob). */
      canTrustForSession: boolean
      /** L'agent mémorise cette confiance (Bob 2.0.6 l'écrit dans ses dossiers approuvés). */
      trustRemembered: boolean
      /** Commande à lancer dans le dossier pour l'approuver durablement (Bob : `bob`). */
      approveCommand?: string
    }
  /**
   * Aucun dossier choisi (premier lancement, dossier mémorisé disparu, fiche 093) : l'agent ne
   * démarre qu'une fois le dossier choisi. Posé par l'app, jamais par l'agent.
   */
  | { kind: 'workspace' }

/** Demande d'information de l'agent (élicitation ACP). */
export type ElicitationPrompt =
  | {
      mode: 'form'
      message: string
      schema: ElicitationSchema
      /** Appel d'outil qui pose la question (ex. `AskUserQuestion`), s'il est indiqué. */
      toolCallId?: string
      /**
       * Question posée par l'outil `ask_user` de l'app (fiche 028) : elle reste ouverte après la fin
       * du tour, la réponse tardive étant envoyée comme message de l'utilisateur.
       */
      outlivesTurn?: boolean
      /**
       * Proposition de conversation fille (`start_child`, fiche 112) : la carte de propositions
       * remplace la carte de questions ; `schema` reste celui de `childProposalSchema()`.
       */
      child?: ChildProposal
      /** Mise en garde posée par l'app, montrée à part sous la question (fiche 318). */
      note?: CommandNote
      /** Note de bas de carte posée par l'app (fiche 318). */
      footnote?: CommandFootnote
    }
  | { mode: 'url'; message: string; url: string }

export type ElicitationAction = 'accept' | 'decline' | 'cancel'

/** Réponse de l'utilisateur à une élicitation ; `content` seulement pour un formulaire accepté. */
export interface ElicitationAnswer {
  action: ElicitationAction
  content?: Record<string, unknown>
}

/**
 * Ce que couvre le « Toujours » que l'agent retient lui-même, DÉCLARÉ par son profil (fiche 214,
 * ADR-0011) : l'interface ne le devine jamais (le « always » d'OpenCode survit à une nouvelle
 * session, pas celui de Bob). Bob 2.0.9, relevé fiche 213 : tout le groupe pour la tâche
 * (modifications), la commande et chacune de ses parties.
 */
export interface AlwaysScope {
  /** Le « Toujours » vaut jusqu'à la fin de la conversation. */
  lasts: 'conversation'
  /** Précisions par genre d'outil (`parts` : la commande et chacune de ses parties). */
  covers: { execute?: 'parts'; edit?: 'all-edits' }
}

export interface AgentInfo {
  profileId: string
  profileLabel: string
  /** Nom affiché de l'agent : celui du profil (recette 0.11, C4), pas le titre de `initialize`. */
  agentName?: string
  /** Portée de « Toujours » déclarée par le profil ; absente : l'agent décide, l'app ne dit rien de plus. */
  alwaysScope?: AlwaysScope
  workspace: string
  /** Astuce de la page d'accueil tirée du profil, `code` entre accents graves (agent factice). */
  welcomeHint?: string
}

/** Valeur d'un contrôle de session : identifiant d'option (`select`) ou booléen. */
export type ControlValue = string | boolean

/**
 * Comment un réglage est changé (revue UI 323). `choiceOnly` : l'utilisateur a seulement choisi un
 * autre modèle sur la carte d'un message refusé (ou par une puce) : ce n'est pas un accord pour
 * renvoyer le message. Il repart d'office seulement si le modèle était indisponible et qu'aucun
 * outil n'avait tourné ; sinon la carte reste, et « Réessayer » le renvoie.
 */
export interface SetControlOptions {
  choiceOnly?: boolean
}

/**
 * Réglage de session exposé par l'agent : option de configuration ACP, ou modes ACP (contrôle `mode`).
 */
export interface SessionControl {
  id: string
  name: string
  description?: string
  /** Catégorie ACP : `mode`, `model`, `thought_level`… */
  category?: string
  type: 'select' | 'boolean'
  currentValue: ControlValue
  /**
   * Réglage du modèle (catégorie `model`) dont la valeur courante n'est pas dans les `options` que
   * l'agent annonce lui-même (fiche 314) : modèle « à choisir », aucun message ne part avant.
   */
  currentMissing?: true
  /**
   * Options d'un `select` (groupes ACP aplatis, nom du groupe conservé). `authRequired` : modèle
   * refusé faute de connexion avec ce profil d'agent (fiche 210), marqué par l'app, jamais par l'agent.
   */
  options: {
    value: string
    name: string
    description?: string
    group?: string
    authRequired?: true
    /**
     * Même fournisseur qu'un modèle refusé faute de connexion (fiche 266, D31) : sans doute à
     * connecter aussi ; jamais le modèle choisi, un modèle gratuit ni un modèle qui a répondu.
     */
    authLikely?: true
  }[]
}

/** Commande « / » annoncée par l'agent (`available_commands_update`). */
export interface AgentCommand {
  name: string
  description: string
  /**
   * Commande de l'app pas possible pour le moment (tour de table en cours, fiche 285) : grisée
   * dans le menu « / », avec cette raison courte ; rien ne part. Côté interface seulement.
   */
  unavailable?: string
  /** Indication de l'argument attendu, s'il y en a un. */
  hint?: string
  /**
   * Commande traitée par l'app elle-même (fiche 039), personnelle ou du projet (fiche 045 :
   * consigne développée puis envoyée) ; absente : commande de l'agent.
   */
  source?: 'app' | 'user' | 'project'
}

export interface AgentSnapshot {
  status: AgentStatus
  /**
   * Arrêté (`exited`) parce qu'il ignorait « Stop » : voulu par l'utilisateur, « Arrêté », pas
   * « planté » (chasse 1.4, n° 13).
   */
  stoppedByUser?: true
  info: AgentInfo
  /** Réglages de la session en cours (vide sans session). */
  controls: SessionControl[]
  /** Commandes « / » de la session en cours. */
  commands: AgentCommand[]
  /** Message qui fait compacter la conversation à l'agent (`/compress` pour Bob), s'il y en a un. */
  compactCommand?: string
  /** Ce que l'agent accepte dans un message (images, fichiers embarqués). */
  promptCapabilities: PromptCapabilities
  /**
   * L'agent prend d'autres dossiers que le dossier de travail (`additionalDirectories`, fiche
   * 179) ; absent : il ne l'annonce pas, ou n'a pas encore répondu à `initialize`.
   */
  additionalDirectories?: true
  /** Messages écrits pendant une réponse, envoyés ensemble à la fin du tour (fiche 020). */
  queued: QueuedMessageView[]
  /** Présent quand `status` vaut `needs-action`. */
  blocker?: AgentBlocker
  /** Explication du statut (erreur, code de sortie…). */
  detail?: string
  /** Tour à réessayer après une panne réseau ou une limite de débit (fiche 142). */
  retry?: TurnRetryView
  /**
   * L'agent n'a rien envoyé depuis cette heure (ms), au-delà du seuil du bandeau, pendant un tour et
   * hors attente de l'utilisateur (fiche 194).
   */
  silentSince?: number
  /**
   * L'agent dit qu'il ne joint pas son modèle et réessaie de lui-même (fiche 275) : lu par le
   * profil de l'agent (`retryStatus`), effacé dès que l'agent avance ou que le tour finit.
   */
  unreachable?: AgentUnreachableView
  /**
   * Proxy de l'agent, identifiants masqués (`http://•••@hôte:port`), présent seulement avec
   * `silentSince` ou `unreachable` : la piste réseau des bandeaux (fiche 275).
   */
  proxy?: string
  /**
   * Les réglages réseau des agents ont changé depuis le lancement de celui-ci (fiche 276) :
   * présent seulement avec `silentSince` ou `unreachable` ; les bandeaux proposent de le relancer.
   */
  networkStale?: true
  /**
   * Objectif que l'agent poursuit de lui-même au fil de ses tours (fiche 351 ; OpenCode `/goal`) :
   * lu par le profil (`goalStatus`), tenu par le main, jamais enregistré. Absent : pas d'objectif
   * depuis le lancement, ou un agent qui n'en annonce pas. Le bandeau ne montre que `active` et
   * `paused` ; `achieved` et `cleared` disent seulement comment le dernier a fini (annonce au
   * lecteur d'écran ; l'objectif atteint a aussi sa ligne dans le fil).
   */
  goal?: SessionGoal
}

/** Objectif de session de l'agent (fiche 351), en termes génériques. */
export interface SessionGoal {
  /** L'objectif, tel que l'agent le redonne (texte de l'utilisateur, non traduit). */
  objective: string
  status: 'active' | 'paused' | 'achieved' | 'cleared'
  /** Raison d'une pause, texte de l'agent tel quel (souvent en anglais, ADR-0014). */
  reason?: string
  /** Tours joués pour l'objectif, et leur limite, si l'agent les donne. */
  rounds?: number
  maxRounds?: number
}

/** Agent qui ne joint pas son modèle et réessaie de lui-même (fiche 275), en termes génériques. */
export interface AgentUnreachableView {
  /** Tentative annoncée par l'agent (la première reprise vaut 2 chez OpenCode). */
  attempt: number
  /** Heure de la tentative suivante (ms) ; absente : l'agent ne la donne pas. */
  at?: number
  /** Message de l'agent, tel quel (non traduit, ADR-0014), identifiants d'adresse masqués. */
  message?: string
}

/**
 * Bandeau d'un tour qui attend pour réessayer (fiche 142). Pendant l'attente, l'agent reste
 * « répond… » (`busy`) : Stop annule, un message rejoint la file.
 */
export interface TurnRetryView {
  cause: 'network' | 'rate-limit'
  /** Tentative attendue, de 1 à `max` ; `max` une fois les tentatives épuisées. */
  attempt: number
  max: number
  /** Heure de la tentative (ms) ; absente : tentatives épuisées, seul « Réessayer » reste. */
  at?: number
}

/** Message en file d'attente, tel que l'UI l'affiche (sans le contenu des pièces jointes). */
export interface QueuedMessageView {
  id: string
  text: string
  attachments: { kind: PromptAttachment['kind']; name: string }[]
  /** Message d'une autre conversation (fiche 097) ; absent : de l'utilisateur. */
  from?: MessageOrigin
}

/** Options d'un message envoyé par l'interface (`agent:prompt`). */
export interface PromptRequest {
  /** `/split` (fiche 118) : demander à l'agent de découper le message en conversations filles. */
  askChildren?: boolean
  /**
   * « Demander à <agent> d'appliquer cette réponse » (fiche 263) : le travail visé (id de sa
   * conversation), marqué dans le contexte joint ; jamais montré à l'utilisateur.
   */
  about?: string
}

/** Options venues du renderer : seules les valeurs vérifiées sont gardées. */
export function parsePromptRequest(value: unknown): PromptRequest {
  if (typeof value !== 'object' || value === null) return {}
  const { askChildren, about } = value as Record<string, unknown>
  return {
    ...(askChildren === true ? { askChildren: true } : {}),
    ...(typeof about === 'string' && /^[\w-]{1,100}$/.test(about) ? { about } : {})
  }
}

/** Message en file d'attente rendu à la zone de saisie (« Modifier »). */
export interface QueuedMessage {
  text: string
  attachments: PromptAttachment[]
  from?: MessageOrigin
  /** Écrit avec `/split` (fiche 118) : la demande de découpage part avec lui. */
  askChildren?: boolean
  /** Travail visé par ce message (fiche 263, `PromptRequest.about`). */
  about?: string
}

/** `success` : action réussie (fiche 194, variante `.notice-success` du composant partagé). */
/**
 * Fichier remis en état par Bobine (« Annuler », fiches 043 et 320) : son contenu juste avant et
 * celui remis, entiers. Inscrit sur l'avis, il compte dans les modifications de la conversation,
 * pour que « Toute la conversation » parte du disque après l'annulation d'un tour (chasse 1.4, F8).
 */
export interface RestoredFile {
  path: string
  oldText: string
  newText: string
}

export type NoticeLevel = 'info' | 'warning' | 'error' | 'success'

/** Où en est une famille d'outils de l'app apparue en cours de conversation (fiche 241). */
export type AppToolsState = 'pending' | 'live' | 'session'
/** Lien à la suite d'un avis (fiche 198) : ouvre une section des Réglages. */
/** Section des Réglages qu'un avis ouvre : Diagnostic (fiche 198), Données › Corbeille (316). */
export type NoticeLink = 'diagnostics' | 'data'

/** Profil d'agent tel que l'UI le voit (sans commande ni environnement). */
export interface ProfileSummary {
  id: string
  label: string
  available: boolean
  /** Pourquoi le profil est indisponible. */
  reason?: string
  /** Ce que Bobine sait faire avec cet agent (fiche 054). */
  capabilities: AgentCapabilitiesView
  /** Où partent les messages, en clair, faute de fournisseur de modèle connu (fiche 108). */
  destination?: string
  /** Commande lancée, affichée sur la page de l'agent (fiche 136) : chemins réduits à leur nom. */
  command: string
  /** Le profil déclare des fournisseurs de modèles modifiables (fiche 104). */
  providers?: boolean
  /**
   * Le modèle d'une conversation fille peut se choisir (`childModelChoice`, fiche 160) : suggéré
   * par la mère, confirmé par l'utilisateur ; absent, l'agent prend toujours le sien.
   */
  childModel?: boolean
  /**
   * L'agent écrit sans demander d'autorisation (profil `writesWithoutAsking`, fiche 223) : la
   * lecture seule d'un rôle n'est alors que demandée, sauf mode natif choisi par le rôle.
   */
  writesWithoutAsking?: boolean
  /**
   * Le profil déclare des règles d'approbation globales (fiche 215) : `approvalRules:get` /
   * `approvalRules:change` les lisent et les changent.
   */
  approvalRules?: boolean
  /**
   * Le profil sait lire les hooks de l'agent (fiche 354) : `agentHooks:get`, en lecture seule.
   * `editCommand` : commande de l'agent qui les modifie (Bob : `/hooks`), si elle existe.
   */
  hooks?: { editCommand?: string }
  /**
   * Un rôle peut s'installer dans cet agent, dans ce format (fiche 223, phase 4) : « Installer
   * dans… » de la page d'un rôle.
   */
  roleExport?: RoleExportFormat
  /** Agent déclaré par l'utilisateur (fiche 141) : sa déclaration, pour la modifier. */
  custom?: CustomAgent
  /**
   * Une conversation de cet agent attend sa connexion (chasse 1.4) : Réglages › Agents le dit au
   * lieu de « Installé ».
   */
  signInNeeded?: true
}

/** Session gardée par un agent, qu'on peut reprendre dans l'app (fiche 055). */
export interface AgentSessionView {
  sessionId: string
  /** Dossier de la session. */
  cwd: string
  /** Titre donné par l'agent (Bob : premier message). */
  title?: string
  /** Dernière activité (ISO). */
  updatedAt?: string
}

/** Une ligne de « Ce que Bobine sait faire avec cet agent » (fiche 054). */
export interface CapabilityItem {
  /** Repère stable, celui de la matrice de `docs/agents.md`. */
  id: string
  label: string
  /** Ce que ça change, ou d'où ça vient. */
  detail?: string
  /** Annoncé par l'agent : oui ou non. Absent pour ce que le profil sait de l'agent. */
  supported?: boolean
}

export interface AgentCapabilitiesView {
  /** Annonce du dernier démarrage de l'agent ; absente s'il n'a jamais démarré dans l'app. */
  announced?: { name?: string; version?: string; seenAt: string; items: CapabilityItem[] }
  /** Ce que l'app sait de cet agent en propre, tiré de son profil (ADR-0011). */
  specific: CapabilityItem[]
}

/** Réglages actuels, pour les sélecteurs de l'UI. */
export interface AgentSettingsView {
  profiles: ProfileSummary[]
  profileId: string
  workspace: string
  recentWorkspaces: string[]
  /** Notifications macOS et badge du Dock (fiche 024). */
  notifications: boolean
  /** Apparence : thème, police du terminal (fiche 027). */
  preferences: Preferences
  /** Le dossier de la conversation active est dans un dépôt git (worktrees, fiche 036). */
  inGitRepo: boolean
  /** Réglages d'une nouvelle conversation (absents : comme la conversation en cours). */
  newConversation: NewConversationDefaults
  /** Outils « toujours autorisés » retenus d'une conversation à l'autre, par agent (fiche 042). */
  rememberedTools: { profileId: string; profileLabel: string; tools: string[] }[]
  /** Sites et commandes « toujours autorisés » de l'app (fiche 072). */
  approvals: ApprovalsView
  /**
   * Clés d'API que chaque agent accepte (fiche 022), sans leurs valeurs. Le trousseau n'est pas
   * consulté pour les lister : il l'est à la saisie d'une clé (fiche 100).
   */
  apiKeys: { profileId: string; profileLabel: string; keys: ApiKeyInfo[] }[]
  /** Commandes « / » personnelles, tous dossiers (fiche 045). */
  commands: UserCommand[]
  /** Raccourci global de la fenêtre rapide et s'il a été accepté par macOS (fiche 062). */
  quickEntry?: QuickEntryStatus
}

/** Avant de supprimer une conversation en worktree : ce qui serait perdu (fiche 036). */
export interface WorktreeStatusView {
  branch: string
  path: string
  dirty: number
  ahead: number
  /** Commits perdus qui ne sont sur aucune branche (tête détachée, fiche 316, revue C v3 D4). */
  offBranch?: number
  /** La branche n'existe plus (renommée par l'agent) : aucune branche n'est supprimée. */
  branchGone?: true
  /** Fichiers ou dossiers ignorés effacés avec le worktree (fiche 316). */
  ignored?: number
  /** Leurs noms, cités tels quels (fiche 316, revue C M1). */
  ignoredNames?: string[]
  /** Empreinte de ce qui est montré, renvoyée avec la confirmation (`worktreeSeen`). */
  print?: string
  /** Le reste de ce qui serait perdu (commits abandonnés, de la PR, des sous-modules). */
  detail?: LossDetail
  missing?: boolean
}

/**
 * Avant de repartir d'un message (fiche 023) : fichiers modifiés par l'agent depuis ce point, et ce
 * qu'il adviendrait de chacun si on les remettait dans leur état d'alors.
 */
export interface BranchPreview {
  files: {
    path: string
    /** `restore` : sera remis ; `unchanged` : déjà dans cet état ; `conflict` : modifié depuis
     * par quelqu'un d'autre, pas touché ; `outside` : hors du dossier, pas touché. */
    status: 'restore' | 'unchanged' | 'conflict' | 'outside'
    /** Créé par l'agent : il sera supprimé. */
    created: boolean
    /** À remettre, mais commité depuis le message (fiche 286) : la remise défairait ce commit. */
    committedSince?: true
    /**
     * Écrit après la dernière réponse de cette conversation (recette 1.4 de la 316) : quelqu'un
     * d'autre (l'autre conversation du worktree) y a peut-être travaillé ; la remise l'écraserait.
     */
    changedSince?: true
  }[]
  /** Le worktree sert aussi à cette conversation (« Repartir », fiche 316) : son titre. */
  sharedWith?: string
  /** Commandes lancées depuis ce point (elles ne s'annulent pas). */
  commands: number
}

/**
 * Nouvelle conversation (« Nouvelle conversation », lancement) : agent, dossier, mode. Un champ
 * absent : comme la conversation en cours (agent, dossier) ou comme la dernière fois (mode).
 */
export interface NewConversationDefaults {
  profileId?: string
  workspace?: string
  /** `plan` : mode plan de l'agent ; `execute` : son mode de travail (Bob `agent`, OpenCode `build`). */
  mode?: 'plan' | 'execute'
}

/** Changement de configuration ; un champ omis garde sa valeur actuelle. */
export interface AgentConfigureRequest {
  profileId?: string
  workspace?: string
  /**
   * Espace de la nouvelle conversation (fiche 224). Absent : celui de la conversation active quand
   * seul l'agent change, l'espace Code sinon. `discussion` ignore `workspace`.
   */
  space?: ConversationSpace
}

export type AgentEvent =
  | { type: 'status'; snapshot: AgentSnapshot }
  /** Nouvelle conversation : le fil est vidé. */
  | { type: 'reset' }
  | {
      type: 'user-message'
      text: string
      attachments?: AttachmentView[]
      /** Mode actif à l'envoi (contrôle de catégorie `mode`), pour reconnaître un plan (fiche 040). */
      mode?: { id: string; name: string }
      /** Modèle de la session à l'envoi (réglage de catégorie `model`), s'il y en a un (fiche 130). */
      model?: { id: string; name: string }
      /** Heure d'envoi (ms depuis l'époque Unix). */
      at?: number
      /** Message d'une autre conversation, ou réveil de la mère (fiche 097). */
      from?: MessageOrigin
      /** Commande de compaction de la session, reconnue par l'hôte d'agent (fiches 126, 140). */
      compaction?: true
      /**
       * Commande annoncée par l'agent (`/goal …`), partie seule : rien de ce que l'app joint n'est
       * parti avec elle, cela attend le message ordinaire suivant (fiche 351).
       */
      agentCommand?: true
      /**
       * Travail visé par ce message (« Appliquer », « Demander de corriger », fiches 263, 265) :
       * la carte du Code reviewer dit « Correction demandée ».
       */
      about?: string
    }
  | { type: 'update'; update: SessionUpdate }
  /**
   * Rejeu d'une session dont le fil de l'app est gardé (fiche 103) : le fil tel que l'agent le
   * rejoue, pour n'en ajouter que ce que le fil n'a pas (session continuée ailleurs).
   */
  | { type: 'replayed'; items: TranscriptItem[] }
  /**
   * Le dernier message, refusé faute de connexion, renvoyé à l'agent (recette 0.9, D10) : il peut
   * figurer deux fois dans l'historique de l'agent, qu'un rejeu ne doit pas prendre pour un tour
   * venu d'ailleurs. `fresh` : dans une session neuve (ADR-0030), recopié après la bascule.
   * `model`, `mode` : réglages de la session au renvoi (fiche 286) ; un autre modèle choisi sur la
   * carte d'un modèle refusé est celui qui répond, et le tour est compté sous lui.
   */
  | {
      type: 'resent'
      fresh?: true
      model?: { id: string; name: string }
      mode?: { id: string; name: string }
    }
  /** `at` : heure de fin de la réponse (ms). */
  | {
      type: 'turn-end'
      stopReason: StopReason
      usage?: Usage
      at?: number
      /** `max_turn_requests` : ce que le main a vu du tour (fiche 209). */
      limit?: import('./turn-limit').TurnLimitSeen
    }
  /** Coût cumulé de la session, obtenu hors protocole (ex. base locale de Bob). */
  | { type: 'usage-report'; cost: { amount: number; currency: string } }
  /**
   * Relecture du coût après un tour (agent au coût lu après coup, `session-cost.ts`) : commencée
   * (`active`), puis finie, sur un changement relevé ou après la dernière relecture à heure fixe.
   * `unknown` : la dernière lecture n'a rien rendu (source illisible) ; le coût connu n'est pas sûr.
   */
  | { type: 'cost-reading'; active: boolean; unknown?: true }
  /**
   * L'agent travaille encore après la fin du tour (fiche 255) : sous-agent en arrière-plan en
   * cours, ou réponse donnée hors tour à son rapport, jusqu'à quelques secondes de silence. À la
   * fin (`active: false`), `at` : heure de la dernière réponse hors tour ; celles du dernier tour la
   * reçoivent si ce tour a lancé un sous-agent en arrière-plan : elles le finissent.
   */
  | { type: 'background-work'; active: boolean; at?: number }
  | { type: 'turn-error'; message: string }
  /**
   * Une tentative du tour a échoué et une autre est prévue (fiche 142) : ses outils en cours sont
   * interrompus, le tour continue, sans avis.
   */
  | { type: 'attempt-failed' }
  /**
   * L'utilisateur arrête la réponse (Échap, ■, « Interrompre et envoyer ») : un outil qui échoue
   * ensuite dans ce tour est interrompu, pas en échec (fiche 126).
   */
  | { type: 'cancel-requested' }
  /**
   * `message` : texte tel quel, ou code traduit à l'affichage (ADR-0014). `title` : titre de
   * l'encadré (sortie d'une commande de l'app, fiche 126). `refusal` : avis d'un message refusé
   * (connexion, modèle), vrai jusqu'à la réponse suivante de l'agent, qui le retire (fiche 259).
   * `local` : avis de l'interface (appel refusé, fichier introuvable), jamais une fin de tour ;
   * posé par le renderer seul, jamais envoyé au main ni écrit sur disque. `topic` : sujet de
   * l'avis, pour le retirer quand ce qu'il dit n'est plus vrai (`notice-withdrawn`, fiche 314).
   */
  | {
      type: 'notice'
      level: NoticeLevel
      message: string | Message
      title?: string
      link?: NoticeLink
      refusal?: true
      local?: true
      topic?: string
      /** Fichier remis par « Annuler » (chasse 1.4, F8) : compté comme une modification. */
      restored?: RestoredFile
      /** Bouton de l'avis : ouvrir la liste des modèles (chasse de la 1.4, fiche 314). */
      action?: 'choose-model'
    }
  /** Les avis de ce sujet sont retirés du fil : ce qu'ils disaient n'est plus vrai (fiche 314). */
  | { type: 'notice-withdrawn'; topic: string }
  /**
   * L'utilisateur a choisi un modèle (`name`) : l'avis de modèle à bouton est clos, sans bouton,
   * avec ce choix (revue UI de la fiche 314).
   */
  | { type: 'model-chosen'; name: string }
  /**
   * Famille d'outils de l'app qui suit le dossier (projet Xcode, Android — fiche 241) : devenue
   * utile, l'agent ne l'a pas (`pending` : à redémarrer), l'a relue en cours de session (`live`),
   * ou l'a reçue à l'ouverture de sa session (`session`).
   */
  | { type: 'app-tools'; family: string; state: AppToolsState }
  /** L'agent demande l'autorisation d'exécuter un outil ; on attend `agent:respondPermission`. */
  | {
      type: 'permission-request'
      requestId: string
      toolCall: ToolCallUpdate
      options: PermissionOption[]
      /** Ce que l'appel a de risqué (fiche 211) ; absent : rien de repéré. */
      risks?: PermissionRisk[]
      /** Heure de la demande (ms) : l'attente de l'utilisateur sort de la durée du tour (fiche 255). */
      at?: number
    }
  /**
   * Demande traitée : `optionId` choisi, ou `null` si annulée (Stop, arrêt de l'agent…).
   * `cancelledBy: 'agent'` : l'agent a retiré sa demande lui-même (`$/cancel_request`, fiche 214) ;
   * la carte disparaît sans bruit (le fil ne garde rien) ; l'outil garde l'état que l'agent lui donne.
   */
  | {
      type: 'permission-resolved'
      requestId: string
      optionId: string | null
      cancelledBy?: 'agent'
      /** Heure de la réponse (ms), fiche 255. */
      at?: number
    }
  /** L'agent demande une information ; on attend `agent:respondElicitation`. */
  | { type: 'elicitation-request'; requestId: string; prompt: ElicitationPrompt; at?: number }
  | {
      type: 'elicitation-resolved'
      requestId: string
      action: ElicitationAction
      content?: Record<string, unknown>
      /** Heure de la réponse (ms), fiche 255. */
      at?: number
    }
  /** Images renvoyées par un outil de l'app, à montrer dans la carte de l'appel (fiche 029). */
  | { type: 'tool-media'; toolCallId: string; images: ToolImage[] }
  /** Libellé lisible d'un appel à un outil de l'app, d'après ses arguments (fiche 047). */
  | { type: 'tool-app'; toolCallId: string; appTool: AppToolLabel }
  /**
   * Issue d'un outil de l'app vue par l'app (fiche 122) : refusé par l'utilisateur, ou en erreur.
   * Elle l'emporte sur la fin que l'agent annonce (OpenCode dit « completed » à un refus).
   */
  | { type: 'tool-outcome'; toolCallId: string; outcome: ToolOutcome }
  /**
   * Sous-agent suivi en direct (fiche 053) : début, fin, coût, session à rejouer. `work` : à la fin
   * d'un sous-agent en arrière-plan, son travail relu dans sa session ; il remplace celui reçu en
   * direct, incomplet (OpenCode 2.3.0 n'en relaie plus rien après le tour du parent).
   */
  | { type: 'subagent-run'; toolCallId: string; run: SubagentRun; work?: TranscriptItem[] }
  /**
   * Travail d'un sous-agent reçu en direct (OpenCode 2, fiche 078) : rangé sous sa carte, pas dans
   * le fil de la conversation.
   */
  | { type: 'subagent-update'; toolCallId: string; update: SessionUpdate }
  /** L'agent se sert d'un outil de l'app : afficher l'onglet correspondant du panneau latéral. */
  | { type: 'panel-open'; tab: PanelTab }
  /** Conversation fille lancée depuis celle-ci, posé par l'app dans son fil (fiche 097). */
  | { type: 'child-started'; child: ChildStart }
  /** Consigne adressée à une fille existante, posée dans le fil de sa mère (fiche 150). */
  | { type: 'child-instruction'; instruction: ChildInstruction }
  /** Compte rendu d'une conversation fille à la fin d'un de ses tours (fiche 097). */
  | { type: 'child-report'; report: ChildReport }
  /** Recommandation de fusion d'une fille par l'agent de la mère (ancien `recommend_merge`, fiche 160 ; retiré par la 329 : relu des anciens fils, ligne inerte). */
  | { type: 'child-recommendation'; recommendation: ChildRecommendation }
  /**
   * Demande de l'utilisateur à des rôles (fiche 263) : la bulle « @Rôle … », posée par l'app dans
   * le fil de la mère, puis complétée à chaque travail parti (même `requestId`).
   */
  | { type: 'role-request'; request: import('./role-request').RoleRequest }
  /**
   * Relecture du travail de cette conversation (fiche 177), posée par l'app dans son fil, puis
   * remplacée à chaque étape (même `reviewId`).
   */
  | { type: 'review'; review: import('./review').Review }
  /**
   * Tour de table (fiche 285), posé par l'app dans le fil de la conversation qui le lance, puis
   * remplacé à chaque changement (même `roundtableId`).
   */
  | { type: 'roundtable'; roundtable: import('./roundtable').Roundtable }
  /**
   * Proposition de mémoire (fiche 182), posée par l'app dans le fil quand l'agent appelle `remember`
   * ou `forget`, puis remplacée à la décision de l'utilisateur (même `proposalId`).
   */
  | { type: 'memory-proposal'; proposal: import('./memory').MemoryProposal }
  /** Index de la mémoire joint à la session (fiche 182) : son poids, pour l'onglet Session. */
  | { type: 'memory-context'; tokens: number }
  /** Documents d'une discussion créés ou modifiés pendant le tour (fiche 224), posé par l'app. */
  | { type: 'documents'; names: string[] }
  /** La conversation continue avec un autre agent (fiche 108), posé par l'app dans son fil. */
  | { type: 'handover'; handover: Handover }
  /** Départ du worktree de la conversation (fiches 110, 117), posé par l'app en tête de son fil. */
  | { type: 'worktree-start'; start: WorktreeStart }
  /** Préparation du worktree (fiche 175) : un seul élément, remplacé à chaque étape. */
  | { type: 'worktree-setup'; setup: WorktreeSetup }
  /**
   * Ancienne fusion des filles (fiche 120) : plus jamais posée depuis la fiche 329, relue des
   * anciens fils (même `runId` : remplacée).
   */
  | { type: 'children-merge'; merge: LegacyChildrenMerge }
  /**
   * L'app attend l'utilisateur pour cette conversation, hors du fil : fenêtre « Enregistrer sous »
   * d'un téléchargement (fiche 094), boîte d'une page du navigateur. Pour la liste et les
   * notifications (fiche 024) ; rien dans le fil.
   */
  | { type: 'waiting-user'; key: string; waiting: boolean; reason: 'save' | 'page-dialog' }
  /** Plafond de coût de la conversation (fiche 157) : le sien, ou `null` pour celui des réglages. */
  | { type: 'cost-cap-set'; cap: ConversationCap | null }
  /** Plafond franchi (fiche 157), posé par l'app : carte « Continuer » / « Arrêter ». */
  | { type: 'cost-cap-reached'; reached: CostCapReached }
  /** Réponse à la carte du plafond. */
  | { type: 'cost-cap-answer'; itemId: number; answer: CostCapAnswer; raisedTo?: number }
  /** Réponse à la carte « limite d'étapes » (fiche 209). */
  | { type: 'turn-limit-answer'; itemId: number; answer: import('./turn-limit').TurnLimitAnswer }
  /**
   * Coût d'un aparté (fiche 180), posé par l'app : ajouté au coût des autres sessions de la
   * conversation (`usage.earlier`), rien dans le fil.
   */
  | { type: 'aside-cost'; cost: { amount: number; currency: string } }
  /**
   * Message envoyé, tel que tapé (fiche 227), posé par l'app : entre dans l'historique de la
   * saisie de la conversation (`sentHistory`), rien dans le fil.
   */
  | { type: 'sent-recorded'; entry: import('./sent-history').SentEntry }

/** Réponse à la carte « Plafond atteint » (fiche 157). */
export type CostCapAnswer = 'continue' | 'stop'

/** Issue d'un outil connue de l'app, qui l'emporte sur celle dite par l'agent (fiche 122). */
export type ToolOutcome = 'refused' | 'failed'

/** Image affichée dans une carte d'outil (capture d'écran…). */
export interface ToolImage {
  mimeType: string
  data: string
}

/** Conversation telle que la barre latérale la liste. */
export interface ConversationSummary {
  id: string
  title: string
  profileId: string
  profileLabel: string
  /**
   * L'agent sait supprimer une session de son historique (`session/delete`, vu à son dernier
   * démarrage) : la boîte de suppression le propose (fiche 196).
   */
  agentDeletes?: boolean
  workspace: string
  /** Autres dossiers de la conversation (fiche 179), chemins absolus. */
  additionalDirectories?: string[]
  /**
   * Projet de la conversation (fiche 131) : racine du dépôt pour une conversation en worktree,
   * `workspace` sinon. Le mode « Dossiers » de la barre latérale regroupe par projet ; absent
   * (données anciennes ou d'essai), `workspace` en tient lieu.
   */
  project?: string
  /** ISO 8601 — dernière activité. */
  updatedAt: string
  /** ISO 8601 — création (astuces : pas pendant les deux premières minutes, fiche 191). */
  createdAt?: string
  /** Statut de son agent ; `stopped` si aucun processus ne tourne pour elle. */
  status: AgentStatus | 'stopped'
  /**
   * Son dernier tour a été arrêté avant la fin (`stopReason: "cancelled"`), jusqu'au tour suivant
   * (fiche 258) : une fille est alors « arrêtée », pas « finie ».
   */
  turnStopped?: true
  /** Prête, mais son agent travaille encore après le tour (fiche 255) : « en cours » dans la liste. */
  backgroundWork?: true
  /**
   * Son modèle a été refusé au dernier message (indisponible, quota gratuit épuisé : fiches 259,
   * 267) : elle est bloquée, pas « en attente d'un accord » ; partout où son état se dit.
   */
  modelRefused?: { name: string; quota?: true }
  /** Conversation encore vide (pas dans l'historique). */
  draft: boolean
  /** Épinglée en tête de la barre latérale (fiche 026). */
  pinned?: boolean
  /** Branche du worktree git de la conversation (fiche 036). */
  branch?: string
  /** Conversation d'origine d'une branche (fiche 023). */
  branchedFrom?: { id: string; title: string }
  /**
   * Mère d'une conversation fille (fiche 097) ; absente quand la mère a été supprimée ou archivée :
   * la fille est alors une conversation ordinaire.
   */
  startedFrom?: { id: string; title: string }
  /** Relecteur (fiche 177) : la conversation dont il relit le travail. */
  reviewOf?: { id: string; title: string }
  /** Rôle d'une fille (fiche 223), retenu à son lancement. */
  role?: import('./roles').RoleStamp
  /** Archivée : rangée à part dans la barre latérale. */
  archived?: boolean
  /** Exécution d'une tâche planifiée (fiche 178) : la tâche et son nom au lancement. */
  scheduled?: { taskId: string; name: string }
  /** Consommation rapportée par l'agent, résumée (fiche 109). */
  usage?: import('./usage').UsageDigest
  /** Cartes « Retenir ce souvenir ? » en attente (fiche 182) : pastille « Mémoire ». */
  memoryPending?: number
  /** Espace Discussion (fiche 224) : dossier tenu par Bobine ; absent = espace Code. */
  space?: ConversationSpace
  /**
   * Participant d'un tour de table (fiche 285) : le tour, s'il est en cours (recueil ou réplique :
   * la barre latérale ne montre le participant que tant qu'il l'est), et l'état de sa place (une
   * place en erreur ou arrêtée avant sa question n'est jamais « finie »).
   */
  roundtable?: {
    id: string
    active: boolean
    state?: import('./roundtable').RoundtableSeatState
    /**
     * Début du travail en cours de la place (ms) : l'avis, puis la réplique (recette réelle, G3) ;
     * le chronomètre de Session › En cours part de là.
     */
    since?: number
  }
}

/** Espace d'une conversation (fiche 224) : `code` (un dossier de projet) ou `discussion`. */
export type ConversationSpace = 'code' | 'discussion'

export interface ConversationsState {
  conversations: ConversationSummary[]
  activeId: string
}

/** Tout ce qu'il faut pour afficher une conversation. */
export interface ConversationView {
  summary: ConversationSummary
  snapshot: AgentSnapshot | null
  transcript: import('./transcript').TranscriptState
  /** Numéro du dernier évènement compris dans ce fil (voir `ConversationEvent.seq`). */
  seq?: number
}

/** Événement d'agent rattaché à sa conversation. */
export interface ConversationEvent {
  conversationId: string
  event: AgentEvent
  /**
   * Numéro croissant par conversation : un évènement déjà compris dans la vue chargée (arrivée
   * avant lui) est ignoré.
   */
  seq?: number
}

/** Options de `conversation:delete` (fiches 026, 036, 196, 228). */
export interface DeleteOptions {
  /** Aussi dans l'historique de l'agent (`session/delete`) ; par défaut, oui. */
  fromAgent?: boolean
  /** Le worktree de la conversation supprimée. */
  removeWorktree?: boolean
  /**
   * Empreinte de ce que la boîte a montré (fiche 316, revue B, P1-1) : remesurée au moment de
   * supprimer ; différente, le worktree est gardé et c'est dit.
   */
  worktreeSeen?: string
  /**
   * Ses filles : supprimées avec elle (`delete`), ou gardées en conversations ordinaires (`keep`,
   * par défaut : un appel sans avis ne supprime rien de plus que demandé).
   */
  children?: 'delete' | 'keep'
  /** `children: 'delete'` : leurs worktrees aussi (sinon gardés, le travail non fusionné avec). */
  childWorktrees?: boolean
}
