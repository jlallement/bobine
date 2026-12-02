import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject
} from 'react'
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
  // Chaque demande a son numéro (`seq`) : le même message demandé de nouveau (sommaire, après
  // « Aller en bas ») est une nouvelle demande (fiche 319, contre-revue).
  const [asked, setAsked] = useState<{ visit: number; seq: number } | null>(null)
  const goNow = reveal.go
  const go = useCallback(
    (id: number) => {
      setAsked((last) => ({ visit: visit.count, seq: (last?.seq ?? 0) + 1 }))
      goNow(id)
    },
    [goNow, visit.count]
  )
  const request =
    asked?.visit === visit.count && reveal.id !== undefined
      ? { id: reveal.id, seq: asked.seq }
      : undefined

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

  return { request, go, around: targetId, news }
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
  /** Tour en cours, cartes en attente : plancher de hauteur du tour (fiche 313). */
  busy?: boolean
  cards?: number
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
    onScroll: bottom.onScroll,
    reveal: {
      ...reading,
      bounded: bottom.bounded,
      // Pour le fil : sur quoi il s'ouvre, le bas demandé, sa tranche bornée.
      slice: { around: reading.around, toEnd: bottom.toEnd, onBounded: bottom.setBounded }
    }
  }
}

/**
 * Le bas demandé sur un fil ouvert au milieu (fiche 319, relectures 2 et 3) : la tranche rendue y
 * est bornée en bas (`useEntryWindow`, `around`), et son bas n'est pas celui du fil.
 * - « Aller en bas », un message envoyé, Fin ou ⌘↓ (le fil a le clavier), un élément qui arrive
 *   pendant qu'on suit le bas : la dernière page (`toEnd`), au lieu de toutes les pages jusqu'à la
 *   fin pendant que le fil défile seul.
 * - Arrivé au bas de la tranche (molette, barre de défilement) : le suivi du bas n'est pas armé
 *   (`leave` de `useThreadScroll`, inchangé) ; sinon le fil se recollait en bas à chaque page
 *   rendue par le repère du bas, et défilait seul jusqu'à la fin.
 * - `bounded` vient du fil (`Transcript`, `onBounded`) : la flèche reste tant que le bas du fil
 *   n'est pas rendu.
 */
function useBottomRequests(
  thread: Pick<
    ReturnType<typeof useThreadScroll>,
    'scroller' | 'atBottom' | 'scrollToBottom' | 'followSent' | 'onScroll' | 'leave'
  >,
  shown: { items: readonly unknown[]; empty: boolean }
) {
  const { scroller, atBottom } = thread
  const count = shown.items.length
  const { empty } = shown
  const [toEnd, setToEnd] = useState(0)
  const ask = useCallback(() => setToEnd((n) => n + 1), [])
  const [bounded, setBounded] = useState(false)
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
  // Au bas de la tranche : le suivi du bas lâché aussitôt armé, au défilement comme à sa fin
  // (`scrollend`, où `useThreadScroll` le réarme d'après la place du fil).
  const atSliceBottom = () => {
    const el = scroller.current
    return bounded && !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 60
  }
  const onScroll = () => {
    thread.onScroll()
    if (atSliceBottom()) thread.leave()
  }
  const onScrollEnd = useEffectEvent(() => {
    if (atSliceBottom()) thread.leave()
  })
  useEffect(() => {
    const el = scroller.current
    if (!el || empty) return
    // Après l'écouteur de `useThreadScroll`, posé avant (ordre des crochets).
    const ended = () => onScrollEnd()
    el.addEventListener('scrollend', ended)
    return () => el.removeEventListener('scrollend', ended)
  }, [scroller, empty])
  // Fin et ⌘↓ (Ctrl+Fin) quand le fil a le clavier : comme « Aller en bas ».
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!bounded || !isBottomKey(event)) return
    const target = event.target instanceof Element ? event.target : null
    const inThread = !target || target === document.body || !!scroller.current?.contains(target)
    if (!inThread || target?.closest('input, textarea, [contenteditable]')) return
    event.preventDefault()
    scrollToBottom()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listener, true)
    return () => window.removeEventListener('keydown', listener, true)
  }, [])
  return { toEnd, bounded, setBounded, scrollToBottom, followSent, onScroll }
}

/** Touche qui mène au bas du fil : Fin, ⌘↓, Ctrl+Fin. */
export function isBottomKey(
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>
): boolean {
  if (event.altKey || event.shiftKey) return false
  if (event.key === 'End') return !event.metaKey
  return event.key === 'ArrowDown' && event.metaKey && !event.ctrlKey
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
