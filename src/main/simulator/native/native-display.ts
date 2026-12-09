/**
 * Écran montré par l'aide native (fiche 343) : rotation de l'appareil, posture de la charnière d'un
 * iPhone Duo, et lecture de leurs réponses. Les réponses sont vérifiées avant usage : une réponse
 * qui n'a pas la forme attendue est une erreur, jamais crue à moitié.
 */
import type { SimulatorPosture } from '@shared/simulator'
import type { DriverScreen, PostureResult, RotationResult } from '../driver'
import { screenViewOf, type HelperHello, type HelperReplyOk } from './protocol'

/**
 * Délai d'une rotation : l'aide attend le changement de l'interface (2,5 s au plus) puis le repos
 * de l'écran (1,5 s au plus), fiche 343.
 */
export const ROTATE_TIMEOUT_MS = 8000
/**
 * Délai d'un changement de posture : l'aide attend le changement d'écran allumé (20 s au plus,
 * relevé de 2 à 10 s selon les fois) puis le repos de l'écran (3 s au plus), fiche 343.
 */
export const POSTURE_TIMEOUT_MS = 30_000

const ORIENTATIONS = ['portrait', 'portraitUpsideDown', 'landscapeLeft', 'landscapeRight']

/** Écran du moteur à partir de celui de l'aide (appareil à un écran si elle ne dit rien). */
export function driverScreen(screen: HelperHello['screen']): DriverScreen {
  const displays = screen.displays ?? 1
  return {
    width: screen.width,
    height: screen.height,
    rotation: screen.rotation ?? 0,
    displays,
    ...(displays > 1 && screen.primary !== undefined ? { primary: screen.primary } : {})
  }
}

function replyScreen(reply: HelperReplyOk, displays: number): DriverScreen {
  const view = screenViewOf(reply.screen)
  if (!view) throw new Error('The simulator helper returned an unreadable screen')
  return driverScreen({ ...view, scale: 1, displays })
}

/** Réponse de `rotate` ; rejette si elle n'a pas la forme attendue. */
export function rotationOf(reply: HelperReplyOk, displays: number): RotationResult {
  if (typeof reply.orientation !== 'string' || !ORIENTATIONS.includes(reply.orientation))
    throw new Error('The simulator helper returned an unreadable orientation')
  if (typeof reply.changed !== 'boolean')
    throw new Error('The simulator helper returned an unreadable rotation result')
  return {
    orientation: reply.orientation,
    changed: reply.changed,
    screen: replyScreen(reply, displays)
  }
}

/** Réponse de `posture` ; rejette si elle n'a pas la forme attendue. */
export function postureOf(
  reply: HelperReplyOk,
  posture: SimulatorPosture,
  displays: number
): PostureResult {
  if (typeof reply.changed !== 'boolean' || reply.posture !== posture)
    throw new Error('The simulator helper returned an unreadable posture result')
  const screen = replyScreen(reply, displays)
  // Écran principal inconnu (écrans illisibles au démarrage de l'aide) : rien n'est supposé.
  const lit = screen.primary === undefined ? 'unknown' : screen.primary ? 'outer' : 'inner'
  return { posture, changed: reply.changed, lit, screen }
}

/** Refus de `posture` sur un appareil à un seul écran. */
export const NO_HINGE =
  'This simulator has a single screen and no hinge: the posture applies only to a foldable device (iPhone Duo).'
