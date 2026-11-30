import { describe, expect, it } from 'vitest'
import { t as translate } from 'i18next'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AppToolServer } from '../mcp/tool-server'
import { initI18n } from '../i18n'
import { TerminalManager, type Pty } from '../terminal/terminal-manager'
import { terminalToolsModule } from '../terminal/terminal-tools'
import { eventLog } from './test-events'
import { AgentHost } from './agent-host'

initI18n('fr')

/**
 * Fiche 307, T1 (recette réelle de la 1.3.0-beta.2, OpenCode 2.3.0, fil de la fille « Section
 * Utilisation au README », capture 084217) : `terminal_run` « node test.js » sans réponse à temps,
 * l'agent liste les terminaux puis rappelle la même commande, et finit son tour. Deux cartes
 * identiques restaient armées ; « Lancer » sur l'une laissait l'autre (et la question en barre
 * latérale), et son « Refuser » relançait un tour pour une demande déjà réglée.
 */
function fakePty() {
  const written: string[] = []
  return {
    pid: 1,
    process: 'zsh',
    onData: () => {},
    onExit: () => {},
    write: (d: string) => written.push(d),
    resize: () => {},
    kill: () => {},
    written
  } satisfies Pty & { written: string[] }
}

async function withTerminal() {
  const toolServer = new AppToolServer()
  await toolServer.start()
  const ptys: ReturnType<typeof fakePty>[] = []
  const terminals = new TerminalManager({
    spawn: () => {
      const pty = fakePty()
      ptys.push(pty)
      return pty
    },
    shell: '/bin/zsh',
    onData: () => {},
    onChange: () => {}
  })
  const { events, emit, until } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [MOCK_AGENT_ENTRY, '--scenario', 'terminal-relance-en-attente'],
      env: {}
    },
    workspace: process.cwd(),
    emit,
    toolServer,
    toolModules: [terminalToolsModule(terminals)],
    askUserWaitMs: 100
  })
  await host.start()
  const items = () => events.reduce(reduceTranscript, emptyTranscript).items
  const cards = () => items().filter((i) => i.kind === 'elicitation')
  const pending = () => cards().filter((i) => i.kind === 'elicitation' && i.state === 'pending')
  return { host, events, until, ptys, cards, pending, stop: () => (host.stop(), toolServer.stop()) }
}

describe('terminal_run rappelé pendant sa carte (fiche 307, T1)', () => {
  it('une seule carte ; « Lancer » la ferme, la relance part, plus rien n’attend', async () => {
    const t = await withTerminal()
    await t.host.prompt('Lance les tests')
    // Le tour est fini, la carte attend toujours l'utilisateur (réponse tardive, fiche 028).
    expect(t.cards()).toHaveLength(1)
    expect(t.pending()).toHaveLength(1)
    expect(t.host.snapshot().status).toBe('ready')
    const card = t.events.find(
      (e): e is Extract<AgentEvent, { type: 'elicitation-request' }> =>
        e.type === 'elicitation-request'
    )
    const messages = () => t.events.filter((e) => e.type === 'user-message')
    const before = messages().length
    t.host.respondElicitation(card?.requestId ?? '', {
      action: 'accept',
      content: { answer: translate('approvals.terminal.allow') }
    })
    await t.until(() => messages().length > before)
    expect(messages().at(-1)).toMatchObject({
      text: 'J’ai autorisé « node test.js » : relance terminal_run.'
    })
    await t.until(() => t.host.snapshot().status === 'ready')
    // La relance de l'agent part sans nouvelle carte, et plus aucune carte n'attend.
    expect(t.cards()).toHaveLength(1)
    expect(t.pending()).toHaveLength(0)
    expect(t.ptys.flatMap((p) => p.written)).toContain('node test.js\r')
    t.stop()
  })
})
