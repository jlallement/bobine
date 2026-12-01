import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { AgentHost } from './agent-host'
import { ModelMissingWatch } from './model-missing'
import type { AgentProfile } from './profiles'
import { buildControls } from './session-controls'

/**
 * Modèle courant absent de la liste annoncée (fiche 314) : l'agent a pris un modèle que ses
 * options n'ont pas. L'app le dit, ne choisit rien, et rien ne part avant un choix.
 */

const ABSENT = 'openai/gpt-5.6'

function mockProfile(scenario: string): AgentProfile {
  const store = mkdtempSync(join(tmpdir(), 'model-missing-store-'))
  return {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', '0', '--store', store],
    env: {}
  }
}

const hosts: AgentHost[] = []
afterEach(async () => {
  await Promise.all(hosts.splice(0).map((h) => h.stop()))
})

function setup(scenario: string) {
  const workspace = mkdtempSync(join(tmpdir(), 'model-missing-ws-'))
  const events: AgentEvent[] = []
  const host = new AgentHost({
    profile: mockProfile(scenario),
    workspace,
    emit: (e) => events.push(e)
  })
  hosts.push(host)
  const items = () => events.reduce(reduceTranscript, emptyTranscript).items
  const missingNotices = () =>
    items().filter((i) => i.kind === 'notice' && i.message?.key === 'agentHost.modelMissing')
  const replies = () => items().flatMap((i) => (i.kind === 'agent' ? [i.text] : []))
  const model = () => host.snapshot().controls.find((c) => c.category === 'model')
  return { host, events, missingNotices, replies, model }
}

describe('modèle courant absent au session/new (fiche 314)', () => {
  it('avis une fois, puce « à choisir », envoi refusé ; un choix lève tout', async () => {
    const { host, missingNotices, replies, model } = setup('modele-courant-absent')
    await host.start()
    expect(model()).toMatchObject({ currentValue: ABSENT, currentMissing: true })
    expect(missingNotices()).toHaveLength(1)
    expect(missingNotices()[0]).toMatchObject({
      level: 'warning',
      message: { params: { agent: 'Agent factice', model: ABSENT } }
    })
    // Rien ne part : ni le message, ni la file.
    await expect(host.prompt('Bonjour')).rejects.toThrow(ABSENT)
    expect(replies()).toEqual([])
    expect(host.snapshot().status).toBe('ready')

    await host.setControl('model', 'interne/qwen3-32b')
    expect(model()?.currentMissing).toBeUndefined()
    await host.prompt('Bonjour')
    expect(replies()).toEqual(['Réponse du modèle choisi.'])
    expect(missingNotices()).toHaveLength(1)
  })
})

describe('modèle courant absent après un config_option_update (fiche 314)', () => {
  it('le tour qui l’annonce finit ; le message suivant attend un choix', async () => {
    const { host, missingNotices, replies, model } = setup('modele-courant-absent-apres-maj')
    await host.start()
    expect(missingNotices()).toHaveLength(0)
    await host.prompt('Premier message')
    expect(replies()).toEqual(['Réponse du premier tour.'])
    expect(model()).toMatchObject({ currentValue: ABSENT, currentMissing: true })
    expect(missingNotices()).toHaveLength(1)
    await expect(host.prompt('Deuxième message')).rejects.toThrow(ABSENT)
    expect(replies()).toHaveLength(1)
  })
})

describe('ModelMissingWatch', () => {
  const controls = (current: string) =>
    buildControls(undefined, [
      {
        id: 'model',
        name: 'Model',
        category: 'model',
        type: 'select',
        currentValue: current,
        options: [{ value: 'a', name: 'A' }]
      }
    ])

  it('une fois par valeur ; redit après un modèle proposé, ou après reset', () => {
    const watch = new ModelMissingWatch()
    expect(watch.note(controls('x'), 'OpenCode')).toMatchObject({ type: 'notice' })
    expect(watch.note(controls('x'), 'OpenCode')).toBeUndefined()
    expect(watch.note(controls('y'), 'OpenCode')).toBeDefined()
    expect(watch.note(controls('a'), 'OpenCode')).toBeUndefined()
    expect(watch.note(controls('y'), 'OpenCode')).toBeDefined()
    watch.reset()
    expect(watch.note(controls('y'), 'OpenCode')).toBeDefined()
  })

  it('sans réglage de modèle (Bob) : jamais d’avis', () => {
    expect(new ModelMissingWatch().note([], 'IBM Bob')).toBeUndefined()
  })
})
