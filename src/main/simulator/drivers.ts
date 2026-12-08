/**
 * Registre des moteurs du simulateur iOS (fiche 336). Chaque moteur dit s'il est disponible (et
 * pourquoi pas) et se crée à la demande, une fois. Le moteur choisi dans les Réglages sert s'il est
 * disponible ; sinon AXe, le moteur par défaut, qui doit toujours être inscrit.
 */
import {
  DEFAULT_SIMULATOR_DRIVER,
  SIMULATOR_DRIVERS,
  type SimulatorDriverId,
  type SimulatorDriverInfo,
  type SimulatorDriverReason
} from '@shared/simulator'
import type { SimulatorDriver } from './driver'

export type DriverAvailability =
  { available: true } | { available: false; reason: SimulatorDriverReason }

export interface DriverEntry {
  id: SimulatorDriverId
  beta: boolean
  /** Relu à chaque choix (un moteur peut devenir disponible pendant que l'app tourne). */
  availability: () => DriverAvailability
  /** Appelé une fois, au premier usage du moteur. */
  create: () => SimulatorDriver
}

export class DriverRegistry {
  private readonly entries = new Map<SimulatorDriverId, DriverEntry>()
  private readonly created = new Map<SimulatorDriverId, SimulatorDriver>()

  register(entry: DriverEntry): void {
    if (this.created.has(entry.id)) throw new Error(`Driver ${entry.id} already in use`)
    this.entries.set(entry.id, entry)
  }

  /** Les moteurs connus, dans l'ordre du réglage ; un moteur non inscrit est « pas encore ». */
  list(): SimulatorDriverInfo[] {
    return SIMULATOR_DRIVERS.map((id) => {
      const entry = this.entries.get(id)
      if (!entry)
        return { id, beta: id !== DEFAULT_SIMULATOR_DRIVER, available: false, reason: 'notYet' }
      const availability = entry.availability()
      return {
        id,
        beta: entry.beta,
        available: availability.available,
        ...(availability.available ? {} : { reason: availability.reason })
      }
    })
  }

  /** Le moteur à employer pour le choix `preferred` : lui s'il est disponible, sinon AXe. */
  resolve(preferred: SimulatorDriverId): SimulatorDriver {
    const entry = this.entries.get(preferred)
    const usable = entry && entry.availability().available ? entry : undefined
    const chosen = usable ?? this.entries.get(DEFAULT_SIMULATOR_DRIVER)
    if (!chosen) throw new Error(`No ${DEFAULT_SIMULATOR_DRIVER} simulator driver registered`)
    let driver = this.created.get(chosen.id)
    if (!driver) {
      driver = chosen.create()
      this.created.set(chosen.id, driver)
    }
    return driver
  }

  /** Sortie de l'app : chaque moteur créé arrête ce qu'il a lancé. */
  disposeAll(): void {
    for (const driver of this.created.values()) driver.dispose()
    this.created.clear()
  }
}
