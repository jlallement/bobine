import { describe, expect, it } from 'vitest'
import { FrameKeeper, STREAM_LATENCY_MS } from './stream-capture'

/** Capture servie depuis le flux (fiche 336) : jamais une image d'avant le geste. */

const img = (s: string) => Buffer.from(s)

function clock(start = 1000) {
  let now = start
  const timers: Array<{ at: number; run: () => void }> = []
  return {
    now: () => now,
    schedule: (run: () => void, ms: number) => void timers.push({ at: now + ms, run }),
    advance(ms: number) {
      now += ms
      for (const t of timers.filter((t) => t.at <= now)) {
        timers.splice(timers.indexOf(t), 1)
        t.run()
      }
    }
  }
}

describe('FrameKeeper', () => {
  it('image arrivée après le geste (marge comprise) : servie tout de suite', async () => {
    const c = clock()
    const k = new FrameKeeper()
    k.push(img('a'), 1000)
    k.push(img('b'), 1000 + STREAM_LATENCY_MS + 1)
    expect(String(await k.fresh(1000, c.now, c.schedule))).toBe('b')
    const f = new FrameKeeper()
    for (let t = 0; t <= 200; t += 33) f.push(img(`f${t}`), 1000 + t)
    // Geste fini à 1050 : la première image utilisable est arrivée à ≥ 1110.
    expect(String(await f.fresh(1050, () => 1200, c.schedule))).toBe('f198')
  })

  it('image d’avant le geste : on attend la suivante du flux rapide', async () => {
    const c = clock(1000)
    const k = new FrameKeeper()
    for (let t = 0; t <= 99; t += 33) k.push(img(`old${t}`), 900 + t)
    const pending = k.fresh(1000, c.now, c.schedule)
    k.push(img('trop tôt'), 1030) // dans la marge de latence : refusée
    k.push(img('bonne'), 1070)
    expect(String(await pending)).toBe('bonne')
  })

  it('rien de frais dans le délai : null (capture ordinaire)', async () => {
    const c = clock(1000)
    const k = new FrameKeeper()
    for (let t = 0; t <= 99; t += 33) k.push(img('x'), 900 + t)
    const pending = k.fresh(1000, c.now, c.schedule)
    c.advance(400)
    await expect(pending).resolves.toBeNull()
  })

  it('flux fini pendant l’attente : null ; image trop vieille : null', async () => {
    const c = clock(1000)
    const k = new FrameKeeper()
    for (let t = 0; t <= 99; t += 33) k.push(img('x'), 900 + t)
    const pending = k.fresh(1000, c.now, c.schedule)
    k.end()
    await expect(pending).resolves.toBeNull()
    const old = new FrameKeeper()
    old.push(img('vieille'), 0)
    await expect(old.fresh(-Infinity, () => 5000, c.schedule)).resolves.toBeNull()
  })
})
