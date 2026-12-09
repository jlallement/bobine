import { describe, expect, it } from 'vitest'
import { AVAILABILITY_TTL_MS, SimulatorEngine, type EngineSource } from './engine'
import { FakeDriver } from './fake-driver'

/**
 * Le moteur unique du simulateur iOS (fiche 344, ADR-0093) : créé au besoin, recréé s'il devient
 * disponible.
 */

function bench(initially: boolean) {
  const state = {
    available: initially,
    reason: 'missing' as string | undefined,
    availabilityCalls: 0,
    now: 0
  }
  const created: FakeDriver[] = []
  const source: EngineSource = {
    unavailable: () => (state.availabilityCalls++, state.available ? undefined : state.reason),
    create: () => {
      const driver = new FakeDriver()
      created.push(driver)
      return driver
    }
  }
  const engine = new SimulatorEngine(source, () => state.now)
  return { state, created, engine }
}

describe('moteur du simulateur iOS (fiche 344)', () => {
  it('créé au premier usage seulement, puis toujours le même s’il était disponible', () => {
    const { state, created, engine } = bench(true)
    expect(created).toHaveLength(0)
    const first = engine.current()
    state.now += 10 * AVAILABILITY_TTL_MS
    state.available = false
    expect(engine.current()).toBe(first)
    expect(created).toHaveLength(1)
    // Disponible à la création : sa disponibilité n'est plus jamais relue.
    expect(state.availabilityCalls).toBe(1)
  })

  it('créé indisponible : relu au plus une fois par délai, recréé dès qu’il devient disponible', () => {
    const { state, created, engine } = bench(false)
    const unavailable = engine.current()
    // Dans le délai : ni relecture, ni nouveau moteur.
    state.available = true
    state.now += AVAILABILITY_TTL_MS - 1
    expect(engine.current()).toBe(unavailable)
    expect(state.availabilityCalls).toBe(1)
    // Délai passé : relu, recréé, l'ancien arrêté.
    state.now += 1
    const usable = engine.current()
    expect(usable).not.toBe(unavailable)
    expect(created).toHaveLength(2)
    expect(created[0]?.disposed).toBe(1)
    expect(state.availabilityCalls).toBe(2)
    // Désormais disponible : gardé, plus relu.
    state.now += 10 * AVAILABILITY_TTL_MS
    expect(engine.current()).toBe(usable)
    expect(state.availabilityCalls).toBe(2)
  })

  it('toujours indisponible : le même moteur (qui dit pourquoi), pas un nouveau à chaque délai', () => {
    const { state, created, engine } = bench(false)
    const first = engine.current()
    state.now += AVAILABILITY_TTL_MS
    expect(engine.current()).toBe(first)
    state.now += AVAILABILITY_TTL_MS
    expect(engine.current()).toBe(first)
    expect(created).toHaveLength(1)
    expect(state.availabilityCalls).toBe(3)
  })

  it('toujours indisponible, mais pour une autre raison : recréé, pour dire la bonne (relecture M2)', () => {
    const { state, created, engine } = bench(false)
    const missing = engine.current()
    // L'aide est construite pendant que l'app tourne, mais ce Mac a Xcode 26.
    state.reason = 'needsXcode27'
    state.now += AVAILABILITY_TTL_MS
    const needsXcode27 = engine.current()
    expect(needsXcode27).not.toBe(missing)
    expect(created[0]?.disposed).toBe(1)
    // Même raison au délai suivant : gardé.
    state.now += AVAILABILITY_TTL_MS
    expect(engine.current()).toBe(needsXcode27)
    expect(created).toHaveLength(2)
  })

  it('sortie de l’app : le moteur est arrêté, un usage suivant en crée un neuf', () => {
    const { created, engine } = bench(true)
    engine.current()
    engine.dispose()
    expect(created[0]?.disposed).toBe(1)
    engine.current()
    expect(created).toHaveLength(2)
  })
})
