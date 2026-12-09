/**
 * Essais communs du contrat `SimulatorDriver` (fiche 336) : chaque moteur les rejoue avec son
 * propre banc (le faux moteur, le moteur natif de la fiche 337 avec un faux service ; AXe, retiré
 * par la fiche 344, les rejouait aussi). Le banc dit ce que l'appareil a reçu du doigt en direct, sous la forme
 * `down x,y` / `move x,y` / `up x,y`, dans l'ordre.
 */
import { describe, expect, it } from 'vitest'
import type { SimulatorDriver, UiElement } from './driver'

export interface DriverHarness {
  driver: SimulatorDriver
  udid: string
  /** Gestes du doigt en direct reçus par l'appareil, dans l'ordre. */
  touches: () => string[]
  /** L'appui suivant échoue (l'appareil refuse le contact). */
  failNextDown: () => void
  /** Frappes reçues par l'appareil, `usage:modificateurs` (Maj = 1, Option = 2), dans l'ordre. */
  keys: () => string[]
  /**
   * Banc qui sait simuler l'accessibilité (fiche 340 ; capacité `screen` de la suite) : ce que
   * l'appareil montre à la lecture de l'écran, les touchers brefs qu'il reçoit (`tap x,y`), et une
   * lecture que l'appareil refuse (accessibilité qui démarre encore, écran qui change).
   */
  screen?: {
    show: (roots: UiElement[]) => void
    taps: () => string[]
    refuse: (reason: 'starting' | 'screen-changed' | undefined) => void
  }
  /** Banc qui sait enregistrer (fiche 342 ; capacité `recording`) : un chemin neuf à chaque appel. */
  recordingPath?: () => string
}

/** Ce que le banc sait simuler, dit avant les essais (`it.skipIf`). */
export interface DriverCapabilities {
  /** Lecture de l'écran et toucher par libellé (`DriverHarness.screen`). */
  screen?: boolean
  /** Enregistrement vidéo (`SimulatorDriver.record`, `DriverHarness.recordingPath`), fiche 342. */
  recording?: boolean
}

function recordingOf(h: DriverHarness) {
  const record = h.driver.record?.bind(h.driver)
  if (!record || !h.recordingPath)
    throw new Error('banc sans enregistrement alors que la capacité est déclarée')
  return { record, path: h.recordingPath }
}

const SCREEN: UiElement[] = [
  {
    type: 'Application',
    role: 'AXApplication',
    AXLabel: 'Démo',
    frame: { x: 0, y: 0, width: 402, height: 874 },
    children: [
      {
        type: 'Button',
        role: 'AXButton',
        AXLabel: 'Valider',
        AXUniqueId: 'valider',
        enabled: true,
        frame: { x: 100, y: 700, width: 200, height: 50 }
      }
    ]
  }
]

function screenOf(h: DriverHarness): NonNullable<DriverHarness['screen']> {
  if (!h.screen) throw new Error('banc sans `screen` alors que la capacité est déclarée')
  return h.screen
}

const element = (label: string, x: number, y: number): UiElement => ({
  type: 'Button',
  role: 'AXButton',
  AXLabel: label,
  frame: { x, y, width: 100, height: 40 }
})

export function driverContractSuite(
  name: string,
  make: () => DriverHarness,
  capabilities: DriverCapabilities = {}
): void {
  const noScreen = !capabilities.screen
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
      // Un geste neuf passe derrière tout ce que le moteur avait en file : quand il est fini, tout
      // ce qui précède est arrivé (sans pause d'une durée supposée suffisante).
      await h.driver.touchDown(h.udid, { x: 7, y: 7 })
      await h.driver.touchUp(h.udid, { x: 7, y: 7 })
      const touches = h.touches()
      expect(touches.slice(-2)).toEqual(['down 7,7', 'up 7,7'])
      const before = touches.slice(0, -2)
      expect(before.at(-1)).toBe('up 3,9')
      expect(before.filter((t) => t.startsWith('up'))).toHaveLength(1)
      expect(touches.some((t) => t === 'move 4,4' || t === 'up 4,4')).toBe(false)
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

    it.skipIf(noScreen)(
      'lecture de l’écran : l’arbre de l’appareil, la racine au cadre de l’écran entier',
      async () => {
        const h = make()
        screenOf(h).show(SCREEN)
        const roots = await h.driver.describe(h.udid)
        expect(roots[0]?.frame).toEqual({ x: 0, y: 0, width: 402, height: 874 })
        expect(roots[0]?.children?.[0]).toMatchObject({
          AXLabel: 'Valider',
          AXUniqueId: 'valider',
          frame: { x: 100, y: 700, width: 200, height: 50 }
        })
      }
    )

    it.skipIf(noScreen)(
      'toucher par libellé : au centre de l’élément ; libellé absent : refus, rien de touché',
      async () => {
        const h = make()
        const screen = screenOf(h)
        screen.show(SCREEN)
        await h.driver.tapLabel(h.udid, 'Valider')
        expect(screen.taps()).toEqual(['tap 200,725'])
        await expect(h.driver.tapLabel(h.udid, 'Annuler')).rejects.toThrow(
          /No element labelled "Annuler".*ios_describe/
        )
        expect(screen.taps()).toEqual(['tap 200,725'])
      }
    )

    it.skipIf(noScreen)(
      'toucher par libellé : plusieurs éléments visibles → refus avec leur nombre, rien de touché',
      async () => {
        const h = make()
        const screen = screenOf(h)
        const [root] = SCREEN
        screen.show([{ ...root, children: [element('OK', 10, 100), element('OK', 10, 300)] }])
        await expect(h.driver.tapLabel(h.udid, 'OK')).rejects.toThrow(
          /2 visible elements are labelled "OK".*ios_tap/
        )
        expect(screen.taps()).toEqual([])
      }
    )

    it.skipIf(noScreen)(
      'toucher par libellé : élément hors écran → refus qui dit de faire défiler, rien de touché',
      async () => {
        const h = make()
        const screen = screenOf(h)
        const [root] = SCREEN
        // Le premier est sous l'écran (liste) : seul compte celui dont le centre est dans l'écran.
        screen.show([{ ...root, children: [element('Plus bas', 10, 1200)] }])
        await expect(h.driver.tapLabel(h.udid, 'Plus bas')).rejects.toThrow(/off screen.*ios_swipe/)
        screen.show([{ ...root, children: [element('Ici', 10, 1200), element('Ici', 10, 500)] }])
        await h.driver.tapLabel(h.udid, 'Ici')
        expect(screen.taps()).toEqual(['tap 60,520'])
      }
    )

    it.skipIf(noScreen)(
      'lecture refusée par l’appareil : l’agent est prévenu et relit, rien n’est touché',
      async () => {
        const h = make()
        const screen = screenOf(h)
        screen.show(SCREEN)
        screen.refuse('starting')
        await expect(h.driver.describe(h.udid)).rejects.toThrow(
          /still starting.*ios_describe again/
        )
        screen.refuse('screen-changed')
        await expect(h.driver.describe(h.udid)).rejects.toThrow(
          /screen changed.*ios_describe again/
        )
        await expect(h.driver.tapLabel(h.udid, 'Valider')).rejects.toThrow(/screen changed/)
        expect(screen.taps()).toEqual([])
        screen.refuse(undefined)
        await expect(h.driver.describe(h.udid)).resolves.toHaveLength(1)
      }
    )

    it('enregistrement : la capacité déclarée par le banc est celle du moteur', () => {
      const h = make()
      expect(typeof h.driver.record === 'function').toBe(!!capabilities.recording)
    })

    it.skipIf(!capabilities.recording)(
      'enregistrement : démarrer puis arrêter rend le fichier demandé, une fois',
      async () => {
        const h = make()
        const { record, path } = recordingOf(h)
        const file = path()
        const recording = await record(h.udid, { path: file, maxSeconds: 30 })
        recording.stop()
        const result = await recording.done
        expect(result.path).toBe(file)
        expect(result.ending).toBe('stopped')
        expect(result.durationMs).toBeGreaterThan(0)
        // Un second arrêt ne change rien.
        recording.stop()
        await expect(recording.done).resolves.toBe(result)
      }
    )

    it.skipIf(!capabilities.recording)(
      'enregistrement : un seul à la fois par appareil ; un autre possible après',
      async () => {
        const h = make()
        const { record, path } = recordingOf(h)
        const first = await record(h.udid, { path: path(), maxSeconds: 30 })
        await expect(record(h.udid, { path: path(), maxSeconds: 30 })).rejects.toThrow(
          /already in progress/
        )
        first.stop()
        await first.done
        const second = await record(h.udid, { path: path(), maxSeconds: 30 })
        second.stop()
        await expect(second.done).resolves.toMatchObject({ ending: 'stopped' })
      }
    )

    it.skipIf(!capabilities.recording)(
      'enregistrement : deux départs au même instant, un seul passe',
      async () => {
        const h = make()
        const { record, path } = recordingOf(h)
        const results = await Promise.allSettled([
          record(h.udid, { path: path(), maxSeconds: 30 }),
          record(h.udid, { path: path(), maxSeconds: 30 })
        ])
        const started = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
        expect(started).toHaveLength(1)
        expect(results.find((r) => r.status === 'rejected')).toMatchObject({
          reason: expect.objectContaining({ message: expect.stringMatching(/already in progress/) })
        })
        started[0]?.stop()
        await expect(started[0]?.done).resolves.toMatchObject({ ending: 'stopped' })
      }
    )

    it.skipIf(!capabilities.recording)(
      'enregistrement : oublier l’appareil le finit (jamais d’attente sans fin)',
      async () => {
        const h = make()
        const { record, path } = recordingOf(h)
        const recording = await record(h.udid, { path: path(), maxSeconds: 30 })
        h.driver.forget(h.udid)
        await expect(recording.done).resolves.toMatchObject({ ending: 'stopped' })
      }
    )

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
