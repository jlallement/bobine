import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Bot } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LONG_PRESS_MS, type GestureFeed, type Point } from '../../screen-gestures'
import {
  AGENT_MS,
  PRESS_RATIO,
  RELEASED_MS,
  arcPath,
  arrowHead,
  fingerRadius,
  holdProgress,
  labelPlacement,
  polyline,
  toPx
} from '../../gesture-overlay'
import '../../gesture-overlay.css'

/** Geste de l'agent à montrer (fiche 341), en points de l'appareil ; `id` distingue deux gestes. */
export type AgentMark =
  | { id: number; kind: 'tap'; at: Point; holdMs?: number }
  | { id: number; kind: 'swipe'; from: Point; to: Point }

type Size = { width: number; height: number }

/**
 * Calque du pointeur sur l'écran d'un appareil (fiche 341, variante A « Pastille ») : point de
 * contact au survol, appui, traînée du glissé, appui long, balayage à la molette, et gestes de
 * l'agent. Dessin blanc cerné de gris très sombre, sans teinte ; muet et transparent aux clics.
 * Il ne lit que le fil des gestes : un mouvement de souris ne redessine que lui.
 */
export function GestureOverlay({
  feed,
  scale,
  screen,
  longPress,
  agent
}: {
  feed: GestureFeed
  /** px d'écran par point de l'appareil. */
  scale: number
  /** Taille de l'écran de l'appareil, en points. */
  screen: Size
  /** L'appareil fait des appuis longs : l'anneau d'appui long est montré. */
  longPress: boolean
  agent?: AgentMark | null
}) {
  const view = useSyncExternalStore(feed.subscribe, feed.get)
  const size = { width: screen.width * scale, height: screen.height * scale }
  const r = fingerRadius(scale)
  const px = (p: Point) => toPx(p, scale)
  const held = useHeld(longPress && !view.trail ? view.press : null)
  const released = useTransient(view.released, RELEASED_MS)
  const wheel = useTransient(view.wheel, RELEASED_MS)
  const shownAgent = useTransient(agent ?? null, AGENT_MS)

  let user: ReactNode = null
  if (view.trail && view.trail.length > 1) {
    const points = view.trail.map(px)
    user = (
      <g data-testid="gesture-trail">
        <Trail points={points} live />
        <Press at={points[points.length - 1] as Point} r={r} />
      </g>
    )
  } else if (view.press) {
    const at = px(view.press.at)
    const p = held === null ? null : holdProgress(held)
    user =
      p === null ? (
        <Press at={at} r={r} testId="gesture-press" />
      ) : (
        <Hold at={at} r={r} progress={p} />
      )
  } else if (view.hover) {
    user = <Hover at={px(view.hover)} r={r} />
  }

  return (
    <div className="gesture-overlay" aria-hidden="true" data-testid="gesture-overlay">
      <svg width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`}>
        {released && (
          <g key={`r${released.id}`} className="go-fade" data-testid="gesture-released">
            <Trail points={released.trail.map(px)} live={false} />
          </g>
        )}
        {wheel && (
          <g key={`w${wheel.id}`} className="go-fade" data-testid="gesture-wheel">
            <Trail points={[px(wheel.from), px(wheel.to)]} live />
            <Arrow from={px(wheel.from)} to={px(wheel.to)} size={8} />
          </g>
        )}
        {shownAgent && (
          <g key={`a${shownAgent.id}`} className="go-agent" data-testid="gesture-agent">
            <AgentShape mark={shownAgent} r={r} px={px} />
          </g>
        )}
        {user}
      </svg>
      {shownAgent && (
        <AgentLabel key={`l${shownAgent.id}`} mark={shownAgent} r={r} px={px} size={size} />
      )}
    </div>
  )
}

/** Temps tenu (ms) d'un appui, suivi image par image jusqu'au seuil de l'appui long seulement. */
function useHeld(press: { since: number } | null): number | null {
  const [held, setHeld] = useState<{ since: number; elapsed: number } | null>(null)
  useEffect(() => {
    if (!press) return
    let frame = 0
    const tick = () => {
      const elapsed = performance.now() - press.since
      setHeld({ since: press.since, elapsed })
      if (elapsed < LONG_PRESS_MS) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [press])
  if (!press) return null
  // Première image d'un nouvel appui : pas encore mesuré, donc pas encore d'anneau.
  return held?.since === press.since ? held.elapsed : 0
}

/**
 * Montre `item` pendant `ms`, puis plus rien. L'effacement progressif est en CSS (coupé si le
 * système demande de réduire les animations : la trace reste alors ce temps, puis disparaît).
 */
function useTransient<T extends { id: number }>(item: T | null, ms: number): T | null {
  const [expired, setExpired] = useState<number | null>(null)
  useEffect(() => {
    if (!item) return
    const timer = window.setTimeout(() => setExpired(item.id), ms)
    return () => window.clearTimeout(timer)
  }, [item, ms])
  return item && item.id !== expired ? item : null
}

// ——— Formes (mesures en px d'écran) ———

/** Trait doublé : liseré sombre continu dessous, blanc dessus (éventuellement en tirets). */
function Halo({
  w,
  dash,
  children
}: {
  w: number
  dash?: string
  children: (props: object) => ReactNode
}) {
  return (
    <>
      {children({ className: 'go-halo', strokeWidth: w + 3 })}
      {children({
        className: dash ? 'go-line dashed' : 'go-line',
        strokeWidth: w,
        ...(dash ? { strokeDasharray: dash } : {})
      })}
    </>
  )
}

const circle = (c: Point, r: number) => (props: object) => (
  <circle cx={c.x} cy={c.y} r={r} {...props} />
)

function Dot({ at }: { at: Point }) {
  return <circle className="go-dot" cx={at.x} cy={at.y} r={2.2} />
}

function Hover({ at, r }: { at: Point; r: number }) {
  return (
    <g data-testid="gesture-hover">
      <Halo w={2}>{circle(at, r)}</Halo>
      <Dot at={at} />
    </g>
  )
}

/** Appui : petit disque au cœur sombre et à l'anneau blanc épais, sans point central. */
function Press({ at, r, testId }: { at: Point; r: number; testId?: string }) {
  const core = r * PRESS_RATIO
  return (
    <g data-testid={testId}>
      <circle className="go-core-halo" cx={at.x} cy={at.y} r={core + 3} />
      <circle className="go-core" cx={at.x} cy={at.y} r={core} />
    </g>
  )
}

function Hold({ at, r, progress }: { at: Point; r: number; progress: number }) {
  const d = arcPath(at, r + 3, progress)
  const done = progress >= 1
  return (
    <g data-testid="gesture-hold" data-done={done ? 'true' : undefined}>
      <Press at={at} r={r} />
      {done ? (
        <Halo w={3}>{circle(at, r + 3)}</Halo>
      ) : (
        <Halo w={3}>{(props) => <path d={d} {...props} />}</Halo>
      )}
      {done && <Halo w={1.5}>{circle(at, r + 8)}</Halo>}
    </g>
  )
}

/** Traînée : point de départ creux et trajet continu, estompé vers le départ (60 % au moins). */
function Trail({ points, live }: { points: Point[]; live: boolean }) {
  const id = `go${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const start = points[0] as Point
  const end = points[points.length - 1] as Point
  const shape = (
    <>
      <Halo w={1.6}>{circle(start, 3.5)}</Halo>
      <Halo w={4}>{(props) => <polyline points={polyline(points)} {...props} />}</Halo>
    </>
  )
  if (!live) return <g opacity={0.65}>{shape}</g>
  return (
    <>
      <defs>
        <linearGradient
          id={`${id}g`}
          gradientUnits="userSpaceOnUse"
          x1={start.x}
          y1={start.y}
          x2={end.x === start.x && end.y === start.y ? end.x + 1 : end.x}
          y2={end.y}
        >
          <stop offset="0" className="go-mask-stop" stopOpacity={0.6} />
          <stop offset="1" className="go-mask-stop" stopOpacity={1} />
        </linearGradient>
        <mask id={id} maskUnits="userSpaceOnUse" x={-1e4} y={-1e4} width={2e4} height={2e4}>
          <rect x={-1e4} y={-1e4} width={2e4} height={2e4} fill={`url(#${id}g)`} />
        </mask>
      </defs>
      <g mask={`url(#${id})`}>{shape}</g>
    </>
  )
}

function Arrow({ from, to, size }: { from: Point; to: Point; size: number }) {
  const head = polyline(arrowHead(from, to, size))
  return <Halo w={2.5}>{(props) => <polyline points={head} {...props} />}</Halo>
}

function AgentShape({ mark, r, px }: { mark: AgentMark; r: number; px: (p: Point) => Point }) {
  if (mark.kind === 'tap') {
    const at = px(mark.at)
    return (
      <>
        <Halo w={2.5} dash="4 3">
          {circle(at, r)}
        </Halo>
        <Dot at={at} />
        {mark.holdMs !== undefined && (
          <Halo w={2} dash="4 3">
            {circle(at, r + 8)}
          </Halo>
        )}
      </>
    )
  }
  const from = px(mark.from)
  const to = px(mark.to)
  return (
    <>
      <Halo w={1.6}>{circle(from, 3.5)}</Halo>
      <Halo w={3} dash="7 5">
        {(props) => <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} {...props} />}
      </Halo>
      <Arrow from={from} to={to} size={9} />
    </>
  )
}

/** Étiquette « Agent » : texte traduit, du côté le moins chargé. */
function AgentLabel({
  mark,
  r,
  px,
  size
}: {
  mark: AgentMark
  r: number
  px: (p: Point) => Point
  size: Size
}) {
  const { t } = useTranslation()
  const anchor = mark.kind === 'tap' ? px(mark.at) : { x: px(mark.from).x, y: px(mark.from).y - 22 }
  const gap = mark.kind === 'tap' && mark.holdMs !== undefined ? r + 12 : r
  const place = labelPlacement(anchor, gap, size)
  return (
    <span
      className={`go-label go-agent ${place.side}`}
      style={{ left: place.x, top: place.y }}
      data-testid="gesture-agent-label"
    >
      <Bot size={12} strokeWidth={2} aria-hidden="true" />
      {t('simulator.agentGesture')}
    </span>
  )
}
