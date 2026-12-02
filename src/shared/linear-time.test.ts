import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { growth, MAX_GROWTH, repeated } from './linear-time.testing'

/** La méthode des essais de durée distingue bien une lecture linéaire d'une quadratique. */
describe('croissance du temps (essais de durée, chasse 1.4)', () => {
  const linear = (text: string) => {
    let sum = 0
    for (let pass = 0; pass < 50; pass++) {
      for (let i = 0; i < text.length; i++) sum += text.charCodeAt(i)
    }
    return sum
  }
  const quadratic = (text: string) => {
    let sum = 0
    for (let i = 0; i < text.length; i++) {
      for (let j = i; j < text.length; j += 32) sum += text.charCodeAt(j)
    }
    return sum
  }

  it('linéaire : sous le seuil', () => {
    expect(growth(repeated('ab'), linear).ratio).toBeLessThan(MAX_GROWTH)
  })

  it('quadratique : au-dessus du seuil', () => {
    const { ratio, largeMs } = growth(repeated('ab'), quadratic)
    expect(largeMs).toBeGreaterThan(2)
    expect(ratio).toBeGreaterThan(MAX_GROWTH)
  }, 30_000)

  it('repeated : la longueur demandée, préfixe compris', () => {
    expect(repeated('ab', 'x ')(7)).toBe('x ababa')
  })
})

/**
 * Horloge processeur à tops, comme sous Linux (runner de la CI, chasse 1.4) : le temps du fil ne
 * bouge que de 4 ms en 4 ms. Une lecture seule y valait souvent 0 ; le nombre de lectures en était
 * déduit trop grand (neuf mille lectures, 47 s sur le runner pour l'essai quadratique). Le même
 * travail borné, et la même distinction entre linéaire et quadratique.
 */
describe('croissance du temps sous une horloge à tops de 4 ms (CI Linux)', () => {
  const TICK_US = 4000
  // `process` de Node, lu sans ses types : `src/shared` est aussi vérifié pour le renderer.
  const node = (
    globalThis as unknown as {
      process: { threadCpuUsage: () => { user: number; system: number } }
    }
  ).process
  const real = node.threadCpuUsage.bind(node)
  beforeEach(() => {
    vi.spyOn(node, 'threadCpuUsage').mockImplementation(() => {
      const usage = real()
      return { user: Math.floor((usage.user + usage.system) / TICK_US) * TICK_US, system: 0 }
    })
  })
  afterEach(() => vi.restoreAllMocks())

  /**
   * Lectures au plus. L'ancienne calibration en faisait toujours 9 004 (500 par mesure, d'une
   * lecture lue 0) ; la nouvelle s'adapte au pas réel de l'horloge, qui l'emporte sur celui simulé
   * quand il est plus grand : environ 2 500 pour 4 ms (macOS, Linux), 5 121 pour les 15,6 ms de
   * Windows (CI Windows, chasse 1.4).
   */
  const MAX_READS = 8000

  const counted = (run: (text: string) => unknown) => {
    const calls = { n: 0 }
    return {
      calls,
      run: (text: string) => {
        calls.n++
        return run(text)
      }
    }
  }

  it('linéaire : sous le seuil, en peu de lectures', () => {
    const { calls, run } = counted((text) => {
      let sum = 0
      for (let pass = 0; pass < 50; pass++) {
        for (let i = 0; i < text.length; i++) sum += text.charCodeAt(i)
      }
      return sum
    })
    expect(growth(repeated('ab'), run).ratio).toBeLessThan(MAX_GROWTH)
    expect(calls.n).toBeLessThan(MAX_READS)
  }, 60_000)

  it('quadratique : au-dessus du seuil, en peu de lectures', () => {
    const { calls, run } = counted((text) => {
      let sum = 0
      for (let i = 0; i < text.length; i++) {
        for (let j = i; j < text.length; j += 32) sum += text.charCodeAt(j)
      }
      return sum
    })
    const { ratio, largeMs } = growth(repeated('ab'), run)
    expect(largeMs).toBeGreaterThan(2)
    expect(ratio).toBeGreaterThan(MAX_GROWTH)
    expect(calls.n).toBeLessThan(MAX_READS)
  }, 60_000)
})
