/**
 * Capture d'un outil de l'app renvoyée aussi par l'agent (fiche 334) : à la forme relevée sur
 * OpenCode 2.3.0 (`src/main/agent/__traces__/opencode-2.3.0/outils-de-l-app.ndjson`), la fin de la
 * carte reprend le résultat MCP, texte et image. L'app a déjà posé l'image sous la carte
 * (`tool-media`, fiche 047) : le fil ne la garde qu'une fois.
 */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from './agent'
import { emptyTranscript, reduceTranscript } from './transcript'

const run = (...events: AgentEvent[]) => events.reduce(reduceTranscript, emptyTranscript)
/** Une capture de 200 Kio en base64, comme `browser_screenshot`. */
const DATA = 'iVBORw0KGgo'.padEnd(200 * 1024, 'A')
const OTHER = 'R0lGODlh'.padEnd(1024, 'B')
const occurrences = (text: string, part: string) => text.split(part).length - 1

const started: AgentEvent = {
  type: 'update',
  update: {
    sessionUpdate: 'tool_call',
    toolCallId: 'call_1',
    title: 'bobine_browser_screenshot',
    kind: 'other',
    status: 'in_progress'
  }
} as never
const media: AgentEvent = {
  type: 'tool-media',
  toolCallId: 'call_1',
  images: [{ mimeType: 'image/png', data: DATA }]
} as never
/** La fin de la carte telle qu'OpenCode 2.3.0 l'envoie : le texte et l'image du résultat MCP. */
const echoed = (images: string[]): AgentEvent =>
  ({
    type: 'update',
    update: {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'call_1',
      status: 'completed',
      locations: [],
      content: [
        { type: 'content', content: { type: 'text', text: 'Screenshot 1280×800 px.' } },
        ...images.map((data) => ({
          type: 'content',
          content: { type: 'image', mimeType: 'image/png', data }
        }))
      ],
      rawOutput: {
        metadata: { toolCalls: [{ tool: 'bobine.browser_screenshot', status: 'completed' }] }
      }
    }
  }) as never

describe('image d’un outil de l’app renvoyée par l’agent (fiche 334)', () => {
  it('gardée une fois : sous la carte, plus dans son contenu ; le texte reste', () => {
    const state = run(started, media, echoed([DATA]))
    const tool = state.items.find((i) => i.kind === 'tool')
    if (tool?.kind !== 'tool') throw new Error('carte attendue')
    expect(tool.images?.map((i) => i.data)).toEqual([DATA])
    expect(tool.content).toEqual([
      { type: 'content', content: { type: 'text', text: 'Screenshot 1280×800 px.' } }
    ])
    // Ce que le fil écrit sur le disque : l'image une seule fois (avant : deux).
    expect(occurrences(JSON.stringify(state), DATA)).toBe(1)
  })

  it('une autre image de l’agent, et toute image sans capture de l’app, restent dans le contenu', () => {
    const mixed = run(started, media, echoed([DATA, OTHER]))
    const tool = mixed.items.find((i) => i.kind === 'tool')
    if (tool?.kind !== 'tool') throw new Error('carte attendue')
    expect(
      tool.content.flatMap((c) =>
        c.type === 'content' && c.content.type === 'image' ? [c.content.data] : []
      )
    ).toEqual([OTHER])
    // Sans `tool-media` (Bob, outil d'un autre serveur) : le contenu tel quel.
    const alone = run(started, echoed([DATA]))
    const card = alone.items.find((i) => i.kind === 'tool')
    expect(card?.kind === 'tool' && card.content).toHaveLength(2)
  })

  it('dans l’autre ordre (contenu d’abord, capture ensuite) : gardée une fois aussi', () => {
    const state = run(started, echoed([DATA]), media)
    expect(occurrences(JSON.stringify(state), DATA)).toBe(1)
  })

  it('plus de 4 captures, dans les deux ordres : chaque image gardée une fois, aucune perdue', () => {
    const shots = Array.from({ length: 6 }, (_, i) => `iVBORw0KGgo${i}`.padEnd(4096, 'C'))
    const mediaOf = (data: string): AgentEvent =>
      ({
        type: 'tool-media',
        toolCallId: 'call_1',
        images: [{ mimeType: 'image/png', data }]
      }) as never
    const orders = {
      'contenu d’abord, captures une à une': [started, echoed(shots), ...shots.map(mediaOf)],
      'captures une à une, contenu ensuite': [started, ...shots.map(mediaOf), echoed(shots)],
      'contenu d’abord, captures d’un coup': [
        started,
        echoed(shots),
        { ...(media as object), images: shots.map((data) => ({ mimeType: 'image/png', data })) }
      ]
    } as Record<string, AgentEvent[]>
    for (const [order, events] of Object.entries(orders)) {
      const state = run(...events)
      const json = JSON.stringify(state)
      expect(
        shots.map((data) => occurrences(json, data)),
        order
      ).toEqual(shots.map(() => 1))
      const tool = state.items.find((i) => i.kind === 'tool')
      if (tool?.kind !== 'tool') throw new Error('carte attendue')
      // Sous la carte : les 4 dernières, comme avant.
      expect(
        tool.images?.map((i) => i.data),
        order
      ).toEqual(shots.slice(-4))
    }
  })
})
