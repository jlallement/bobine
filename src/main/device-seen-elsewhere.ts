/**
 * Démarrages vus ailleurs (fiche 324, C10) : un simulateur `Booting` ou un émulateur `offline` que
 * Bobine n'a pas lancé (Xcode, Android Studio, `simctl boot` dans un terminal). On ne connaît pas
 * son vrai début : le temps est compté depuis que Bobine le voit (« depuis au moins… »).
 */
import { BOOT_TIMEOUT_MS, type DeviceBoot } from '@shared/device-boot'

/** Émulateur `offline` hors de la file depuis ce temps : « … ne répond pas » (C10). */
export const UNRESPONSIVE_MS = 60_000

/** Pas revu depuis ce temps : ce n'est plus le même démarrage (revue 324-inc3, m11). */
const FORGET_AFTER_MS = 10_000

interface Seen {
  seenAt: number
  /** Dernière lecture qui l'a vu démarrer. */
  lastSeen: number
  /** Départ du délai de C12 (« Attendre encore » le relance). */
  armedAt: number
}

export class SeenElsewhere {
  private readonly seen = new Map<string, Seen>()
  private readonly now: () => number
  private readonly timeoutMs: number
  private readonly unresponsiveMs: number

  constructor(options: { now?: () => number; timeoutMs?: number; unresponsiveMs?: number } = {}) {
    this.now = options.now ?? Date.now
    this.timeoutMs = options.timeoutMs ?? BOOT_TIMEOUT_MS
    this.unresponsiveMs = options.unresponsiveMs ?? UNRESPONSIVE_MS
  }

  /** Ne garde que les appareils vus en démarrage maintenant ; un autre état efface ce qu'on savait. */
  keep(keys: string[]): void {
    for (const key of [...this.seen.keys()]) if (!keys.includes(key)) this.seen.delete(key)
    const now = this.now()
    for (const key of keys) {
      const seen = this.seen.get(key)
      if (seen && now - seen.lastSeen <= FORGET_AFTER_MS) seen.lastSeen = now
      else this.seen.set(key, { seenAt: now, armedAt: now, lastSeen: now })
    }
  }

  /**
   * Démarrage à montrer. `stoppable` : arrêt réalisable après le délai (iOS : `simctl shutdown`,
   * C12) ; `unresponsive` : Android, `offline` depuis 60 s ou plus hors de la file.
   */
  view(
    key: string,
    name: string,
    options: { stoppable: boolean; unresponsive?: boolean }
  ): DeviceBoot | undefined {
    const seen = this.seen.get(key)
    if (!seen) return undefined
    const timedOut = options.stoppable && this.now() - seen.armedAt >= this.timeoutMs
    return {
      id: key,
      name,
      origin: 'outside',
      seenAt: seen.seenAt,
      status: timedOut ? 'timeout' : 'booting',
      canStop: timedOut,
      ...(options.unresponsive && this.now() - seen.seenAt >= this.unresponsiveMs
        ? { unresponsive: true as const }
        : {})
    }
  }

  /** Délai dépassé (C12) : « Arrêter » est permis à tous. */
  timedOut(key: string): boolean {
    const seen = this.seen.get(key)
    return !!seen && this.now() - seen.armedAt >= this.timeoutMs
  }

  /** « Attendre encore » : le délai repart, le temps vu reste (C12). */
  waitMore(key: string): boolean {
    const seen = this.seen.get(key)
    if (!seen) return false
    seen.armedAt = this.now()
    return true
  }

  forget(key: string): void {
    this.seen.delete(key)
  }
}
