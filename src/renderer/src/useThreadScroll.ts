import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { TranscriptItem } from '@shared/transcript'

/**
 * Aller à un message : sans image de défilement depuis ce délai (rien à défiler, ou fin sans
 * `scrollend`), le suivi du bas se règle de nouveau d'après la place du fil.
 */
const LEAVE_IDLE_MS = 300

/** Cartes du fil qui attendent une réponse : autorisations et questions (plancher, fiche 313). */
export function waitingCards(items: readonly TranscriptItem[]): number {
  return items.filter(
    (item) =>
      (item.kind === 'tool' && item.permission?.state === 'pending') ||
      (item.kind === 'elicitation' && item.state === 'pending')
  ).length
}

/** Rétrécissement au-delà duquel le plancher du tour est lâché (≈ une ligne, fiche 313). */
const FLOOR_SLACK_PX = 60

/** Blanc que le plancher du tour peut laisser sous le contenu, au plus (≈ deux lignes). */
const FLOOR_CAP_PX = 90

/**
 * Hauteur du contenu de la colonne, plancher compris ou non, sans rien écrire : le bas de son
 * dernier élément, plus ce qu'elle ajoute dessous (`below`, relevé quand le plancher n'agit pas).
 */
function contentHeight(column: HTMLElement, below: { current: number }): number {
  const height = column.offsetHeight
  const last = column.lastElementChild
  if (!last) return height
  const bottom = last.getBoundingClientRect().bottom - column.getBoundingClientRect().top
  const set = parseFloat(column.style.minHeight) || 0
  if (!set || height > set) below.current = height - bottom
  return bottom + below.current
}

/** Hauteur minimale d'un élément du fil (plancher du tour, fiche 313). */
function setMinHeight(element: HTMLElement, value: string) {
  element.style.minHeight = value
}

/**
 * Suivi du bas du fil : il défile tout seul tant que l'utilisateur est en bas, et la flèche « Aller
 * en bas » (fiche 050) se montre quand on l'a remonté. `scroller` va sur l'élément qui défile.
 * Pointeur sur une carte marquée `data-scroll-hold` (propositions de filles, souvenir à décider) : le fil attend
 * qu'il en sorte pour suivre, sans quoi la ligne visée remonte sous le pointeur (fiche 124), et sa
 * hauteur est gardée, sans quoi un bas qui rétrécit la fait descendre sous lui (fiche 250) ; ce qui
 * arrive en bas pendant ce temps montre la flèche, sans défiler.
 * Un message envoyé ramène toujours en bas (`followSent`, fiche 127) : sinon on croit qu'il n'est
 * pas parti. `reveal.go` : aller à un message pas encore rendu d'un long fil (sommaire, fiche 193) ; le
 * fil le rend (`reveal`) et l'amène à l'écran, le suivi du bas est lâché.
 */
export function useThreadScroll(options: {
  /** Change avec la conversation : elle s'ouvre en bas de son fil. */
  conversation: string | null
  /** Éléments du fil : quand ils changent, on reste en bas si on y était. */
  items: unknown
  /** Fil vide (accueil) : l'élément qui défile n'est pas affiché. */
  empty: boolean
  /** Un tour est en cours dans la conversation affichée : le fil ne rétrécit pas (fiche 313). */
  busy?: boolean
  /**
   * Cartes qui attendent une réponse (autorisation, question) : une carte répondue qui rétrécit
   * relâche le plancher du tour ; rien d'autre (fiche 313).
   */
  cards?: number
}) {
  const { conversation, items, empty, busy = false, cards = 0 } = options
  const scroller = useRef<HTMLDivElement>(null)
  // Défile automatiquement tant que l'utilisateur est en bas du fil.
  const stickToBottom = useRef(true)
  // Flèche « Aller en bas » : relevée d'après la place réelle du fil, pas seulement au défilement :
  // un fil plus court que la page (autre conversation, fenêtre agrandie) n'en a pas.
  const [atBottom, setAtBottom] = useState(true)
  /** Dernière position connue du fil : dit dans quel sens on vient de défiler. */
  const lastScrollTop = useRef(0)
  // Pointeur sur une carte qui demande que le fil ne bouge pas sous lui.
  const held = useRef(false)
  /**
   * Appui en cours dans le fil (fiche 250) : le suivi du bas attend le relâché. Sinon le fil, à
   * moins de 60 px du bas, était ramené tout en bas entre l'appui et le relâché (la hauteur gardée
   * à l'appui, ou un élément qui arrive, le redimensionne) : le relâché tombait sous la cible, et
   * le clic était perdu (relevé sous Linux : appui sur « Autoriser une fois », relâché sur la note
   * en dessous).
   */
  const pressing = useRef(false)
  /**
   * Dernière position connue du pointeur (fiches 272 et 331). Quand le fil défile ou grandit sous
   * un pointeur immobile (suivi du bas, saut en bas d'un envoi), Chromium signale la carte passée
   * dessous (`pointerover`) à la même position : ce n'est pas un geste, la carte ne retient pas le
   * fil. Sinon une carte « Retenir ce souvenir ? » qui arrive sous le pointeur au repos figeait le
   * fil, et la question qui la suit restait sous le pli (recette de la rc.2). Un vrai mouvement
   * sur la carte la fait retenir (fiche 124).
   */
  const pointer = useRef<{ x: number; y: number } | null>(null)
  /**
   * Colonne dont la hauteur est gardée (fiche 250) : tant que le pointeur retient le fil
   * (`held`) ou qu'un appui y est en cours (`pressing`), la colonne garde en `min-height` la hauteur
   * de défilement du moment où cela a commencé. Sinon un bas du fil qui rétrécit (fin d'un tour) borne
   * le défilement à la nouvelle hauteur, et le contenu descend sous le pointeur : `data-scroll-hold`
   * arrête le suivi du bas, pas ce bornage du navigateur.
   */
  const kept = useRef<HTMLElement | null>(null)
  const keepHeight = useCallback(() => {
    const el = scroller.current
    const column = el?.firstElementChild
    if (kept.current || !el || !(column instanceof HTMLElement)) return
    // Haut de la colonne dans le contenu qui défile (`offsetTop` se compte depuis un autre parent).
    const top = column.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
    kept.current = column
    column.style.minHeight = `${el.scrollHeight - top}px`
  }, [])
  /**
   * Plancher de la colonne pendant un tour (fiche 313) : sa plus grande hauteur depuis le début du
   * tour, pour la largeur du moment. Une phrase de l'agent qui rentre dans un groupe d'outils, une
   * fois suivie d'une commande, ôte une ligne au bas du fil : sans plancher, le navigateur borne le
   * défilement à la nouvelle hauteur, le fil descend d'une ligne, puis remonte à la phrase
   * suivante, une fois par commande. Libéré à la fin du tour, à un changement de conversation ou de
   * largeur.
   */
  const floor = useRef<{ column: HTMLElement; px: number; width: number; in: string | null }>(null)
  /** Rend sa vraie hauteur au fil quand plus rien ne la garde (le plancher du tour reste). */
  const freeHeight = useCallback(() => {
    if (held.current || pressing.current || !kept.current) return
    kept.current.style.minHeight = floor.current ? `${floor.current.px}px` : ''
    kept.current = null
  }, [])
  /** Lâche le plancher du tour (sa hauteur gardée par un pointeur ou un appui reste). */
  const releaseFloor = useCallback(() => {
    const current = floor.current
    if (!current) return
    if (!kept.current && current.column.style.minHeight) setMinHeight(current.column, '')
    floor.current = null
  }, [])
  /**
   * Ce que la colonne ajoute sous son dernier élément (marges, place de la saisie qui flotte), relevé
   * quand aucun plancher n'agit : la hauteur du contenu se lit alors sans ôter le plancher.
   */
  const below = useRef(0)
  /** Cartes en attente au dernier relevé : une de moins, c'est une carte répondue. */
  const answeredCards = useRef(cards)
  /**
   * Après chaque changement du fil : le plancher suit la hauteur, ne descend jamais d'une ligne.
   * Lecture seule tant que le fil grandit (seconde revue de la 313, C) : `min-height` n'est écrit
   * que quand le contenu passe sous le plancher, ou pour le lâcher ; une seule mise en page par
   * changement, comme avant la 313.
   */
  const holdFloor = useCallback(() => {
    const el = scroller.current
    const column = el?.firstElementChild
    const current = floor.current
    const stale =
      !!current &&
      (current.column !== column ||
        current.width !== el?.clientWidth ||
        current.in !== conversation)
    if (current && stale) releaseFloor()
    if (!el || !(column instanceof HTMLElement)) return
    if (!busy) {
      // Fin du tour : le plancher reste s'il ne retient qu'une ligne (le lâcher faisait sauter le
      // fil, −50 px puis +54 px, seconde revue de la 313, C), jusqu'au prochain message
      // (`followSent`) ; au-delà d'une ligne de blanc, ou dépassé par le fil, il est lâché.
      const current = floor.current
      if (current) {
        const natural = contentHeight(column, below)
        if (natural >= current.px || current.px - natural > FLOOR_SLACK_PX) releaseFloor()
      }
      return
    }
    // Lire la hauteur force la mise en page : un fil qui vient de rétrécir sous un plancher trop
    // bas y est borné par le navigateur. Ce défilement n'est pas un geste : le bas suivi est rendu
    // après (troisième passe de la 313, point 1).
    const stuck = stickToBottom.current && !held.current && !pressing.current
    const natural = contentHeight(column, below)
    // Une carte répondue (autorisation, question) qui se replie : le fil reprend sa vraie hauteur
    // (revue de la 313, point 7). Une phrase qui rentre dans un groupe, même de deux lignes à
    // l'écran, ne lâche jamais le plancher (revue UI) : il tient jusqu'au message suivant.
    const answered = cards < answeredCards.current
    answeredCards.current = cards
    const before = floor.current?.px ?? 0
    // Jamais plus de deux lignes de blanc (troisième passe, point 2) : un pli replié, une recherche
    // refermée ne laissent pas l'écran vide.
    const px = Math.min(
      answered && before - natural > FLOOR_SLACK_PX ? natural : Math.max(before, natural),
      natural + FLOOR_CAP_PX
    )
    floor.current = { column, px, width: el.clientWidth, in: conversation }
    if (!kept.current) {
      const set = parseFloat(column.style.minHeight) || 0
      if (natural < px) {
        if (set !== px) setMinHeight(column, `${px}px`)
      } else if (set > natural) setMinHeight(column, '')
    }
    if (stuck) {
      el.scrollTop = el.scrollHeight
      lastScrollTop.current = el.scrollTop
    }
  }, [busy, conversation, cards, releaseFloor])
  /**
   * Aller à un message (sommaire, message à rendre ; chasse 1.3) : le suivi du bas est lâché
   * jusqu'à la fin du défilement doux (`scrollend`). Ses premières images restent à moins de 60 px
   * du bas : sans cela, elles le reprenaient, et un fil qui change de taille à ce moment-là (bobine
   * de fin de tour retirée, image chargée) ramenait le fil en bas, loin du message visé.
   */
  const leaving = useRef(false)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const stopLeaving = useCallback(() => {
    clearTimeout(leaveTimer.current)
    leaving.current = false
  }, [])
  useEffect(() => stopLeaving, [stopLeaving])
  /** Plus aucune image de défilement depuis `LEAVE_IDLE_MS` : le défilement est fini. */
  const armLeave = () => {
    clearTimeout(leaveTimer.current)
    leaveTimer.current = setTimeout(() => {
      stopLeaving()
      measureBottom()
    }, LEAVE_IDLE_MS)
  }
  // Message à rendre et à montrer, pour cette conversation seulement.
  const [reveal, setReveal] = useState<{ id: number; in: string | null }>()
  const measureBottom = useCallback(() => {
    const el = scroller.current
    // Pointeur sur une carte qui retient le fil, ou appui en cours : le suivi reste tel quel (il
    // rattrape le bas à la sortie ou au relâché), mais la flèche dit ce qui est arrivé en bas hors
    // de vue (recette rc.4, fiche 250 ; seconde chasse : aussi pendant l'appui) ; sinon une demande
    // d'autorisation de la mère reste cachée sans aucun signe. Rien ne défile : la flèche est posée
    // sur le fil, la cible visée ne bouge pas.
    if (held.current || pressing.current) {
      if (el) setAtBottom(!leaving.current && el.scrollHeight - el.scrollTop - el.clientHeight < 60)
      return
    }
    stickToBottom.current =
      !leaving.current && (!el || el.scrollHeight - el.scrollTop - el.clientHeight < 60)
    lastScrollTop.current = el?.scrollTop ?? 0
    setAtBottom(stickToBottom.current)
  }, [])
  // Défilement vers le haut que l'événement `scroll` n'a pas encore dit (il n'arrive qu'à l'image
  // suivante) : il décroche du bas avant tout rattrapage. Sans cela, un pointeur qui quitte une carte
  // `data-scroll-hold` pendant qu'on remonte (le contenu glisse sous lui), un élément qui arrive ou
  // un redimensionnement dans cet intervalle ramenaient le fil en bas (fiche 270).
  const noteScrolledUp = useCallback(() => {
    const el = scroller.current
    if (!el || el.scrollTop >= lastScrollTop.current - 1) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight >= 60) stickToBottom.current = false
  }, [])
  // Autre conversation : elle s'ouvre en bas de son fil.
  useLayoutEffect(() => {
    stopLeaving()
    stickToBottom.current = true
  }, [conversation, stopLeaving])
  useLayoutEffect(() => {
    const el = scroller.current
    holdFloor()
    noteScrolledUp()
    if (el && stickToBottom.current && !held.current && !pressing.current) {
      el.scrollTop = el.scrollHeight
    }
    measureBottom()
  }, [items, measureBottom, noteScrolledUp, holdFloor])
  // Écouteurs natifs sur le document (comme la liste figée de la fiche 095) : `pointerover` arrive
  // à chaque élément survolé ; `pointerout` sans destination : sortie de la fenêtre.
  useEffect(() => {
    const release = () => {
      if (!held.current) return
      held.current = false
      freeHeight()
      const el = scroller.current
      noteScrolledUp()
      if (el && stickToBottom.current && !pressing.current) el.scrollTop = el.scrollHeight
      measureBottom()
    }
    /** Position d'un évènement du pointeur ; `null` sans coordonnées. */
    const atOf = (event: PointerEvent) =>
      typeof event.clientX === 'number' ? { x: event.clientX, y: event.clientY } : null
    const same = (a: { x: number; y: number } | null, b: { x: number; y: number } | null) =>
      !!a && !!b && a.x === b.x && a.y === b.y
    /** Carte du fil qui demande de ne pas défiler sous le pointeur, sous `target`. */
    const holdCard = (target: EventTarget | null) => {
      const card = target instanceof Element ? target.closest('[data-scroll-hold]') : null
      return !!card && !!scroller.current?.contains(card)
    }
    const hold = () => {
      held.current = true
      keepHeight()
    }
    // Position réelle du pointeur, au clic comme au mouvement (pas seulement à l'entrée d'une
    // carte : le clic d'envoi a lieu ailleurs dans la carte). Un vrai mouvement sur une carte la
    // fait retenir, même sans changer d'élément (carte arrivée sous le pointeur, puis visée).
    const track = (event: PointerEvent) => {
      const at = atOf(event)
      if (!at) return
      const moved = !same(at, pointer.current)
      pointer.current = at
      if (moved && event.type === 'pointermove' && !held.current && holdCard(event.target)) hold()
    }
    const over = (event: PointerEvent) => {
      const at = atOf(event)
      // Pointeur immobile : le fil a bougé dessous, ce n'est pas un geste (fiche 331).
      const still = same(at, pointer.current)
      if (at) pointer.current = at
      if (!holdCard(event.target)) release()
      else if (!still) hold()
    }
    const out = (event: PointerEvent) => {
      if (!event.relatedTarget) release()
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    document.addEventListener('pointerdown', track, true)
    document.addEventListener('pointermove', track, true)
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('pointerdown', track, true)
      document.removeEventListener('pointermove', track, true)
    }
  }, [measureBottom, noteScrolledUp, keepHeight, freeHeight])
  // Appui dans le fil (fiche 250) : sa hauteur est gardée jusqu'au relâché. Sinon, un bas du fil
  // qui rétrécit entre les deux (fin d'un tour) ramène le fil, s'il était près du bas, sous le
  // pointeur (le navigateur borne le défilement à la nouvelle hauteur) : le relâché tombe ailleurs
  // que l'appui, et le clic est perdu. La hauteur réservée est celle du défilement au moment de
  // l'appui (marges du bas comprises) : rien ne bouge. Libérée après le `click`, qui suit
  // `pointerup` dans la même tâche ; le fil reprend alors sa vraie hauteur, et rattrape le bas s'il
  // le suivait (`pressing`). Pointeur déjà sur une carte qui retient le fil : la hauteur gardée
  // depuis qu'il y est arrivé reste la même (`keepHeight`).
  useEffect(() => {
    let unpress: ReturnType<typeof setTimeout> | undefined
    const free = () => {
      clearTimeout(unpress)
      if (!pressing.current) return
      pressing.current = false
      freeHeight()
      const el = scroller.current
      noteScrolledUp()
      if (el && stickToBottom.current && !held.current) el.scrollTop = el.scrollHeight
      measureBottom()
    }
    const keep = (event: PointerEvent) => {
      free()
      // Bouton principal seulement : un clic droit ouvre un menu, sans `click` à protéger.
      if (event.button !== 0) return
      const el = scroller.current
      const column = el?.firstElementChild
      if (!el || !(column instanceof HTMLElement)) return
      if (!(event.target instanceof Node) || !el.contains(event.target)) return
      pressing.current = true
      keepHeight()
    }
    const letGo = () => {
      clearTimeout(unpress)
      unpress = setTimeout(free)
    }
    document.addEventListener('pointerdown', keep, true)
    document.addEventListener('pointerup', letGo, true)
    document.addEventListener('pointercancel', letGo, true)
    window.addEventListener('blur', letGo)
    return () => {
      document.removeEventListener('pointerdown', keep, true)
      document.removeEventListener('pointerup', letGo, true)
      document.removeEventListener('pointercancel', letGo, true)
      window.removeEventListener('blur', letGo)
      free()
    }
  }, [measureBottom, noteScrolledUp, keepHeight, freeHeight])
  // Fil ou fenêtre qui changent de taille (image chargée, détail déplié, fenêtre redimensionnée) :
  // on reste en bas si on y était, et la flèche suit.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      noteScrolledUp()
      if (stickToBottom.current && !held.current && !pressing.current) {
        el.scrollTop = el.scrollHeight
      }
      measureBottom()
    })
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    // Fin d'un défilement (doux ou non) : un message visé est atteint, le suivi se règle d'après la
    // place réelle du fil (il reprend si le message était tout en bas).
    const ended = () => {
      if (!leaving.current) return
      stopLeaving()
      measureBottom()
    }
    el.addEventListener('scrollend', ended)
    return () => {
      observer.disconnect()
      el.removeEventListener('scrollend', ended)
    }
  }, [empty, measureBottom, noteScrolledUp, stopLeaving])
  // Un pli replié par l'utilisateur (groupe d'outils, carte) : le plancher du tour est lâché, le
  // fil reprend sa vraie hauteur (troisième passe de la 313, point 2). `toggle` ne remonte pas :
  // écouté à la capture.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const folded = (event: Event) => {
      if (event.target instanceof HTMLDetailsElement && !event.target.open) releaseFloor()
    }
    el.addEventListener('toggle', folded, true)
    return () => el.removeEventListener('toggle', folded, true)
  }, [empty, releaseFloor])
  // Seul un défilement vers le haut décroche du bas du fil. Chromium décale aussi le défilement
  // quand un contenu grandit au-dessus (image chargée : il garde la place de ce qu'on lit) ; ce
  // décalage, vers le bas, ne doit pas arrêter le suivi, sinon la fin de la réponse reste cachée.
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight
    if (leaving.current) {
      // Le défilement vers le message est en cours : sa fin (`scrollend`, ou plus aucune image
      // depuis un moment) reprend le suivi.
      armLeave()
      stickToBottom.current = false
    } else if (gap < 60) stickToBottom.current = true
    else if (el.scrollTop < lastScrollTop.current - 1) stickToBottom.current = false
    lastScrollTop.current = el.scrollTop
    setAtBottom(stickToBottom.current)
  }
  const scrollToBottom = () => {
    const el = scroller.current
    if (!el) return
    stopLeaving()
    stickToBottom.current = true
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }
  // Message envoyé : en bas tout de suite (sans défilement doux), le suivi repris, même pointeur
  // sur une carte qui retient le fil ; la bulle et la réponse qui arrivent sont suivies.
  const followSent = () => {
    held.current = false
    // Envoyé d'un clic : le `click` est parti, l'appui ne retient plus le fil.
    pressing.current = false
    freeHeight()
    // Nouveau message : le plancher du tour d'avant ne retient plus rien (fiche 313).
    releaseFloor()
    stopLeaving()
    stickToBottom.current = true
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
    measureBottom()
  }
  /**
   * Le fil va défiler vers un message : le suivi du bas est lâché jusqu'à la fin du défilement
   * (`scrollend`, ou plus aucune image depuis `LEAVE_IDLE_MS` : message déjà à sa place).
   */
  const leave = () => {
    stickToBottom.current = false
    setAtBottom(false)
    leaving.current = true
    armLeave()
  }
  const revealItem = (id: number) => {
    leave()
    setReveal({ id, in: conversation })
  }
  return {
    scroller,
    atBottom,
    onScroll,
    scrollToBottom,
    followSent,
    leave,
    reveal: { id: reveal?.in === conversation ? reveal.id : undefined, go: revealItem }
  }
}
