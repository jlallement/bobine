/**
 * Hooks actifs de Bob (fiche 354), en lecture seule, d'après la documentation publique d'IBM
 * (https://bob.ibm.com/docs/shell/configuration/lifecycle-hooks, journal des versions 2.0.2 et
 * 2.1.0, page « group policies ») — jamais d'après son code :
 *
 * - section `hooks` de `~/.bob/settings/settings.json` (global) et de `<dossier>/.bob/settings.json`
 *   (dossier ouvert ; Bob ne les lance que dans un dossier approuvé) ;
 * - `{ "<Événement>": [{ "matcher"?: "<regex>", "hooks": [{ "type": "command" | "http",
 *   "command" | "url", "timeout"?: <s> }] }] }` ; `matcher` absent ou `*` : tout ;
 * - imposés par l'organisation (`EnforcedHooks`, une chaîne JSON du même objet, sans clé `hooks`) :
 *   préférences gérées `com.ibm.bob` sous macOS, `/etc/bob/policy.json` sous Linux, registre
 *   `Software\Policies\IBM\Bob` sous Windows. Lus s'ils se lisent ; sinon dits tels.
 *
 * Seule la section `hooks` est retenue : aucune autre valeur des réglages n'est gardée ni
 * transmise, et `auth-secrets.json` n'est jamais ouvert. Aucun refus de hook n'est déduit d'un
 * texte d'erreur : on ne montre que ce que les réglages déclarent.
 */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { userInfo } from 'node:os'
import { join } from 'node:path'
import type {
  AgentHookScope,
  AgentHookSource,
  AgentHooksRead,
  AgentHookView
} from '@shared/agent-hooks'
import { homeShown } from '../home-display'

export interface HooksLocations {
  home: string
  /** Dossier de la conversation active, s'il y en a une. */
  workspace?: string
}

/** Valeur brute d'`EnforcedHooks` (chaîne JSON), ou pourquoi elle manque. */
export type EnforcedRead =
  | { state: 'read'; where: string; value: string }
  | { state: 'absent' | 'unreadable'; where?: string }

/** Source de hooks déclarée par un profil d'agent (ADR-0011). */
export interface HooksSource {
  id: 'bob-settings'
  /** Commande de l'agent qui modifie ses hooks, citée en pied de section. */
  editCommand?: string
  read(loc: HooksLocations): Promise<Extract<AgentHooksRead, { ok: true }>>
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Gestionnaires d'un objet `hooks` (`{ Événement: [groupes] }`) ; `undefined` s'il n'a pas cette
 * forme. Les entrées d'un type que Bob ne lance pas (ni `command` ni `http`) sont ignorées.
 */
export function hooksOf(value: unknown, scope: AgentHookScope): AgentHookView[] | undefined {
  if (!isObject(value)) return undefined
  const views: AgentHookView[] = []
  for (const [event, groups] of Object.entries(value)) {
    if (!Array.isArray(groups)) return undefined
    for (const group of groups) {
      if (!isObject(group) || !Array.isArray(group['hooks'])) return undefined
      const matcher = typeof group['matcher'] === 'string' ? group['matcher'].trim() : ''
      for (const handler of group['hooks']) {
        const view = handlerView(handler, event, scope, matcher)
        if (view) views.push(view)
      }
    }
  }
  return views
}

function handlerView(
  handler: unknown,
  event: string,
  scope: AgentHookScope,
  matcher: string
): AgentHookView | undefined {
  if (!isObject(handler)) return undefined
  const kind = handler['type']
  const target = kind === 'command' ? handler['command'] : kind === 'http' ? handler['url'] : null
  if ((kind !== 'command' && kind !== 'http') || typeof target !== 'string' || !target.trim()) {
    return undefined
  }
  const timeout = handler['timeout']
  return {
    event,
    scope,
    kind,
    target,
    ...(matcher && matcher !== '*' ? { matcher } : {}),
    ...(typeof timeout === 'number' && timeout > 0 ? { timeoutSec: timeout } : {})
  }
}

/** Section `hooks` d'un fichier de réglages de Bob (JSON simple, comme Bob le lit). */
async function settingsHooks(
  file: string,
  scope: AgentHookScope,
  shownAs: string
): Promise<{ source: AgentHookSource; hooks: AgentHookView[] }> {
  const at = shownAs === file ? { where: file } : { where: shownAs, path: file }
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    const absent = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { source: { scope, ...at, state: absent ? 'absent' : 'unreadable' }, hooks: [] }
  }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { source: { scope, ...at, state: 'invalid' }, hooks: [] }
  }
  if (!isObject(data)) return { source: { scope, ...at, state: 'invalid' }, hooks: [] }
  if (data['hooks'] === undefined) return { source: { scope, ...at, state: 'read' }, hooks: [] }
  const hooks = hooksOf(data['hooks'], scope)
  return hooks
    ? { source: { scope, ...at, state: 'read' }, hooks }
    : { source: { scope, ...at, state: 'invalid' }, hooks: [] }
}

/** Hooks imposés : la chaîne `EnforcedHooks`, à relire comme JSON (doc d'IBM). */
function enforcedHooks(read: EnforcedRead): { source: AgentHookSource; hooks: AgentHookView[] } {
  const where = read.where ? { where: read.where } : {}
  if (read.state !== 'read')
    return { source: { scope: 'enforced', ...where, state: read.state }, hooks: [] }
  // Valeur vide : ignorée par Bob (« absent, empty, or not valid JSON »).
  if (!read.value.trim())
    return { source: { scope: 'enforced', ...where, state: 'absent' }, hooks: [] }
  let data: unknown
  try {
    data = JSON.parse(read.value)
  } catch {
    return { source: { scope: 'enforced', ...where, state: 'invalid' }, hooks: [] }
  }
  const hooks = hooksOf(data, 'enforced')
  return hooks
    ? { source: { scope: 'enforced', ...where, state: 'read' }, hooks }
    : { source: { scope: 'enforced', ...where, state: 'invalid' }, hooks: [] }
}

/** Lecteur de hooks de Bob ; `enforced` lit la politique de l'organisation. */
export function bobHooks(enforced: (loc: HooksLocations) => Promise<EnforcedRead>): HooksSource {
  return {
    id: 'bob-settings',
    // Commande de Bob Shell qui gère ses hooks (journal 2.0.2 d'IBM).
    editCommand: '/hooks',
    read: async (loc) => {
      const shown = (file: string) => homeShown(file, loc.home)
      const global = join(loc.home, '.bob', 'settings', 'settings.json')
      const parts = [
        enforcedHooks(await enforced(loc).catch((): EnforcedRead => ({ state: 'unreadable' }))),
        await settingsHooks(global, 'global', shown(global))
      ]
      if (loc.workspace) {
        const folder = join(loc.workspace, '.bob', 'settings.json')
        // Le titre dit déjà « ce dossier » : chemin relatif, le complet en bulle d'aide.
        parts.push(await settingsHooks(folder, 'folder', join('.bob', 'settings.json')))
      } else {
        parts.push({ source: { scope: 'folder', state: 'no-folder' }, hooks: [] })
      }
      // Ordre de Bob : imposés d'abord, puis ceux de l'utilisateur (global, puis dossier).
      return { ok: true, hooks: parts.flatMap((p) => p.hooks), sources: parts.map((p) => p.source) }
    }
  }
}

/** `EnforcedHooks` d'un fichier JSON de politique (format Linux : `/etc/bob/policy.json`). */
export async function policyFileEnforced(file: string, where = file): Promise<EnforcedRead> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    const absent = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return absent ? { state: 'absent' } : { state: 'unreadable', where }
  }
  return policyValue(text, where)
}

function policyValue(json: string, where: string): EnforcedRead {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { state: 'unreadable', where }
  }
  const value = isObject(data) ? data['EnforcedHooks'] : undefined
  return typeof value === 'string' ? { state: 'read', where, value } : { state: 'absent', where }
}

const run = (file: string, args: string[]): Promise<string> =>
  new Promise((resolve, reject) =>
    execFile(file, args, { timeout: 5000, windowsHide: true }, (error, stdout) =>
      error ? reject(error) : resolve(stdout)
    )
  )

/** macOS : préférences gérées `com.ibm.bob` (profil MDM), de l'utilisateur puis de la machine. */
async function macEnforced(): Promise<EnforcedRead> {
  const root = '/Library/Managed Preferences'
  const files = [
    join(root, userInfo().username, 'com.ibm.bob.plist'),
    join(root, 'com.ibm.bob.plist')
  ]
  const file = files.find((f) => existsSync(f))
  if (!file) return { state: 'absent' }
  try {
    return policyValue(await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', file]), file)
  } catch {
    return { state: 'unreadable', where: file }
  }
}

/** Windows : `EnforcedHooks` (REG_SZ) sous `Software\Policies\IBM\Bob`, machine puis utilisateur. */
async function windowsEnforced(): Promise<EnforcedRead> {
  for (const key of ['HKLM\\Software\\Policies\\IBM\\Bob', 'HKCU\\Software\\Policies\\IBM\\Bob']) {
    let out: string
    try {
      out = await run('reg', ['query', key, '/v', 'EnforcedHooks'])
    } catch {
      continue // Clé ou valeur absente : `reg` sort en erreur.
    }
    const value = /EnforcedHooks\s+REG_(?:EXPAND_)?SZ\s+(.*)$/m.exec(out)?.[1]
    if (value !== undefined) return { state: 'read', where: key, value: value.trim() }
  }
  return { state: 'absent' }
}

/** Politique de l'organisation sur ce système (doc d'IBM, page « group policies »). */
export function platformEnforced(
  platform: NodeJS.Platform = process.platform
): () => Promise<EnforcedRead> {
  if (platform === 'darwin') return macEnforced
  if (platform === 'win32') return windowsEnforced
  return () => policyFileEnforced('/etc/bob/policy.json')
}

/** Profil Bob : politique réelle du système. */
export const BOB_HOOKS: HooksSource = bobHooks(platformEnforced())

/**
 * Agent factice des essais (dossier personnel jetable) : la politique se lit dans
 * `<dossier personnel>/policy.json`, jamais celle de la machine.
 */
export const BOB_HOOKS_FOR_TESTS: HooksSource = bobHooks((loc) =>
  policyFileEnforced(
    join(loc.home, 'policy.json'),
    homeShown(join(loc.home, 'policy.json'), loc.home)
  )
)
