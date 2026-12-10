import { describe, expect, it } from 'vitest'
import { OneAtATime } from './one-at-a-time'

const tick = () => new Promise((resolve) => setTimeout(resolve, 1))

describe('une action à la fois par clé (fiche 349)', () => {
  it('enchaîne les actions d’une clé, laisse les autres clés en parallèle, survit à un échec', async () => {
    const queue = new OneAtATime()
    const log: string[] = []
    const step =
      (name: string, fail = false) =>
      async () => {
        log.push(`${name}+`)
        await tick()
        log.push(`${name}-`)
        if (fail) throw new Error(name)
        return name
      }
    const results = await Promise.allSettled([
      queue.run('U1', step('a', true)),
      queue.run('U1', step('b')),
      queue.run('U2', step('c'))
    ])
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled'])
    expect(log.indexOf('a-')).toBeLessThan(log.indexOf('b+'))
    expect(log.indexOf('c+')).toBeLessThan(log.indexOf('a-'))
    await expect(queue.run('U1', async () => 'd')).resolves.toBe('d')
  })
})
