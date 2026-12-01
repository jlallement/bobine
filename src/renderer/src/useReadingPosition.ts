import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useThreadScroll } from './useThreadScroll'
import { launchRestore, loadReading, readingOf, saveReading } from './reading-position'

/** Défilement calme depuis ce délai : la position est écrite. */
const SAVE_DELAY_MS = 250
/** Fil de la conversation rouverte toujours pas arrivé après ce délai : on n'attend plus. */
const WAIT_LIMIT_MS = 10_000
/** Fil d'une conversation enregistrée toujours pas arrivé : l'accueil plutôt qu'une zone vide. */
export const LOADING_LIMIT_MS = 5000
/** Images pendant lesquelles le repère est tenu à sa place (réponses qui se mettent en page). */
const HOLD_FRAMES = 20

/**
 * Reprendre où on en était (fiche 319) : au lancement, la conversation rouverte (fiche 243) revient
 * à la position de lecture retenue ; ensuite, la position du fil affiché est retenue à chaque
 * défilement, à chaque changement de conversation et quand la page s'en va — pour une conversation
 * enregistrée seulement (pas un brouillon : celui du lancement ne remplace pas la position d'une
 * conversation qu'on n'a pas pu rouvrir, dossier pas encore monté par exemple).
 *
 * Le fil s'ouvre directement autour du repère (`around`, `useEntryWindow` : une tranche bornée,
 * pas tout un long fil, fiche 193), et le repère est mis à sa place avant la première image (effet
 * de mise en page, après celui de `useThreadScroll`, qui a posé le fil en bas) ; le suivi du bas est
 * lâché par son `leave` (fiches 050, 124, 250), qui reste inchangé. Retenue en bas, ou d'une autre
 * conversation : rien ne bouge, le fil s'ouvre en bas.
 *
 * `news` : le fil a reçu des éléments depuis la position retenue (avis de la relance, compte rendu,
 * suite) ; une pastille le dit sur la flèche « Aller en bas », jusqu'à ce qu'on y descende.
 *
 * Rend aussi l'« aller à un message » à passer au fil, limité à la visite en cours de la
 * conversation : sans cela, revenir plus tard sur elle la rouvrait sur le message visé (le fil
 * remonté avec l'ancienne demande) au lieu du bas — vrai aussi du sommaire (fiche 173).
 */
export function useReadingPosition(options: {
  conversation: string | null
  /** Éléments du fil affiché. */
  items: readonly { id: number }[]
  /** Fil vide (accueil) : l'élément qui défile n'est pas affiché. */
  empty: boolean
  /** Conversation pas enregistrée (brouillon) : sa position n'est pas retenue. */
  draft: boolean
  scroller: RefObject<HTMLDivElement | null>
  /** Le fil suit le bas (`useThreadScroll`). */
  atBottom: boolean
  /** Lâcher le suivi du bas (`useThreadScroll`). */
  leave: () => void
  reveal: { id: number | undefined; go: (id: number) => void }
}) {
  const { conversation, items, empty, draft, scroller, atBottom, leave, reveal } = options
  // Position retenue au lancement précédent : lue une fois.
  const [saved] = useState(loadReading)
  // Position du lancement rendue (ou rien à rendre) : la position affichée peut être retenue.
  const [settled, setSettled] = useState(false)
  const settledRef = useRef(false)
  /** Conversation dont la position vient d'être rendue : pas réécrite « en bas » pour autant. */
  const restoredFor = useRef<string | null>(null)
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
  const lastId = items.at(-1)?.id
  const current = useRef({ conversation, atBottom, draft, lastId })
  useEffect(() => {
    current.current = { conversation, atBottom, draft, lastId }
  }, [conversation, atBottom, draft, lastId])
  const write = useCallback(() => {
    const now = current.current
    if (!settledRef.current || !now.conversation || now.draft) return
    saveReading(readingOf(now.conversation, scroller.current, now.atBottom, now.lastId))
  }, [scroller])

  // Au lancement : la conversation rouverte revient à sa position (calculé tant que ce n'est pas
  // réglé : seulement les premiers rendus).
  const plan = settled
    ? null
    : launchRestore(saved, { conversation, itemIds: items.map((item) => item.id) })
  const kind = plan?.kind
  const targetId = plan?.kind === 'restore' ? plan.itemId : undefined
  const targetOffset = plan?.kind === 'restore' ? plan.offset : 0
  // Pastille « du nouveau » : depuis le dernier élément retenu, pour la conversation rouverte.
  const [newsSince, setNewsSince] = useState<{ conversation: string; lastId: number } | null>(null)
  if (newsSince && (atBottom || newsSince.conversation !== conversation)) setNewsSince(null)
  const news = !!newsSince && lastId !== undefined && lastId > newsSince.lastId

  useEffect(() => {
    if (kind !== 'wait') return
    const timer = setTimeout(settle, Math.max(0, startedAt + WAIT_LIMIT_MS - Date.now()))
    return () => clearTimeout(timer)
  }, [kind, settle, startedAt])
  useLayoutEffect(() => {
    if (kind === 'none') settle()
  }, [kind, settle])
  // Avant la première image du fil : le repère à sa place, le suivi du bas lâché. Puis tenu
  // quelques images (une réponse qui finit sa mise en page au-dessus de lui).
  const itemCount = items.length
  const newsFrom = saved?.lastItemId
  useLayoutEffect(() => {
    if (targetId === undefined || !conversation) return
    const el = scroller.current
    const place = () => {
      const found = el?.querySelector(`[data-item-id="${targetId}"]`)
      if (!el || !found) return false
      const delta =
        found.getBoundingClientRect().top - el.getBoundingClientRect().top - targetOffset
      if (Math.abs(delta) >= 1) el.scrollTop += delta
      return true
    }
    if (!place()) return
    leave()
    restoredFor.current = conversation
    if (newsFrom) setNewsSince({ conversation, lastId: newsFrom })
    let frames = 0
    let frame = requestAnimationFrame(function hold() {
      place()
      if (++frames >= HOLD_FRAMES) settle()
      else frame = requestAnimationFrame(hold)
    })
    // Premier geste de l'utilisateur (molette, clavier, appui) : la position est à lui.
    const release = () => {
      cancelAnimationFrame(frame)
      settle()
    }
    el?.addEventListener('wheel', release, { passive: true })
    el?.addEventListener('pointerdown', release)
    window.addEventListener('keydown', release, true)
    return () => {
      cancelAnimationFrame(frame)
      el?.removeEventListener('wheel', release)
      el?.removeEventListener('pointerdown', release)
      window.removeEventListener('keydown', release, true)
    }
    // `leave` change à chaque rendu (fonction de `useThreadScroll`) : lu à ce moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- voir ci-dessus
  }, [targetId, targetOffset, conversation, itemCount, newsFrom, scroller, settle])

  // Autre conversation affichée (position rendue) : elle s'ouvre en bas, retenue ainsi. Pas la
  // conversation dont la position vient d'être rendue : elle n'est pas en bas.
  useEffect(() => {
    const now = current.current
    if (!settled || !conversation || now.draft) return
    if (conversation === restoredFor.current) return
    restoredFor.current = null
    saveReading({
      conversation,
      bottom: true,
      ...(now.lastId ? { lastItemId: now.lastId } : {})
    })
  }, [settled, conversation])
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

  return { id: revealId, go, around: targetId, news }
}

/**
 * Suivi du bas du fil (`useThreadScroll`) et position de lecture retenue (fiche 319) : mêmes
 * valeurs que `useThreadScroll` ; son « aller à un message » limité à la visite en cours, avec
 * l'élément sur lequel le fil s'ouvre au lancement (`around`) et la pastille « du nouveau »
 * (`news`). Les effets de la reprise passent après ceux du suivi du bas (ordre des crochets).
 */
export function useThreadReading(options: {
  conversation: string | null
  items: readonly { id: number }[]
  empty: boolean
  draft: boolean
}) {
  const thread = useThreadScroll(options)
  const reading = useReadingPosition({
    ...options,
    scroller: thread.scroller,
    atBottom: thread.atBottom,
    leave: thread.leave,
    reveal: thread.reveal
  })
  const bottom = useBottomRequests(thread, options)
  return {
    ...thread,
    scrollToBottom: bottom.scrollToBottom,
    followSent: bottom.followSent,
    reveal: { ...reading, toEnd: bottom.toEnd, bounded: bottom.bounded }
  }
}

/**
 * Le bas demandé sur un fil ouvert au milieu (fiche 319, seconde relecture) : la tranche rendue y
 * est bornée en bas (`useEntryWindow`, `around`) ; « Aller en bas », un message envoyé, ou un
 * élément qui arrive pendant qu'on suit le bas demandent la dernière page (`toEnd`), au lieu de
 * faire rendre toutes les pages jusqu'à la fin pendant que le fil défile seul. `bounded` : la
 * tranche ne va pas jusqu'à la fin (repère du bas rendu) ; le bas de la tranche n'est pas le bas
 * du fil, la flèche reste.
 */
function useBottomRequests(
  thread: Pick<
    ReturnType<typeof useThreadScroll>,
    'scroller' | 'atBottom' | 'scrollToBottom' | 'followSent'
  >,
  shown: { conversation: string | null; items: readonly unknown[]; empty: boolean }
) {
  const { scroller, atBottom } = thread
  const { conversation, empty } = shown
  const count = shown.items.length
  const [toEnd, setToEnd] = useState(0)
  const ask = useCallback(() => setToEnd((n) => n + 1), [])
  const [bounded, setBounded] = useState(false)
  // Le repère du bas est un enfant direct du fil : suivi par ses ajouts et retraits d'entrées.
  useEffect(() => {
    const thread = scroller.current?.querySelector('[data-testid=thread]')
    if (!thread) return
    const check = () => setBounded(!!thread.querySelector(':scope > .thread-newer'))
    const frame = requestAnimationFrame(check)
    const observer = new MutationObserver(check)
    observer.observe(thread, { childList: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [scroller, conversation, empty])
  // Élément arrivé pendant qu'on suit le bas d'une tranche bornée : la dernière page.
  const [seen, setSeen] = useState(count)
  if (seen !== count) {
    setSeen(count)
    if (count > seen && atBottom && bounded) ask()
  }
  const scrollToBottom = () => {
    if (bounded) ask()
    thread.scrollToBottom()
  }
  const followSent = () => {
    if (bounded) ask()
    thread.followSent()
  }
  return { toEnd, bounded, scrollToBottom, followSent }
}

/**
 * Zone neutre tant que le fil d'une conversation enregistrée n'est pas arrivé (fiche 319) : jamais
 * l'accueil d'une nouvelle conversation sous son titre. Bornée : au-delà de `LOADING_LIMIT_MS`, on
 * cesse d'attendre (l'accueil s'affiche, comme avant) ; un nouveau chargement repart de zéro.
 */
export function useThreadLoading(loading: boolean, limitMs = LOADING_LIMIT_MS): boolean {
  const [expired, setExpired] = useState(false)
  if (!loading && expired) setExpired(false)
  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setExpired(true), limitMs)
    return () => clearTimeout(timer)
  }, [loading, limitMs])
  return loading && !expired
}
