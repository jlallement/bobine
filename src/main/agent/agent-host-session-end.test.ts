/**
 * Fin de session bornée (fiche 317, F5), contre l'agent factice : `--panne bloque-fermeture`
 * (`session/close` et `session/delete` ne répondent jamais). Avant, la fermeture attendait sans fin
 * et l'agent d'une conversation archivée ou mise en veille n'était jamais arrêté
 * (`releaseAgent` arrête le processus après la fermeture).
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { releaseAgent } from '../conversations/live-agents'
import { AgentHost } from './agent-host'
import { AgentTimeout, timeoutText } from './process-utils'
import { eventLog } from './test-events'

/**
 * L'échec vient du délai de cet hôte (150 ms, « < 1 s »), pas d'un autre (10 s par défaut) ni d'une
 * autre erreur : prouvé par le message du délai, sans mesurer le temps écoulé, qui s'étire sous la
 * charge (chasse 1.4). Sans délai, l'appel ne finirait jamais (délai de l'essai).
 */
const timedOut = (what: string) =>
  new AgentTimeout(t('process.timeout', { what, duration: timeoutText(150) }))

function createHost(...extra: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'host-end-'))
  const pidFile = join(dir, 'pids')
  const { emit, until } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '0', ...extra],
      env: { MOCK_AGENT_PID_FILE: pidFile }
    },
    workspace: process.cwd(),
    emit,
    timeouts: { sessionCloseMs: 150, sessionDeleteMs: 150 }
  })
  const pid = () => Number(readFileSync(pidFile, 'utf8').trim().split('\n')[0])
  return { host, pid, until }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function gone(pid: number): Promise<void> {
  const started = Date.now()
  while (alive(pid)) {
    if (Date.now() - started > 5_000) throw new Error(`processus ${pid} toujours vivant`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe('AgentHost : fin de session bornée (fiche 317, F5)', () => {
  it('session/close sans réponse : la fermeture échoue au bout du délai, sans attendre sans fin', async () => {
    const { host } = createHost('--panne', 'bloque-fermeture')
    await host.start()
    expect(host.sessionSupport.close).toBe(true)
    await expect(host.closeSession()).rejects.toThrow(timedOut('session/close'))
    host.stop()
  })

  it('session/delete sans réponse : la suppression échoue au bout du délai', async () => {
    const { host } = createHost('--panne', 'bloque-fermeture')
    await host.start()
    await expect(host.deleteSession()).rejects.toThrow(timedOut('session/delete'))
    host.stop()
  })

  it('conversation archivée chez un agent qui ne ferme pas : son processus est quand même arrêté', async () => {
    const { host, pid } = createHost('--panne', 'bloque-fermeture')
    await host.start()
    const conversation: Parameters<typeof releaseAgent>[0] = { host }
    releaseAgent(conversation)
    expect(conversation.host).toBeUndefined()
    await gone(pid())
    expect(host.snapshot().status).toBe('idle')
  })

  it('agent qui ferme normalement : fermé puis arrêté (inchangé)', async () => {
    const { host, pid } = createHost()
    await host.start()
    await expect(host.closeSession()).resolves.toBeUndefined()
    releaseAgent({ host })
    await gone(pid())
  })
})
