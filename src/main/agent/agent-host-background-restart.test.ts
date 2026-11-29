/**
 * Relance automatique (skills Office, fiche 296) et travail après le tour (fiche 255) : un
 * sous-agent d'OpenCode encore au travail en arrière-plan n'est jamais tué par une relance ; elle
 * attend la fin de ce travail (chasse 1.3, séquence réelle OpenCode 2.3.0 rejouée par l'agent
 * factice).
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { settleStoppedTrees } from '../process-tree'
import { AgentHost } from './agent-host'
import { OPENCODE_SUBAGENT_STREAM } from './opencode-contract'
import { OPENCODE_SUBAGENT_FORMAT } from './opencode-subagents'
import type { AgentProfile } from './profiles'
import { replaySession } from './session-replay'

const stores: string[] = []
afterEach(async () => {
  await settleStoppedTrees()
  for (const s of stores.splice(0)) rmSync(s, { recursive: true, force: true })
})

async function waitFor(check: () => boolean, ms = 15_000): Promise<void> {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('délai dépassé')
    await new Promise((r) => setTimeout(r, 20))
  }
}

function host(scenario: string, events: AgentEvent[], withSubagents = true): AgentHost {
  const store = mkdtempSync(join(tmpdir(), 'fond-relance-'))
  stores.push(store)
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', store],
    env: {},
    ...(withSubagents
      ? {
          subagentFormat: OPENCODE_SUBAGENT_FORMAT,
          subagentReplay: true,
          subagentStream: OPENCODE_SUBAGENT_STREAM
        }
      : {})
  }
  return new AgentHost({
    profile,
    workspace: process.cwd(),
    emit: (e) => events.push(e),
    loadSubagentWork: (sessionId) =>
      replaySession({ profile, workspace: process.cwd(), sessionId, settleMs: 0 }),
    subagentFollowMs: [150, 150, 60_000],
    backgroundQuietMs: 400
  })
}

describe('relance automatique et travail après le tour (fiche 296, chasse 1.3)', () => {
  it('sous-agent encore au travail après le tour : pas relançable ; relançable à la fin de ce travail', async () => {
    const events: AgentEvent[] = []
    const h = host('sous-agent-hors-tour-explo-2-3', events)
    // Ce que voit la relance à chaque évènement `background-work` (lu à ce moment-là, comme elle).
    const atBackground: { active: boolean; restartable: boolean }[] = []
    const seen = events.push.bind(events)
    events.push = (...items: AgentEvent[]) => {
      const n = seen(...items)
      for (const e of items) {
        if (e.type === 'background-work') {
          atBackground.push({ active: e.active, restartable: h.restartable })
        }
      }
      return n
    }
    try {
      await h.start()
      await h.prompt('Lance un sous-agent explore qui liste les endpoints REST')
      expect(events.reduce(reduceTranscript, emptyTranscript).backgroundWork).toBe(true)
      expect(h.snapshot().status).toBe('ready')
      // Une relance ici tuerait le processus de l'agent, et son sous-agent avec.
      expect(h.restartable).toBe(false)
      await waitFor(() => atBackground.some((b) => !b.active))
      expect(events.reduce(reduceTranscript, emptyTranscript).backgroundWork).toBeFalsy()
      // À la retombée, déjà relançable : la relance qui l'écoute n'a rien à attendre de plus.
      expect(atBackground.filter((b) => b.active).every((b) => !b.restartable)).toBe(true)
      expect(atBackground.at(-1)).toEqual({ active: false, restartable: true })
      expect(h.restartable).toBe(true)
    } finally {
      h.stop()
    }
  }, 30_000)

  it('tour sans sous-agent : relançable dès la fin du tour (inchangé)', async () => {
    const events: AgentEvent[] = []
    const h = host('echo', events)
    try {
      await h.start()
      expect(h.restartable).toBe(true)
      await h.prompt('Bonjour')
      await waitFor(() => h.snapshot().status === 'ready')
      expect(events.some((e) => e.type === 'background-work')).toBe(false)
      expect(h.restartable).toBe(true)
    } finally {
      h.stop()
    }
  }, 30_000)

  it('profil sans suivi des sous-agents : relançable après le tour (rien n’est suivi)', async () => {
    const events: AgentEvent[] = []
    const h = host('sous-agent-hors-tour-explo-2-3', events, false)
    try {
      await h.start()
      await h.prompt('Lance un sous-agent explore qui liste les endpoints REST')
      await waitFor(() => h.snapshot().status === 'ready')
      expect(h.restartable).toBe(true)
    } finally {
      h.stop()
    }
  }, 30_000)

  it('agent arrêté pendant le travail en arrière-plan : plus rien de suivi', async () => {
    const events: AgentEvent[] = []
    const h = host('sous-agent-hors-tour-explo-2-3', events)
    await h.start()
    await h.prompt('Lance un sous-agent explore qui liste les endpoints REST')
    expect(h.restartable).toBe(false)
    h.stop()
    // Arrêté : pas « prêt », donc jamais relancé par la relance automatique, quoi qu'il reste.
    expect(h.restartable).toBe(false)
  }, 30_000)
})
