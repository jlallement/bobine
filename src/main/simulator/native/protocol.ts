/**
 * Protocole de l'aide native du simulateur (fiche 337, ADR-0087) : JSON, un message par ligne.
 * stdin : requêtes `{"id":1,"op":"tap",...}` ; stdout : `hello` (ou `fatal`), puis réponses par
 * identifiant et images du flux ; stderr : journal de l'aide. Version 2 : lecture de l'écran
 * (`describe`, fiche 340). Version 3 : enregistrement vidéo (`recordStart`, `recordStop`, message
 * `recordEnded`, fiche 342).
 */

export const HELPER_PROTOCOL = 3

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

/**
 * Fin d'un enregistrement (réponse à `recordStop`, ou message `recordEnded` quand l'aide l'arrête
 * d'elle-même : limite de durée, encodeur en échec).
 */
export interface HelperRecording {
  path: string
  /** `stopped` (demandé), `limit`, `error` (encodeur), `exit` (aide qui sort). */
  reason: string
  durationMs: number
  /** Images de la vidéo, à cadence fixe de 30/s (répétitions comprises). */
  frames: number
  bytes: number
  width: number
  height: number
  /** Images copies de l'écran (les autres répètent la précédente). */
  copies?: number
  /** Battements où l'encodeur n'était pas prêt, rattrapés par des images répétées. */
  late?: number
  /** Le fichier n'a pas pu être fini proprement (il peut rester lisible jusqu'au dernier fragment). */
  failure?: string
}

/** Enregistrement arrêté par l'aide d'elle-même (fiche 342). */
export interface HelperRecordEnded extends HelperRecording {
  type: 'recordEnded'
  message?: string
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
  /** `recordStop` : le fichier fini (champs de `HelperRecording`, à vérifier avant usage). */
  path?: unknown
  reason?: unknown
  durationMs?: unknown
  frames?: unknown
  bytes?: unknown
  width?: unknown
  height?: unknown
  failure?: unknown
}

export interface HelperReplyError {
  id: number | null
  ok: false
  error: { code: string; message: string }
}

export type HelperReply = HelperReplyOk | HelperReplyError
export type HelperMessage =
  HelperHello | HelperFatal | HelperFrame | HelperRecordEnded | HelperReply

export type HelperOp =
  | 'ping'
  | 'describe'
  | 'screenshot'
  | 'videoStart'
  | 'videoStop'
  | 'recordStart'
  | 'recordStop'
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
    case 'recordEnded':
      return recordingOf(value) ? (value as unknown as HelperRecordEnded) : undefined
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

/** Un enregistrement fini tel que l'aide le décrit ; `undefined` s'il n'en a pas la forme. */
export function recordingOf(value: unknown): HelperRecording | undefined {
  if (!isObject(value)) return undefined
  const numbers = ['durationMs', 'frames', 'bytes', 'width', 'height'] as const
  if (typeof value['path'] !== 'string' || typeof value['reason'] !== 'string') return undefined
  if (!numbers.every((key) => typeof value[key] === 'number' && Number.isFinite(value[key])))
    return undefined
  if (value['failure'] !== undefined && typeof value['failure'] !== 'string') return undefined
  return value as unknown as HelperRecording
}
