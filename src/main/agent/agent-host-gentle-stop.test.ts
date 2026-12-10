/**
 * Arrêt progressif de l'agent (fiche 353), contre l'agent factice : en quittant, `session/close`
 * (l'agent l'annonce), puis fin de son entrée standard, un délai borné pour qu'il sorte de
 * lui-même (Bob 2.1.0 y lance ses hooks `SessionEnd`), et seulement ensuite le signal. L'app ne
 * reste jamais bloquée : un agent trop lent reçoit SIGTERM, un agent tenace SIGKILL.
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { settleStoppedTrees, treesStopping } from '../process-tree'
import { AgentHost } from './agent-host'
import { eventLog } from './test-events'

function createHost(env: Record<string, string>, agentExitMs: number) {
  const dir = mkdtempSync(join(tmpdir(), 'host-gentle-'))
  const pidFile = join(dir, 'pids')
  const exitLog = join(dir, 'fin')
  const { emit } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: {
      id: 'mock',
      label: 'Agent factice',
      command: process.execPath,
      args: [MOCK_AGENT_ENTRY, '--scenario', 'echo', '--delay', '0'],
      env: { MOCK_AGENT_PID_FILE: pidFile, MOCK_AGENT_EXIT_LOG: exitLog, ...env }
    },
    workspace: process.cwd(),
    emit,
    timeouts: { agentExitMs }
  })
  const pid = () => Number(readFileSync(pidFile, 'utf8').trim().split('\n')[0])
  /** Étapes de la fin vues par l'agent, dans l'ordre, avec l'heure de chacune. */
  const steps = (): { what: string; at: number }[] => {
    try {
      return readFileSync(exitLog, 'utf8')
        .trim()
        .split('\n')
        .map((line) => {
          const [what = '', at = '0'] = line.split(' ')
          return { what, at: Number(at) }
        })
    } catch {
      return []
    }
  }
  return { host, pid, steps }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function gone(pid: number, withinMs = 10_000): Promise<void> {
  const started = Date.now()
  while (alive(pid)) {
    if (Date.now() - started > withinMs) throw new Error(`processus ${pid} toujours vivant`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe('AgentHost : arrêt progressif (fiche 353)', () => {
  it('en quittant, agent lent à quitter : session/close, fin de l’entrée, puis il sort seul, sans signal', async () => {
    const { host, pid, steps } = createHost({ MOCK_AGENT_SLOW_EXIT_MS: '400' }, 5_000)
    await host.start()
    expect(host.sessionSupport.close).toBe(true)
    const agent = pid()
    host.stop({ forGood: true })
    // L'app attend sa fin en quittant (`will-quit`) ; le délai (5 s) n'est pas allé à son terme :
    // l'agent est sorti seul, sans signal (journal ci-dessous).
    expect(treesStopping()).toBe(true)
    await settleStoppedTrees()
    await gone(agent)
    const seen = steps()
    expect(seen.map((s) => s.what)).toEqual(['session/close', 'stdin-end', 'exit'])
    // Le délai de l'agent (son hook de fin) a été respecté : aucun signal avant sa sortie.
    const [, end, exit] = seen
    expect((exit?.at ?? 0) - (end?.at ?? 0)).toBeGreaterThanOrEqual(350)
  })

  it('agent trop lent : SIGTERM seulement après le délai borné, et l’app ne reste pas bloquée', async () => {
    const { host, pid, steps } = createHost({ MOCK_AGENT_SLOW_EXIT_MS: '60000' }, 300)
    await host.start()
    const agent = pid()
    host.stop({ forGood: true })
    await settleStoppedTrees()
    await gone(agent)
    const seen = steps()
    expect(seen.map((s) => s.what)).toEqual(['session/close', 'stdin-end', 'SIGTERM'])
    // Le signal vient après la fin de l'entrée standard, pas avant le délai.
    const [first, , term] = seen
    expect((term?.at ?? 0) - (first?.at ?? 0)).toBeGreaterThanOrEqual(250)
  })

  it('agent tenace (ignore la fin de l’entrée et SIGTERM) : arrêté de force, l’attente est bornée', async () => {
    const { host, pid, steps } = createHost({ MOCK_AGENT_TENACE: '1' }, 300)
    await host.start()
    const agent = pid()
    host.stop({ forGood: true })
    // Délai progressif (0,3 s), attente des groupes en quittant (1,5 s), puis SIGKILL : l'attente
    // de l'app finit (sinon l'essai dépasserait son délai) et l'agent est mort.
    await settleStoppedTrees()
    expect(treesStopping()).toBe(false)
    await gone(agent)
    expect(steps().map((s) => s.what)).toEqual(['session/close', 'stdin-end', 'SIGTERM'])
  })

  it('arrêt hors fermeture de l’app (relance, veille) : pas de session/close, entrée fermée d’abord', async () => {
    const { host, pid, steps } = createHost({ MOCK_AGENT_SLOW_EXIT_MS: '200' }, 5_000)
    await host.start()
    const agent = pid()
    host.stop()
    await gone(agent)
    expect(steps().map((s) => s.what)).toEqual(['stdin-end', 'exit'])
  })
})
