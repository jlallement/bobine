import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** Éléments rendus à l'ouverture d'une conversation, en partant de la fin du fil. */
export const INITIAL_ENTRIES = 120
/** Éléments ajoutés au-dessus (ou en dessous) quand on approche du bord de ce qui est rendu. */
export const PAGE_ENTRIES = 120
/**
 * Ouverture sur un élément (reprise au lancement, fiche 319) : entrées rendues au-dessus de lui ;
 * en dessous, une page (`PAGE_ENTRIES`).
 */
export const AROUND_BEFORE = 40
/** Distance au bord de ce qui est rendu à partir de laquelle on rend la suite (px). */
const AHEAD_PX = 2000

/** Demande « aller à cet élément » (sommaire) : `seq` change à chaque demande, même élément compris. */
export interface RevealRequest {
  id: number
  seq: number
}

/** Tranche rendue : premier élément rendu, premier élément plus rendu (`null` : jusqu'à la fin). */
interface Range {
  from: number
  to: number | null
}

/**
 * Ouverture d'un long fil par la fin (fiche 193). Rendre les 5 000 éléments d'un long fil coûtait
 * plus de 2 s de script à l'ouverture (Markdown de chaque réponse, cartes), pour un fil qu'on lit
 * par le bas. Seuls les `INITIAL_ENTRIES` derniers éléments sont rendus d'abord ; un repère
 * invisible en haut fait rendre les précédents, page par page, quand le défilement en approche
 * (Chromium garde en place ce qu'on lit quand du contenu s'ajoute au-dessus). Rien n'est retiré
 * ensuite : remonter ne fait que rendre davantage.
 *
 * Ouverture au milieu (`around`, fiche 319 : la position de lecture reprise au lancement) : une
 * tranche autour de l'élément seulement, bornée aussi vers le bas ; un second repère, en bas, fait
 * rendre la suite page par page quand le défilement en approche (ce qui s'ajoute sous ce qu'on lit
 * ne le déplace pas). Sans cette borne, reprendre près du haut d'un long fil rendait presque tout
 * le fil d'un coup : le coût que la fiche 193 a retiré. `around` ne compte qu'à l'ouverture.
 *
 * Un élément à montrer hors de ce qui est rendu (`reveal`, sommaire), au-dessus ou en dessous : une
 * tranche autour de lui, comme pour la reprise (fiche 319) ; la suite se rend en défilant. Tout le
 * fil n'est rendu que pour la recherche dans le fil (`complete`). Le fil, lui, est entier en
 * mémoire : export, copie, modifications et totaux ne dépendent pas de ce qui est rendu.
 *
 * `firstIdOf` : identifiant du premier élément du fil d'une entrée (croissant dans l'ordre).
 */
export function useEntryWindow<E>(
  entries: readonly E[],
  firstIdOf: (entry: E) => number,
  options: {
    complete: boolean
    /** Élément à montrer (sommaire) : une demande, appliquée une fois (nouveau `seq`). */
    reveal?: RevealRequest | undefined
    around?: number | undefined
    /**
     * Demandes du bas (envoi, « Aller en bas », élément arrivé pendant qu'on suit le bas ; un
     * compteur) : une tranche bornée en bas est remplacée par la dernière page, les précédentes se
     * rendent en remontant (fiche 319, seconde relecture). Sans cela, le bas se rendait page par
     * page jusqu'à la fin, le fil défilant tout seul pendant des secondes.
     */
    toEnd?: number
  }
) {
  const idAt = (index: number) => {
    const entry = entries[Math.max(0, index)]
    return entry === undefined ? 0 : firstIdOf(entry)
  }
  /** Entrée qui contient l'élément `id` : la dernière qui commence avant lui. */
  const containing = (id: number) =>
    Math.max(
      0,
      entries.findLastIndex((entry) => firstIdOf(entry) <= id)
    )
  /** Tranche autour de l'élément `id` : quelques entrées au-dessus, une page en dessous. */
  const around = (id: number): Range => {
    const at = containing(id)
    const after = at + 1 + PAGE_ENTRIES
    return { from: idAt(at - AROUND_BEFORE), to: after < entries.length ? idAt(after) : null }
  }
  /** Tranche d'ouverture : par la fin, ou autour de l'élément `around`. */
  const opening = (): Range =>
    options.around === undefined
      ? { from: idAt(entries.length - INITIAL_ENTRIES), to: null }
      : around(options.around)
  /** `null` tant que le fil est vide (pas arrivé). */
  const [range, setRange] = useState<Range | null>(() => (entries.length ? opening() : null))
  if (range === null && entries.length) setRange(opening())
  const fromId = range?.from ?? 0
  const toId = range?.to ?? null
  const found = entries.findIndex((entry) => firstIdOf(entry) >= fromId)
  const start = found === -1 ? Math.max(0, entries.length - INITIAL_ENTRIES) : found
  const below = toId === null ? -1 : entries.findIndex((entry) => firstIdOf(entry) >= toId)
  const end = below === -1 ? entries.length : Math.max(start + 1, below)

  // Ajustements pendant le rendu : tout le fil pour la recherche, ou jusqu'à l'élément à montrer.
  if (options.complete && (start > 0 || toId !== null)) setRange({ from: idAt(0), to: null })
  // L'élément à montrer est une demande ponctuelle (comme `toEnd`), appliquée une fois, à chaque
  // nouvelle demande (`seq`) : restée posée, elle reprenait la main après un « Aller en bas » et
  // faisait rendre tout le fil depuis lui (fiche 319, troisième relecture) ; comparée par son seul
  // identifiant, le même message demandé de nouveau ne faisait plus rien (contre-revue).
  const [revealSeen, setRevealSeen] = useState<number | undefined>(undefined)
  const asked = options.reveal
  const reveal = asked && asked.seq !== revealSeen ? asked.id : undefined
  if (asked && asked.seq !== revealSeen) setRevealSeen(asked.seq)
  // Élément hors de ce qui est rendu, au-dessus ou en dessous : une tranche autour de lui, pas tout
  // le fil depuis lui jusqu'à la fin (fiche 319 ; la suite se rend en défilant, fiche 193).
  const outside =
    reveal !== undefined && (reveal < idAt(start) || (toId !== null && reveal >= toId))
  if (reveal !== undefined && outside) setRange(around(reveal))
  // Le bas demandé : la dernière page seulement.
  const [endAsked, setEndAsked] = useState(options.toEnd)
  if (options.toEnd !== endAsked) {
    setEndAsked(options.toEnd)
    if (toId !== null) setRange({ from: idAt(entries.length - INITIAL_ENTRIES), to: null })
  }

  const sentinel = useRef<HTMLDivElement>(null)
  const sentinelBelow = useRef<HTMLDivElement>(null)
  /** Défilement juste avant d'ajouter une page au-dessus : de quoi garder ce qu'on lit en place. */
  const before = useRef<{ scroller: HTMLElement; top: number; height: number } | null>(null)
  /** Premier élément de la page d'avant, rendue quand le repère du haut approche. */
  const nextId = start > 0 ? idAt(start - PAGE_ENTRIES) : undefined
  useEffect(() => {
    const el = sentinel.current
    const scroller = el?.closest<HTMLElement>('.scroll')
    if (!el || !scroller || nextId === undefined || typeof IntersectionObserver === 'undefined') {
      return
    }
    // Un observateur neuf à chaque page : son premier rappel dit si le repère est encore proche,
    // et la page suivante se rend dans une autre tâche (pas de longue tâche d'un seul tenant).
    const observer = new IntersectionObserver(
      (records) => {
        if (!records.some((r) => r.isIntersecting)) return
        before.current = { scroller, top: scroller.scrollTop, height: scroller.scrollHeight }
        setRange((r) => ({ from: nextId, to: r?.to ?? null }))
      },
      { root: scroller, rootMargin: `${AHEAD_PX}px 0px 0px 0px` }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [start, nextId])
  // Page suivante en dessous (ouverture au milieu) : rendue quand le repère du bas approche.
  const laterId = end + PAGE_ENTRIES < entries.length ? idAt(end + PAGE_ENTRIES) : null
  useEffect(() => {
    const el = sentinelBelow.current
    const scroller = el?.closest<HTMLElement>('.scroll')
    if (!el || !scroller || toId === null || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (records) => {
        if (!records.some((r) => r.isIntersecting)) return
        setRange((r) => ({ from: r?.from ?? 0, to: laterId }))
      },
      { root: scroller, rootMargin: `0px 0px ${AHEAD_PX}px 0px` }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [end, toId, laterId])
  // Page ajoutée au-dessus : Chromium garde ce qu'on lit en place (ancrage du défilement), sauf
  // tout en haut (`scrollTop` à 0, touche Origine) où il n'ancre rien. Là, on décale nous-mêmes.
  useLayoutEffect(() => {
    const was = before.current
    if (!was) return
    before.current = null
    const grown = was.scroller.scrollHeight - was.height
    if (grown > 0 && was.scroller.scrollTop === was.top) was.scroller.scrollTop = was.top + grown
  }, [start])
  return { start, end, sentinel, sentinelBelow }
}

/**
 * Ce que la tranche rendue dit et fait (fiches 193, 319) : l'élément demandé amené à l'écran, une
 * fois par demande (`seq`, même élément compris) ; la tranche bornée en bas dite à l'app (son bas
 * n'est pas celui du fil), et plus rien au démontage (page Activité).
 */
export function useSliceSignals(
  thread: RefObject<HTMLDivElement | null>,
  reveal: RevealRequest | undefined,
  bounded: boolean,
  onBounded: ((bounded: boolean) => void) | undefined
) {
  const revealId = reveal?.id
  const revealSeq = reveal?.seq
  useEffect(() => {
    if (revealId === undefined) return
    thread.current
      ?.querySelector(`[data-item-id="${revealId}"]`)
      ?.scrollIntoView({ block: 'start' })
  }, [thread, revealId, revealSeq])
  useEffect(() => onBounded?.(bounded), [bounded, onBounded])
  useEffect(() => () => onBounded?.(false), [onBounded])
}
