import { describe, expect, it } from 'vitest'
import type { McpAgentView, McpServerEntry, McpTestResult } from '@shared/mcp'
import { mcpGroup, orderGroups, pendingAgentGroup } from './diagnostics-view'

const server = (name: string, enabled = true): McpServerEntry =>
  ({ name, scope: 'global', enabled, transport: 'stdio', command: 'npx' }) as McpServerEntry

const view: McpAgentView = {
  profileId: 'bob',
  label: 'IBM Bob',
  files: { global: '~/.bob/settings/mcp_settings.json' },
  servers: [server('memory'), server('panne'), server('vieux', false), server('nouveau')]
}

const results: Record<string, McpTestResult> = {
  'bob:global:memory': {
    ok: true,
    server: { name: 'memory', version: '1.0' },
    tools: ['a', 'b'],
    ms: 5
  },
  'bob:global:panne': { ok: false, error: 'spawn npx ENOENT', ms: 1 }
}

describe('diagnostic — serveurs MCP (fiche 061)', () => {
  it('état de chaque serveur, la panne avec la marche à suivre', () => {
    const group = mcpGroup(
      [view],
      (key) => results[key],
      (e) => e
    )
    expect(group.checks.map((c) => [c.label, c.level, c.detail])).toEqual([
      ['memory (IBM Bob, global)', 'ok', 'memory 1.0 · 2 outils'],
      ['panne (IBM Bob, global)', 'error', 'spawn npx ENOENT'],
      ['vieux (IBM Bob, global)', 'optional', 'désactivé'],
      ['nouveau (IBM Bob, global)', 'pending', 'test…']
    ])
    expect(group.checks[1]?.action).toBe('open-mcp-settings')
  })

  it('fiche 304 : serveur connecté par l’agent — jamais « test… » ni compté en cours, affiché comme tel', () => {
    const figma = {
      ...server('figma'),
      transport: 'http',
      url: 'https://mcp.figma.com/mcp',
      authPreset: 'figma'
    } as McpServerEntry
    const opencode: McpAgentView = {
      ...view,
      profileId: 'opencode',
      label: 'OpenCode',
      servers: [figma]
    }
    const group = mcpGroup(
      [opencode],
      () => undefined,
      (e) => e
    )
    // Typographie française : espace insécable avant « : ».
    const plain = (text: string | undefined) => text?.replace(/\u00a0/g, ' ')
    expect(group.checks.map((c) => [c.label, c.level, plain(c.detail)])).toEqual([
      [
        'figma (OpenCode, global)',
        'optional',
        'connexion par OpenCode : état dans Réglages › Serveurs MCP'
      ]
    ])
    expect(group.checks[0]?.action).toBe('open-mcp-settings')
    expect(group.checks.some((c) => c.level === 'pending')).toBe(false)
    // Désactivé : « désactivé », comme les autres.
    const off = mcpGroup(
      [{ ...opencode, servers: [{ ...figma, enabled: false }] }],
      () => undefined,
      (e) => e
    )
    expect(off.checks[0]?.detail).toBe('désactivé')
    // Un résultat de test ancien (avant la fiche 293) n'est pas repris pour lui.
    const stale = mcpGroup(
      [opencode],
      () => ({ ok: false, error: '401', ms: 1 }),
      (e) => e
    )
    expect(stale.checks[0]?.level).toBe('optional')
  })

  it('aucun serveur, lecture, fichier illisible', () => {
    expect(
      mcpGroup(
        [],
        () => undefined,
        (e) => e
      ).checks[0]
    ).toMatchObject({
      level: 'optional',
      detail: 'aucun serveur configuré'
    })
    expect(
      mcpGroup(
        'loading',
        () => undefined,
        (e) => e
      ).checks[0]?.level
    ).toBe('pending')
    const broken = { ...view, servers: [], error: 'JSON invalide' }
    expect(
      mcpGroup(
        [broken],
        () => undefined,
        (e) => e
      ).checks[0]
    ).toMatchObject({
      level: 'warning',
      detail: 'JSON invalide'
    })
  })

  it('ordre : l’app, l’environnement, les agents, MCP, puis les simulateurs', () => {
    const g = (id: string) => ({ id, title: id, checks: [] })
    expect(
      orderGroups([
        g('ios'),
        g('mcp'),
        pendingAgentGroup('opencode', 'OpenCode'),
        g('android'),
        g('environment'),
        pendingAgentGroup('bob', 'IBM Bob'),
        g('app')
      ]).map((x) => x.id)
    ).toEqual(['app', 'environment', 'agent:opencode', 'agent:bob', 'mcp', 'ios', 'android'])
  })
})
