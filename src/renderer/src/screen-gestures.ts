import { useEffect, useLayoutEffect, useRef, type PointerEvent, type WheelEvent } from 'react'

/**
 * Gestes à la souris sur l'écran d'un appareil (simulateur iOS, fiche 044 ; émulateur Android,
 * fiche 081) : clic = toucher, appui long (si l'appareil le permet), glisser = balayage de la durée
 * du geste, molette ou trackpad = balayage court à l'endroit du pointeur. Coordonnées de l'appareil
 * (points, dp) : l'élément qui reçoit les gestes est l'écran, exactement à l'échelle.
 */

export type Point = { x: number; y: number }
type Size = { width: number; height: number }

/** En deçà de ce déplacement (pixels de l'écran de l'utilisateur), un geste est un toucher. */
export const TAP_SLOP_PX = 6
/** Toucher tenu au moins ce temps : appui long. */
export const LONG_PRESS_MS = 500
/**
 * Doigt en direct (fiche 336) : tenu ce temps sans bouger, le doigt se pose (appui long possible).
 * Un clic dure moins de ≈ 150 ms : il reste un toucher ordinaire, moins cher qu'un appui en direct.
 */
export const LIVE_HOLD_MS = 300
/** Molette ou trackpad : les crans reçus pendant ce délai font un seul balayage. */
const WHEEL_SETTLE_MS = 120
/** Marge gardée avec les bords de l'écran pour un balayage à la molette (pas de geste système). */
const WHEEL_MARGIN = 24
/** Durée d'un balayage à la molette. */
const WHEEL_SWIPE_MS = 250

export type Gesture =
  | { kind: 'tap'; at: Point; holdMs?: number }
  | { kind: 'swipe'; from: Point; to: Point; ms: number }

/** Relâchement : toucher si le pointeur n'a presque pas bougé (appui long s'il a été tenu), sinon balayage. */
export function releasedGesture(
  start: Point,
  end: Point,
  movedPx: number,
  elapsedMs: number,
  longPress: boolean
): Gesture {
  if (movedPx < TAP_SLOP_PX) {
    return longPress && elapsedMs >= LONG_PRESS_MS
      ? { kind: 'tap', at: start, holdMs: Math.min(5000, Math.round(elapsedMs)) }
      : { kind: 'tap', at: start }
  }
  return { kind: 'swipe', from: start, to: end, ms: Math.min(1500, Math.max(50, elapsedMs)) }
}

/**
 * Molette : balayage court depuis le pointeur, à l'opposé du défilement (le doigt pousse le
 * contenu), loin des bords ; `null` s'il est trop court pour compter.
 */
export function wheelSwipe(
  at: Point,
  delta: { dx: number; dy: number },
  scale: number,
  screen: Size
): Gesture | null {
  const clamp = (v: number, max: number) => Math.min(max - WHEEL_MARGIN, Math.max(WHEEL_MARGIN, v))
  const from = { x: clamp(at.x, screen.width), y: clamp(at.y, screen.height) }
  const to = {
    x: clamp(from.x - delta.dx / scale, screen.width),
    y: clamp(from.y - delta.dy / scale, screen.height)
  }
  if (Math.hypot(to.x - from.x, to.y - from.y) < 4) return null
  return { kind: 'swipe', from, to, ms: WHEEL_SWIPE_MS }
}

interface Pending {
  pointerId: number
  startClient: Point
  start: Point
  last: Point
  at: number
  /** Doigt en direct (fiche 336), quand l'appareil le permet. */
  live?: LiveGesture
}

export type LivePhase = 'down' | 'move' | 'up'

/**
 * Doigt en direct (fiche 336) : posé au début d'un glisser (au-delà de `TAP_SLOP_PX`) ou après
 * `LIVE_HOLD_MS` tenu, puis il suit le pointeur et se relève au relâchement. Un clic bref reste un
 * toucher ordinaire (`tap`), plus rapide qu'un appui en direct avec AXe.
 */
export class LiveGesture {
  private started = false
  private last: Point
  private readonly start: Point
  private readonly send: (phase: LivePhase, at: Point) => void
  private readonly timer: ReturnType<typeof setTimeout>
  private readonly clear: (timer: ReturnType<typeof setTimeout>) => void

  constructor(
    start: Point,
    send: (phase: LivePhase, at: Point) => void,
    schedule: (run: () => void, ms: number) => ReturnType<typeof setTimeout> = (run, ms) =>
      setTimeout(run, ms),
    clear: (timer: ReturnType<typeof setTimeout>) => void = (timer) => clearTimeout(timer)
  ) {
    this.start = start
    this.last = start
    this.send = send
    this.clear = clear
    this.timer = schedule(() => this.begin(), LIVE_HOLD_MS)
  }

  private begin(): void {
    if (this.started) return
    this.started = true
    this.send('down', this.start)
  }

  /** `movedPx` : distance au point d'appui, en pixels de l'écran de l'utilisateur. */
  move(point: Point, movedPx: number): void {
    if (!this.started && movedPx < TAP_SLOP_PX) return
    this.begin()
    // Moins d'un point de l'appareil : rien à envoyer.
    if (Math.hypot(point.x - this.last.x, point.y - this.last.y) < 1) return
    this.last = point
    this.send('move', point)
  }

  /** `true` : le doigt était posé (relevé ici) ; `false` : c'était un simple toucher. */
  release(point: Point): boolean {
    this.clear(this.timer)
    if (!this.started) return false
    this.send('up', point)
    return true
  }

  /** Geste interrompu (fenêtre perdue) : le doigt posé se relève là où il était. */
  cancel(): void {
    this.clear(this.timer)
    if (this.started) this.send('up', this.last)
  }
}

/**
 * Gestionnaires à poser sur l'élément de l'écran. `scale` : pixels de l'écran de l'utilisateur par
 * unité de l'appareil ; `perform` reçoit chaque geste reconnu.
 */
export function useScreenGestures(options: {
  screen: Size | null
  scale: number
  enabled: boolean
  longPress?: boolean
  /**
   * Molette = défilement dans l'appareil (par défaut). Faux quand l'appareil est zoomé (fiche 084) :
   * la molette déplace alors la vue agrandie, et l'on fait défiler l'app en glissant.
   */
  wheelScrolls?: boolean
  perform: (gesture: Gesture) => void
  /**
   * Doigt en direct (fiche 336) : le doigt suit le pointeur au lieu d'un geste rejoué au
   * relâchement. La molette reste un balayage (`perform`).
   */
  live?: ((phase: LivePhase, at: Point) => void) | undefined
}) {
  const latest = useRef(options)
  useLayoutEffect(() => {
    latest.current = options
  })
  const gesture = useRef<Pending | null>(null)
  // Démonté en plein geste : minuteur de l'appui long annulé, doigt posé relevé.
  useEffect(() => () => gesture.current?.live?.cancel(), [])
  const wheel = useRef<{ at: Point; dx: number; dy: number; timer: number } | null>(null)

  /** Position du pointeur en unités de l'appareil (bornée à l'écran). */
  const toPoint = (event: { clientX: number; clientY: number; currentTarget: Element }): Point => {
    const screen = latest.current.screen
    const box = event.currentTarget.getBoundingClientRect()
    const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v))
    return {
      x: clamp(((event.clientX - box.left) / box.width) * (screen?.width ?? 0), screen?.width ?? 0),
      y: clamp(
        ((event.clientY - box.top) / box.height) * (screen?.height ?? 0),
        screen?.height ?? 0
      )
    }
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const { enabled, screen } = latest.current
    if (!enabled || !screen || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const start = toPoint(event)
    const live = latest.current.live
    gesture.current?.live?.cancel()
    gesture.current = {
      pointerId: event.pointerId,
      startClient: { x: event.clientX, y: event.clientY },
      start,
      last: start,
      at: performance.now(),
      ...(live ? { live: new LiveGesture(start, (phase, at) => live(phase, at)) } : {})
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return
    const point = toPoint(event)
    g.live?.move(
      point,
      Math.hypot(event.clientX - g.startClient.x, event.clientY - g.startClient.y)
    )
    g.last = point
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return
    gesture.current = null
    if (g.live?.release(toPoint(event))) return
    const moved = Math.hypot(event.clientX - g.startClient.x, event.clientY - g.startClient.y)
    latest.current.perform(
      releasedGesture(
        g.start,
        toPoint(event),
        moved,
        performance.now() - g.at,
        latest.current.longPress ?? false
      )
    )
  }

  const onPointerCancel = () => {
    gesture.current?.live?.cancel()
    gesture.current = null
  }

  const onWheel = (event: WheelEvent<HTMLElement>) => {
    const { enabled, screen, scale, wheelScrolls = true } = latest.current
    if (!enabled || !wheelScrolls || !screen || scale === 0) return
    const pending = wheel.current ?? { at: toPoint(event), dx: 0, dy: 0, timer: 0 }
    pending.dx += event.deltaX
    pending.dy += event.deltaY
    window.clearTimeout(pending.timer)
    pending.timer = window.setTimeout(() => {
      wheel.current = null
      const { screen: now, scale: s } = latest.current
      const swipe = now && s > 0 ? wheelSwipe(pending.at, pending, s, now) : null
      if (swipe) latest.current.perform(swipe)
    }, WHEEL_SETTLE_MS)
    wheel.current = pending
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onWheel }
}
