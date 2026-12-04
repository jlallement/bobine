import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { AgentSnapshot, ConversationEvent } from '@shared/agent'
import type { AgentQuota } from '@shared/usage'
import type { QuotaContext, QuotaReading, QuotaSource } from './adapters'
import type { AgentProfile } from './profiles'
import type { Pty, SpawnPty } from '../terminal/terminal-manager'
import { bobStatusQuota } from './bob-status'
import {
  QuotaReader,
  quotaAfterCheck,
  quotaMemoryFile,
  quotaOnReady,
  rememberedQuotas,
  READ_TIMEOUT_MS,
  RETRY_WHEN_READY_MS,
  quotaStatusDir,
  type QuotaReaderOptions
} from './quota'
import { log } from '../log'
import { ON_WINDOWS } from '../test-platform'

const source = (read: (context: QuotaContext) => Promise<QuotaReading>): QuotaSource => ({
  id: 'bob-status',
  currency: 'bobcoins',
  read
})

const profile = (id: string, quotaSource?: QuotaSource): AgentProfile =>
  ({
    id,
    label: id === 'bob' ? 'IBM Bob' : id,
    command: id,
    args: [],
    env: { PROFIL: id },
    ...(quotaSource ? { quotaSource } : {})
  }) as AgentProfile

function reader(
  profiles: AgentProfile[],
  options: { available?: (p: AgentProfile) => boolean } = {}
) {
  const deleteSessions = vi.fn(async () => {})
  const quota = new QuotaReader({
    profiles,
    statusDir: mkdtempSync(join(tmpdir(), 'quota-')),
    spawnPty: () => {
      throw new Error('pas de terminal dans ces essais')
    },
    env: () => ({ HOME: '/maison' }),
    isAvailable: options.available ?? (() => true),
    credentials: () => Promise.resolve({ BOB_API_KEY: 'cle' }),
    deleteSessions,
    now: () => 1000
  })
  return { quota, deleteSessions }
}

describe('quota des agents (fiche 091)', () => {
  it('lit le quota dans un dossier réservé, supprime les sessions laissées, prévient', async () => {
    let context: QuotaContext | undefined
    const bob = profile(
      'bob',
      source(async (c) => {
        context = c
        return { quota: { limit: 1000, used: 812.5 }, leftovers: ['tache-vide'] }
      })
    )
    const { quota, deleteSessions } = reader([bob, profile('opencode')])
    const seen: AgentQuota[][] = []
    quota.subscribe((quotas) => seen.push(quotas))
    await quota.refresh()
    expect(context?.cwd).toMatch(ON_WINDOWS ? /quota-[^\\]+\\bob$/ : /quota-[^/]+\/bob$/)
    expect(context?.timeoutMs).toBe(READ_TIMEOUT_MS)
    expect(context?.env).toMatchObject({ HOME: '/maison', PROFIL: 'bob', BOB_API_KEY: 'cle' })
    expect(deleteSessions).toHaveBeenCalledWith(bob, context?.cwd, ['tache-vide'])
    const expected: AgentQuota = {
      profileId: 'bob',
      profileLabel: 'IBM Bob',
      currency: 'bobcoins',
      limit: 1000,
      used: 812.5,
      readAt: 1000
    }
    expect(quota.list()).toEqual([expected])
    expect(seen).toEqual([[expected]])
  })

  it('échec : sessions supprimées quand même, lecture précédente gardée', async () => {
    let fail = false
    const bob = profile(
      'bob',
      source(async () =>
        fail
          ? { leftovers: ['autre-vide'], problem: 'pas de chiffres' }
          : { quota: { limit: null, used: 3 }, leftovers: [] }
      )
    )
    const { quota, deleteSessions } = reader([bob])
    await quota.refresh()
    fail = true
    await quota.refresh('bob')
    expect(deleteSessions).toHaveBeenCalledTimes(1)
    expect(deleteSessions).toHaveBeenCalledWith(bob, expect.any(String), ['autre-vide'])
    expect(quota.list()).toMatchObject([{ limit: null, used: 3 }])
  })

  it('agent absent ou sans quota : rien ; deux demandes à la fois : une seule lecture', async () => {
    const read = vi.fn(
      () =>
        new Promise<QuotaReading>((resolve) =>
          setTimeout(() => resolve({ quota: { limit: 50, used: 1 }, leftovers: [] }), 10)
        )
    )
    const absent = reader([profile('bob', source(read))], { available: () => false })
    await absent.quota.refresh()
    expect(read).not.toHaveBeenCalled()
    const { quota } = reader([profile('bob', source(read)), profile('opencode')])
    await Promise.all([quota.refresh(), quota.refresh('bob')])
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('adaptateur en erreur : quota inconnu, rien ne casse', async () => {
    const { quota } = reader([
      profile(
        'bob',
        source(async () => {
          throw new Error('bob introuvable')
        })
      )
    ])
    await expect(quota.refresh()).resolves.toBeUndefined()
    expect(quota.list()).toEqual([])
  })
})

/**
 * Faux `bob chat` dans un pseudo-terminal : `connected` montre le panneau de `/status`, sinon un
 * écran de connexion qui n'y arrive jamais. Retient le dossier et les arguments de chaque lancement.
 */
function fakeBob(state: { connected: boolean }) {
  const runs: { cwd: string | undefined; args: string[] }[] = []
  const spawnPty: SpawnPty = (_command, args, options) => {
    runs.push({ cwd: options.cwd, args })
    let onData: (data: string) => void = () => {}
    let typed = ''
    const pty: Pty = {
      pid: 1,
      process: 'bob',
      onData: (listener) => {
        onData = listener
        setTimeout(() => onData(state.connected ? 'Bob Shell\r\n> ' : 'Please sign in'), 5)
      },
      onExit: () => {},
      write: (data) => {
        typed += data
        if (state.connected && typed.endsWith('/status\r')) {
          onData('\r\nMonthly Budget: 300.00\r\nMonthly Usage: 12.34\r\n')
        }
      },
      resize: () => {},
      kill: () => {}
    }
    return pty
  }
  return { spawnPty, runs }
}

const timings = { quietMs: 20, retypeMs: 200, pollMs: 5, enterDelayMs: 5 }

function bobReader(statusDir: string, spawnPty: SpawnPty, clock: { now: number }) {
  const bob = profile('bob', bobStatusQuota({ dbPath: '/nulle/part/bob.db', timings }))
  const options: QuotaReaderOptions = {
    profiles: [bob],
    statusDir,
    spawnPty,
    env: () => ({}),
    isAvailable: () => true,
    credentials: () => Promise.resolve({}),
    deleteSessions: async () => {},
    timeoutMs: 300,
    now: () => clock.now
  }
  return new QuotaReader(options)
}

describe('quota : un seul dossier, pas d’attente au lancement (D6, D11)', () => {
  it('dossier stable, propre à Bobine, hors des données de l’app', () => {
    expect(quotaStatusDir('/Users/moi', {}, 'darwin')).toBe(
      '/Users/moi/Library/Caches/Bobine/agent-status'
    )
    expect(quotaStatusDir('/home/moi', {}, 'linux')).toBe('/home/moi/.cache/bobine/agent-status')
    expect(quotaStatusDir('/home/moi', { XDG_CACHE_HOME: '/c' }, 'linux')).toBe(
      '/c/bobine/agent-status'
    )
    expect(quotaStatusDir('C:\\Users\\moi', {}, 'win32')).toBe(
      'C:\\Users\\moi\\AppData\\Local\\Bobine\\agent-status'
    )
    expect(READ_TIMEOUT_MS).toBeLessThanOrEqual(20_000)
  })

  it('deux profils de Bobine (temporaires compris) : le même dossier, avec `--trust`', async () => {
    const statusDir = quotaStatusDir(mkdtempSync(join(tmpdir(), 'maison-')), {}, 'darwin')
    const fake = fakeBob({ connected: true })
    const clock = { now: 1000 }
    // Deux lancements, deux profils (données de l'app différentes) : un seul dossier de lecture.
    await bobReader(statusDir, fake.spawnPty, clock).agentReady('bob')
    await bobReader(statusDir, fake.spawnPty, clock).agentReady('bob')
    expect(fake.runs).toHaveLength(2)
    expect(new Set(fake.runs.map((r) => r.cwd))).toEqual(new Set([join(statusDir, 'bob')]))
    expect(fake.runs[0]?.args).toContain('--trust')
  })

  it('Bob pas connecté : un essai court, quota inconnu, rien d’autre écrit (fiche 242)', async () => {
    const statusDir = mkdtempSync(join(tmpdir(), 'quota-echec-'))
    const state = { connected: false }
    const fake = fakeBob(state)
    const clock = { now: 1000 }
    const first = bobReader(statusDir, fake.spawnPty, clock)
    // Un essai court : arrêté au délai de 300 ms, ce que dit la raison écrite au journal (« … après 300 ms » ; au délai
    // par défaut, elle dirait 20000 ms). Pas de borne en temps écoulé, qui s'étire sous la charge
    // (chasse 1.4).
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {})
    try {
      await first.refresh('bob')
      expect(warn.mock.calls.map((c) => String(c[0]))).toContainEqual(
        expect.stringMatching(/ après 300 ms$/)
      )
    } finally {
      warn.mockRestore()
    }
    expect(first.list()).toEqual([])
    expect(fake.runs).toHaveLength(1)
    // Plus de pause de 12 h (D11) : aucune lecture ne se fait d'office au lancement.
    expect(readdirSync(statusDir)).toEqual(['bob'])

    // Relecture demandée : elle passe ; connecté, le quota est lu.
    state.connected = true
    await first.refresh('bob')
    expect(fake.runs).toHaveLength(2)
    expect(first.list()).toMatchObject([{ limit: 300, used: 12.34 }])
  })
})

describe('quota : lu pour l’agent qui sert, jamais d’office (fiche 242, D17)', () => {
  it('rien n’est lu tant qu’aucun agent ne s’est montré prêt ni qu’on ne l’a demandé', async () => {
    const read = vi.fn(async () => ({ leftovers: [], quota: { limit: 50, used: 1 } }))
    const { quota } = reader([profile('bob', source(read)), profile('opencode')])
    // OpenCode est l'agent utilisé : prêt, il n'a pas de quota ; Bob, seulement installé, n'est
    // pas lu (recette du 2026-11-17 : session créée puis supprimée dans le vrai `~/.bob`).
    await quota.agentReady('opencode')
    expect(read).not.toHaveBeenCalled()
    await quota.agentReady('bob')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('fichier de pause d’une version précédente : ignoré, l’agent prêt est lu', async () => {
    const statusDir = mkdtempSync(join(tmpdir(), 'quota-pause-'))
    writeFileSync(join(statusDir, 'bob.pause.json'), JSON.stringify({ until: 9e15 }))
    const fake = fakeBob({ connected: true })
    const quota = bobReader(statusDir, fake.spawnPty, { now: 1000 })
    await quota.agentReady('bob')
    expect(fake.runs).toHaveLength(1)
    expect(quota.list()).toMatchObject([{ limit: 300 }])
  })
})

describe('quota : relu quand l’agent se montre prêt (fiche 205, recette 0.11.1)', () => {
  it('prêt mais pas encore connecté, connecté ensuite par SSO : lu à la session suivante', async () => {
    const statusDir = mkdtempSync(join(tmpdir(), 'quota-pret-'))
    const state = { connected: false }
    const fake = fakeBob(state)
    const clock = { now: 1000 }
    const quota = bobReader(statusDir, fake.spawnPty, clock)
    await quota.agentReady('bob')
    expect(fake.runs).toHaveLength(1)
    expect(quota.list()).toEqual([])

    // Session ouverte juste après l'échec (toujours déconnecté) : pas de nouvel essai aussitôt.
    clock.now += 60_000
    await quota.agentReady('bob')
    expect(fake.runs).toHaveLength(1)

    // Connexion par SSO, puis une session s'ouvre : relu.
    state.connected = true
    clock.now += RETRY_WHEN_READY_MS
    await quota.agentReady('bob')
    expect(fake.runs).toHaveLength(2)
    expect(quota.list()).toMatchObject([{ limit: 300, used: 12.34 }])

    // Quota connu : les sessions suivantes ne relancent rien.
    clock.now += 2 * RETRY_WHEN_READY_MS
    await quota.agentReady('bob')
    expect(fake.runs).toHaveLength(2)
  })

  it('agent inconnu, sans quota ou absent : rien', async () => {
    const fake = fakeBob({ connected: true })
    const next = bobReader(mkdtempSync(join(tmpdir(), 'quota-pret-')), fake.spawnPty, { now: 1 })
    await next.agentReady('opencode')
    await next.agentReady('inconnu')
    expect(fake.runs).toHaveLength(0)

    const { quota } = reader(
      [
        profile(
          'bob',
          source(async () => ({ leftovers: [] }))
        )
      ],
      {
        available: () => false
      }
    )
    await expect(quota.agentReady('bob')).resolves.toBeUndefined()
  })
})

describe('quota : ce qui dit l’agent prêt (fiche 205)', () => {
  const snapshot = (status: string) => ({ status }) as AgentSnapshot

  it('conversation dont l’agent passe « prêt » : son profil ; autres évènements : rien', () => {
    const agentReady = vi.fn()
    const bob = profile('bob')
    const { event } = quotaOnReady({ agentReady }, (id) => (id === 'c1' ? bob : undefined))
    const status = (conversationId: string, value: string) =>
      event?.({
        conversationId,
        event: { type: 'status', snapshot: snapshot(value) }
      } as ConversationEvent)
    status('c1', 'starting')
    status('c1', 'needs-action')
    status('perdue', 'ready')
    expect(agentReady).not.toHaveBeenCalled()
    status('c1', 'ready')
    expect(agentReady).toHaveBeenCalledWith('bob')
  })

  it('diagnostic : seulement quand une session d’essai a été ouverte', () => {
    const agentReady = vi.fn()
    quotaAfterCheck({ agentReady }, 'bob', { snapshot: snapshot('ready'), session: 'skipped' })
    quotaAfterCheck({ agentReady }, 'bob', { snapshot: snapshot('ready') })
    quotaAfterCheck({ agentReady }, 'bob', {
      snapshot: snapshot('needs-action'),
      session: 'deleted'
    })
    expect(agentReady).not.toHaveBeenCalled()
    quotaAfterCheck({ agentReady }, 'bob', { snapshot: snapshot('ready'), session: 'deleted' })
    expect(agentReady).toHaveBeenCalledWith('bob')
  })
})

describe('quota : l’app quitte pendant une lecture (fiche 208)', () => {
  it('lecture en cours : `bob chat` fermé tout de suite, rien écrit ni lancé après', async () => {
    const statusDir = mkdtempSync(join(tmpdir(), 'quota-'))
    let killed = 0
    let spawned = 0
    // `bob chat` qui démarre et n'arrive jamais aux chiffres (pas connecté, lent).
    const spawnPty: SpawnPty = () => {
      spawned++
      return {
        pid: 1,
        process: 'bob',
        onData: () => {},
        onExit: () => {},
        write: () => {},
        resize: () => {},
        kill: () => void killed++
      }
    }
    const deleteSessions = vi.fn(async () => {})
    const bob = profile('bob', bobStatusQuota({ dbPath: '/nulle/part/bob.db', timings }))
    const quota = new QuotaReader({
      profiles: [bob],
      statusDir,
      spawnPty,
      env: () => ({}),
      isAvailable: () => true,
      credentials: () => Promise.resolve({}),
      deleteSessions,
      timeoutMs: 60_000
    })
    const listener = vi.fn()
    quota.subscribe(listener)
    // Horloge figée dès le départ (la lecture ne fait aucune entrée-sortie réelle ici) : après
    // l'arrêt, la lecture est rendue sans qu'aucun minuteur ne tourne, ni son délai (60 s) ni une
    // attente ajoutée — ce que la charge de la machine ne peut pas étirer (chasse 1.4, fiche 326).
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']
    })
    try {
      let settled = false
      const reading = quota.refresh().then(() => (settled = true))
      // Attente du lancement sans `vi.waitFor`, qui avancerait l'horloge factice.
      while (spawned === 0) await new Promise((resolve) => setImmediate(resolve))
      expect(settled).toBe(false)
      quota.stop()
      // Les seules microtâches : `setImmediate` (réel) passe après elles toutes.
      await new Promise((resolve) => setImmediate(resolve))
      expect(settled).toBe(true)
      await reading
    } finally {
      vi.useRealTimers()
    }
    expect(killed).toBe(1)
    expect(deleteSessions).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
    // Plus de lecture ensuite, ni demandée ni « agent prêt ».
    await quota.refresh('bob')
    await quota.agentReady('bob')
    expect(spawned).toBe(1)
  })

  it('l’adaptateur rend sa lecture après l’arrêt : ni suppression de sessions ni quota', async () => {
    let release: ((reading: QuotaReading) => void) | undefined
    const bob = profile(
      'bob',
      source(() => new Promise<QuotaReading>((resolve) => (release = resolve)))
    )
    const { quota, deleteSessions } = reader([bob])
    const reading = quota.refresh()
    await vi.waitFor(() => expect(release).toBeDefined())
    quota.stop()
    release?.({ quota: { limit: 10, used: 1 }, leftovers: ['tache-vide'] })
    await reading
    expect(deleteSessions).not.toHaveBeenCalled()
    expect(quota.list()).toEqual([])
  })
})

describe('quota : le dernier lu montré dès le lancement (fiche 282)', () => {
  // 24 novembre 2026, 18 h (heure locale) : le mois en cours est novembre.
  const now = new Date(2026, 10, 24, 18).getTime()
  const saved = (change: Record<string, unknown> = {}) => ({
    profileId: 'bob',
    profileLabel: 'ancien nom',
    currency: 'autre',
    limit: 50,
    used: 41.95,
    readAt: new Date(2026, 10, 23, 9, 30).getTime(),
    ...change
  })

  it('gardé au lancement, puis relu quand l’agent est prêt et enregistré', async () => {
    const memory = { load: vi.fn(() => [saved()]), save: vi.fn() }
    const read = vi.fn(async () => ({ quota: { limit: 50, used: 42.1 }, leftovers: [] }))
    const quota = new QuotaReader({
      profiles: [profile('bob', source(read))],
      statusDir: mkdtempSync(join(tmpdir(), 'quota-garde-')),
      spawnPty: () => {
        throw new Error('pas de terminal dans ces essais')
      },
      env: () => ({}),
      isAvailable: () => true,
      credentials: () => Promise.resolve({}),
      deleteSessions: async () => {},
      now: () => now,
      memory
    })
    // Dès le lancement, sans rien lancer : le dernier relevé, au nom et dans l'unité du profil.
    expect(read).not.toHaveBeenCalled()
    expect(quota.list()).toEqual([
      {
        profileId: 'bob',
        profileLabel: 'IBM Bob',
        currency: 'bobcoins',
        limit: 50,
        used: 41.95,
        readAt: new Date(2026, 10, 23, 9, 30).getTime()
      }
    ])
    // Un quota retrouvé ne remplace pas la lecture de ce lancement.
    await quota.agentReady('bob')
    expect(read).toHaveBeenCalledTimes(1)
    const fresh = { profileId: 'bob', limit: 50, used: 42.1, readAt: now }
    expect(quota.list()).toMatchObject([fresh])
    expect(memory.save).toHaveBeenCalledWith([expect.objectContaining(fresh)])
    // Lu dans ce lancement : la session suivante ne relance rien.
    await quota.agentReady('bob')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('écarte ce qui ne vaut plus : mois d’avant, agent absent ou sans quota, valeurs douteuses', () => {
    const bob = profile(
      'bob',
      source(async () => ({ leftovers: [] }))
    )
    const keep = (items: unknown, available = true) =>
      rememberedQuotas(items, [bob, profile('opencode')], () => available, now)
    expect(keep([saved()])).toHaveLength(1)
    expect(keep([saved({ limit: null })])).toMatchObject([{ limit: null }])
    expect(keep([saved({ readAt: new Date(2026, 9, 31, 23, 59).getTime() })])).toEqual([])
    expect(keep([saved({ readAt: new Date(2025, 10, 24).getTime() })])).toEqual([])
    expect(keep([saved({ readAt: now + 60_000 })])).toEqual([])
    expect(keep([saved()], false)).toEqual([])
    expect(keep([saved({ profileId: 'opencode' })])).toEqual([])
    expect(keep([saved({ profileId: 'inconnu' })])).toEqual([])
    expect(keep([saved({ used: -1 })])).toEqual([])
    expect(keep([saved({ used: '12' })])).toEqual([])
    expect(keep([saved({ limit: 'illimité' })])).toEqual([])
    expect(keep([null, 3, 'bob'])).toEqual([])
    expect(keep({ bob: saved() })).toEqual([])
    expect(keep(undefined)).toEqual([])
  })

  it('fichier : relu tel qu’écrit ; absent ou abîmé, rien ; profil en lecture seule, pas écrit', () => {
    const dir = mkdtempSync(join(tmpdir(), 'quota-fichier-'))
    const file = join(dir, 'agent-quotas.json')
    const memory = quotaMemoryFile(file)
    expect(memory.load()).toBeUndefined()
    const quotas: AgentQuota[] = [
      {
        profileId: 'bob',
        profileLabel: 'IBM Bob',
        currency: 'bobcoins',
        limit: 50,
        used: 1,
        readAt: 2
      }
    ]
    memory.save(quotas)
    expect(memory.load()).toEqual(quotas)
    expect(readdirSync(dir)).toEqual(['agent-quotas.json'])
    writeFileSync(file, '{ pas du json')
    expect(memory.load()).toBeUndefined()

    const other = join(dir, 'lecture-seule.json')
    quotaMemoryFile(other, () => true).save(quotas)
    expect(existsSync(other)).toBe(false)
    expect(readFileSync(file, 'utf8')).toBe('{ pas du json')
  })
})
