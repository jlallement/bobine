import { describe, expect, it, vi } from 'vitest'
import {
  BootFailure,
  bootTimeoutFromEnv,
  DeviceBootQueue,
  lastUsefulLine
} from './device-boot-queue'

/** Un démarrage piloté par l'essai : `ready()`, `fail()`, ou arrêté par son signal. */
function controllable() {
  let resolve: () => void = () => {}
  let reject: (e: unknown) => void = () => {}
  let signal: AbortSignal | undefined
  const run = (s: AbortSignal) =>
    new Promise<void>((ok, ko) => {
      signal = s
      resolve = ok
      reject = ko
      s.addEventListener('abort', () => ko(new Error('aborted')))
    })
  return {
    run,
    ready: () => resolve(),
    fail: (e: unknown) => reject(e),
    aborted: () => signal?.aborted ?? false
  }
}

const stopper = (possible = true) => ({ possible: () => possible, stop: vi.fn(async () => {}) })

function setup(options: { timeoutMs?: number } = {}) {
  const changes: string[][] = []
  let clock = 1000
  const queue = new DeviceBootQueue({
    changed: (ids) => changes.push(ids),
    timeoutMs: options.timeoutMs ?? 10_000,
    now: () => clock
  })
  return { queue, changes, tick: (ms: number) => (clock += ms) }
}

describe('file des démarrages (fiche 324)', () => {
  it('prêt : la conversation est prévenue au début et à la fin, le démarrage disparaît', async () => {
    const { queue, changes } = setup()
    const boot = controllable()
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stopper())
    expect(queue.view('U1', 'c1')).toMatchObject({ origin: 'panel', status: 'booting' })
    boot.ready()
    expect(await queue.wait('U1', 1000)).toBe('ready')
    expect(queue.view('U1', 'c1')).toBeUndefined()
    expect(changes).toEqual([['c1'], ['c1']])
  })

  it('un seul démarrage par appareil : un second demandeur le rejoint', async () => {
    const { queue } = setup()
    const boot = controllable()
    const second = vi.fn(async () => {})
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stopper())
    queue.start('U1', 'iPhone 17', { conversationId: 'c2', origin: 'agent' }, second, stopper())
    expect(second).not.toHaveBeenCalled()
    expect(queue.view('U1', 'c2')?.origin).toBe('agent')
    expect(queue.view('U1', 'c3')?.origin).toBe('outside')
  })

  it('arrêter : seulement le panneau seul demandeur, avant le délai ; permis à tous après', async () => {
    vi.useFakeTimers()
    try {
      const { queue } = setup({ timeoutMs: 5000 })
      const boot = controllable()
      queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stopper())
      expect(queue.canStop('U1', 'c1')).toBe(true)
      queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'agent' }, boot.run, stopper())
      expect(queue.canStop('U1', 'c1')).toBe(false)
      expect(queue.canStop('U1', 'c2')).toBe(false)
      vi.advanceTimersByTime(5000)
      expect(queue.view('U1', 'c2')?.status).toBe('timeout')
      expect(queue.canStop('U1', 'c2')).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('arrêter un démarrage irréalisable (émulateur pas lancé par Bobine) : refusé', async () => {
    const { queue } = setup()
    const boot = controllable()
    const stop = stopper(false)
    queue.start('Pixel', 'Pixel', { conversationId: 'c1', origin: 'panel' }, boot.run, stop)
    expect(queue.canStop('Pixel', 'c1')).toBe(false)
    expect(await queue.stop('Pixel', 'c1')).toBe(false)
    expect(stop.stop).not.toHaveBeenCalled()
  })

  it('arrêté : signal levé, arrêt réel, plus de démarrage, l’attente le dit', async () => {
    const { queue } = setup()
    const boot = controllable()
    const stop = stopper()
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stop)
    const waiting = queue.wait('U1', 1000)
    expect(await queue.stop('U1', 'c1')).toBe(true)
    expect(boot.aborted()).toBe(true)
    expect(stop.stop).toHaveBeenCalledOnce()
    expect(await waiting).toBe('stopped')
    expect(queue.view('U1', 'c1')).toBeUndefined()
  })

  it('échec : gardé avec sa raison, remplacé par le démarrage suivant', async () => {
    const { queue } = setup()
    const boot = controllable()
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stopper())
    boot.fail(
      new BootFailure('disk', { reason: { key: 'deviceStart.reason.disk' }, detail: 'log' })
    )
    expect(await queue.wait('U1', 1000)).toBe('failed')
    expect(queue.view('U1', 'c1')).toMatchObject({
      status: 'failed',
      reason: { key: 'deviceStart.reason.disk' },
      detail: 'log',
      canStop: false
    })
    const again = controllable()
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, again.run, stopper())
    expect(queue.view('U1', 'c1')?.status).toBe('booting')
  })

  it('échec quelconque : dernière ligne utile et sortie complète', async () => {
    const { queue } = setup()
    const boot = controllable()
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stopper())
    boot.fail(new Error('simctl boot : Unable to boot\nlaunchd failed to respond.'))
    await queue.wait('U1', 1000)
    expect(queue.view('U1', 'c1')).toMatchObject({
      said: 'launchd failed to respond.',
      detail: 'simctl boot : Unable to boot\nlaunchd failed to respond.'
    })
  })

  it('attente bornée : « pending » au-delà du budget, sans arrêter le démarrage', async () => {
    const { queue } = setup()
    const boot = controllable()
    queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'agent' }, boot.run, stopper())
    expect(await queue.wait('U1', 10)).toBe('pending')
    expect(queue.active('U1')).toBe(true)
    expect(await queue.wait('nope', 10)).toBe('none')
  })

  it('« Attendre encore » : le délai repart', () => {
    vi.useFakeTimers()
    try {
      const { queue } = setup({ timeoutMs: 1000 })
      const boot = controllable()
      queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stopper())
      vi.advanceTimersByTime(1000)
      expect(queue.view('U1', 'c1')?.status).toBe('timeout')
      queue.waitMore('U1')
      expect(queue.view('U1', 'c1')?.status).toBe('booting')
      vi.advanceTimersByTime(999)
      expect(queue.view('U1', 'c1')?.status).toBe('booting')
      vi.advanceTimersByTime(1)
      expect(queue.view('U1', 'c1')?.status).toBe('timeout')
    } finally {
      vi.useRealTimers()
    }
  })

  it('les démarrages d’une conversation, le plus récent d’abord', () => {
    const { queue, tick } = setup()
    queue.start('A', 'A', { conversationId: 'c1', origin: 'panel' }, controllable().run, stopper())
    tick(10)
    queue.start('B', 'B', { conversationId: 'c1', origin: 'agent' }, controllable().run, stopper())
    queue.start('C', 'C', { conversationId: 'c2', origin: 'panel' }, controllable().run, stopper())
    expect(queue.keysOf('c1')).toEqual(['B', 'A'])
  })

  it('dernière ligne utile : sans les lignes INFO de l’émulateur', () => {
    expect(lastUsefulLine('INFO | a\nERROR | disque plein\nINFO | fin\n')).toBe(
      'ERROR | disque plein'
    )
  })
})

describe('file des démarrages : courses (revue 324-1)', () => {
  it('panneau et agent sur le même échec : chacun reçoit la raison, le panneau la garde', async () => {
    const { queue } = setup()
    const boot = controllable()
    const panel = queue.start(
      'U1',
      'iPhone 17',
      { conversationId: 'a', origin: 'panel' },
      boot.run,
      stopper()
    )
    const agent = queue.start(
      'U1',
      'iPhone 17',
      { conversationId: 'a', origin: 'agent' },
      boot.run,
      stopper()
    )
    const other = queue.start(
      'U1',
      'iPhone 17',
      { conversationId: 'b', origin: 'agent' },
      boot.run,
      stopper()
    )
    boot.fail(new BootFailure('simctl boot : Unable to boot'))
    const results = await Promise.all([panel, agent, other])
    expect(results.map((r) => r.failure?.message)).toEqual([
      'simctl boot : Unable to boot',
      'simctl boot : Unable to boot',
      'simctl boot : Unable to boot'
    ])
    expect(queue.view('U1', 'a')?.status).toBe('failed')
  })

  it('« Arrêter » : un second « Arrêter » est refusé ; l’arrêt réel n’a lieu qu’une fois', async () => {
    const { queue } = setup()
    const boot = controllable()
    let release: () => void = () => {}
    const stop = {
      possible: () => true,
      stop: vi.fn(() => new Promise<void>((resolve) => (release = resolve)))
    }
    void queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stop)
    const first = queue.stop('U1', 'c1')
    expect(queue.canStop('U1', 'c1')).toBe(false)
    expect(await queue.stop('U1', 'c1')).toBe(false)
    release()
    expect(await first).toBe(true)
    expect(stop.stop).toHaveBeenCalledOnce()
  })

  it('demande pendant l’arrêt : attend la fin de l’arrêt, puis un démarrage neuf est lancé', async () => {
    const { queue } = setup()
    const boot = controllable()
    let release: () => void = () => {}
    const stop = { possible: () => true, stop: () => new Promise<void>((r) => (release = r)) }
    void queue.start('U1', 'iPhone 17', { conversationId: 'c1', origin: 'panel' }, boot.run, stop)
    const stopping = queue.stop('U1', 'c1')
    const fresh = controllable()
    const runFresh = vi.fn(fresh.run)
    const again = queue.start(
      'U1',
      'iPhone 17',
      { conversationId: 'c2', origin: 'agent' },
      runFresh,
      stopper()
    )
    await Promise.resolve()
    expect(runFresh).not.toHaveBeenCalled()
    release()
    await stopping
    await vi.waitFor(() => expect(runFresh).toHaveBeenCalledOnce())
    fresh.ready()
    expect((await again).outcome).toBe('ready')
  })
})

describe('délai de « toujours pas prêt » imposé en essai (fiche 324, e2e)', () => {
  it('`BOBINE_BOOT_TIMEOUT_MS` : un entier positif, sinon le délai normal', () => {
    expect(bootTimeoutFromEnv({ BOBINE_BOOT_TIMEOUT_MS: '3000' })).toBe(3000)
    expect(bootTimeoutFromEnv({})).toBeUndefined()
    expect(bootTimeoutFromEnv({ BOBINE_BOOT_TIMEOUT_MS: '0' })).toBeUndefined()
    expect(bootTimeoutFromEnv({ BOBINE_BOOT_TIMEOUT_MS: 'vite' })).toBeUndefined()
    // « ne répond pas » (C10) : `BOBINE_UNRESPONSIVE_MS`, même règle.
    const env = { BOBINE_UNRESPONSIVE_MS: '1500' }
    expect(bootTimeoutFromEnv(env, 'BOBINE_UNRESPONSIVE_MS')).toBe(1500)
    expect(bootTimeoutFromEnv(env)).toBeUndefined()
  })
})

describe('échec oublié pour une conversation seulement (revue 324-inc3, m2)', () => {
  it('c1 démarre un autre appareil : c2, qui avait demandé le même, voit encore l’échec', async () => {
    const changed = vi.fn()
    const queue = new DeviceBootQueue({ changed })
    const fail = async () => {
      throw new BootFailure('boom')
    }
    const stop = { possible: () => true, stop: async () => {} }
    const first = queue.start('A', 'A', { conversationId: 'c1', origin: 'panel' }, fail, stop)
    void queue.start('A', 'A', { conversationId: 'c2', origin: 'agent' }, fail, stop)
    await first
    queue.clearFailedOf('c1', 'B')
    expect(queue.view('A', 'c2')?.status).toBe('failed')
    expect(queue.keysOf('c1')).toEqual([])
    // Plus aucun demandeur : l'échec est oublié.
    queue.clearFailedOf('c2', 'B')
    expect(queue.view('A', 'c2')).toBeUndefined()
  })
})

describe('arrêt borné (revue 324-1b, b3)', () => {
  it('un arrêt qui ne finit jamais ne bloque pas la file au-delà de son délai', async () => {
    const queue = new DeviceBootQueue({ changed: vi.fn(), stopMaxMs: 50 })
    const never = { possible: () => true, stop: () => new Promise<void>(() => {}) }
    const run = (signal: AbortSignal) =>
      new Promise<void>((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('x')))
      )
    void queue.start('A', 'A', { conversationId: 'c1', origin: 'panel' }, run, never)
    expect(await queue.stop('A', 'c1')).toBe(true)
    // La file est libre : un nouveau démarrage part.
    let started = false
    void queue.start(
      'A',
      'A',
      { conversationId: 'c1', origin: 'panel' },
      async () => {
        started = true
      },
      never
    )
    await vi.waitFor(() => expect(started).toBe(true))
  })
})
