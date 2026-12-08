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

/** Au-delà, la traînée dessinée (fiche 341) perd un point sur deux : longueur bornée. */
const MAX_TRAIL_POINTS = 400

/**
 * Ce que le calque du pointeur dessine (fiche 341), en points de l'appareil. Tenu à part de
 * l'onglet : un mouvement de souris ne fait redessiner que le calque, jamais l'onglet ni le flux.
 */
export interface GestureView {
  /** Point du toucher sous la souris (`null` hors de l'écran). */
  hover: Point | null
  /** Bouton enfoncé, et depuis quand (`performance.now()`). */
  press: { at: Point; since: number } | null
  /** Glissé en cours (au-delà de `TAP_SLOP_PX`) : départ, trajet, doigt. */
  trail: Point[] | null
  /** Dernier glissé relâché, que le calque montre un instant. */
  released: { trail: Point[]; id: number } | null
  /** Dernier balayage à la molette. */
  wheel: { from: Point; to: Point; id: number } | null
}

const EMPTY_VIEW: GestureView = {
  hover: null,
  press: null,
  trail: null,
  released: null,
  wheel: null
}

/** Source du calque : l'état courant et ses abonnés (`useSyncExternalStore`). */
export class GestureFeed {
  private view: GestureView = EMPTY_VIEW
  private readonly listeners = new Set<() => void>()
  private seq = 0

  readonly get = (): GestureView => this.view

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  set(patch: Partial<GestureView>): void {
    this.view = { ...this.view, ...patch }
    for (const listener of this.listeners) listener()
  }

  /** Numéro pour distinguer deux traces relâchées de suite. */
  next(): number {
    return ++this.seq
  }
}

/** Ajoute un point à la traînée s'il s'est éloigné d'au moins un point de l'appareil. */
export function extendTrail(trail: Point[], point: Point): Point[] {
  const last = trail[trail.length - 1]
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1) return trail
  const next = [...trail, point]
  return next.length > MAX_TRAIL_POINTS
    ? next.filter((_, i) => i % 2 === 0 || i === next.length - 1)
    : next
}

interface Pending {
  pointerId: number
  startClient: Point
  start: Point
  last: Point
  at: number
  /** Doigt en direct (fiche 336), quand l'appareil le permet. */
  live?: LiveGesture
  /** Trajet dessiné (fiche 341), une fois le glissé commencé. */
  trail?: Point[]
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

type PointerAt = { clientX: number; clientY: number; currentTarget: Element }

/** Position du pointeur en unités de l'appareil, bornée à l'écran (`screen` absent : 0, 0). */
export function pointOnScreen(event: PointerAt, screen: Size | null): Point {
  const box = event.currentTarget.getBoundingClientRect()
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v))
  return {
    x: clamp(((event.clientX - box.left) / box.width) * (screen?.width ?? 0), screen?.width ?? 0),
    y: clamp(((event.clientY - box.top) / box.height) * (screen?.height ?? 0), screen?.height ?? 0)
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
  /** Calque du pointeur (fiche 341) : ce qu'il faut dessiner. Aucun effet sur les gestes. */
  feed?: GestureFeed
}) {
  const latest = useRef(options)
  useLayoutEffect(() => {
    latest.current = options
  })
  const gesture = useRef<Pending | null>(null)
  // Démonté en plein geste : minuteur de l'appui long annulé, doigt posé relevé.
  useEffect(() => () => gesture.current?.live?.cancel(), [])
  const wheel = useRef<{ at: Point; dx: number; dy: number; timer: number } | null>(null)
  // Dernière position du pointeur au-dessus de l'écran (calque du pointeur, fiche 341) : la vue
  // agrandie qui défile sous une souris immobile déplace le point touché ; il est recalculé.
  const pointer = useRef<{ clientX: number; clientY: number; element: Element } | null>(null)
  const drawFeed = options.feed
  const touchable = options.enabled
  // Écran devenu tactile ou non : aucun survol ancien ne doit réapparaître avec le calque.
  useEffect(() => {
    drawFeed?.set({ hover: null })
    pointer.current = null
  }, [drawFeed, touchable])
  useEffect(() => {
    if (!drawFeed) return
    const onBlur = () => {
      pointer.current = null
      if (!gesture.current) drawFeed.set({ hover: null })
    }
    const onScroll = () => {
      const last = pointer.current
      if (!last || gesture.current) return
      const box = last.element.getBoundingClientRect()
      const inside =
        last.clientX >= box.left &&
        last.clientX <= box.right &&
        last.clientY >= box.top &&
        last.clientY <= box.bottom
      drawFeed.set({
        hover: inside
          ? pointOnScreen({ ...last, currentTarget: last.element }, latest.current.screen)
          : null
      })
    }
    window.addEventListener('blur', onBlur)
    // Capture : le défilement de la vue agrandie ne remonte pas jusqu'à `window` sinon.
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [drawFeed])

  /** Position du pointeur en unités de l'appareil (bornée à l'écran). */
  const toPoint = (event: PointerAt): Point => pointOnScreen(event, latest.current.screen)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const { enabled, screen } = latest.current
    if (!enabled || !screen || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const start = toPoint(event)
    const live = latest.current.live
    gesture.current?.live?.cancel()
    latest.current.feed?.set({
      hover: start,
      press: { at: start, since: performance.now() },
      trail: null
    })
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
    const { feed, enabled, screen } = latest.current
    if (!g) {
      if (feed && enabled && screen) {
        pointer.current = {
          clientX: event.clientX,
          clientY: event.clientY,
          element: event.currentTarget
        }
        feed.set({ hover: toPoint(event) })
      }
      return
    }
    if (g.pointerId !== event.pointerId) return
    const point = toPoint(event)
    const moved = Math.hypot(event.clientX - g.startClient.x, event.clientY - g.startClient.y)
    g.live?.move(point, moved)
    g.last = point
    if (!feed) return
    if (g.trail || moved >= TAP_SLOP_PX) g.trail = extendTrail(g.trail ?? [g.start], point)
    feed.set({ hover: point, ...(g.trail ? { trail: g.trail } : {}) })
  }

  const onPointerEnter = (event: PointerEvent<HTMLElement>) => {
    const { feed, enabled, screen } = latest.current
    if (feed && enabled && screen && !gesture.current) {
      pointer.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        element: event.currentTarget
      }
      feed.set({ hover: toPoint(event) })
    }
  }

  const onPointerLeave = () => {
    pointer.current = null
    if (!gesture.current) latest.current.feed?.set({ hover: null })
  }

  /** Fin d'un geste pour le calque : la traînée devient la trace relâchée. */
  const endForFeed = (g: Pending) => {
    const feed = latest.current.feed
    if (!feed) return
    feed.set({
      press: null,
      trail: null,
      ...(g.trail && g.trail.length > 1 ? { released: { trail: g.trail, id: feed.next() } } : {})
    })
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return
    gesture.current = null
    endForFeed(g)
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
    latest.current.feed?.set({ press: null, trail: null })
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
      if (!swipe) return
      latest.current.perform(swipe)
      const feed = latest.current.feed
      if (feed && swipe.kind === 'swipe')
        feed.set({ wheel: { from: swipe.from, to: swipe.to, id: feed.next() } })
    }, WHEEL_SETTLE_MS)
    wheel.current = pending
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerEnter,
    onPointerLeave,
    onWheel
  }
}
