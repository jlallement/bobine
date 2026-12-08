/**
 * Essais communs du contrat `SimulatorDriver` (fiche 336) : chaque moteur les rejoue avec son
 * propre banc (AXe avec un faux `axe`, le faux moteur, le moteur natif de la fiche 337 avec un faux
 * service). Le banc dit ce que l'appareil a reçu du doigt en direct, sous la forme
 * `down x,y` / `move x,y` / `up x,y`, dans l'ordre.
 */
import { describe, expect, it } from 'vitest'
import type { SimulatorDriver } from './driver'

export interface DriverHarness {
  driver: SimulatorDriver
  udid: string
  /** Gestes du doigt en direct reçus par l'appareil, dans l'ordre. */
  touches: () => string[]
  /** L'appui suivant échoue (l'appareil refuse le contact). */
  failNextDown: () => void
  /** Frappes reçues par l'appareil, `usage:modificateurs` (Maj = 1, Option = 2), dans l'ordre. */
  keys: () => string[]
}

export function driverContractSuite(name: string, make: () => DriverHarness): void {
  describe(`contrat SimulatorDriver : ${name}`, () => {
    it('se vérifie, et dit pourquoi quand il ne sert pas', async () => {
      const { driver } = make()
      const check = await driver.check()
      expect(typeof check.ok).toBe('boolean')
      if (check.ok) {
        expect(driver.problemText(check)).toBeUndefined()
        expect(driver.problemForAgent(check)).toBe('')
      } else {
        expect(driver.problemForAgent(check)).not.toBe('')
      }
    })

    it('doigt en direct : sans doigt posé, déplacer et relever ne font rien et ne rejettent pas', async () => {
      const h = make()
      if (!h.driver.liveTouch) return
      expect(() => h.driver.touchMove(h.udid, { x: 5, y: 5 })).not.toThrow()
      await expect(h.driver.touchUp(h.udid, { x: 5, y: 5 })).resolves.toBeUndefined()
      expect(h.touches()).toEqual([])
    })

    it('doigt en direct : appui, déplacements dans l’ordre (le dernier point atteint), relâchement', async () => {
      const h = make()
      if (!h.driver.liveTouch) return
      await h.driver.touchDown(h.udid, { x: 10, y: 10 })
      for (let y = 20; y <= 100; y += 10) h.driver.touchMove(h.udid, { x: 10, y })
      await h.driver.touchUp(h.udid, { x: 10, y: 100 })
      const seen = h.touches()
      expect(seen[0]).toBe('down 10,10')
      expect(seen.at(-1)).toBe('up 10,100')
      const moves = seen.slice(1, -1)
      expect(moves.length).toBeGreaterThan(0)
      expect(moves.every((m) => m.startsWith('move '))).toBe(true)
      // Fondus ou non, les déplacements arrivent dans l'ordre et finissent au dernier point.
      const ys = moves.map((m) => Number(m.split(',')[1]))
      expect([...ys].sort((a, b) => a - b)).toEqual(ys)
      expect(moves.at(-1)).toBe('move 10,100')
    })

    it('doigt en direct : un appui raté rejette, et ce qui suit est ignoré', async () => {
      const h = make()
      if (!h.driver.liveTouch) return
      h.failNextDown()
      await expect(h.driver.touchDown(h.udid, { x: 1, y: 1 })).rejects.toThrow()
      h.driver.touchMove(h.udid, { x: 2, y: 2 })
      await expect(h.driver.touchUp(h.udid, { x: 2, y: 2 })).resolves.toBeUndefined()
      expect(h.touches().filter((t) => !t.startsWith('down'))).toEqual([])
    })

    it('oublier l’appareil relève d’abord son doigt (au dernier point), puis n’envoie plus rien', async () => {
      const h = make()
      if (!h.driver.liveTouch) return
      await h.driver.touchDown(h.udid, { x: 3, y: 3 })
      h.driver.touchMove(h.udid, { x: 3, y: 9 })
      h.driver.forget(h.udid)
      h.driver.touchMove(h.udid, { x: 4, y: 4 })
      await h.driver.touchUp(h.udid, { x: 4, y: 4 })
      await new Promise((r) => setTimeout(r, 30))
      expect(h.touches().at(-1)).toBe('up 3,9')
      expect(h.touches().filter((t) => t.startsWith('up'))).toHaveLength(1)
      expect(h.touches().some((t) => t === 'move 4,4' || t === 'up 4,4')).toBe(false)
    })

    it('frappes traduites (fiche 338) : envoyées dans l’ordre, modificateurs compris', async () => {
      const h = make()
      await h.driver.typeStrokes(h.udid, [])
      expect(h.keys()).toEqual([])
      // AZERTY « Zé1 ê » : Maj+W, é, Maj+&, espace, ^ mort puis e, Option+$.
      await h.driver.typeStrokes(h.udid, [
        { usage: 0x1a, shift: true, option: false },
        { usage: 0x1f, shift: false, option: false },
        { usage: 0x1e, shift: true, option: false },
        { usage: 0x2c, shift: false, option: false },
        { usage: 0x2f, shift: false, option: false },
        { usage: 0x08, shift: false, option: false },
        { usage: 0x30, shift: false, option: true },
        { usage: 0x04, shift: true, option: true }
      ])
      expect(h.keys()).toEqual(['26:1', '31:0', '30:1', '44:0', '47:0', '8:0', '48:2', '4:3'])
    })

    it('reste utilisable après dispose', async () => {
      const h = make()
      h.driver.dispose()
      await expect(h.driver.check()).resolves.toBeDefined()
      if (!h.driver.liveTouch) return
      await h.driver.touchDown(h.udid, { x: 7, y: 7 })
      await h.driver.touchUp(h.udid, { x: 7, y: 7 })
      expect(h.touches().slice(-2)).toEqual(['down 7,7', 'up 7,7'])
    })
  })
}
