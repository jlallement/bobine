/**
 * Raisons reconnues d'un émulateur qui sort avant d'être prêt (fiche 324, C14). Chaque motif vient
 * d'une sortie **relevée sur une vraie machine**, gardée dans l'essai : une raison non relevée n'est
 * pas reconnue (l'onglet dit alors « L'émulateur a répondu : » et sa dernière ligne utile).
 */
import type { DeviceBoot } from '@shared/device-boot'

interface KnownFailure {
  pattern: RegExp
  reason: (match: RegExpExecArray) => NonNullable<DeviceBoot['reason']>
}

/** À compléter à l'essai réel (C40) : place disque, image système absente, AVD déjà ouvert, KVM. */
const KNOWN: KnownFailure[] = []

export function emulatorFailure(log: string): DeviceBoot['reason'] | undefined {
  for (const known of KNOWN) {
    const match = known.pattern.exec(log)
    if (match) return known.reason(match)
  }
  return undefined
}
