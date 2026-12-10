import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AppToolServer } from '../mcp/tool-server'
import { settleStoppedTrees } from '../process-tree'
import { AgentHost } from './agent-host'
import { resolveProfiles, type AgentProfile } from './profiles'

/**
 * Questions de suivi de Bob 2.1.0 (fiche 352, relevé réel du 2026-12-10) : Bob les pose par
 * l'élicitation ACP quand le client l'annonce. Un profil `nativeQuestions` ne reçoit donc pas
 * `ask_user`, et la question de l'agent factice (forme exacte de la trace) arrive en formulaire,
 * dont la réponse revient au modèle dans le même tour.
 */

const stores: string[] = []
afterEach(async () => {
  expect(await settleStoppedTrees()).toBe(0)
  for (const store of stores.splice(0)) rmSync(store, { recursive: true, force: true })
})

function profileOf(scenario: string, native: boolean): AgentProfile {
  const store = mkdtempSync(join(tmpdir(), 'host-bob-q-'))
  stores.push(store)
  return {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', store],
    env: {},
    ...(native ? { nativeQuestions: true as const } : {})
  }
}

const waitFor = (predicate: () => boolean, timeoutMs = 5000) =>
  new Promise<void>((resolve, reject) => {
    const started = Date.now()
    const check = () => {
      if (predicate()) return resolve()
      if (Date.now() - started > timeoutMs) return reject(new Error('waitFor : délai dépassé'))
      setTimeout(check, 20)
    }
    check()
  })

describe('questions par élicitation ACP (fiche 352)', () => {
  it('profil de Bob : questions natives déclarées, rien d’autre ne change', () => {
    const bob = resolveProfiles({
      appPath: '/app',
      execPath: '/x',
      isPackaged: true,
      env: {}
    }).find((p) => p.id === 'bob')
    expect(bob?.nativeQuestions).toBe(true)
  })

  it('`nativeQuestions` : pas d’`ask_user` ; la question de Bob 2.1.0 arrive en formulaire', async () => {
    const toolServer = new AppToolServer()
    await toolServer.start()
    const events: AgentEvent[] = []
    const host = new AgentHost({
      profile: profileOf('question-bob-2-1', true),
      workspace: process.cwd(),
      emit: (e) => events.push(e),
      toolServer
    })
    try {
      await host.start()
      expect(host.appToolNames).toEqual([])
      const turn = host.prompt('Bash ou zsh ?')
      await waitFor(() => events.some((e) => e.type === 'elicitation-request'))
      const request = events.find((e) => e.type === 'elicitation-request')
      if (request?.type !== 'elicitation-request') throw new Error('pas de formulaire')
      expect(request.prompt).toMatchObject({ mode: 'form', message: 'Quel shell utilisez-vous ?' })
      host.respondElicitation(request.requestId, {
        action: 'accept',
        content: { answer: 'zsh' }
      })
      await turn
      const items = events.reduce(reduceTranscript, emptyTranscript).items
      expect(items.find((i) => i.kind === 'tool')).toMatchObject({
        title: 'Asking follow up',
        status: 'completed'
      })
      expect(items.at(-1)).toMatchObject({ kind: 'agent', text: 'Vous utilisez **zsh**.' })
    } finally {
      host.stop()
      toolServer.stop()
    }
  })

  it('profil ordinaire : `ask_user` reste donné', async () => {
    const toolServer = new AppToolServer()
    await toolServer.start()
    const host = new AgentHost({
      profile: profileOf('question-bob-2-1', false),
      workspace: process.cwd(),
      emit: () => {},
      toolServer
    })
    try {
      await host.start()
      expect(host.appToolNames).toEqual(['ask_user'])
    } finally {
      host.stop()
      toolServer.stop()
    }
  })
})
