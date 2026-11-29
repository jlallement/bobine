import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { SessionUpdate } from '../../shared/acp-sdk.mts'
import { SKILL_META } from '@shared/office-skills'
import { parseTrace } from './acp-trace'
import { OPENCODE_SKILL_CALLS } from './opencode-skills'
import { ProfileUpdates } from './profile-updates'
import { replayTrace } from './trace-replay'

const trace = (name: string) =>
  parseTrace(readFileSync(join(__dirname, '__traces__', 'opencode-2.3.0', name), 'utf8'))

const tools = (name: string, profile = { skillCalls: OPENCODE_SKILL_CALLS }) =>
  replayTrace(trace(name), profile).transcript.items.flatMap((i) => (i.kind === 'tool' ? [i] : []))

describe('skill ouvert par OpenCode 2.3.0 (fiche 296, relevé R2)', () => {
  it('trace réelle rejouée : la carte « skill » porte le nom lu dans `rawInput.id`', () => {
    const [card] = tools('skills-office-appel-skill.ndjson')
    expect(card).toMatchObject({
      title: 'skill',
      toolKind: 'other',
      status: 'completed',
      skill: 'xlsx'
    })
  })

  it('même trace sans l’adaptateur (un autre agent) : aucune marque, la carte reste « skill »', () => {
    const [card] = tools('skills-office-appel-skill.ndjson', {} as never)
    expect(card?.skill).toBeUndefined()
  })

  it('même nom ailleurs (R4) : celui du dossier est ouvert, la carte le nomme pareil', () => {
    const [card] = tools('skills-office-meme-nom.ndjson')
    expect(card?.skill).toBe('xlsx')
  })

  it('lecture stricte : titre « skill », genre `other`, nom court ; sinon rien', () => {
    const { skillOf } = OPENCODE_SKILL_CALLS
    expect(skillOf('skill', 'other', { id: 'pdf' })).toBe('pdf')
    expect(skillOf('skill', undefined, { id: 'pdf' })).toBe('pdf')
    expect(skillOf('read', 'other', { id: 'pdf' })).toBeUndefined()
    expect(skillOf('skill', 'execute', { id: 'pdf' })).toBeUndefined()
    expect(skillOf('skill', 'other', {})).toBeUndefined()
    for (const id of ['', '../x', 'a b', '<b>', 'x'.repeat(65), 7]) {
      expect(skillOf('skill', 'other', { id })).toBeUndefined()
    }
  })

  it('une marque envoyée par l’agent lui-même est retirée (seul le main la pose)', () => {
    const adapters = new ProfileUpdates({}, '/dossier')
    const forged = {
      sessionUpdate: 'tool_call',
      toolCallId: 't1',
      title: 'Lire',
      kind: 'read',
      status: 'pending',
      _meta: { [SKILL_META]: 'xlsx', autre: 1 }
    } as SessionUpdate
    const adapted = adapters.adapt(forged) as { _meta?: Record<string, unknown> }
    expect(adapted._meta).toEqual({ autre: 1 })
    const plain = { ...forged, _meta: undefined } as SessionUpdate
    expect(adapters.adapt(plain)).toEqual(plain)
  })
})
