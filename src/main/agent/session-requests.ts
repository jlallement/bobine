/**
 * Requête d'ouverture d'une session neuve (`session/new`), sortie de l'hôte d'agent (taille bornée,
 * fiche 089) : dossier, dossiers en plus, outils de l'app, et mode de départ dans `_meta` si le
 * profil le permet (fiche 163). N'importe pas `electron`.
 */
import { methods, type ClientConnection, type McpServer } from '../../shared/acp-sdk.mts'
import { openWithStartMode } from './initial-controls'
import { race } from './process-utils'
import type { AgentProfile } from './profiles'
import { t } from 'i18next'

/** Ce qu'une session ouverte ou rouverte reçoit de l'app. */
export interface SessionParams {
  cwd: string
  additionalDirectories?: string[]
  mcpServers: McpServer[]
}

export interface NewSessionContext {
  connection: ClientConnection
  failed: Promise<never>
  timeoutMs: number
  params: SessionParams
  modeMeta: AgentProfile['initialModeMeta']
  /** Mode de départ voulu ; absent : aucun `_meta`. */
  wanted?: 'plan' | 'execute' | undefined
}

export function newSessionRequest(ctx: NewSessionContext) {
  const open = (meta?: Record<string, string>) =>
    race(
      ctx.failed,
      ctx.timeoutMs,
      t('agentHost.timeout.session'),
      ctx.connection.agent.request(methods.agent.session.new, {
        ...ctx.params,
        ...(meta ? { _meta: meta } : {})
      })
    )
  return openWithStartMode(open, ctx.modeMeta, ctx.wanted)
}
