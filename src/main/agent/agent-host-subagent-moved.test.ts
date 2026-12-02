import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript, type TranscriptItem } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { settleStoppedTrees } from '../process-tree'
import { subagentFolder } from '../conversations/helpers'
import { AgentHost } from './agent-host'
import { OPENCODE_SUBAGENT_STREAM } from './opencode-contract'
import { OPENCODE_SUBAGENT_FORMAT } from './opencode-subagents'
import type { AgentProfile } from './profiles'
import { replaySession } from './session-replay'
import { FOLLOW_FAILURES } from './subagent-tracker'

/**
 * Chasse 1.4 du 2026-12-02, F1 : un sous-agent d'OpenCode 2.3.0 qui déplace sa session dans un
 * worktree (`session_move`). L'agent factice rejoue l'essai réel isolé du même jour
 * (`sous-agent-deplace`) : `session/load` avec le dossier de la conversation est refusé
 * (`-32602` « does not belong to cwd »), avec le dossier annoncé il rejoue la session.
 *
 * Avant le correctif : la relecture repartait sans fin (111 agents lancés en 18 min), la carte
 * restait « en cours » et la conversation « Travaille encore… ».
 */

const dirs: string[] = []
afterEach(async () => {
  expect(await settleStoppedTrees()).toBe(0)
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function setup(scenario: string) {
  const store = mkdtempSync(join(tmpdir(), 'host-moved-store-'))
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'host-moved-ws-')))
  dirs.push(store, workspace, `${workspace}-essai-a`)
  const profile: AgentProfile = {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', store],
    env: {},
    subagentFormat: OPENCODE_SUBAGENT_FORMAT,
    subagentReplay: true,
    subagentStream: OPENCODE_SUBAGENT_STREAM
  }
  const events: AgentEvent[] = []
  const follows: (string | undefined)[] = []
  const host = new AgentHost({
    profile,
    workspace,
    emit: (e) => events.push(e),
    // Comme l'app (`host-options.ts`) : la session relue dans le dossier annoncé, s'il existe.
    loadSubagentWork: (sessionId, cwd) => {
      follows.push(cwd)
      return replaySession({
        profile,
        workspace: subagentFolder(cwd, workspace),
        sessionId,
        settleMs: 0
      }).then((items) => (items[0]?.kind === 'user' ? items.slice(1) : items))
    },
    subagentFollowMs: [100, 150, 200, 300, 400],
    backgroundQuietMs: 300
  })
  return { host, events, follows, workspace }
}

const waitFor = (predicate: () => boolean, timeoutMs: number) =>
  new Promise<void>((resolve, reject) => {
    const started = Date.now()
    const check = () => {
      if (predicate()) return resolve()
      if (Date.now() - started > timeoutMs) return reject(new Error('waitFor : délai dépassé'))
      setTimeout(check, 20)
    }
    check()
  })

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>
const cardOf = (events: AgentEvent[]): ToolItem | undefined =>
  events
    .reduce(reduceTranscript, emptyTranscript)
    .items.find((i): i is ToolItem => i.kind === 'tool' && !!i.subagent)
const backgroundDone = (events: AgentEvent[]) =>
  events.some((e) => e.type === 'background-work' && !e.active)

describe('AgentHost : sous-agent déplacé dans un worktree (chasse 1.4, F1)', () => {
  it('relu dans le dossier annoncé par `session_move` : fini avec sa réponse, la conversation aussi', async () => {
    const { host, events, follows, workspace } = setup('sous-agent-deplace')
    try {
      await host.start()
      await host.prompt('Lance un sous-agent dans un worktree')
      await waitFor(() => cardOf(events)?.subagentRun?.endedAt !== undefined, 20_000)
      const card = cardOf(events)
      expect(card).toMatchObject({
        status: 'completed',
        subagentRun: {
          background: true,
          cwd: `${workspace}-essai-a`,
          answer: expect.stringContaining('Mission accomplie')
        }
      })
      expect(card?.subagentRun?.followFailed).toBeUndefined()
      expect(follows.every((cwd) => cwd === `${workspace}-essai-a`)).toBe(true)
      await waitFor(() => backgroundDone(events), 5_000)
    } finally {
      host.stop()
    }
  }, 30_000)

  it('déplacement non annoncé : relectures refusées bornées, suivi perdu, plus « Travaille encore »', async () => {
    const { host, events, follows } = setup('sous-agent-deplace-sans-annonce')
    try {
      await host.start()
      await host.prompt('Lance un sous-agent dans un worktree')
      await waitFor(() => cardOf(events)?.subagentRun?.endedAt !== undefined, 20_000)
      expect(cardOf(events)).toMatchObject({
        // Suivi perdu : statut neutre (revue UI 323), ni fini ni en échec.
        status: 'cancelled',
        subagentRun: { background: true, followFailed: true }
      })
      expect(follows).toHaveLength(FOLLOW_FAILURES)
      await waitFor(() => backgroundDone(events), 5_000)
      // Plus aucune relecture ensuite : une absence ne s'attend pas, on laisse passer plusieurs délais.
      // eslint-disable-next-line no-restricted-syntax -- vérifier qu'aucune relecture ne repart
      await new Promise((r) => setTimeout(r, 1_500))
      expect(follows).toHaveLength(FOLLOW_FAILURES)
    } finally {
      host.stop()
    }
  }, 30_000)
})
