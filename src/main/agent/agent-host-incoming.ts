/**
 * Ce que l'agent demande à l'hôte (`AgentHost`) : branchement de la connexion ACP sur ses flux
 * (permissions, élicitations, mises à jour de session) et réponse à une demande d'autorisation.
 * Sortis d'`agent-host.ts` pour lui faire de la place (fiche 089) ; l'hôte garde l'état.
 */
import { homedir } from 'node:os'
import { client, methods, ndJsonStream } from '../../shared/acp-sdk.mts'
import type {
  ClientConnection,
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionNotification,
  SessionUpdate
} from '../../shared/acp-sdk.mts'
import type { ChildSession, SubagentStream } from './adapters'
import type { AgentHostOptions } from './agent-host-options'
import type { AgentProcess } from './agent-process'
import type { AppToolsBridge } from './app-tools-bridge'
import type { PendingRequests } from './pending-requests'
import { askReadOnly, automaticAnswer, hostRules, withKnownLocations } from './permission-answers'
import { permissionRisks } from './permission-risk'
import { settleNotifications } from './process-utils'
import type { ProfileUpdates } from './profile-updates'

type PermissionAnswer = RequestPermissionResponse | Promise<RequestPermissionResponse>

/** Gestionnaires de l'hôte pour ce que l'agent lui envoie. */
export interface IncomingHandlers {
  /** Tour en cours arrêté par l'utilisateur : ses demandes d'autorisation sont annulées d'office. */
  cancelled: () => boolean
  permission: (params: RequestPermissionRequest, signal?: AbortSignal) => PermissionAnswer
  elicitation: PendingRequests['fromAgent']
  update: (notification: SessionNotification) => void
}

/** Connexion ACP sur les flux de l'agent, avec les gestionnaires de ses demandes. */
export function connectAgent(launched: AgentProcess, on: IncomingHandlers): ClientConnection {
  return (
    client({ name: 'bobine' })
      // `signal` : l'agent peut retirer sa demande (`$/cancel_request`, fiche 214). Les demandes
      // et les `session/update` ont des files distinctes : le `tool_call` reçu avant passe
      // d'abord (genre de l'outil retenu pour la lecture seule d'un rôle, fiche 223).
      .onRequest(methods.client.session.requestPermission, ({ params, signal }) =>
        settleNotifications().then(() =>
          on.cancelled()
            ? { outcome: { outcome: 'cancelled' as const } }
            : on.permission(params, signal)
        )
      )
      .onRequest(methods.client.elicitation.create, ({ params }) => on.elicitation(params))
      // Fin d'une élicitation par URL : rien à faire de plus côté app.
      .onNotification(methods.client.elicitation.complete, () => {})
      .onNotification(methods.client.session.update, ({ params }) => on.update(params))
      .connect(ndJsonStream(launched.toAgent, launched.fromAgent))
  )
}

/** Ce que la réponse à une demande d'autorisation lit de l'hôte. */
export interface PermissionContext {
  options: AgentHostOptions
  updates: ProfileUpdates
  appTools: AppToolsBridge
  requests: PendingRequests
}

/**
 * Demande d'autorisation de l'agent : accordée d'office pour les outils de l'app qui n'agissent
 * que dans l'app et pour les outils « toujours autorisés » ; sinon posée à l'utilisateur.
 */
export function answerPermission(
  ctx: PermissionContext,
  params: RequestPermissionRequest,
  signal?: AbortSignal
): PermissionAnswer {
  const { options } = ctx
  // Écriture hors du dossier, droits d'administrateur… : dits sur la carte (fiche 211).
  const place = { workspace: options.workspace, home: homedir() }
  // Genre retenu des mises à jour de l'outil : une demande peut venir sans `kind` (relecture 223).
  const toolCall = ctx.updates.permission(params.toolCall)
  const known = ctx.updates.knownLocations(toolCall.toolCallId)
  const automatic = automaticAnswer(
    { ...params, toolCall },
    {
      ...hostRules(options, known),
      autoAllowed: (call) => ctx.appTools.autoAllowed(call),
      place
    }
  )
  if (automatic) return automatic
  // Emplacements du `tool_call` aussi (Bob 2.1.0 n'en met pas dans la demande) : une écriture
  // d'une discussion reposée pour un lien physique dit pourquoi (fiche 230).
  const risks = permissionRisks(withKnownLocations(toolCall, known), place)
  const ask = (asked: RequestPermissionRequest) => ctx.requests.permission(asked, risks, signal)
  return askReadOnly({ ...params, toolCall }, !!options.readOnly, ask)
}

/**
 * Mise à jour d'un sous-agent : sous sa carte (`card`) quand on la connaît ; sinon ses outils
 * restent visibles dans le fil (titrés « <tâche> : <outil> » par l'agent), et son texte, qui
 * n'est pas celui de la conversation, est écarté.
 */
export function routeChildUpdate(
  emit: AgentHostOptions['emit'],
  card: string | undefined,
  route: { stream: SubagentStream; child: ChildSession },
  update: SessionUpdate
): void {
  if (card) {
    emit({
      type: 'subagent-update',
      toolCallId: card,
      update: route.stream.forCard(update, route.child)
    })
    return
  }
  if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
    emit({ type: 'update', update })
  }
}
