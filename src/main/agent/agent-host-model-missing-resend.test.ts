import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AgentHost } from './agent-host'
import type { AgentProfile } from './profiles'

/**
 * Chasse 1.4, M1 (fiche 314) : le message refusé faute de connexion (D10) est renvoyé une fois la
 * session rouverte. Si cette session annonce un modèle absent de ses options, il attend le choix
 * d'un modèle, comme tous les autres chemins d'envoi : rien ne part vers un modèle inconnu.
 */
const ABSENT = 'openai/gpt-5.6'

const hosts: AgentHost[] = []
afterEach(async () => {
  await Promise.all(hosts.splice(0).map((h) => h.stop()))
})

function setup(scenario = 'modele-absent-apres-connexion') {
  const store = mkdtempSync(join(tmpdir(), 'model-resend-store-'))
  const workspace = mkdtempSync(join(tmpdir(), 'model-resend-ws-'))
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', store],
    env: {},
    terminalSteps: {
      'mock-login': { label: 'Se connecter', command: 'touch .mock-agent-logged-in' }
    },
    authAtTurn: { pattern: /authentication required/i }
  }
  const events: AgentEvent[] = []
  const host = new AgentHost({ profile, workspace, emit: (e) => events.push(e) })
  hosts.push(host)
  const items = () => events.reduce(reduceTranscript, emptyTranscript).items
  const users = () => items().filter((i) => i.kind === 'user').length
  const replies = () => items().flatMap((i) => (i.kind === 'agent' ? [i.text] : []))
  const model = () => host.snapshot().controls.find((c) => c.category === 'model')
  const login = () => writeFileSync(join(workspace, '.mock-agent-logged-in'), '')
  return { host, events, users, replies, model, login }
}

async function waitFor(condition: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('délai dépassé')
    await new Promise((r) => setTimeout(r, 20))
  }
}

describe('message refusé au tour, session rouverte sur un modèle absent (chasse 1.4, M1)', () => {
  it('le message attend le choix d’un modèle, puis part une fois', async () => {
    const { host, events, users, replies, model, login } = setup()
    await host.start()
    const sessionId = host.currentSessionId
    await host.prompt('Ajoute un test')
    expect(host.snapshot()).toMatchObject({ status: 'needs-action', blocker: { atTurn: true } })

    login()
    await host.retrySession()
    expect(host.currentSessionId).toBe(sessionId)
    expect(model()).toMatchObject({ currentValue: ABSENT, currentMissing: true })
    // Rien n’est parti (avant : renvoyé pendant la réouverture, « busy » ici) : le tour attend,
    // l’agent est prêt.
    expect(events.some((e) => e.type === 'turn-end')).toBe(false)
    expect(replies()).toEqual([])
    expect(host.snapshot().status).toBe('ready')
    // Un autre message est refusé, comme ailleurs tant que le modèle est à choisir.
    await expect(host.prompt('Autre chose')).rejects.toThrow(ABSENT)

    await host.setControl('model', 'interne/qwen3-32b')
    await waitFor(() => events.some((e) => e.type === 'turn-end'))
    await waitFor(() => host.snapshot().status === 'ready')
    expect(replies()).toEqual(['Reconnecté, modèle choisi.'])
    expect(users()).toBe(1)
    // Une seule fois.
    await expect(host.retrySession()).rejects.toThrow()
  })

  it('modèle proposé à la réouverture : le message part tout de suite, comme avant', async () => {
    const { host, events, replies, login } = setup('connexion-expiree')
    await host.start()
    await host.prompt('Ajoute un test')
    login()
    await host.retrySession()
    await waitFor(() => events.some((e) => e.type === 'turn-end'))
    expect(replies()).toEqual(['Reconnecté, je peux répondre.'])
  })
})
