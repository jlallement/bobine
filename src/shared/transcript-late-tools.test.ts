import { describe, expect, it } from 'vitest'
import type { AgentEvent } from './agent'
import { emptyTranscript, reduceTranscript } from './transcript'

const run = (...events: AgentEvent[]) => events.reduce(reduceTranscript, emptyTranscript).items
const say = (text: string): AgentEvent =>
  ({
    type: 'update',
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
  }) as never
const tool = (id: string): AgentEvent =>
  ({
    type: 'update',
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: id,
      title: id,
      kind: 'execute',
      status: 'completed'
    }
  }) as never

describe('outils arrivés après la fin du tour (fiche 313)', () => {
  it('marqués `late` ; ceux du tour non', () => {
    const items = run(
      { type: 'user-message', text: 'Va' },
      tool('a'),
      say('C’est fait.'),
      { type: 'turn-end', stopReason: 'end_turn', at: 5000 } as never,
      tool('b')
    )
    const tools = items.filter((item) => item.kind === 'tool')
    expect(tools.map((t) => t.kind === 'tool' && t.late)).toEqual([undefined, true])
  })
})
