/**
 * Le moteur du simulateur iOS (fiche 344, ADR-0093) : le moteur natif, seul, sans repli. Il est créé
 * au premier usage. Créé indisponible (pas d'Xcode 27, aide absente), il dit pourquoi par sa
 * vérification (`check`), et il est recréé dès qu'il devient disponible pendant que l'app tourne
 * (Xcode 27 installé, aide construite) : sa disponibilité est relue au plus toutes les
 * `AVAILABILITY_TTL_MS`, jamais à chaque geste. Un moteur créé disponible le reste : ses pannes
 * passent par ses erreurs, dites telles quelles.
 */
import type { SimulatorDriver } from './driver'

/** De quoi créer le moteur, et s'il peut servir sur ce Mac maintenant. */
export interface EngineSource {
  available: () => boolean
  create: () => SimulatorDriver
}

/** Disponibilité d'un moteur créé indisponible, relue au plus une fois par ce délai. */
export const AVAILABILITY_TTL_MS = 10_000

export class SimulatorEngine {
  private driver: SimulatorDriver | undefined
  private createdAvailable = false
  private checkedAt = 0
  private readonly source: EngineSource
  private readonly now: () => number

  constructor(source: EngineSource, now: () => number = () => performance.now()) {
    this.source = source
    this.now = now
  }

  /** Le moteur à employer ; un autre objet qu'avant si l'indisponible est devenu disponible. */
  current(): SimulatorDriver {
    const driver = this.driver
    if (driver && (this.createdAvailable || this.now() - this.checkedAt < AVAILABILITY_TTL_MS))
      return driver
    const available = this.source.available()
    this.checkedAt = this.now()
    if (driver && !available) return driver
    // L'ancien moteur, créé indisponible, n'a rien lancé ; il est quand même arrêté proprement.
    driver?.dispose()
    this.driver = this.source.create()
    this.createdAvailable = available
    return this.driver
  }

  /** Sortie de l'app : le moteur arrête ce qu'il a lancé. */
  dispose(): void {
    this.driver?.dispose()
    this.driver = undefined
  }
}

/** Un moteur donné, toujours le même (essais). */
export function fixedEngine(driver: SimulatorDriver): SimulatorEngine {
  return new SimulatorEngine({ available: () => true, create: () => driver })
}
