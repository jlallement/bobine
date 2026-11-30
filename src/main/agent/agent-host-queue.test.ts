/**
 * File d'attente, préparation et arrêt de l'hôte d'agent (fiches 020, 043, 278, 303), contre
 * l'agent factice réel. Les essais « caractérisation » fixent ce qui marchait avant la fiche 303 ;
 * les autres prouvent ses corrections (chacun rouge sur le code d'avant).
 */
import { describe, expect, it } from 'vitest'
import type { AgentEvent } from '@shared/agent'
import { emptyTranscript, reduceTranscript } from '@shared/transcript'
import { MOCK_AGENT_ENTRY } from '../../mock-agent/testing.mts'
import { eventLog } from './test-events'
import { AgentHost, type AgentHostOptions } from './agent-host'
import type { AgentProfile } from './profiles'

function mockProfile(scenario: string, delayMs = 0): AgentProfile {
  return {
    id: 'mock',
    label: 'Agent factice',
    command: process.execPath,
    args: [MOCK_AGENT_ENTRY, '--scenario', scenario, '--delay', String(delayMs)],
    env: {}
  }
}

function createHost(scenario: string, delayMs = 0, extra: Partial<AgentHostOptions> = {}) {
  const { events, emit, until } = eventLog<AgentEvent>()
  const host = new AgentHost({
    profile: mockProfile(scenario, delayMs),
    workspace: process.cwd(),
    emit,
    ...extra
  })
  const sent = () => events.flatMap((e) => (e.type === 'user-message' ? [e.text] : []))
  const transcript = () => events.reduce(reduceTranscript, emptyTranscript).items
  const ready = () => until(() => host.snapshot().status === 'ready')
  return { host, events, until, sent, transcript, ready }
}

/**
 * Laisse passer quelques tours de boucle et un éventuel envoi : seulement pour prouver que rien ne
 * part (aucun évènement à attendre). Ce qui doit arriver est attendu par `until`.
 */
const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms))

const ABSENT = { kind: 'file', path: '/nulle/part/absent-303.txt' } as const

describe('file d’attente : caractérisation (avant fiche 303)', () => {
  it('tour en échec : la file reste en attente, rien ne part seul', async () => {
    const t = createHost('erreur', 20)
    await t.host.start()
    const turn = t.host.prompt('Vas-y')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('Ensuite')
    await turn
    await settle()
    expect(t.host.snapshot()).toMatchObject({ status: 'ready', queued: [{ text: 'Ensuite' }] })
    expect(t.sent()).toEqual(['Vas-y'])
    t.host.stop()
  })

  it('lot de la file refusé à la préparation : remis en file, avis d’erreur, une seule tentative', async () => {
    const t = createHost('streaming-texte', 15)
    await t.host.start()
    const turn = t.host.prompt('Un')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('Deux', [ABSENT])
    await turn
    await t.until(() => t.events.some((e) => e.type === 'notice' && e.level === 'error'))
    await settle()
    expect(t.host.snapshot()).toMatchObject({ status: 'ready', queued: [{ text: 'Deux' }] })
    expect(t.sent()).toEqual(['Un'])
    expect(t.events.filter((e) => e.type === 'notice' && e.level === 'error')).toHaveLength(1)
    t.host.stop()
  })

  it('message refusé à la préparation, file vide : erreur levée, agent prêt, rien d’envoyé', async () => {
    const t = createHost('streaming-texte')
    await t.host.start()
    await expect(t.host.prompt('Premier', [ABSENT])).rejects.toThrow('Fichier introuvable')
    await settle()
    expect(t.host.snapshot()).toMatchObject({ status: 'ready', queued: [] })
    expect(t.sent()).toEqual([])
    t.host.stop()
  })

  it('takeQueued hors préparation : rend la file dans l’ordre et la vide ; restoreQueued ne l’envoie pas', async () => {
    const t = createHost('lent', 20)
    await t.host.start()
    const turn = t.host.prompt('Longue réponse')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('A')
    await t.host.send('B', [{ kind: 'file', path: '/tmp/b.md' }])
    const taken = t.host.takeQueued()
    expect(taken).toEqual([
      { text: 'A', attachments: [] },
      { text: 'B', attachments: [{ kind: 'file', path: '/tmp/b.md' }] }
    ])
    expect(t.host.snapshot().queued).toEqual([])
    expect(t.host.takeQueued()).toEqual([])
    await t.host.cancel()
    await turn
    t.host.stop()

    const next = createHost('echo')
    await next.host.start()
    next.host.restoreQueued(taken)
    await settle()
    expect(next.host.snapshot().queued.map((m) => m.text)).toEqual(['A', 'B'])
    expect(next.sent()).toEqual([])
    next.host.stop()
  })

  it('« Arrêter » sans tour en cours : sans effet', async () => {
    const t = createHost('echo')
    await t.host.start()
    await t.host.cancel()
    await t.host.cancel()
    expect(t.events.some((e) => e.type === 'turn-end')).toBe(false)
    expect(t.host.snapshot().status).toBe('ready')
    t.host.stop()
  })

  it('après un tour arrêté pendant une autorisation, la suivante est posée normalement', async () => {
    const t = createHost('permission')
    await t.host.start()
    const first = t.host.prompt('Modifie')
    await t.until(() => t.events.some((e) => e.type === 'permission-request'))
    await t.host.cancel()
    await first
    const second = t.host.prompt('Modifie encore')
    await t.until(() => t.events.filter((e) => e.type === 'permission-request').length === 2)
    const request = t.events.filter((e) => e.type === 'permission-request').at(-1)
    if (request?.type !== 'permission-request') throw new Error('pas de demande')
    t.host.respondPermission(request.requestId, 'allow')
    await second
    expect(t.events.filter((e) => e.type === 'turn-end').at(-1)).toMatchObject({
      stopReason: 'end_turn'
    })
    t.host.stop()
  })

  it('deux « Arrêter » de suite pendant une autorisation : une seule réponse, tour annulé, agent prêt', async () => {
    const t = createHost('permission')
    await t.host.start()
    const turn = t.host.prompt('Modifie')
    await t.until(() => t.events.some((e) => e.type === 'permission-request'))
    await Promise.all([t.host.cancel(), t.host.cancel()])
    await turn
    expect(t.events.filter((e) => e.type === 'permission-resolved')).toHaveLength(1)
    expect(t.events.filter((e) => e.type === 'turn-end')).toEqual([
      expect.objectContaining({ stopReason: 'cancelled' })
    ])
    expect(t.host.snapshot().status).toBe('ready')
    t.host.stop()
  })
})

describe('file retenue (`holdQueue`, plafond de coût, fiche 303)', () => {
  /** Un tour en cours, « Suite » en file ; `held` dit si la file est retenue. */
  async function withQueued(held: { value: boolean }, scenario = 'streaming-texte') {
    const t = createHost(scenario, 15, { holdQueue: () => held.value })
    await t.host.start()
    const turn = t.host.prompt('Un')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('Suite')
    return { ...t, turn }
  }

  it('retenue : la file attend après un tour réussi, l’agent est prêt', async () => {
    const t = await withQueued({ value: true })
    await t.turn
    await settle()
    expect(t.host.snapshot()).toMatchObject({ status: 'ready', queued: [{ text: 'Suite' }] })
    expect(t.sent()).toEqual(['Un'])
    t.host.stop()
  })

  it('libérée puis `resumeQueue` : la file part ; deux appels de suite n’envoient qu’une fois', async () => {
    const held = { value: true }
    const t = await withQueued(held)
    await t.turn
    held.value = false
    t.host.resumeQueue()
    t.host.resumeQueue()
    await t.until(() => t.sent().length === 2 && t.host.snapshot().status === 'ready')
    await settle()
    expect(t.sent()).toEqual(['Un', 'Suite'])
    t.host.stop()
  })

  it('`resumeQueue` encore retenue : rien ne part', async () => {
    const t = await withQueued({ value: true })
    await t.turn
    t.host.resumeQueue()
    await settle()
    expect(t.sent()).toEqual(['Un'])
    t.host.stop()
  })

  it('`resumeQueue` pendant un tour : sans effet, la file part à sa fin', async () => {
    const held = { value: false }
    const t = createHost('streaming-texte', 15, { holdQueue: () => held.value })
    await t.host.start()
    const turn = t.host.prompt('Un')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('Suite')
    t.host.resumeQueue()
    expect(t.host.snapshot().queued).toHaveLength(1)
    await turn
    await t.until(() => t.sent().length === 2)
    expect(t.sent()).toEqual(['Un', 'Suite'])
    t.host.stop()
  })

  it('« Envoyer maintenant » agent prêt : part même retenue', async () => {
    const t = await withQueued({ value: true })
    await t.turn
    const [queued] = t.host.snapshot().queued
    await t.host.sendNow(queued?.id ?? '')
    await t.until(() => t.sent().length === 2)
    expect(t.sent()).toEqual(['Un', 'Suite'])
    t.host.stop()
  })

  it('« Envoyer maintenant » pendant le tour : interrompt, puis part même retenue', async () => {
    const t = await withQueued({ value: true }, 'lent')
    const [queued] = t.host.snapshot().queued
    await t.host.sendNow(queued?.id ?? '')
    await t.turn
    await t.until(() => t.sent().length === 2)
    expect(t.sent()).toEqual(['Un', 'Suite'])
    await t.host.cancel()
    t.host.stop()
  })
})

describe('« Arrêter » pendant l’arrivée d’une autorisation (fiche 303)', () => {
  it('demande enregistrée juste après l’arrêt : refusée d’office, pas de carte, tour annulé, agent prêt', async () => {
    const events: AgentEvent[] = []
    const holder: { host?: AgentHost } = {}
    let cancelled = false
    const host = new AgentHost({
      profile: mockProfile('permission'),
      workspace: process.cwd(),
      timeouts: { cancelGraceMs: 2000 },
      emit: (event) => {
        events.push(event)
        // L'outil annoncé : « Arrêter » à ce moment, la demande est dans le même paquet.
        const announced = event.type === 'update' && event.update.sessionUpdate === 'tool_call'
        if (!cancelled && announced && holder.host) {
          cancelled = true
          void holder.host.cancel()
        }
      }
    })
    holder.host = host
    try {
      await host.start()
      await host.prompt('Modifie la config').catch(() => {})
      await new Promise<void>((resolve) => {
        const check = () => (host.snapshot().status !== 'busy' ? resolve() : setTimeout(check, 10))
        check()
      })
      expect(events.some((e) => e.type === 'permission-request')).toBe(false)
      expect(host.snapshot().status).toBe('ready')
      expect(events.filter((e) => e.type === 'turn-end')).toEqual([
        expect.objectContaining({ stopReason: 'cancelled' })
      ])
      // Le tour suivant n'est pas touché : sa demande est posée normalement.
      const next = host.prompt('Modifie encore')
      await new Promise<void>((resolve) => {
        const check = () =>
          events.some((e) => e.type === 'permission-request') ? resolve() : setTimeout(check, 10)
        check()
      })
      const request = events.find((e) => e.type === 'permission-request')
      if (request?.type !== 'permission-request') throw new Error('pas de demande')
      host.respondPermission(request.requestId, 'allow')
      await next
      expect(events.filter((e) => e.type === 'turn-end').at(-1)).toMatchObject({
        stopReason: 'end_turn'
      })
    } finally {
      host.stop()
    }
  }, 20_000)
})

describe('préparation d’un message et file (fiche 303)', () => {
  it('message mis en file pendant la préparation d’un message refusé : il part, l’agent ne reste pas en attente', async () => {
    const t = createHost('streaming-texte')
    await t.host.start()
    const first = t.host.prompt('Premier', [ABSENT])
    // Écrit pendant la préparation du premier : mis en file.
    await t.host.send('Second')
    expect(t.host.snapshot().queued).toHaveLength(1)
    await expect(first).rejects.toThrow('Fichier introuvable')
    await t.until(() => t.sent().length === 1 && t.host.snapshot().status === 'ready')
    expect(t.sent()).toEqual(['Second'])
    expect(t.host.snapshot().queued).toEqual([])
    t.host.stop()
  })

  it('refusé, file retenue (plafond) : la file reste en attente', async () => {
    const t = createHost('streaming-texte', 0, { holdQueue: () => true })
    await t.host.start()
    const first = t.host.prompt('Premier', [ABSENT])
    await t.host.send('Second')
    await expect(first).rejects.toThrow('Fichier introuvable')
    await settle()
    expect(t.sent()).toEqual([])
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual(['Second'])
    t.host.stop()
  })

  it('refusé, puis le lot de la file refusé aussi : remis une fois, avis, pas de boucle', async () => {
    const t = createHost('streaming-texte')
    await t.host.start()
    const first = t.host.prompt('Premier', [ABSENT])
    await t.host.send('Second', [ABSENT])
    await expect(first).rejects.toThrow('Fichier introuvable')
    await t.until(() => t.events.some((e) => e.type === 'notice' && e.level === 'error'))
    await settle()
    expect(t.sent()).toEqual([])
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual(['Second'])
    expect(t.events.filter((e) => e.type === 'notice' && e.level === 'error')).toHaveLength(1)
    t.host.stop()
  })

  it('« Relancer » pendant la préparation du lot de la file : le lot passe à l’hôte suivant, sans avis', async () => {
    let release: (value: string) => void = () => {}
    let asked = false
    const t = createHost('streaming-texte', 30, {
      contextText: () => {
        asked = true
        return new Promise<string>((resolve) => (release = resolve))
      }
    })
    await t.host.start()
    const turn = t.host.prompt('premier')
    await t.until(() => t.host.snapshot().status === 'busy')
    // Mention @terminal : lue à l'envoi, la préparation du lot attend cette lecture.
    await t.host.send('second', [{ kind: 'context', source: 'terminal' }])
    await t.host.send('troisième')
    await turn
    await new Promise<void>((resolve) => {
      const check = () => (asked ? resolve() : setTimeout(check, 10))
      check()
    })
    // Ce que fait `ConversationManager.restart` : file reprise, ancien hôte arrêté.
    const handedOver = t.host.takeQueued()
    t.host.stop()
    release('sortie du terminal')
    await settle()
    expect(handedOver.map((m) => m.text)).toEqual(['second', 'troisième'])
    expect(handedOver[0]?.attachments).toEqual([{ kind: 'context', source: 'terminal' }])
    expect(t.sent()).toEqual(['premier'])
    expect(t.events.some((e) => e.type === 'notice' && e.level === 'error')).toBe(false)
    // Deux reprises de suite : la seconde est vide.
    expect(t.host.takeQueued()).toEqual([])
  })

  it('lot parti normalement : `takeQueued` ensuite ne le rend pas une seconde fois', async () => {
    const t = createHost('streaming-texte', 15)
    await t.host.start()
    const turn = t.host.prompt('Un')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('Deux')
    await turn
    await t.until(() => t.sent().length === 2)
    expect(t.host.takeQueued()).toEqual([])
    await t.ready()
    t.host.stop()
  })
})

describe('« Arrêter » puis panne réseau du tour (fiche 303)', () => {
  it('caractérisation : panne réseau sans arrêt, une nouvelle tentative est prévue', async () => {
    const t = createHost('reseau-coupe', 0, { retryDelaysMs: [60_000] })
    await t.host.start()
    await t.host.prompt('Vas-y')
    expect(t.host.snapshot()).toMatchObject({ status: 'busy', retry: { cause: 'network' } })
    t.host.stop()
  })

  it('l’agent échoue en réseau après l’arrêt : pas de nouvelle tentative, tour fini, agent prêt', async () => {
    const t = createHost('reseau-apres-arret', 0, { retryDelaysMs: [50] })
    await t.host.start()
    const turn = t.host.prompt('Vas-y')
    await t.until(() => t.events.some((e) => e.type === 'update'))
    await t.host.cancel()
    await turn
    await settle()
    expect(t.events.some((e) => e.type === 'attempt-failed')).toBe(false)
    expect(t.host.snapshot().retry).toBeUndefined()
    expect(t.host.snapshot().status).toBe('ready')
    expect(t.events.filter((e) => e.type === 'turn-error')).toHaveLength(1)
    t.host.stop()
  })
})

describe('file laissée par un arrêt ou un échec, puis un message refusé (revue d’intégration A3)', () => {
  /** Tour arrêté (ou en échec) avec un message en file : la file attend l'utilisateur. */
  async function leftQueue(how: 'stop' | 'error') {
    const t = createHost(how === 'stop' ? 'streaming-texte' : 'erreur', how === 'stop' ? 40 : 20)
    await t.host.start()
    const turn = t.host.prompt('Un')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('En file')
    if (how === 'stop') await t.host.cancel()
    await turn
    await settle()
    expect(t.host.snapshot()).toMatchObject({ status: 'ready', queued: [{ text: 'En file' }] })
    return t
  }

  it.each(['stop', 'error'] as const)(
    'bug (%s) : le message refusé ne fait pas partir la file à la place de l’utilisateur',
    async (how) => {
      const t = await leftQueue(how)
      await expect(t.host.prompt('Autre', [ABSENT])).rejects.toThrow('Fichier introuvable')
      await settle()
      expect(t.sent()).toEqual(['Un'])
      expect(t.host.snapshot()).toMatchObject({ status: 'ready', queued: [{ text: 'En file' }] })
      // Deux refus de suite : toujours rien.
      await expect(t.host.prompt('Encore', [ABSENT])).rejects.toThrow('Fichier introuvable')
      await settle()
      expect(t.sent()).toEqual(['Un'])
      t.host.stop()
    }
  )

  it('file laissée, et un message écrit pendant la préparation refusée : tout attend, dans l’ordre', async () => {
    const t = await leftQueue('stop')
    const refused = t.host.prompt('Autre', [ABSENT])
    await t.host.send('Pendant')
    await expect(refused).rejects.toThrow('Fichier introuvable')
    await settle()
    expect(t.sent()).toEqual(['Un'])
    expect(t.host.snapshot().queued.map((m) => m.text)).toEqual(['En file', 'Pendant'])
    t.host.stop()
  })

  it('file laissée : l’utilisateur la renvoie (« Envoyer maintenant ») après le refus, elle part', async () => {
    const t = await leftQueue('stop')
    await expect(t.host.prompt('Autre', [ABSENT])).rejects.toThrow('Fichier introuvable')
    const id = t.host.snapshot().queued[0]?.id ?? ''
    await t.host.sendNow(id)
    await t.until(() => t.sent().length === 2 && t.host.snapshot().status === 'ready')
    expect(t.sent()).toEqual(['Un', 'En file'])
    expect(t.host.snapshot().queued).toEqual([])
    t.host.stop()
  })

  it('caractérisation : file laissée, un message accepté part tout de suite', async () => {
    const t = await leftQueue('stop')
    await t.host.prompt('Autre')
    expect(t.sent()[1]).toBe('Autre')
    t.host.stop()
  })
})

describe('message refusé : « prêt » redit au repos (revue d’intégration A1)', () => {
  const readies = (events: readonly AgentEvent[]) =>
    events.filter((e) => e.type === 'status' && e.snapshot.status === 'ready').length

  it('refusé, rien en file : un « prêt » de plus, l’hôte est relançable', async () => {
    const t = createHost('streaming-texte')
    await t.host.start()
    await t.ready()
    await settle()
    const before = t.events.length
    await expect(t.host.prompt('Premier', [ABSENT])).rejects.toThrow('Fichier introuvable')
    // Émis pendant le refus même, avant qu'il ne remonte : jamais avant la préparation.
    expect(readies(t.events.slice(before))).toBeGreaterThanOrEqual(1)
    const statuses = t.events.filter((e) => e.type === 'status')
    expect(statuses.at(-1)).toMatchObject({ snapshot: { status: 'ready' } })
    expect(t.host.restartable).toBe(true)
    t.host.stop()
  })

  it('refusé, file laissée par un arrêt : pas de « prêt » redit (pas relançable, la file attend)', async () => {
    const t = createHost('streaming-texte', 40)
    await t.host.start()
    const turn = t.host.prompt('Un')
    await t.until(() => t.host.snapshot().status === 'busy')
    await t.host.send('En file')
    await t.host.cancel()
    await turn
    await settle()
    const before = t.events.length
    await expect(t.host.prompt('Autre', [ABSENT])).rejects.toThrow('Fichier introuvable')
    expect(readies(t.events.slice(before))).toBe(0)
    expect(t.host.restartable).toBe(false)
    t.host.stop()
  })
})

describe('fin de tour qui lève une exception (revue d’intégration, soupçon `afterTurn`)', () => {
  it('l’hôte redevient relançable : `settling` n’est pas laissé levé', async () => {
    let throwOnce = false
    const { emit, until } = eventLog<AgentEvent>()
    const host = new AgentHost({
      profile: mockProfile('streaming-texte'),
      workspace: process.cwd(),
      emit: (event) => {
        emit(event)
        // Un abonné qui lève au « prêt » de fin de tour (écriture de l'index…), une seule fois.
        if (throwOnce && event.type === 'status' && event.snapshot.status === 'ready') {
          throwOnce = false
          throw new Error('abonné en échec')
        }
      }
    })
    try {
      await host.start()
      throwOnce = true
      await host.prompt('Un').catch(() => {})
      await until(() => host.snapshot().status === 'ready')
      expect(throwOnce).toBe(false)
      expect(host.restartable).toBe(true)
      // Et le tour suivant se passe normalement.
      await host.prompt('Deux')
      expect(host.restartable).toBe(true)
    } finally {
      host.stop()
    }
  })
})
