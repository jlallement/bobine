/**
 * Protocole de l'aide native du simulateur (fiche 337, ADR-0087) : JSON, un message par ligne.
 * stdin : requêtes `{"id":1,"op":"tap",...}` ; stdout : `hello` (ou `fatal`), puis réponses par
 * identifiant et images du flux ; stderr : journal de l'aide. Version 2 : lecture de l'écran
 * (`describe`, fiche 340).
 */

export const HELPER_PROTOCOL = 2

/** Premier message de l'aide quand elle est prête. */
export interface HelperHello {
  type: 'hello'
  protocol: number
  helper: string
  coreSimulator: string
  hid: string
  /** Rappels d'images présentées branchés (sinon : sondage). */
  frames: boolean
  /** Taille de l'écran en points, et son échelle. */
  screen: { width: number; height: number; scale: number }
}

/** L'aide ne peut pas servir cet appareil ; elle sort aussitôt après. */
export interface HelperFatal {
  type: 'fatal'
  code: 'not-found' | 'not-booted' | 'needs-xcode-27' | string
  message: string
}

/** Image du flux du panneau (JPEG en base64). */
export interface HelperFrame {
  type: 'frame'
  stream: number
  seq: number
  jpeg: string
}

export interface HelperReplyOk {
  id: number
  ok: true
  /** Gestes : l'écran a changé après le geste (sinon : rendu au bout de l'attente bornée). */
  settled?: boolean
  settleMs?: number
  /** Capture. */
  format?: string
  data?: string
  /** Lecture de l'écran (`describe`) : éléments d'`axe describe-ui`, à vérifier avant usage. */
  elements?: unknown
  /** `describe` : éléments laissés de côté (arbre tronqué), 0 sinon. */
  truncated?: unknown
}

export interface HelperReplyError {
  id: number | null
  ok: false
  error: { code: string; message: string }
}

export type HelperReply = HelperReplyOk | HelperReplyError
export type HelperMessage = HelperHello | HelperFatal | HelperFrame | HelperReply

export type HelperOp =
  | 'ping'
  | 'describe'
  | 'screenshot'
  | 'videoStart'
  | 'videoStop'
  | 'tap'
  | 'swipe'
  | 'touchDown'
  | 'touchMove'
  | 'touchUp'
  | 'typeKeys'
  | 'paste'
  | 'button'
  | 'forget'

export type HelperArgs = Record<string, string | number | boolean>

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Lit une ligne de l'aide ; `undefined` si elle n'a pas la forme d'un message du protocole (l'aide
 * est alors tenue pour défaillante par l'appelant, jamais crue à moitié).
 */
export function parseHelperLine(line: string): HelperMessage | undefined {
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    return undefined
  }
  if (!isObject(value)) return undefined
  switch (value['type']) {
    case 'hello': {
      const screen = value['screen']
      if (
        typeof value['protocol'] !== 'number' ||
        typeof value['helper'] !== 'string' ||
        !isObject(screen) ||
        typeof screen['width'] !== 'number' ||
        typeof screen['height'] !== 'number'
      )
        return undefined
      return value as unknown as HelperHello
    }
    case 'fatal':
      return typeof value['code'] === 'string' && typeof value['message'] === 'string'
        ? (value as unknown as HelperFatal)
        : undefined
    case 'frame':
      return typeof value['stream'] === 'number' && typeof value['jpeg'] === 'string'
        ? (value as unknown as HelperFrame)
        : undefined
    case undefined:
      break
    default:
      return undefined
  }
  if (value['ok'] === true && typeof value['id'] === 'number')
    return value as unknown as HelperReplyOk
  if (value['ok'] === false) {
    const error = value['error']
    const id = value['id']
    if (
      (typeof id === 'number' || id === null) &&
      isObject(error) &&
      typeof error['code'] === 'string' &&
      typeof error['message'] === 'string'
    )
      return value as unknown as HelperReplyError
  }
  return undefined
}
