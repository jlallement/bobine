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
  /**
   * Relue par les Réglages à chaque affichage ; pour les gestes, gardée `AVAILABILITY_TTL_MS` (un
   * moteur peut devenir disponible pendant que l'app tourne, mais pas à chaque déplacement du doigt).
   */
  availability: () => DriverAvailability
  /** Appelé une fois, au premier usage du moteur. */
  create: () => SimulatorDriver
}

/** Disponibilité d'un moteur gardée pour les gestes (voir `DriverEntry.availability`). */
export const AVAILABILITY_TTL_MS = 10_000

export class DriverRegistry {
  private readonly entries = new Map<SimulatorDriverId, DriverEntry>()
  private readonly created = new Map<SimulatorDriverId, SimulatorDriver>()
  private readonly known = new Map<SimulatorDriverId, { at: number; value: DriverAvailability }>()
  private readonly now: () => number

  constructor(now: () => number = () => performance.now()) {
    this.now = now
  }

  /** Disponibilité lue maintenant, gardée pour `availableNow`. */
  private read(entry: DriverEntry): DriverAvailability {
    const value = entry.availability()
    this.known.set(entry.id, { at: this.now(), value })
    return value
  }

  /** Disponibilité gardée si récente, sinon relue. */
  private availableNow(entry: DriverEntry): boolean {
    const known = this.known.get(entry.id)
    const value =
      known && this.now() - known.at < AVAILABILITY_TTL_MS ? known.value : this.read(entry)
    return value.available
  }

  register(entry: DriverEntry): void {
    if (this.created.has(entry.id)) throw new Error(`Driver ${entry.id} already in use`)
    this.entries.set(entry.id, entry)
    this.known.delete(entry.id)
  }

  /** Les moteurs connus, dans l'ordre du réglage ; un moteur non inscrit est « pas encore ». */
  list(): SimulatorDriverInfo[] {
    return SIMULATOR_DRIVERS.map((id) => {
      const entry = this.entries.get(id)
      if (!entry)
        return { id, beta: id !== DEFAULT_SIMULATOR_DRIVER, available: false, reason: 'notYet' }
      const availability = this.read(entry)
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
    const usable = entry && this.availableNow(entry) ? entry : undefined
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
