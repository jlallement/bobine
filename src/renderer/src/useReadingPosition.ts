import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useThreadScroll } from './useThreadScroll'
import { launchRestore, loadReading, readingOf, saveReading } from './reading-position'

/** Défilement calme depuis ce délai : la position est écrite. */
const SAVE_DELAY_MS = 250
/** Fil de la conversation rouverte toujours pas arrivé après ce délai : on n'attend plus. */
const WAIT_LIMIT_MS = 10_000
/** Images au plus pour amener le repère à sa place (fil rendu, réponses mises en page). */
const ALIGN_FRAMES = 60

/**
 * Reprendre où on en était (fiche 319) : au lancement, la conversation rouverte (fiche 243) revient
 * à la position de lecture retenue ; ensuite, la position du fil affiché est retenue à chaque
 * défilement, à chaque changement de conversation et quand la page s'en va.
 *
 * Le suivi du bas (`useThreadScroll`, fiches 050, 124, 250) est seulement utilisé : la position
 * retenue passe par son « aller à un message » (`reveal.go`), qui lâche le suivi du bas et fait
 * rendre l'élément d'un long fil ouvert par la fin (fiche 193) ; le repère est ensuite amené au
 * pixel près. Retenue en bas, ou d'une autre conversation : rien ne bouge, le fil s'ouvre en bas.
 *
 * Rend aussi l'« aller à un message » à passer au fil, limité à la visite en cours de la
 * conversation : sans cela, revenir plus tard sur elle la rouvrait sur le message visé (le fil
 * remonté avec l'ancienne demande) au lieu du bas.
 */
export function useReadingPosition(options: {
  conversation: string | null
  /** Éléments du fil affiché. */
  items: readonly { id: number }[]
  /** Fil vide (accueil) : l'élément qui défile n'est pas affiché. */
  empty: boolean
  scroller: RefObject<HTMLDivElement | null>
  /** Le fil suit le bas (`useThreadScroll`). */
  atBottom: boolean
  reveal: { id: number | undefined; go: (id: number) => void }
}) {
  const { conversation, items, empty, scroller, atBottom, reveal } = options
  // Position retenue au lancement précédent : lue une fois.
  const [saved] = useState(loadReading)
  // Position du lancement rendue (ou rien à rendre) : la position affichée peut être retenue.
  const [settled, setSettled] = useState(false)
  const settledRef = useRef(false)
  const [startedAt] = useState(() => Date.now())
  const settle = useCallback(() => {
    settledRef.current = true
    setSettled(true)
  }, [])

  // Visite de la conversation : une demande « aller à » d'une visite passée ne vaut plus.
  const [visit, setVisit] = useState({ conversation, count: 0 })
  if (visit.conversation !== conversation) setVisit({ conversation, count: visit.count + 1 })
  const [askedIn, setAskedIn] = useState<number | null>(null)
  const goNow = reveal.go
  const go = useCallback(
    (id: number) => {
      setAskedIn(visit.count)
      goNow(id)
    },
    [goNow, visit.count]
  )
  const revealId = askedIn === visit.count ? reveal.id : undefined

  // Ce qu'on retient du fil affiché, lu au moment d'écrire.
  const current = useRef({ conversation, atBottom })
  useEffect(() => {
    current.current = { conversation, atBottom }
  }, [conversation, atBottom])
  const write = useCallback(() => {
    const { conversation: id, atBottom: bottom } = current.current
    if (!settledRef.current || !id) return
    saveReading(readingOf(id, scroller.current, bottom))
  }, [scroller])

  // Au lancement : la conversation rouverte revient à sa position (calculé tant que ce n'est pas
  // réglé : seulement les premiers rendus).
  const plan = settled
    ? null
    : launchRestore(saved, { conversation, itemIds: items.map((item) => item.id) })
  const kind = plan?.kind
  const targetId = plan?.kind === 'restore' ? plan.itemId : undefined
  const targetOffset = plan?.kind === 'restore' ? plan.offset : 0
  useEffect(() => {
    if (kind === 'wait') {
      const timer = setTimeout(settle, Math.max(0, startedAt + WAIT_LIMIT_MS - Date.now()))
      return () => clearTimeout(timer)
    }
    if (kind === 'none') settle()
    if (targetId === undefined) return
    go(targetId)
    let frames = 0
    let still = 0
    let frame = requestAnimationFrame(function align() {
      const el = scroller.current
      const target = el?.querySelector(`[data-item-id="${targetId}"]`)
      if (el && target) {
        const delta =
          target.getBoundingClientRect().top - el.getBoundingClientRect().top - targetOffset
        if (Math.abs(delta) >= 1) {
          el.scrollTop += delta
          still = 0
        } else still += 1
      }
      // En place deux images de suite, ou trop longtemps : la position est rendue.
      if (still >= 2 || ++frames >= ALIGN_FRAMES) settle()
      else frame = requestAnimationFrame(align)
    })
    return () => cancelAnimationFrame(frame)
    // `go` change avec la visite : la position n'est rendue qu'une fois, dans la première.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` volontairement lu à ce moment
  }, [kind, targetId, targetOffset, scroller, settle, startedAt])

  // Position rendue, ou autre conversation affichée : retenue (une conversation s'ouvre en bas).
  useEffect(() => {
    if (settled) write()
  }, [settled, conversation, write])
  // Revenu en bas (flèche, message envoyé) : retenu tout de suite.
  useEffect(() => {
    if (atBottom) write()
  }, [atBottom, write])
  // Défilement : retenu quand il se calme.
  useEffect(() => {
    const el = scroller.current
    if (!el || empty) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      clearTimeout(timer)
      timer = setTimeout(write, SAVE_DELAY_MS)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      clearTimeout(timer)
      el.removeEventListener('scroll', onScroll)
    }
  }, [empty, conversation, scroller, write])
  // La page s'en va (⌘Q, fenêtre fermée) : la dernière position, sans attendre le délai.
  useEffect(() => {
    window.addEventListener('pagehide', write)
    return () => window.removeEventListener('pagehide', write)
  }, [write])

  return { id: revealId, go }
}

/**
 * Suivi du bas du fil (`useThreadScroll`) et position de lecture retenue (fiche 319) : mêmes
 * valeurs que `useThreadScroll`, son « aller à un message » limité à la visite en cours.
 */
export function useThreadReading(options: {
  conversation: string | null
  items: readonly { id: number }[]
  empty: boolean
}) {
  const thread = useThreadScroll(options)
  const reveal = useReadingPosition({
    conversation: options.conversation,
    items: options.items,
    empty: options.empty,
    scroller: thread.scroller,
    atBottom: thread.atBottom,
    reveal: thread.reveal
  })
  return { ...thread, reveal }
}
