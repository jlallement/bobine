/**
 * Ce que l'app lit d'OpenCode en propre (fiches 055, 078) : un seul endroit, partagé par le profil
 * d'OpenCode, l'hôte d'agent et la sonde `pnpm opencode-probe`, qui vérifie à chaque version
 * d'OpenCode qu'ils tiennent. Les champs `_meta` d'OpenCode ne sont lus qu'ici (ADR-0011).
 *
 * Sans alias (`@shared`) ni import de valeur : la sonde le charge sous Node, sans bundler.
 */
import { isAbsolute } from 'node:path'
import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import type { CalledTool } from '../../shared/called-tools.ts'
import type { CalledToolsSource, ChildSession, SubagentStream, ToolStatusSource } from './adapters'

/** Méthode de connexion d'OpenCode (1.19 et 2) : `opencode auth login` dans un terminal. */
export const LOGIN_METHOD = 'opencode-login'

/**
 * Message d'un message refusé faute de connexion (2.2.5 : `-32000` « Authentication required:
 * provider authentication required », relevé dans le binaire ; recette 0.9 D10).
 */
export const AUTH_REQUIRED_MESSAGE = /authentication required/i

/**
 * Modèle refusé au message (2.3.0, exploration du 2026-11-19, D6) : `-32603` « Internal error:
 * Model unavailable: openai/gpt-6.2-sol », après une connexion à un fournisseur qui ne sert pas ce
 * modèle. Groupe 1 : l'identifiant du modèle, entier, comparé à celui de la session.
 */
export const MODEL_UNAVAILABLE = {
  code: -32603,
  pattern: /\bmodel unavailable: (\S+)\s*$/i,
  /**
   * Quota gratuit épuisé (2.3.0, recette du 2026-11-20, N3 ; `agents.log`) : `-32603` « Internal
   * error: Free usage limit reached. Connect a provider or subscribe to OpenCode Go to keep going,
   * or switch models. », pour le modèle gratuit de la session. Ancré au début : un message de
   * l'agent qui cite cette phrase plus loin n'est pas un refus.
   */
  quota: /^(?:internal error: )?free usage limit reached\b/i,
  /**
   * Modèle que le compte connecté ne sert pas (2.3.0, sonde du 2026-11-25, E6, abonnement
   * ChatGPT) : `-32603` « Internal error: The 'gpt-5.5' model is not supported when using Codex
   * with a ChatGPT account. » (`data.errorName: provider.invalid-request`). Groupe 1 : le modèle
   * **sans** son fournisseur, comparé entier à ce qui suit le fournisseur dans celui de la session.
   */
  unqualified: /^(?:internal error: )?the '([^'\s]+)' model is not supported\b/i,
  /**
   * Modèle de la session indisponible chez son fournisseur, sans le nommer (2.3.0, chasse 1.4 du
   * 2026-12-02, F4 ; Tidepool Alpha Free, relevé par un essai isolé) : `-32603` « Internal error:
   * Upstream request failed: Model is unavailable. » (`data: { service: "session", errorName:
   * "provider.invalid-request" }`). Message entier, ancré : une autre panne « Upstream request
   * failed: … » reste une erreur de tour ordinaire.
   */
  unnamed: /^(?:internal error: )?upstream request failed: model is unavailable\.?$/i
}

/** Titre des sessions jamais écrites (1.19 et 2.0.31) : « New session - <date ISO> ». */
export const EMPTY_SESSION_TITLE = /^New session - \d{4}-\d{2}-\d{2}T/

/**
 * Marque d'une mise à jour venue d'un sous-agent (OpenCode 2, `packages/cli/src/acp/child.ts`) :
 * sans la capacité client `opencode/child-session-updates`, OpenCode relaie tout le travail de ses
 * sous-agents dans le flux du parent (même `sessionId`), avec cette marque dans `_meta`.
 */
export const CHILD_SESSION_META = 'opencode/child-session'

/** Identifiant de session sûr : il peut être renvoyé tel quel à l'agent (`session/load`). */
const SESSION_ID = /^[\w-]{1,200}$/

/** Sous-agent dont vient cette mise à jour, ou `undefined` si elle vient de la conversation. */
export function childSessionOf(update: SessionUpdate): ChildSession | undefined {
  const meta: unknown = update._meta?.[CHILD_SESSION_META]
  if (typeof meta !== 'object' || meta === null) return undefined
  const m = meta as Record<string, unknown>
  const id = m['id']
  const parentId = m['parentID']
  if (typeof id !== 'string' || !SESSION_ID.test(id)) return undefined
  if (typeof parentId !== 'string' || !SESSION_ID.test(parentId)) return undefined
  const depth = typeof m['depth'] === 'number' && m['depth'] > 0 ? m['depth'] : 1
  const title = typeof m['title'] === 'string' && m['title'].trim() ? m['title'] : undefined
  return { id, parentId, depth, ...(title ? { title } : {}) }
}

/**
 * Mise à jour d'un sous-agent telle qu'on l'affiche sous sa carte : sans la marque, et sans le
 * préfixe « <titre> : » qu'OpenCode ajoute au titre de ses outils (la carte le dit déjà).
 * L'identifiant de l'outil garde son préfixe `ses_…:` (unique dans la conversation).
 */
export function childUpdateForCard(update: SessionUpdate, child: ChildSession): SessionUpdate {
  const { [CHILD_SESSION_META]: _marker, ...rest } = update._meta ?? {}
  const meta = Object.keys(rest).length > 0 ? { _meta: rest } : {}
  const { _meta: _old, ...base } = update
  if (base.sessionUpdate !== 'tool_call' && base.sessionUpdate !== 'tool_call_update') {
    return { ...base, ...meta } as SessionUpdate
  }
  const prefix = child.title ? `${child.title}: ` : undefined
  const title =
    prefix && typeof base.title === 'string' && base.title.startsWith(prefix)
      ? base.title.slice(prefix.length)
      : base.title
  return { ...base, ...(title !== undefined ? { title } : {}), ...meta } as SessionUpdate
}

/** Objet, ou `undefined`. */
const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined

/**
 * Sous-agent lancé en arrière-plan (OpenCode 2.0.32, recette du 2026-10-22 ; **toujours** depuis la
 * 2.3.0, relevé du 2026-11-16, fiche 232) : l'outil rend la main tout de suite, `rawOutput.metadata:
 * { sessionID, status: "running" }` et « The subagent is working in the background… ». OpenCode ne
 * met jamais cette carte à jour ensuite, même au rejeu. En 2.3.0, son travail n'est plus relayé
 * après le tour du parent, et le parent répond de lui-même, hors tour, à son rapport.
 */
export function runsInBackground(update: SessionUpdate): boolean {
  if (update.sessionUpdate !== 'tool_call_update') return false
  return record(record(update.rawOutput)?.['metadata'])?.['status'] === 'running'
}

/**
 * Session d'un sous-agent déplacée dans un autre dossier (2.3.0, chasse 1.4 du 2026-12-02, F1 ;
 * essai réel isolé) : le sous-agent appelle `tools.opencode.session_move({ directory })` par
 * `execute` ; l'appel relayé finit `completed` avec `rawOutput.metadata.toolCalls: [{ tool:
 * "opencode.session_move", status: "completed", input: { directory } }]`. Sa session appartient
 * dès lors à ce dossier : `session/load` d'ailleurs est refusé (`-32602` « does not belong to
 * cwd »). Seulement un chemin absolu, sur une ligne : il est renvoyé à l'agent comme dossier.
 * Absolu au sens du système (`absolute`, `path.isAbsolute` par défaut) : sous Windows, `C:\…` ; un
 * test sur `/` seul ignorait tout dossier annoncé (CI Windows, chasse 1.4 : sous-agent non suivi,
 * carte « annulée »).
 */
export function movedSessionDirectory(
  update: SessionUpdate,
  absolute: (path: string) => boolean = isAbsolute
): string | undefined {
  if (update.sessionUpdate !== 'tool_call_update' || update.status !== 'completed') return undefined
  const calls = record(record(update.rawOutput)?.['metadata'])?.['toolCalls']
  if (!Array.isArray(calls)) return undefined
  let found: string | undefined
  for (const call of calls) {
    const c = record(call)
    if (c?.['tool'] !== 'opencode.session_move' || c['status'] !== 'completed') continue
    const directory = record(c['input'])?.['directory']
    if (typeof directory === 'string' && absolute(directory) && !/[\n\r\0]/.test(directory))
      found = directory
  }
  return found
}

/** Flux des sous-agents d'OpenCode 2, tel que le profil le déclare (`subagentStream`, ADR-0015). */
export const OPENCODE_SUBAGENT_STREAM: SubagentStream = {
  childOf: childSessionOf,
  forCard: childUpdateForCard,
  background: runsInBackground,
  movedTo: movedSessionDirectory
}

/**
 * Un appel fait par `execute` (« Code Mode », fiche 079) est-il en erreur ? OpenCode 2.0.32 dit la
 * carte « completed » et met l'erreur dans `rawOutput.metadata` : `toolCalls[].status: "error"`
 * (relevé), `error: true` sur l'ensemble ; `isError` sur un appel est accepté aussi.
 */
export function executeFailed(update: SessionUpdate): boolean {
  if (update.sessionUpdate !== 'tool_call_update' || update.status !== 'completed') return false
  const metadata = record(record(update.rawOutput)?.['metadata'])
  if (!metadata) return false
  if (metadata['error'] === true) return true
  const calls = Array.isArray(metadata['toolCalls']) ? metadata['toolCalls'] : []
  return calls.some((call) => {
    const c = record(call)
    return c?.['status'] === 'error' || c?.['isError'] === true
  })
}

/** Échecs des appels d'`execute`, tels que le profil d'OpenCode les déclare (ADR-0015). */
export const OPENCODE_TOOL_STATUS: ToolStatusSource = {
  id: 'opencode-tool-calls',
  correct: (update) =>
    executeFailed(update) ? ({ ...update, status: 'failed' } as SessionUpdate) : update
}

/** Appels lus au plus dans une carte (le main n'en garde que les premiers ; tous sont comptés). */
const MAX_READ_CALLS = 200

/**
 * Un appel de `toolCalls[]` (relevé du 2026-11-28, OpenCode 2.3.0 connecté à Figma) : `tool` vaut
 * `<serveur>.<outil>` (`figma.whoami`), séparé au **premier** point ; un nom sans point (ou vide
 * d'un côté) n'a pas de serveur. `search` (recherche parmi les outils du Code Mode) est une
 * recherche ; son espace (`input.namespace`) n'est pris que s'il est donné — hypothèse relevée la
 * veille sans être gardée en octets ; la trace gardée n'a que `query` et `limit`.
 */
function calledToolOf(call: unknown): CalledTool | undefined {
  const c = record(call)
  const tool = c?.['tool']
  if (typeof tool !== 'string') return undefined
  // Seul `completed` est relevé pour un appel réussi : tout autre état noté (`error`, relevé en
  // 2.0.32, fiche 122 ; ou inconnu) est « pas réussi » ; `isError` aussi. Sans état : rien de dit.
  const status = c?.['status']
  const failed =
    (typeof status === 'string' && status !== 'completed') || c?.['isError'] === true
      ? { failed: true as const }
      : {}
  if (tool === 'search') {
    const namespace = record(c?.['input'])?.['namespace']
    return {
      search: true,
      ...(typeof namespace === 'string' ? { server: namespace } : {}),
      ...failed
    }
  }
  const dot = tool.indexOf('.')
  if (dot > 0 && dot < tool.length - 1) {
    return { server: tool.slice(0, dot), tool: tool.slice(dot + 1), ...failed }
  }
  return { tool, ...failed }
}

/**
 * Outils appelés par une carte `execute` finie (« Code Mode », fiche 293) : OpenCode les nomme dans
 * `rawOutput.metadata.toolCalls[]` à la fin seulement (la mise à jour `completed`, sans titre ni
 * genre, relevé du 2026-11-28). Pendant l'appel, rien : la carte garde son titre.
 */
export function executeCalledTools(
  update: SessionUpdate
): { tools: CalledTool[]; total: number } | undefined {
  if (update.sessionUpdate !== 'tool_call_update') return undefined
  if (update.status !== 'completed' && update.status !== 'failed') return undefined
  const calls = record(record(update.rawOutput)?.['metadata'])?.['toolCalls']
  if (!Array.isArray(calls) || calls.length === 0) return undefined
  const tools = calls
    .slice(0, MAX_READ_CALLS)
    .map(calledToolOf)
    .filter((tool): tool is CalledTool => tool !== undefined)
  return tools.length ? { tools, total: calls.length } : undefined
}

/** Noms des outils appelés par `execute`, tels que le profil d'OpenCode les déclare (ADR-0015). */
export const OPENCODE_CALLED_TOOLS: CalledToolsSource = {
  id: 'opencode-called-tools',
  // Carte annoncée `name: "execute"` et `title: "execute"` (trace du 2026-11-28).
  toolName: 'execute',
  read: executeCalledTools
}
