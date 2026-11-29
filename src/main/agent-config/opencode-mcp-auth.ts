/**
 * Connexion OAuth d'un serveur MCP distant par OpenCode (fiche 293, ADR-0077), relevée sur 2.3.0
 * (sorties brutes : `fixtures/opencode-2.3.0-mcp-auth/`) :
 * - `opencode mcp auth <nom> --standalone` écrit, avec les symboles de sa bibliothèque d'invite
 *   (`│`, `●`, `◇`, `◆`, `■`, `└`… ; ASCII sans terminal Unicode) : une consigne, l'adresse de la page **seule sur sa ligne**,
 *   « Waiting for authorization... », puis « Connected to <nom> » et « Done », ou
 *   « Authorization expired » et « Failed » (au bout d'environ 10 min, **code 0**), ou « Cancelled »
 *   à l'interruption (relevé R6) ;
 * - déconnexion : `opencode auth logout <id de l'intégration> <id de la connexion> --standalone`,
 *   ids lus dans `auth list` (relevé du 2026-11-28 : `opencode mcp logout <nom> --standalone`
 *   répond « Error: MCP server not found » et garde la connexion, que le serveur soit déclaré dans
 *   le dossier ou pour tous les dossiers ; sans le second argument, `auth logout` ouvre un
 *   sélecteur) ;
 * - `opencode auth list --format json --standalone` : tableau d'intégrations
 *   `{ id: "mcp_<empreinte>", name, connections: [{ type, id, label, method: "oauth", status? }] }`
 *   ; un serveur déclaré sans connexion n'y est pas (relevé R5) ; seuls les serveurs déclarés pour
 *   le dossier courant y sont (relevé R4).
 * `--standalone` toujours : sans lui, OpenCode parle à son service de fond, peut-être lancé avec un
 * autre environnement. Pas de refus à reconnaître : la page de Figma n'a qu'un bouton
 * « Accepter & autoriser l'accès » ; fermer l'onglet laisse OpenCode attendre jusqu'à
 * l'expiration ou l'annulation (relevé R2, 2026-11-28).
 */
import type { McpAuthLine, McpAuthStored, McpOAuthSource } from '../agent/adapters'

/**
 * Préfixe de tête sans importance, suivi d'espaces : un à trois **symboles** (ni lettre ni chiffre),
 * ou **un seul** caractère quel qu'il soit. Sur un terminal Unicode, OpenCode met `│`, `●`, `◇`,
 * `◆`, `■`, `└` (relevé sur Mac) ; sans Unicode, sa bibliothèque d'invite les remplacerait par de
 * l'ASCII (`|`, `•`, `o`, `x`, `*`, `!`, `—` : hypothèse, non relevée sous Windows, R9). Un mot
 * (`see`, `or`, `Go:`) n'est jamais ignoré : la ligne n'est alors pas « l'adresse seule ».
 */
const SHORT_PREFIX = /^(?:[^\p{L}\p{N}\s]{1,3}|\S)\s+/u

/** Une adresse, quel que soit son schéma : le moteur refuse ensuite tout ce qui n'est pas attendu. */
const URL_LINE = /^[a-z][a-z0-9+.-]*:\/\/\S+$/i

function readLine(raw: string): McpAuthLine | undefined {
  const trimmed = raw.trim()
  const line = trimmed.replace(SHORT_PREFIX, '')
  // L'adresse seule sur sa ligne, avec ou sans symbole devant.
  if (URL_LINE.test(line)) return { kind: 'url', url: line }
  if (URL_LINE.test(trimmed)) return { kind: 'url', url: trimmed }
  if (/^Connected to \S+$/.test(line)) return { kind: 'connected' }
  if (/^Authorization expired$/.test(line)) return { kind: 'expired' }
  if (/^Failed$/.test(line)) return { kind: 'failed' }
  if (/^Cancelled$/.test(line)) return { kind: 'cancelled' }
  return undefined
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * État d'une connexion `oauth` : sans `status`, connectée ; `status.status === "needs_auth"`
 * (prévu par le type de l'API d'OpenCode, jamais relevé : R1), expirée ; autre `status`, inconnu.
 */
function connectionState(connection: Record<string, unknown>): McpAuthStored {
  const status = connection['status']
  if (status === undefined || status === null) return 'connected'
  return isObject(status) && status['status'] === 'needs_auth' ? 'expired' : 'unknown'
}

const RANK: Record<McpAuthStored, number> = { connected: 3, expired: 2, unknown: 1 }

interface Integration {
  id: string
  name: string
  /** Connexions `oauth` seulement. */
  connections: Record<string, unknown>[]
}

/**
 * Intégrations des serveurs MCP lues dans `auth list --format json` ; `undefined` : sortie
 * illisible. Seuls les ids `mcp_…` (relevé) : un fournisseur de modèles de même nom ne passe
 * jamais pour une connexion de serveur.
 */
function integrations(stdout: string): Integration[] | undefined {
  let data: unknown
  try {
    data = JSON.parse(stdout)
  } catch {
    return undefined
  }
  if (!Array.isArray(data)) return undefined
  const found: Integration[] = []
  for (const integration of data) {
    if (!isObject(integration)) continue
    const { id, name, connections } = integration
    if (typeof id !== 'string' || !id.startsWith('mcp_') || typeof name !== 'string') continue
    if (!Array.isArray(connections)) continue
    const oauth = connections.filter(
      (c): c is Record<string, unknown> => isObject(c) && c['method'] === 'oauth'
    )
    found.push({ id, name, connections: oauth })
  }
  return found
}

function readStates(stdout: string): Map<string, McpAuthStored> | undefined {
  const found = integrations(stdout)
  if (!found) return undefined
  const states = new Map<string, McpAuthStored>()
  for (const { name, connections } of found) {
    for (const connection of connections) {
      const state = connectionState(connection)
      const before = states.get(name)
      if (!before || RANK[state] > RANK[before]) states.set(name, state)
    }
  }
  return states
}

/**
 * Identifiant passé en argument à `auth logout` : relevé `mcp_` + 16 et `cred_` + 26 caractères
 * alphanumériques. Jamais un tiret en tête (pris pour une option), ni espace, ni rien d'autre.
 */
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/

/**
 * Une commande `auth logout <intégration> <connexion>` par connexion `oauth` du serveur, d'après
 * `auth list` lu juste avant. L'id de l'intégration plutôt que le nom : jamais un autre compte de
 * même nom. Un id inattendu n'est pas passé : la relecture dira la connexion toujours là.
 */
function disconnectCommands(name: string, listing: string): string[][] | undefined {
  const found = integrations(listing)
  if (!found) return undefined
  const commands: string[][] = []
  for (const integration of found) {
    if (integration.name !== name || !SAFE_ID.test(integration.id)) continue
    for (const connection of integration.connections) {
      const credential = connection['id']
      if (typeof credential !== 'string' || !SAFE_ID.test(credential)) continue
      commands.push(['auth', 'logout', integration.id, credential, '--standalone'])
    }
  }
  return commands
}

export const OPENCODE_MCP_AUTH: McpOAuthSource = {
  id: 'opencode-mcp-auth',
  version: '2.3.0',
  connectArgs: (name) => ['mcp', 'auth', name, '--standalone'],
  disconnectCommands,
  statesArgs: () => ['auth', 'list', '--format', 'json', '--standalone'],
  // Dans un vrai terminal, OpenCode ouvre lui-même la page (relu : stdin et stdout terminaux).
  terminalArgs: (name) => ['mcp', 'auth', name],
  readLine,
  readStates
}
