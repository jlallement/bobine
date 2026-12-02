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

function mockProfile(
  scenario: string,
  store = mkdtempSync(join(tmpdir(), 'model-missing-store-')),
  extraArgs: string[] = []
): AgentProfile {
  return {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [
      MOCK_AGENT_ENTRY,
      '--scenario',
      scenario,
      '--delay',
      '0',
      '--store',
      store,
      ...extraArgs
    ],
    env: {}
  }
}

const hosts: AgentHost[] = []
afterEach(async () => {
  await Promise.all(hosts.splice(0).map((h) => h.stop()))
})

function setup(
  scenario: string,
  extra: {
    store?: string
    workspace?: string
    reopen?: string
    events?: AgentEvent[]
    args?: string[]
  } = {}
) {
  const workspace = extra.workspace ?? mkdtempSync(join(tmpdir(), 'model-missing-ws-'))
  const events: AgentEvent[] = extra.events ?? []
  const host = new AgentHost({
    profile: mockProfile(scenario, extra.store, extra.args),
    workspace,
    emit: (e) => events.push(e),
    ...(extra.reopen ? { reopen: { sessionId: extra.reopen, keepTranscript: true } } : {})
  })
  hosts.push(host)
  const items = () => events.reduce(reduceTranscript, emptyTranscript).items
  const missingNotices = () =>
    items().flatMap((i) =>
      i.kind === 'notice' && i.message?.key.startsWith('agentHost.modelMissing') === true ? [i] : []
    )
  const replies = () => items().flatMap((i) => (i.kind === 'agent' ? [i.text] : []))
  const model = () => host.snapshot().controls.find((c) => c.category === 'model')
  return { host, events, missingNotices, replies, model, workspace }
}

async function waitFor(condition: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('délai dépassé')
    await new Promise((r) => setTimeout(r, 20))
  }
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
    // Choisi par l'utilisateur : l'avis reste comme trace, sans bouton, clos par le choix (revue
    // UI de la 314-fix) ; il n'est plus retiré.
    expect(missingNotices()).toHaveLength(1)
    expect(missingNotices()[0]).toMatchObject({
      resolved: {
        key: 'transcript.notice.closed.missing',
        // Le libellé de la puce, sans le fournisseur (revue UI v2).
        params: { model: ABSENT, name: 'Qwen3 32B' }
      }
    })
    expect(missingNotices()[0]).not.toHaveProperty('action')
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
    // En plein tour, ce qui est vrai : le prochain message attendra un choix (revue UI v5, I8).
    expect(missingNotices()[0]?.message?.key).toBe('agentHost.modelMissingMidTurn')
    await expect(host.prompt('Deuxième message')).rejects.toThrow(ABSENT)
    expect(replies()).toHaveLength(1)
  })

  it('au session/new, hors tour : « aucun message ne part… » (inchangé)', async () => {
    const { host, missingNotices } = setup('modele-courant-absent')
    await host.start()
    expect(missingNotices()[0]?.message?.key).toBe('agentHost.modelMissing')
  })
})

describe('revue de la fiche 314 : issues et file', () => {
  it('liste de modèles vide : ni avis ni blocage, le message part', async () => {
    const { host, missingNotices, replies, model } = setup('modele-liste-vide')
    await host.start()
    expect(model()?.currentMissing).toBeUndefined()
    await host.prompt('Bonjour')
    expect(replies()).toEqual(['Réponse malgré une liste vide.'])
    expect(missingNotices()).toHaveLength(0)
  })

  it('message en file pendant le tour : il part dès le choix, avant tout nouveau message', async () => {
    const { host, replies } = setup('modele-courant-absent-apres-maj')
    await host.start()
    // Le premier message en préparation : le second va dans la file.
    const first = host.prompt('Premier')
    await host.send('Deuxième')
    await first
    expect(host.snapshot().queued.map((m) => m.text)).toEqual(['Deuxième'])
    await host.setControl('model', 'interne/qwen3-32b')
    await waitFor(() => host.snapshot().queued.length === 0)
    await waitFor(() => replies().length === 2 && host.snapshot().status === 'ready')
  })

  it('« Envoyer maintenant » avec un modèle à choisir : refusé, dit, le message reste', async () => {
    const { host } = setup('modele-courant-absent-apres-maj')
    await host.start()
    // Le premier message en préparation : le second va dans la file.
    const first = host.prompt('Premier')
    await host.send('Deuxième')
    await first
    const [queued] = host.snapshot().queued
    await expect(host.sendNow(queued?.id ?? '')).rejects.toThrow(ABSENT)
    expect(host.snapshot().queued).toHaveLength(1)
    expect(host.snapshot().status).toBe('ready')
  })

  it('modèle corrigé par l’agent après « prêt » : l’avis est retiré, le message part', async () => {
    const { host, missingNotices, replies, model } = setup('modele-courant-absent-corrige')
    await host.start()
    expect(missingNotices()).toHaveLength(1)
    await waitFor(() => model()?.currentMissing === undefined)
    expect(missingNotices()).toHaveLength(0)
    await host.prompt('Bonjour')
    expect(replies()).toEqual(['Réponse du modèle choisi.'])
  })

  it('session rouverte (session/load) sur un modèle absent : avis et envoi refusé', async () => {
    const store = mkdtempSync(join(tmpdir(), 'model-missing-store-'))
    const first = setup('modele-courant-absent', { store })
    await first.host.start()
    const sessionId = first.host.currentSessionId ?? ''
    // Un réglage changé : l'agent factice garde sa session (et son modèle absent).
    await first.host.setControl('verbose', true)
    await first.host.stop()
    const again = setup('modele-courant-absent', {
      store,
      workspace: first.workspace,
      reopen: sessionId
    })
    await again.host.start()
    expect(again.host.currentSessionId).toBe(sessionId)
    expect(again.missingNotices()).toHaveLength(1)
    await expect(again.host.prompt('Encore')).rejects.toThrow(ABSENT)
  })

  it('agent sans réglage de modèle (Bob) : ni avis ni blocage', async () => {
    const { host, missingNotices, replies } = setup('echo')
    await host.start()
    await host.prompt('Bonjour')
    expect(replies()).toHaveLength(1)
    expect(missingNotices()).toHaveLength(0)
  })
})

describe('seconde revue de la fiche 314', () => {
  it('agent relancé, modèle toujours absent : un seul avis dans le fil', async () => {
    const first = setup('modele-courant-absent')
    await first.host.start()
    await first.host.stop()
    const again = setup('modele-courant-absent', { events: first.events })
    await again.host.start()
    expect(again.missingNotices()).toHaveLength(1)
  })

  it('agent relancé, modèle proposé désormais : l’ancien avis est retiré', async () => {
    const first = setup('modele-courant-absent')
    await first.host.start()
    await first.host.stop()
    const again = setup('echo', { events: first.events })
    await again.host.start()
    expect(again.missingNotices()).toHaveLength(0)
  })

  it('« Envoyer maintenant » pendant un tour, modèle à choisir : refusé, le tour n’est pas annulé', async () => {
    const { host, replies, model } = setup('modele-courant-absent-apres-maj', {
      args: ['--delay', '300']
    })
    await host.start()
    const first = host.prompt('Premier')
    await host.send('Deuxième')
    await waitFor(() => model()?.currentMissing === true && host.snapshot().status === 'busy')
    const [queued] = host.snapshot().queued
    await expect(host.sendNow(queued?.id ?? '')).rejects.toThrow(ABSENT)
    await first
    expect(replies()).toEqual(['Réponse du premier tour.'])
    expect(host.snapshot().queued).toHaveLength(1)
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

  it('une fois par valeur, l’ancien retiré ; retiré quand un modèle proposé est en place', () => {
    const watch = new ModelMissingWatch()
    const kinds = (events: AgentEvent[]) => events.map((e) => e.type)
    expect(kinds(watch.note(controls('x'), 'OpenCode'))).toEqual(['notice'])
    expect(watch.note(controls('x'), 'OpenCode')).toEqual([])
    expect(kinds(watch.note(controls('y'), 'OpenCode'))).toEqual(['notice-withdrawn', 'notice'])
    expect(kinds(watch.note(controls('a'), 'OpenCode'))).toEqual(['notice-withdrawn'])
    expect(kinds(watch.note(controls('y'), 'OpenCode'))).toEqual(['notice'])
    watch.reset()
    expect(kinds(watch.note(controls('y'), 'OpenCode'))).toEqual(['notice'])
  })

  it('l’avis porte le bouton qui ouvre la liste des modèles (chasse de la 1.4)', () => {
    const [notice] = new ModelMissingWatch().note(controls('x'), 'OpenCode')
    expect(notice).toMatchObject({ type: 'notice', action: 'choose-model' })
  })

  it('sans réglage de modèle (Bob) : jamais d’avis', () => {
    expect(new ModelMissingWatch().note([], 'IBM Bob')).toEqual([])
  })
})
