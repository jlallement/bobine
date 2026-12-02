import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { TranscriptItem } from '@shared/transcript'
import { NoticeEntry } from './thread/NoticeEntry'

/** Écart entre les avis et ce qui suit la salutation (saisie, aparté), et sous le haut de l'accueil. */
const GAP = 12

/**
 * Avis d'une conversation qui n'a encore que des avis, sur l'accueil (chasse de la 1.4) : posés
 * par-dessus la place de la salutation, juste au-dessus de la saisie, sans rien déplacer — la
 * mise en page de l'accueil est celle d'un accueil sans avis, la saisie ne bouge pas quand un avis
 * arrive ou part. Plusieurs avis s'empilent vers le haut ; trop hauts pour la place, ils défilent
 * dans leur zone plutôt que de pousser la saisie hors de l'écran : la zone part de son bas (le
 * dernier avis, entier, au-dessus de la saisie) et son haut s'estompe tant qu'il reste à lire.
 */
export function WelcomeNotices({
  items,
  greeting
}: {
  items: Extract<TranscriptItem, { kind: 'notice' }>[]
  /** Salutation de l'accueil : les avis occupent sa place, jusqu'à ce qui la suit. */
  greeting: RefObject<HTMLElement | null>
}) {
  const height = useRoomAbove(greeting)
  const zone = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState('')
  useLayoutEffect(() => {
    const el = zone.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    setEdges(hiddenEdges(el))
  }, [height, items])
  return (
    <div
      ref={zone}
      className={`welcome-notices${edges}`}
      onScroll={(event) => setEdges(hiddenEdges(event.currentTarget))}
      style={{ top: GAP, height }}
      role="status"
      data-testid="welcome-notices"
    >
      <div className="welcome-notices-stack">
        {items.map((item) => (
          <NoticeEntry key={item.id} item={item} />
        ))}
      </div>
    </div>
  )
}

/** Bords derrière lesquels il reste des avis à lire : classes qui les estompent. */
function hiddenEdges(el: HTMLElement): string {
  const above = el.scrollTop > 1
  const below = el.scrollTop + el.clientHeight < el.scrollHeight - 1
  return `${above ? ' more-above' : ''}${below ? ' more-below' : ''}`
}

/** Hauteur entre le haut de l'accueil et ce qui suit la salutation, suivie au redimensionnement. */
function useRoomAbove(greeting: RefObject<HTMLElement | null>): number {
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const title = greeting.current
    const welcome = title?.parentElement
    if (!title || !welcome) return
    const measure = () => {
      const next = title.nextElementSibling
      const bottom =
        next instanceof HTMLElement ? next.offsetTop : title.offsetTop + title.offsetHeight
      setRoom(Math.max(0, bottom - 2 * GAP))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(welcome)
    observer.observe(title)
    return () => observer.disconnect()
  }, [greeting])
  return room
}
