import { describe, expect, it } from 'vitest'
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
