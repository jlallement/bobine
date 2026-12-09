/**
 * Quel moteur du simulateur iOS sert (fiche 339, ADR-0089) : le choix des Réglages, où
 * « Automatique » (le défaut) veut le moteur natif. Le registre fait déjà retomber sur AXe un moteur
 * indisponible (pas d'Xcode 27, aide absente) ; ici s'ajoute le **repli d'« Automatique »** : un
 * natif disponible qui ne démarre pas cède la place à AXe, une fois, avec une ligne au journal, et
 * n'est plus réessayé avant un changement du réglage ou le prochain lancement de Bobine (pas de
 * relance en boucle). Un moteur choisi à la main n'est jamais remplacé : son échec est dit.
 */
import {
  AUTO_SIMULATOR_DRIVER,
  DEFAULT_SIMULATOR_DRIVER_CHOICE,
  FALLBACK_SIMULATOR_DRIVER,
  type SimulatorDriverChoice,
  type SimulatorDriverId,
  type SimulatorDriversView
} from '@shared/simulator'
import { log } from '../log'
import type { DriverCheck, SimulatorDriver } from './driver'
import type { DriverRegistry } from './drivers'

export class DriverChoice {
  private fellBack: string | undefined
  private readonly registry: DriverRegistry
  private readonly choice: () => SimulatorDriverChoice

  constructor(
    registry: DriverRegistry,
    choice: () => SimulatorDriverChoice = () => DEFAULT_SIMULATOR_DRIVER_CHOICE
  ) {
    this.registry = registry
    this.choice = choice
  }

  /** Moteur voulu maintenant (le registre le remplace par AXe s'il est indisponible). */
  wanted(): SimulatorDriverId {
    const choice = this.choice()
    if (choice !== 'auto') return choice
    return this.fellBack === undefined ? AUTO_SIMULATOR_DRIVER : FALLBACK_SIMULATOR_DRIVER
  }

  /**
   * `driver` n'a pas pu démarrer : en « Automatique », AXe prend le relais (une fois). `true` si
   * le repli vient d'être fait ; `false` hors « Automatique », pour AXe lui-même, ou déjà replié.
   */
  fallBack(driver: SimulatorDriver, reason: string): boolean {
    if (this.choice() !== 'auto' || this.fellBack !== undefined) return false
    if (driver.id === FALLBACK_SIMULATOR_DRIVER) return false
    this.fellBack = reason
    log.warn(
      `Simulateur iOS, moteur « Automatique » : le moteur ${driver.id} n'a pas démarré (${reason}) ; AXe prend le relais jusqu'au prochain lancement de Bobine ou un changement du réglage.`
    )
    return true
  }

  /** « Automatique » a quitté le moteur voulu, qui n'a pas démarré (jusqu'au prochain lancement). */
  fellBackNow(): boolean {
    return this.choice() === 'auto' && this.fellBack !== undefined
  }

  /** Réglage changé à la main : « Automatique » réessaiera le natif, une fois. */
  reset(): void {
    this.fellBack = undefined
  }

  /** Les moteurs pour les Réglages, et celui qu'« Automatique » emploie. */
  view(): SimulatorDriversView {
    const drivers = this.registry.list()
    const preferred = drivers.find((d) => d.id === AUTO_SIMULATOR_DRIVER)
    const usable = this.fellBack === undefined && !!preferred?.available
    return {
      drivers,
      auto: usable ? AUTO_SIMULATOR_DRIVER : FALLBACK_SIMULATOR_DRIVER,
      ...(this.fellBack === undefined ? {} : { autoFellBack: true as const })
    }
  }
}

/** Raison courte d'une vérification ratée, pour le journal. */
export function checkProblem(check: DriverCheck): string {
  if (check.ok) return ''
  return [check.problem, check.detail ?? check.version].filter(Boolean).join(' : ')
}
