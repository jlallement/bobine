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
 * déduit trop grand (neuf mille lectures, 47 s sur le runner pour l'essai quadratique).
 *
 * Horloge entièrement simulée, temps de calcul compris : chaque lecture de l'horloge avance d'une
 * microseconde, chaque lecture du texte d'un coût fixé (linéaire ou quadratique en sa longueur).
 * L'horloge réelle de la machine n'y entre pas (pas de 15,6 ms sous Windows, charge du runner) :
 * le nombre de lectures est le même partout, et la borne peut être exacte.
 */
describe('croissance du temps sous une horloge simulée à tops de 4 ms (CI Linux)', () => {
  const TICK_US = 4000
  // `process` de Node, lu sans ses types : `src/shared` est aussi vérifié pour le renderer.
  const node = (
    globalThis as unknown as {
      process: { threadCpuUsage: () => { user: number; system: number } }
    }
  ).process
  /** Temps du fil simulé, en microsecondes. */
  let now = 0
  beforeEach(() => {
    now = 0
    vi.spyOn(node, 'threadCpuUsage').mockImplementation(() => {
      now += 1
      return { user: Math.floor(now / TICK_US) * TICK_US, system: 0 }
    })
  })
  afterEach(() => vi.restoreAllMocks())

  /**
   * Lectures au plus. Sous cette horloge simulée, identique sur toute machine : 641 avec la
   * calibration par doublement, 9 004 avec l'ancienne (500 par mesure, d'une lecture lue 0).
   */
  const MAX_READS = 2000

  /** Lecture simulée : `cost(longueur)` microsecondes, comptée. */
  const simulated = (cost: (length: number) => number) => {
    const calls = { n: 0 }
    return {
      calls,
      run: (text: string) => {
        calls.n++
        now += cost(text.length)
      }
    }
  }

  it('linéaire : sous le seuil, en peu de lectures', () => {
    // 4 Ko : 1 ms ; 16 Ko : 4 ms.
    const { calls, run } = simulated((length) => length / 4)
    const { ratio, largeMs } = growth(repeated('ab'), run)
    expect(largeMs).toBeGreaterThan(2)
    expect(ratio).toBeLessThan(MAX_GROWTH)
    expect(calls.n).toBeLessThan(MAX_READS)
  })

  it('quadratique : au-dessus du seuil, en peu de lectures', () => {
    // 4 Ko : 1 ms ; 16 Ko : 16 ms.
    const { calls, run } = simulated((length) => (length * length) / 16_777)
    const { ratio, largeMs } = growth(repeated('ab'), run)
    expect(largeMs).toBeGreaterThan(2)
    expect(ratio).toBeGreaterThan(MAX_GROWTH)
    expect(calls.n).toBeLessThan(MAX_READS)
  })
})
