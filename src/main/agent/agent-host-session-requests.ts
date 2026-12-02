/**
 * Demandes ACP de session de l'hôte d'agent (`AgentHost`) : `initialize`, `session/new`,
 * `session/load` ou `session/resume`, `authenticate`, `session/close` et `session/delete`, chacune
 * bornée par la chute de l'agent et (sauf `authenticate`) par son délai.
 * Sorties d'`agent-host.ts` pour lui faire de la place (fiche 089) ; l'état de l'hôte (identifiant
 * de session, rejeu) reste à l'hôte, ces fonctions ne font que construire et envoyer.
 */
import { t } from 'i18next'
import { methods } from '../../shared/acp-sdk.mts'
import type {
  ClientConnection,
  InitializeResponse,
  McpServer,
  SessionConfigOption,
  SessionModeState
} from '../../shared/acp-sdk.mts'
import { initializeParams, type SessionSupport } from './announced'
import { TIMEOUTS, type AgentHostOptions } from './agent-host-options'
import { openWithStartMode } from './initial-controls'
import { race } from './process-utils'

/** Session à rouvrir (option `reopen`). */
export type Reopen = NonNullable<AgentHostOptions['reopen']>

/** Session ouverte, avec l'état que l'agent annonce (`session/new`, `load`, `resume`). */
export interface OpenedSession {
  sessionId: string
  modes?: SessionModeState | null
  configOptions?: SessionConfigOption[] | null
}

/** Ce que les demandes de session lisent de l'hôte, au moment de l'envoi. */
export interface SessionRequestContext {
  connection: ClientConnection
  /** Rejetée quand l'agent tombe : la demande échoue sans attendre son délai. */
  failed: Promise<never>
  options: AgentHostOptions
  support: SessionSupport
  mcpServers: McpServer[]
  timeout: (name: keyof typeof TIMEOUTS) => number
}

/** `initialize`, avec ce que l'app sait faire ; rend la réponse attendue, sans l'attendre. */
export function initializeRequest(ctx: SessionRequestContext): Promise<InitializeResponse> {
  return race(
    ctx.failed,
    ctx.timeout('initializeMs'),
    t('agentHost.timeout.initialize'),
    ctx.connection.agent.request(
      methods.agent.initialize,
      initializeParams(ctx.options.clientVersion)
    )
  )
}

/**
 * `session/new` dans le dossier de travail, avec les outils de l'app ; `withMode` : mode de
 * départ dans `_meta` si le profil le permet (fiche 163).
 */
export function newSessionRequest(
  ctx: SessionRequestContext,
  withMode = false
): Promise<OpenedSession> {
  const { options } = ctx
  const open = (meta?: Record<string, string>) =>
    race(
      ctx.failed,
      ctx.timeout('sessionMs'),
      t('agentHost.timeout.session'),
      ctx.connection.agent.request(methods.agent.session.new, {
        cwd: options.workspace,
        ...options.directories?.param(ctx.support.additionalDirectories),
        mcpServers: ctx.mcpServers,
        ...(meta ? { _meta: meta } : {})
      })
    )
  const wanted = withMode ? options.initialMode : undefined
  return openWithStartMode(open, options.profile.initialModeMeta, wanted)
}

/**
 * `session/load` si l'agent sait rejouer, sinon `session/resume`. Rend la réponse attendue
 * (parfois vide : le SDK la type `void` possible), sans l'attendre.
 */
export function reopenSessionRequest(ctx: SessionRequestContext, reopen: Reopen) {
  const request = {
    sessionId: reopen.sessionId,
    cwd: ctx.options.workspace,
    ...ctx.options.directories?.param(ctx.support.additionalDirectories),
    mcpServers: ctx.mcpServers
  }
  const call = ctx.support.load
    ? ctx.connection.agent.request(methods.agent.session.load, request)
    : ctx.connection.agent.request(methods.agent.session.resume, request)
  return race(ctx.failed, ctx.timeout('sessionMs'), t('agentHost.timeout.resume'), call)
}

/**
 * `session/close` ou `session/delete`, bornée (fiche 317) : un agent qui ne répond pas fait
 * échouer l'appel, et l'appelant l'arrête.
 */
export async function endSessionRequest(
  ctx: SessionRequestContext,
  sessionId: string,
  end: 'close' | 'delete'
): Promise<void> {
  const { agent } = ctx.connection
  const call =
    end === 'close'
      ? agent.request(methods.agent.session.close, { sessionId })
      : agent.request(methods.agent.session.delete, { sessionId })
  const ms = ctx.timeout(end === 'close' ? 'sessionCloseMs' : 'sessionDeleteMs')
  await race(ctx.failed, ms, `session/${end}`, call)
}

/** `authenticate` : sans délai, l'utilisateur peut prendre son temps dans le navigateur. */
export async function authenticateRequest(
  ctx: SessionRequestContext,
  methodId: string
): Promise<void> {
  await Promise.race([
    ctx.connection.agent.request(methods.agent.authenticate, { methodId }),
    ctx.failed
  ])
}
