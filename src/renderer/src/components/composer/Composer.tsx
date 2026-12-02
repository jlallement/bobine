import type { AttentionReason } from '@shared/attention'
import { History } from 'lucide-react'
import type { RuleFileView } from '@shared/rules'
import type { ConversationAppTools, McpAgentView } from '@shared/mcp'
import {
  useCallback,
  useId,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type SyntheticEvent,
  useMemo,
  useRef
} from 'react'
import {
  insertMention,
  type ExcludedPaths,
  type PromptAttachment,
  type ScreenCaptureResult,
  type WorkspaceFile
} from '@shared/attachments'
import { useComposerDraft } from '../../useComposerDraft'
import { usePendingSend } from './usePendingSend'
import { useCommandMenu } from '../../useCommandMenu'
import { useMentions } from '../../useMentions'
import { useComposerInbox } from '../../useComposerInbox'
import { useTextareaLayout } from '../../useTextareaLayout'
import { usePixelSnap } from '../../usePixelSnap'
import { composerKeyDown } from './composer-key-down'
import { useComposerHistory } from './useComposerHistory'
import { LostAttachments, SentHistoryHint, SentHistoryPill } from './SentHistory'
import { composerView, type ComposerView } from '../../composer-view'
import type { MentionEntry } from './FileMenu'
import { OfficeTip } from '../discussion/OfficeTip'
import type { DraftAttachment } from '../../useAttachments'
import { ComposerAttachments } from './ComposerAttachments'
import { useScreenCapture } from './useScreenCapture'
import { ComposerBar } from './ComposerBar'
import type {
  AgentBlocker,
  AgentCommand,
  AgentConfigureRequest,
  AgentSettingsView,
  AgentSnapshot,
  ControlValue,
  SetControlOptions,
  QueuedMessage,
  SessionControl
} from '@shared/agent'
import { BlockerPanel } from './BlockerPanel'
import { useRefusedModelPick } from './useRefusedModelPick'
import { refusedTurnText } from '../../turn-auth-text'
import type { ConversationUsage } from '@shared/usage'
import type { UsageActions } from '../../useTurnGuards'
import { ComposerFocus, type GitBranchInfo } from '../common/Menus'
import { ComposerContext } from './ComposerContext'
import { ComposerMenus, openMenu } from './ComposerMenus'
import { composerInputAria } from './menu-aria'
import { useFocusWhenFree } from './useFocusWhenFree'
import { QueuedMessages } from './QueuedMessages'
import {
  appCommandOf,
  mergeCommands,
  ROUNDTABLE_COMMAND,
  withCompactCommand,
  type AppCommandName
} from '@shared/app-commands'
import {
  expandCommand,
  toAgentCommands,
  userCommandOf,
  type UserCommand
} from '@shared/user-commands'
import type { ComposerInbox } from '../../useFileDrop'
import { useTranslation } from 'react-i18next'
import { ComposerTip } from '../tips/ComposerTip'
import {
  RoleDestinationFor,
  RoleTokens,
  useRoleCompose,
  useRoleFrame,
  type ComposerRoles
} from '../roles/useRoleCompose'
import { LaunchDetails, LaunchLine } from '../thread/LaunchLine'
import { useTipsContext } from '../../useTips'
import i18next from 'i18next'
import { lastSegment } from '@shared/windows-paths'
import { RoundtableComposerTag, RoundtableLine } from '../roundtable/RoundtableLine'
import { useComposerRoundtable, type ComposerRoundtable } from '../roundtable/useRoundtableCompose'
import { useModelMenuRequests } from '../../model-menu-request'

interface Props {
  /** Fichiers déposés sur la conversation, à joindre au message (`useFileDrop`). */
  composerInbox?: ComposerInbox
  snapshot: AgentSnapshot | null
  settings: AgentSettingsView | null
  /** Conversation encore vide (accueil) : l'invite demande quoi faire, pas de répondre. */
  fresh?: boolean
  /**
   * Espace Discussion (fiche 224) : ni dossier ni branche sous la saisie, pas de puce de mode
   * (le mode reste dans les réglages de la session), invite propre.
   */
  discussion?: boolean
  /** Consommation rapportée par l'agent pour cette conversation. */
  usage?: ConversationUsage
  /** Compaction en un clic, plafond de coût (fiche 157). */
  usageActions?: UsageActions
  autoFocus?: boolean
  /** Branche du worktree de la conversation (fiche 036). */
  branch?: string
  onNewWorktree?: () => void
  /** Branche git du dossier, à côté du dossier (fiche 049) ; un clic ouvre son état. */
  gitBranch?: GitBranchInfo
  /** Conversation du brouillon (fiche 026) : texte gardé en la quittant, retrouvé en y revenant. */
  draftKey?: string
  onSend: (text: string, attachments?: PromptAttachment[]) => void
  /** Commandes personnelles et du projet (fiche 045). */
  userCommands?: UserCommand[]
  /** Fichiers du dossier pour les mentions `@`. */
  onSearchFiles: (query: string) => Promise<WorkspaceFile[]>
  /** Dialogue de choix de fichiers à joindre. */
  onPickFiles: () => Promise<string[]>
  /** Fichiers que l'agent exclut (`.bobignore`…), à confirmer avant de les joindre (fiche 155). */
  onCheckExcluded?: (paths: string[]) => Promise<ExcludedPaths>
  /** Capture d'une zone de l'écran (fiche 062) ; `null` si annulée ; empêchement (fiche 124). */
  onCaptureScreen?: () => Promise<ScreenCaptureResult>
  /** Réglage « Enregistrement de l'écran » de macOS, quand la capture est impossible (fiche 124). */
  onOpenCaptureSettings?: () => Promise<void>
  /** Avertissement affiché dans le fil (pièce jointe refusée…). */
  onWarn: (message: string) => void
  onCancel: () => void
  /** Retire un message de la file d'attente et le rend (pour le modifier). */
  /** `edit` : retiré pour être modifié, il reprendra sa place dans la file (fiche 247). */
  onUnqueue: (messageId: string, edit?: boolean) => Promise<QueuedMessage | undefined>
  /** Interrompt la réponse et envoie la file d'attente, ce message en premier. */
  onSendNow: (messageId: string) => void
  /** Commande de l'app (`/clear`, `/context`…) : traitée par l'app, pas envoyée telle quelle. */
  onAppCommand: (name: AppCommandName, args: string) => void
  onRestart: () => void
  onConfigure: (request: AgentConfigureRequest) => void
  onChooseWorkspace: () => void
  /** Menu du dossier (fiche 158). */
  onRevealWorkspace?: () => void
  onOpenTerminalHere?: () => void
  onSetControl: (id: string, value: ControlValue, options?: SetControlOptions) => void
  /** Règles actives (fiche 056) : lues à l'ouverture des réglages de session, ouvertes en aperçu. */
  onLoadRules?: () => Promise<RuleFileView[]>
  onOpenRule?: (rule: RuleFileView) => void
  /** Serveurs MCP de la conversation (fiche 060), dans « Réglages de la session ». */
  onLoadMcp?: () => Promise<McpAgentView | undefined>
  /** Noms des outils de Bobine que reçoit la conversation (fiche 099). */
  onLoadAppTools?: () => Promise<ConversationAppTools>
  /** Réglages › Serveurs MCP, sur cet onglet (« bobine »), sinon celui de l'agent. */
  onOpenMcpSettings?: (tab?: string) => void
  /** Réglages › Consommation (fiche 137). */
  onOpenUsage?: () => void
  /** Conversation en lecture seule : repartir sur une nouvelle avec le même agent et dossier. */
  onContinueInNew: () => void
  /** Actions requises par l'agent avant d'ouvrir la session (Bob : SSO, dossier). */
  onAuthenticate: (methodId: string) => void
  onRetry: () => unknown
  /** Clé d'API saisie dans « Connexion requise » (fiche 022). */
  onUseApiKey: (env: string, value: string) => Promise<void>
  /** Commande du profil lancée dans le terminal de l'app (connexion, licence). */
  onRunStep: (stepId: string) => void
  onTrustForSession: () => void
  onOpenTerminal: () => void
  /** Rôles (fiche 223) : menu `@`, jetons, envoi d'une fille par rôle. */
  roles?: ComposerRoles
  /** Historique de la saisie de la conversation (`sentHistory` de son fil, fiche 227). */
  sentHistory?: unknown
  /** Tour de table (fiche 285) : participants retenus ; absent, pas de tour de table. */
  roundtable?: ComposerRoundtable
  /**
   * Ce qu'attend la conversation de l'utilisateur (fiche 304) : pendant une autorisation ou une
   * question, l'invite dit de répondre dans la carte, pas d'« Ajouter une suite ».
   */
  waiting?: AttentionReason | undefined
}

/** Statuts qui ont leur propre texte d'invite (clé `composer.placeholder.<statut>`). */
const PLACEHOLDER_STATUSES = ['starting', 'busy', 'error', 'exited', 'needs-action'] as const
const hasPlaceholder = (status: string): status is (typeof PLACEHOLDER_STATUSES)[number] =>
  (PLACEHOLDER_STATUSES as readonly string[]).includes(status)

/**
 * Invite de la zone de saisie : selon l'agent, le dossier à choisir, le mode plan (fiche 098), une
 * conversation encore vide, ou répondre.
 */
function placeholderOf(
  view: ComposerView,
  where: {
    fresh?: boolean | undefined
    discussion?: boolean | undefined
    waiting?: AttentionReason | undefined
  },
  profileLabel: string | undefined,
  /** Rôles visés par la saisie (fiche 272) : l'invite leur parle, pas à l'agent. */
  roles: readonly { label: string }[] = []
) {
  const fresh = !!where.fresh
  const discussion = where.discussion
  // Espace Discussion (fiche 224) : une conversation neuve, agent prêt.
  if (discussion && fresh && view.status === 'ready') return i18next.t('discussion.placeholder')
  const { status } = view
  if (view.blocker?.kind === 'workspace') return i18next.t('composer.placeholder.needsFolder')
  // Modèle choisi sur la carte (spec v5, états 3 et 4) : réessayer, ou écrire.
  if (view.chosenModel) return i18next.t('composer.placeholder.modelChosen')
  const refused = refusedTurnText(view.blocker, 'placeholder')
  if (refused) return refused
  // Une carte attend l'utilisateur (fiche 304) : y répondre, une suite reste possible. Quel que soit
  // le statut : une question ou des travaux proposés survivent à la fin du tour (réponse tardive).
  if (where.waiting === 'permission' || where.waiting === 'question') {
    return i18next.t('composer.placeholder.waiting')
  }
  // Modèle à choisir pendant un tour : la suite attend aussi ce choix (revue UI v5, I8).
  if (status === 'busy' && view.modelToChoose) {
    return i18next.t('composer.placeholder.busyModelToChoose')
  }
  if (hasPlaceholder(status)) return i18next.t(`composer.placeholder.${status}`)
  const [role] = roles
  if (role && roles.length === 1)
    return i18next.t('composer.placeholder.role', { role: role.label })
  if (roles.length > 1) return i18next.t('composer.placeholder.roles', { count: roles.length })
  if (view.planMode) {
    return profileLabel
      ? i18next.t('composer.plan.placeholder', { agent: profileLabel })
      : i18next.t('composer.plan.placeholderDefault')
  }
  if (fresh) return i18next.t('composer.placeholder.new')
  return profileLabel
    ? i18next.t('composer.placeholder.reply', { agent: profileLabel })
    : i18next.t('composer.placeholder.default')
}

/** En tête du menu `@` : le nom du dossier ; « Documents » dans une discussion (fiche 224). */
const fileMenuName = (workspace: string | undefined, discussion: boolean | undefined) =>
  discussion
    ? i18next.t('discussion.documents.tab')
    : ((workspace === undefined ? undefined : lastSegment(workspace)) ?? '')

const NO_USER_COMMANDS: UserCommand[] = []
/** `/roundtable` hors du menu « / » en Discussion ; grisé pendant un tour (fiche 285, M4). */
const commandFlags = (props: Props) => ({
  discussion: !!props.discussion,
  roundtableRunning: !!props.roundtable?.running
})
const NO_ROLES: readonly { name: string; label: string }[] = []
const NO_AGENT_COMMANDS: AgentCommand[] = []

/**
 * Commandes « / » de l'agent, personnelles et de l'app (fiches 039, 045) ; l'agent gagne à nom
 * égal. Sa commande de compaction figure sous son vrai nom (`/compress`, fiche 126).
 */
function useCommands(
  snapshot: AgentSnapshot | null,
  userCommands: UserCommand[],
  agent: string,
  /**
   * Espace Discussion (fiche 224) : pas de tour de table, sa commande n'est pas proposée ; un tour
   * en cours : `/roundtable` reste dans la liste, grisé, avec sa raison (M4).
   */
  { discussion, roundtableRunning }: { discussion: boolean; roundtableRunning: boolean }
) {
  const announced = snapshot?.commands ?? NO_AGENT_COMMANDS
  const compactCommand = snapshot?.compactCommand
  const agentCommands = useMemo(
    () => withCompactCommand(announced, compactCommand, agent),
    [announced, compactCommand, agent]
  )
  const ownCommands = useMemo(() => toAgentCommands(userCommands), [userCommands])
  const commands = useMemo(
    () =>
      mergeCommands(agentCommands, ownCommands, compactCommand)
        .filter((c) => !(discussion && c.source === 'app' && c.name === ROUNDTABLE_COMMAND))
        .map((c) =>
          roundtableRunning && c.source === 'app' && c.name === ROUNDTABLE_COMMAND
            ? { ...c, unavailable: i18next.t('roundtable.command.running') }
            : c
        ),
    [agentCommands, ownCommands, compactCommand, discussion, roundtableRunning]
  )
  return { agentCommands, ownCommands, commands }
}

/** Ce que le menu ⚙ de la barre lit de la conversation : règles, serveurs MCP, outils de Bobine. */
const sessionMenuProps = (props: Props) => ({
  onLoadRules: props.onLoadRules,
  onOpenRule: props.onOpenRule,
  onLoadMcp: props.onLoadMcp,
  onLoadAppTools: props.onLoadAppTools,
  onOpenMcpSettings: props.onOpenMcpSettings,
  onOpenUsage: props.onOpenUsage,
  onRestart: props.onRestart
})

/**
 * Ce qui arrive dans la saisie de l'extérieur : fichiers déposés, suggestion de départ (curseur à
 * la fin, sans envoyer), message repris de la fenêtre rapide, extrait du terminal (ajouté à la
 * suite du texte).
 */
function useInbox(
  inbox: Parameters<typeof useComposerInbox>[0],
  draftKey: Parameters<typeof useComposerInbox>[1],
  c: {
    text: string
    setText: (update: (current: string) => string) => void
    changeText: (value: string, nextCaret?: number) => void
    attachments: Pick<
      ReturnType<typeof useComposerDraft>['attachments'],
      'addFiles' | 'addPaths' | 'restore'
    >
    focus: () => void
  }
): void {
  useComposerInbox(inbox, draftKey, {
    files: (files) => {
      void c.attachments.addFiles(files)
      c.focus()
    },
    paths: (paths) => {
      void c.attachments.addPaths(paths)
      c.focus()
    },
    focus: () => c.focus(),
    text: (value) => {
      c.changeText(value, value.length)
      c.focus()
    },
    restore: (value, items) => appendRestored(c, value, items),
    insert: (value) => {
      c.setText((current) => (current.trim() ? `${current.trimEnd()}\n\n${value}` : value))
      c.focus()
    }
  })
}

/** Texte inséré au curseur de la saisie, qui reprend le focus. */
function insertAtCaret(
  value: string,
  c: {
    text: string
    caret: number
    changeText: (value: string, caret?: number) => void
    focusInput: () => void
  }
): void {
  c.changeText(c.text.slice(0, c.caret) + value + c.text.slice(c.caret), c.caret + value.length)
  c.focusInput()
}

/** Texte et pièces jointes remis dans la saisie, à la suite du texte en cours. */
function appendRestored(
  c: {
    text: string
    changeText: (value: string, caret?: number) => void
    attachments: Pick<ReturnType<typeof useComposerDraft>['attachments'], 'restore'>
    focus: () => void
  },
  value: string,
  items: Parameters<ReturnType<typeof useComposerDraft>['attachments']['restore']>[0]
): void {
  if (value) {
    const next = c.text.trim() ? `${c.text}\n${value}` : value
    c.changeText(next, next.length)
  }
  c.attachments.restore(items)
  c.focus()
}

/**
 * Bouton Envoyer actif : message pour des rôles prêt, sinon envoi possible, ou à retenir pendant le
 * démarrage de l'agent (`usePendingSend` ; une fois retenu, il reste grisé jusqu'au départ).
 */
const sendEnabled = (
  roleView: { targets: readonly unknown[]; ready: boolean },
  blocked: boolean,
  canSend: boolean
) => (roleView.targets.length > 0 ? roleView.ready && !blocked : canSend)

/**
 * Modèle à choisir (fiche 314) : l'envoi est retenu (`true`), le texte reste, et la liste des
 * modèles s'ouvre ; le compteur change à chaque demande.
 */
function useModelAsk(toChoose: boolean): [number, () => boolean] {
  const [ask, setAsk] = useState(0)
  const hold = () => {
    if (toChoose) setAsk((n) => n + 1)
    return toChoose
  }
  return [ask, hold]
}

export function Composer(props: Props) {
  const { snapshot, settings, onSend, onCancel, draftKey } = props
  const view = composerView(snapshot, settings)
  const { status, busy, queued, locked, controls, modeControl, agentLabel, blocker } = view
  // Brouillon (fiches 026, 155) : texte et pièces jointes.
  const {
    text,
    setText,
    attachments,
    roundtable: rtDraft
  } = useComposerDraft({
    draftKey,
    caps: snapshot?.promptCapabilities,
    agentName: view.agentName,
    onWarn: props.onWarn,
    checkExcluded: props.onCheckExcluded
  })
  const { textarea, placeCaret } = useTextareaLayout(text)
  // Cadre posé sur des pixels entiers de l'écran : son liseré ne bave pas (revue UI, fiche 311).
  const frame = useRef<HTMLFormElement>(null)
  usePixelSnap(frame)
  const tips = useTipsContext()
  // Après un choix dans un menu de la barre, le focus revient ici (fiche 092).
  const focusInput = useCallback(() => textarea.current?.focus(), [textarea])
  const planHintId = useId()
  useFocusWhenFree(textarea, props.autoFocus === true && !blocker)
  const hasContent = text.trim().length > 0 || attachments.items.length > 0
  const canSend = view.canSendNow && hasContent
  // Agent prêt seulement : pendant un tour, le message va dans la file, que l'hôte retient.
  const [modelAsk, holdForModel] = useModelAsk(view.modelToChoose && status === 'ready')
  // Bouton d'un avis de modèle : il ouvre ce sélecteur-ci (revue UI de la fiche 314).
  const noticeAsk = useModelMenuRequests()
  const refusedPick = useRefusedModelPick(blocker, view.modelControl, props.onSetControl)

  const userCommands = props.userCommands ?? NO_USER_COMMANDS
  const listed = useCommands(snapshot, userCommands, agentLabel, commandFlags(props))
  const { agentCommands, ownCommands, commands } = listed
  const commandMenu = useCommandMenu(text, commands)

  // Mentions `@` : fichiers du dossier proposés pendant la saisie, joints au message.
  const [caret, setCaret] = useState(0)
  const mentions = useMentions({
    text,
    caret,
    commandMenuOpen: commandMenu.open,
    blocked: status === 'needs-action' || status === 'read-only',
    onSearchFiles: props.onSearchFiles,
    ...(props.roles ? { roles: { list: props.roles.list, canCreate: !!props.roles.onCreate } } : {})
  })
  // Rôles (fiche 223) : jetons posés par le menu `@`, ligne « Sera confié à… ».
  const roleCompose = useRoleCompose({
    roles: props.roles,
    draftKey,
    menuOpen: mentions.open,
    onWarn: props.onWarn,
    focus: focusInput,
    onSent: (sent) => recordSent(sent.text, sent.tokens),
    text
  })
  const roleView = roleCompose.view(text)
  const roleFrame = useRoleFrame(roleView.targets)
  // Tour de table (fiche 285) : `/roundtable ` ou le bouton de la barre ; Entrée l'envoie.
  const roundtable = useComposerRoundtable(props, {
    ...{ agentCommands, ownCommands, focusInput, text, draft: rtDraft }
  })

  const changeText = (typed: string, typedCaret?: number) => {
    const [value, nextCaret] = roundtable.typed(typed, typedCaret)
    setText(value)
    commandMenu.textChanged(value)
    mentions.textChanged()
    if (nextCaret !== undefined) {
      setCaret(nextCaret)
      placeCaret(nextCaret)
    }
  }
  const trackCaret = (event: SyntheticEvent<HTMLTextAreaElement>) =>
    setCaret(event.currentTarget.selectionStart)

  // Historique de la saisie (fiche 227) : ↑ / ↓ rappellent les messages envoyés.
  const history = useComposerHistory({
    conversationId: draftKey,
    raw: props.sentHistory,
    text,
    roles: { known: props.roles?.list ?? NO_ROLES, compose: roleCompose },
    attachments: attachments.items.length,
    ...{ textarea, changeText, placeCaret, commandMenu, mentions, tips }
  })
  const { recordSent } = history

  const pickEntry = (entry: MentionEntry) => {
    const { mention } = mentions
    if (!mention) return
    if (entry.kind !== 'context' && entry.kind !== 'file') {
      roleCompose.pick(entry, { mention, text, changeText, mentions })
      return textarea.current?.focus()
    }
    const inserted = entry.kind === 'context' ? entry.mention.name : entry.file.relative
    const next = insertMention(text, mention, inserted)
    changeText(next.text, next.caret)
    if (entry.kind === 'context') attachments.addContext(entry.mention.source)
    else attachments.addPath(entry.file.path)
    textarea.current?.focus()
  }

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) =>
    attachments.paste(event.clipboardData) && event.preventDefault()
  /** Texte collé remis dans la saisie, au curseur (fiche 155). */
  const putBack = (value: string) => insertAtCaret(value, { text, caret, changeText, focusInput })
  // Fichiers déposés, suggestion de départ, message repris de la fenêtre rapide, extrait du terminal.
  useInbox(props.composerInbox, draftKey, {
    ...{ text, setText, changeText, attachments },
    focus: focusInput
  })
  const screenCapture = useScreenCapture({
    onCaptureScreen: props.onCaptureScreen,
    onOpenSettings: props.onOpenCaptureSettings,
    onCaptured: attachments.addCaptured,
    onWarn: props.onWarn,
    focus: () => textarea.current?.focus()
  })
  const pickFiles = async () => attachments.addPaths(await props.onPickFiles()).then(focusInput)

  /** Choix d'une commande : complétée si elle attend un argument, sinon envoyée telle quelle. */
  const pickCommand = (command: AgentCommand, complete: boolean) =>
    runPickedCommand(command, complete, {
      ...{ status, props, userCommands, agentCommands, recordSent, changeText },
      focus: focusInput
    })

  /** Message en attente remis dans la zone de saisie, à la suite du texte en cours. */
  const editQueued = async (id: string) => {
    const message = await props.onUnqueue(id, true)
    const target = { text, changeText, attachments, focus: focusInput }
    if (message) appendRestored(target, message.text, message.attachments)
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (roundtable.active) return void roundtable.send(text, attachments, recordSent, changeText)
    // Message pour des rôles (fiche 223) : une fille par rôle, rien à la conversation ; un `@nom`
    // inconnu fait relire les rôles, puis l'envoi ordinaire s'il n'en nomme aucun.
    if (
      status !== 'read-only' &&
      roleCompose.submit(text, attachments.items.length, changeText, sendToConversation)
    ) {
      return
    }
    sendToConversation()
  }
  // Envoi à l'agent retenu : modèle à choisir (fiche 314), ou agent qui démarre (fiche 272).
  const holdSend = () => (hasContent && holdForModel()) || (!canSend && (later.hold(), true))
  const sendToConversation = () => {
    // Commande personnelle ou du projet (fiche 045) : la consigne développée part à l'agent.
    const own = userCommandOf(text, userCommands, agentCommands)
    if (own) {
      if (holdSend()) return
      onSend(expandCommand(own.command.prompt, own.args), attachments.toSend())
      // L'historique garde la commande tapée, jamais sa consigne développée (fiche 227).
      recordSent(text)
      changeText('')
      attachments.clear()
      return
    }
    const appCommand = appCommandOf(text, agentCommands, ownCommands)
    if (appCommand && status !== 'read-only' && status !== 'needs-action') {
      props.onAppCommand(appCommand.name, appCommand.args)
      changeText('', 0)
      return
    }
    if (holdSend()) return
    onSend(text, attachments.toSend())
    recordSent(text)
    // Message tapé par l'utilisateur : compté pour l'astuce « Planifier… » (fiche 191).
    tips?.noteSent?.(snapshot?.info.workspace, text)
    attachments.clear()
    changeText('', 0)
  }

  // Agent qui démarre (nouveau fil) : Entrée retenue, le message part dès qu'il est prêt (fiche 272).
  const later = usePendingSend(snapshot, draftKey, text, attachments.items, submit)
  // Touches de la zone de saisie : `composer-keys.ts`.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) =>
    composerKeyDown(event, {
      ...{ roleCompose, mentions, commandMenu, busy, text, queued, modeControl, status },
      ...{ pickEntry, pickCommand, submit, onCancel, editQueued, roundtable },
      setControl: props.onSetControl,
      ...history.keys
    })

  if (status === 'read-only') {
    return <ReadOnlyBanner detail={snapshot?.detail} onContinueInNew={props.onContinueInNew} />
  }

  // L'agent attend une action (connexion, dossier) : le panneau s'affiche au-dessus de la zone de
  // saisie, qui garde le choix de l'agent et du dossier pour pouvoir en changer.

  return (
    <div className="composer-dock">
      {blocker && snapshot && (
        <ComposerBlocker
          props={props}
          blocker={blocker}
          agentLabel={agentLabel}
          workspace={snapshot.info.workspace}
          modelControl={view.modelControl}
        />
      )}
      <ComposerMenus
        id={planHintId}
        commands={commandMenu}
        mentions={mentions}
        agentLabel={view.profileLabel}
        workspaceName={fileMenuName(snapshot?.info.workspace, props.discussion)}
        onPickCommand={(command) => pickCommand(command, false)}
        onPickEntry={pickEntry}
        {...(props.roles ? { roles: roleCompose.menu(mentions.mention?.query) ?? {} } : {})}
      />
      {/* Astuces de la saisie (fiche 191), sur son bord haut. */}
      <ComposerTip
        busy={busy}
        hasText={text.trim().length > 0}
        usage={props.usage}
        onTryAside={() => {
          props.onAppCommand('btw', text.trim())
          changeText('')
        }}
      />
      <form
        ref={frame}
        className={`composer${roleFrame.className}`}
        style={roleFrame.style}
        onSubmit={submit}
        data-plan={view.planMode || undefined}
      >
        {/* Ancre sans hauteur : pastille et rappel posés sans rien déplacer (fiche 227). */}
        <div className="sent-history-anchor">
          <SentHistoryPill index={history.index} count={history.count} />
          {history.hint(queued.length === 0 && !blocker) && <SentHistoryHint />}
        </div>
        <QueuedMessages
          items={queued}
          busy={busy}
          onSendNow={props.onSendNow}
          {...(view.modelToChoose ? { holdForModel } : {})}
          onEdit={(id) => void editQueued(id)}
          onRemove={(id) => void props.onUnqueue(id)}
        />
        <ComposerAttachments
          attachments={attachments}
          agentLabel={agentLabel}
          onPutBack={putBack}
        />
        <RoleTokens roles={roleView.tokens} onRemove={roleView.remove} {...roleView.reply} />
        {roundtable.active && <RoundtableComposerTag />}
        <LostAttachments count={history.lost} />
        {commandMenu.pendingHint && (
          <div className="command-pending" data-testid="command-hint">
            /{commandMenu.typed} <span>{commandMenu.pendingHint}</span>
          </div>
        )}
        <textarea
          ref={textarea}
          value={text}
          onChange={(e) => changeText(e.target.value, e.target.selectionStart)}
          onKeyDown={onKeyDown}
          onKeyUp={trackCaret}
          onClick={trackCaret}
          {...history.focusProps}
          onPaste={onPaste}
          placeholder={placeholderOf(view, props, snapshot?.info.profileLabel, roleView.targets)}
          {...composerInputAria(
            openMenu(planHintId, commandMenu, mentions),
            view.planMode ? planHintId : undefined
          )}
          rows={1}
          disabled={view.inputBlocked}
          autoFocus={props.autoFocus}
          data-testid="composer-input"
        />
        {roundtable.active && (
          <RoundtableLine roundtable={roundtable} files={attachments.items.length > 0} />
        )}
        <ComposerBar
          settings={settings}
          profileId={snapshot?.info.profileId ?? settings?.profileId}
          pending={!snapshot}
          status={status}
          blocked={view.inputBlocked}
          locked={locked}
          canSend={roundtable.barSend(
            text,
            sendEnabled(roleView, view.inputBlocked, canSend || (later.free && hasContent))
          )}
          {...roundtable.bar}
          hasContent={hasContent}
          controls={controls}
          modeControl={modeControl}
          hideMode={props.discussion}
          modelControl={view.modelControl}
          modelAsk={modelAsk + noticeAsk}
          modelRefused={refusedPick.refused}
          onPickModel={refusedPick.pick}
          agentLabel={agentLabel}
          usage={props.usage}
          {...(props.usageActions ? { usageActions: props.usageActions } : {})}
          conversationId={props.draftKey}
          fresh={!!props.fresh}
          onPickFiles={() => void pickFiles()}
          onCaptureScreen={screenCapture.capture}
          onCancel={onCancel}
          onConfigure={props.onConfigure}
          onFocusInput={focusInput}
          onSetControl={props.onSetControl}
          {...sessionMenuProps(props)}
        />
      </form>
      {screenCapture.problem}
      {view.planMode && roleView.targets.length === 0 && (
        <PlanHint id={planHintId} nextMode={view.nextModeName} />
      )}
      <ComposerBelow
        {...{ props, roleView, roleCompose, submit, attachments: attachments.items }}
        profileId={snapshot?.info.profileId ?? settings?.profileId}
        agentLabel={agentLabel}
        locked={locked}
        status={status}
        focusInput={focusInput}
      />
    </div>
  )
}

/**
 * Commande choisie dans le menu « / » (sortie de `Composer`, taille bornée, fiche 089) : complétée
 * si elle attend un argument (ou si l'agent n'est pas prêt), sinon envoyée telle quelle.
 */
function runPickedCommand(
  command: AgentCommand,
  complete: boolean,
  c: {
    status: string
    props: Pick<Props, 'onAppCommand' | 'onSend'>
    userCommands: UserCommand[]
    agentCommands: readonly AgentCommand[]
    recordSent: (text: string) => void
    changeText: (value: string) => void
    focus: () => void
  }
) {
  // Grisée dans le menu (tour de table en cours) : ni lancée ni complétée.
  if (command.unavailable) return
  if (complete || command.hint || (command.source !== 'app' && c.status !== 'ready')) {
    c.changeText(`/${command.name} `)
    c.focus()
    return
  }
  if (command.source === 'app') c.props.onAppCommand(command.name as AppCommandName, '')
  else if (command.source === 'user' || command.source === 'project') {
    const own = userCommandOf(`/${command.name}`, c.userCommands, c.agentCommands)
    if (own) c.props.onSend(expandCommand(own.command.prompt, ''))
    if (own) c.recordSent(`/${command.name}`)
  } else {
    c.props.onSend(`/${command.name}`)
    c.recordSent(`/${command.name}`)
  }
  c.changeText('')
}

/**
 * Sous la saisie : où partira un message pour des rôles (fiche 223), dossier et branche, agent
 * arrêté ou en échec (sorti de `Composer` pour sa taille, fiche 089).
 */
function ComposerBelow({
  props,
  roleView,
  roleCompose,
  submit,
  attachments,
  profileId,
  agentLabel,
  locked,
  status,
  focusInput
}: {
  props: Props
  roleView: ReturnType<ReturnType<typeof useRoleCompose>['view']>
  roleCompose: ReturnType<typeof useRoleCompose>
  submit: () => void
  /** Pièces jointes du message en cours (ligne des skills Office d'une Discussion, fiche 296). */
  attachments: readonly DraftAttachment[]
  profileId: string | undefined
  agentLabel: string
  locked: boolean
  status: string
  focusInput: () => void
}) {
  const { t } = useTranslation()
  const settings = props.settings
  return (
    <>
      {roleView.notHere && (
        <p className="role-destination role-not-here" role="status" data-testid="role-not-here">
          {t('team.notHere')}
        </p>
      )}
      <RoleDestinationFor
        targets={roleView.targets}
        empty={roleView.empty}
        sending={roleView.sending}
        roles={props.roles}
        profileId={profileId}
        agentLabel={agentLabel}
        opinion={roleView.opinion}
        reply={!!roleView.reply.replying}
        launch={
          roleView.launch && {
            // Un choix de « Changer… » rend le focus à la saisie : Entrée envoie ensuite.
            node: (
              <ComposerFocus.Provider value={focusInput}>
                <LaunchLine
                  state={roleView.launch.state}
                  choice={roleView.launch.choice}
                  onChoose={roleCompose.choose}
                  who={roleView.launch.many ? 'roles' : 'role'}
                  opinion
                  hideText={!!roleView.opinion}
                  committing={roleView.launch.committing}
                  onCommitting={roleCompose.setCommitting}
                  showFiles={roleView.launch.showFiles}
                  onShowFiles={roleCompose.setShowFiles}
                />
              </ComposerFocus.Provider>
            )
          }
        }
      />
      {roleView.launch && !roleView.sending && (
        <div className="launch-details">
          <LaunchDetails
            state={roleView.launch.state}
            committing={roleView.launch.committing}
            onCommitting={roleCompose.setCommitting}
            showFiles={roleView.launch.showFiles}
            onShowFiles={roleCompose.setShowFiles}
            focusCommit={roleView.launch.focusCommit}
            commit={{
              conversationId: props.draftKey ?? '',
              confirmLabel: t('launchLine.commitThenSend'),
              run: roleCompose.commit,
              // Commit fait : le message part (les décochés restent, il part sans eux).
              onCommitted: () => submit()
            }}
          />
        </div>
      )}
      <ComposerContext
        hidden={props.discussion}
        settings={settings}
        locked={locked}
        branch={props.branch}
        gitBranch={props.gitBranch}
        onConfigure={props.onConfigure}
        onChooseWorkspace={props.onChooseWorkspace}
        onNewWorktree={props.onNewWorktree}
        {...(props.onRevealWorkspace ? { onRevealWorkspace: props.onRevealWorkspace } : {})}
        {...(props.onOpenTerminalHere ? { onOpenTerminalHere: props.onOpenTerminalHere } : {})}
        onFocusInput={focusInput}
      />
      {/* Discussion (fiche 296) : skills Office proposés une fois, un document Office joint. */}
      {props.discussion && (
        <OfficeTip
          names={attachments.flatMap((a) => (a.kind === 'file' ? [a.name] : []))}
          preferences={settings?.preferences}
        />
      )}
      {(status === 'error' || status === 'exited') && (
        <div className="composer-status error">
          {/* Arrêté : le fil le dit déjà (une seule fois, fiche 272) ; ici, seulement « Relancer ». */}
          {status !== 'exited' && <span>{t('composer.failedToStart')}</span>}
          <button className="link-button" onClick={props.onRestart} data-testid="restart">
            {t('composer.restart')}
          </button>
        </div>
      )}
    </>
  )
}

/** Rappel du mode Plan sous la zone de saisie (fiche 098) : la couleur n'est pas le seul signal. */
/**
 * Carte d'action au-dessus de la zone de saisie ; le réglage du modèle sert à la carte d'un modèle
 * refusé faute de connexion (fiche 210).
 */
function ComposerBlocker({
  props,
  blocker,
  agentLabel,
  workspace,
  modelControl
}: {
  props: Props
  blocker: AgentBlocker
  agentLabel: string
  workspace: string
  modelControl: SessionControl | undefined
}) {
  return (
    <BlockerPanel
      blocker={blocker}
      agentLabel={agentLabel}
      workspace={workspace}
      onAuthenticate={props.onAuthenticate}
      onRetry={props.onRetry}
      onUseApiKey={props.onUseApiKey}
      onRunStep={props.onRunStep}
      onTrustForSession={props.onTrustForSession}
      onOpenTerminal={props.onOpenTerminal}
      onChooseWorkspace={props.onChooseWorkspace}
      {...(modelControl ? { modelControl } : {})}
      onSetControl={props.onSetControl}
    />
  )
}

function PlanHint(props: { id: string; nextMode: string | undefined }) {
  const { t } = useTranslation()
  return (
    <div className="composer-plan-hint" id={props.id} data-testid="plan-hint">
      {props.nextMode
        ? t('composer.plan.hint', { mode: props.nextMode })
        : t('composer.plan.hintNoNext')}
    </div>
  )
}

/** Conversation en lecture seule : repartir sur une nouvelle avec le même agent et dossier. */
function ReadOnlyBanner(props: { detail: string | undefined; onContinueInNew: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="composer-dock">
      <div className="readonly-banner" data-testid="read-only">
        <History size={18} className="pc-icon" />
        <div className="readonly-text">
          <div className="pc-title">{t('composer.readOnly.title')}</div>
          <div className="pc-sub">{props.detail}</div>
        </div>
        <button className="btn primary" onClick={props.onContinueInNew}>
          {t('composer.readOnly.continue')}
        </button>
      </div>
    </div>
  )
}
