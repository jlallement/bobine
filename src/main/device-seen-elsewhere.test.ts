import { describe, expect, it } from 'vitest'
import { SeenElsewhere } from './device-seen-elsewhere'

describe('démarrages vus ailleurs (fiche 324, C10)', () => {
  it('pas revu depuis plus de 10 s : un nouveau démarrage, compté depuis maintenant (revue 324-inc3, m11)', () => {
    const clock = { t: 0 }
    const seen = new SeenElsewhere({ now: () => clock.t, timeoutMs: 60_000 })
    seen.keep(['PRO'])
    clock.t = 3000
    seen.keep(['PRO'])
    expect(seen.view('PRO', 'iPhone 17 Pro', { stoppable: true })?.seenAt).toBe(0)
    // Démarré puis relancé sans lecture entre-temps : rien ne relie les deux démarrages.
    clock.t = 120_000
    seen.keep(['PRO'])
    expect(seen.view('PRO', 'iPhone 17 Pro', { stoppable: true })).toMatchObject({
      seenAt: 120_000,
      status: 'booting',
      canStop: false
    })
  })
})
