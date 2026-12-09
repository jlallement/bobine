/**
 * Moteurs du simulateur vus du gestionnaire (fiches 336, 339) : la vue du moteur en service pour
 * l'onglet, et le registre par défaut (AXe seul). Sortis de `simulator-manager.ts` (taille bornée,
 * fiche 089).
 */
import { AxeDriver } from './axe-driver'
import type { SimulatorDriver } from './driver'
import { DriverRegistry } from './drivers'
import type { Run } from './run'

/** Le moteur en service pour l'onglet : version, problème, chemin de son programme. */
export function engineView(driver: SimulatorDriver, version?: string, error?: string) {
  return {
    ...(version ? { version } : {}),
    ...(error ? { error } : {}),
    ...(driver.path ? { path: driver.path } : {})
  }
}

/** Registre par défaut : AXe seul (essais, et l'app avant le choix d'un moteur). */
export function axeOnly(run: Run, binary: string | undefined): DriverRegistry {
  const registry = new DriverRegistry()
  registry.register({
    id: 'axe',
    availability: () => ({ available: true }),
    create: () => new AxeDriver(run, binary)
  })
  return registry
}
