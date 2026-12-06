import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useThreadScroll, waitingCards } from './useThreadScroll'

/** Élément qui défile, avec des dimensions choisies (jsdom n'en calcule pas). */
function fakeScroller() {
  const el = document.createElement('div')
  el.appendChild(document.createElement('div'))
  const box = { scrollHeight: 1000, clientHeight: 200, scrollTop: 0 }
  Object.defineProperties(el, {
    scrollHeight: { get: () => box.scrollHeight, configurable: true },
    clientHeight: { get: () => box.clientHeight },
    scrollTop: {
      get: () => box.scrollTop,
      set: (value: number) => {
        box.scrollTop = value
      }
    }
  })
  const scrollTo = vi.fn()
  el.scrollTo = scrollTo as typeof el.scrollTo
  return { el, box, scrollTo }
}

let resize: (() => void) | undefined
const observed: Element[] = []

beforeEach(() => {
  observed.length = 0
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe(el: Element) {
        observed.push(el)
      }
      disconnect() {}
    }
  )
})
afterEach(() => vi.unstubAllGlobals())

function setup() {
  const scroller = fakeScroller()
  const hook = renderHook(
    (props: { conversation: string | null; items: unknown[]; empty: boolean }) => {
      const thread = useThreadScroll(props)
      thread.scroller.current = scroller.el
      return thread
    },
    { initialProps: { conversation: 'c1', items: [1], empty: false } }
  )
  /** L'utilisateur fait défiler le fil jusqu'à `top`. */
  const userScroll = (top: number) => {
    scroller.box.scrollTop = top
    act(() => hook.result.current.onScroll())
  }
  return { ...scroller, ...hook, userScroll }
}

describe('suivi du bas du fil (fiche 050)', () => {
  it('le fil s’ouvre en bas, sans flèche ; le fil et son contenu sont observés', () => {
    const { box, el, result } = setup()
    expect(box.scrollTop).toBe(1000)
    expect(result.current.atBottom).toBe(true)
    expect(observed).toEqual([el, el.firstElementChild])
  })

  it('remonté : la flèche se montre, le fil ne suit plus ce qui arrive', () => {
    const { box, result, rerender, userScroll } = setup()
    userScroll(400)
    expect(result.current.atBottom).toBe(false)
    box.scrollHeight = 1500
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(400)
    expect(result.current.atBottom).toBe(false)
  })

  it('redescendu près du bas : il suit à nouveau', () => {
    const { box, result, rerender, userScroll } = setup()
    userScroll(400)
    userScroll(760)
    expect(result.current.atBottom).toBe(true)
    box.scrollHeight = 1500
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1500)
  })

  it('un décalage vers le bas (contenu grandi au-dessus) ne décroche pas', () => {
    const { box, result, rerender, userScroll } = setup()
    box.scrollHeight = 1500
    userScroll(1100)
    expect(result.current.atBottom).toBe(true)
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1500)
  })

  it('autre conversation : elle s’ouvre en bas, même si on avait remonté', () => {
    const { box, rerender, userScroll } = setup()
    userScroll(100)
    rerender({ conversation: 'c2', items: [3], empty: false })
    expect(box.scrollTop).toBe(1000)
  })

  // Remplace `e2e/suites/git.mjs` n° 18 : la flèche d'un fil remonté ne passe pas à une
  // conversation plus courte que la page.
  it('fil remonté, puis une conversation plus courte que la page : pas de flèche', () => {
    const { box, result, rerender, userScroll } = setup()
    userScroll(100)
    expect(result.current.atBottom).toBe(false)
    box.scrollHeight = 150
    box.scrollTop = 0
    rerender({ conversation: 'courte', items: [9], empty: false })
    expect(result.current.atBottom).toBe(true)
  })

  it('fil qui change de taille : on reste en bas si on y était', () => {
    const { box, result } = setup()
    box.scrollHeight = 1300
    act(() => resize?.())
    expect(box.scrollTop).toBe(1300)
    expect(result.current.atBottom).toBe(true)
  })

  it('« Aller en bas » : défilement doux, et le suivi reprend', () => {
    const { box, result, rerender, scrollTo, userScroll } = setup()
    userScroll(100)
    act(() => result.current.scrollToBottom())
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'smooth' })
    box.scrollHeight = 1200
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1200)
  })

  it('pointeur sur une carte qui le demande : le fil ne suit plus, puis rattrape le bas (fiche 124)', () => {
    const { box, el, result, rerender } = setup()
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    const row = document.createElement('button')
    card.append(row)
    el.firstElementChild?.append(card)
    const other = document.createElement('p')
    el.firstElementChild?.append(other)
    expect(box.scrollTop).toBe(1000)

    // Pointeur sur une ligne de la carte : une proposition arrive, le fil grandit, rien ne bouge.
    act(() => row.dispatchEvent(new Event('pointerover', { bubbles: true })))
    box.scrollHeight = 1100
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1000)
    box.scrollHeight = 1200
    act(() => resize?.())
    expect(box.scrollTop).toBe(1000)
    // Le suivi n'est pas perdu : pas de flèche « Aller en bas » pour autant.
    expect(result.current.atBottom).toBe(true)

    // Pointeur sorti de la carte (ailleurs dans le fil) : le fil rattrape le bas.
    act(() => other.dispatchEvent(new Event('pointerover', { bubbles: true })))
    expect(box.scrollTop).toBe(1200)

    // Pointeur sorti de la fenêtre depuis la carte : pareil.
    act(() => row.dispatchEvent(new Event('pointerover', { bubbles: true })))
    box.scrollHeight = 1300
    rerender({ conversation: 'c1', items: [1, 2, 3], empty: false })
    expect(box.scrollTop).toBe(1200)
    act(() => row.dispatchEvent(new Event('pointerout', { bubbles: true })))
    expect(box.scrollTop).toBe(1300)
    el.remove()
  })

  it('retenu par une carte, du nouveau arrive en bas hors de vue : la flèche le dit, rien ne défile (recette rc.4)', () => {
    const { box, el, result, rerender } = setup()
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    el.firstElementChild?.append(card)
    const other = document.createElement('p')
    el.firstElementChild?.append(other)
    // En bas du fil, au vrai bas : 1000 de haut, 200 visibles.
    box.scrollTop = 800
    act(() => result.current.onScroll())
    expect(result.current.atBottom).toBe(true)

    // Pointeur immobile sur la carte ; quelques pixels de plus en bas : rien à signaler.
    act(() => card.dispatchEvent(new Event('pointerover', { bubbles: true })))
    box.scrollHeight = 1030
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(result.current.atBottom).toBe(true)
    // La mère demande une autorisation, sous le bord : la flèche se montre, le fil ne bouge pas.
    box.scrollHeight = 1250
    rerender({ conversation: 'c1', items: [1, 2, 3], empty: false })
    expect(box.scrollTop).toBe(800)
    expect(result.current.atBottom).toBe(false)
    // Pareil quand c'est le redimensionnement qui l'apporte.
    box.scrollHeight = 1300
    act(() => resize?.())
    expect(box.scrollTop).toBe(800)
    expect(result.current.atBottom).toBe(false)

    // Le suivi n'est pas perdu : à la sortie de la carte, le fil rattrape le bas, la flèche part.
    act(() => other.dispatchEvent(new Event('pointerover', { bubbles: true })))
    expect(box.scrollTop).toBe(1300)
    expect(result.current.atBottom).toBe(true)
    el.remove()
  })

  it('remonté sans que l’événement « scroll » soit encore arrivé : rien ne le ramène en bas (fiche 270)', () => {
    const { box, el, result } = setup()
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    el.firstElementChild?.append(card)
    const other = document.createElement('p')
    el.firstElementChild?.append(other)
    expect(box.scrollTop).toBe(1000)
    // Pointeur sur la carte ; le fil remonte (molette, essai), le contenu glisse sous le pointeur
    // qui en sort, avant l'événement « scroll » de l'image suivante.
    act(() => card.dispatchEvent(new Event('pointerover', { bubbles: true })))
    box.scrollTop = 0
    act(() => other.dispatchEvent(new Event('pointerover', { bubbles: true })))
    expect(box.scrollTop).toBe(0)
    expect(result.current.atBottom).toBe(false)
    el.remove()

    // Même chose quand un élément arrive, ou que le fil change de taille, dans cet intervalle.
    const again = setup()
    again.box.scrollTop = 100
    again.box.scrollHeight = 1200
    again.rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(again.box.scrollTop).toBe(100)
    again.box.scrollTop = 50
    act(() => resize?.())
    expect(again.box.scrollTop).toBe(50)
    expect(again.result.current.atBottom).toBe(false)
  })

  it('message envoyé fil remonté : retour en bas tout de suite, la bulle et la réponse suivies (D26)', () => {
    const { box, el, result, rerender, scrollTo, userScroll } = setup()
    userScroll(300)
    expect(result.current.atBottom).toBe(false)
    act(() => result.current.followSent())
    // Saut immédiat (pas un défilement doux qui laisserait la bulle hors de vue un instant).
    expect(box.scrollTop).toBe(1000)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(result.current.atBottom).toBe(true)
    // La bulle envoyée arrive, puis la réponse : le fil les suit.
    box.scrollHeight = 1100
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1100)
    box.scrollHeight = 1400
    rerender({ conversation: 'c1', items: [1, 2, 3], empty: false })
    expect(box.scrollTop).toBe(1400)
    // Remonter pour lire reste possible : la flèche revient.
    userScroll(500)
    expect(result.current.atBottom).toBe(false)

    // Envoyé au clavier, pointeur posé sur une carte qui retient le fil : l'envoi l'emporte.
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    el.firstElementChild?.append(card)
    act(() => card.dispatchEvent(new Event('pointerover', { bubbles: true })))
    act(() => result.current.followSent())
    box.scrollHeight = 1500
    rerender({ conversation: 'c1', items: [1, 2, 3, 4], empty: false })
    expect(box.scrollTop).toBe(1500)
    el.remove()
  })

  it('envoyé depuis une carte, pointeur immobile (fiche 272, recette) : la réponse est suivie', () => {
    const { box, el, result, rerender } = setup()
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    el.firstElementChild?.append(card)
    const fire = (type: string, x: number) =>
      card.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 40 }))
    // Entrée dans la carte à gauche, puis clic sur « Demander à … de corriger » plus à droite.
    act(() => fire('pointerover', 20))
    act(() => fire('pointermove', 120))
    act(() => fire('pointerdown', 120))
    act(() => result.current.followSent())
    // Le saut en bas fait passer une carte sous le pointeur immobile : Chromium le signale.
    act(() => fire('pointerover', 120))
    box.scrollHeight = 1800
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1800)
    expect(result.current.atBottom).toBe(true)
    // Un vrai mouvement sur la carte la retient de nouveau (fiche 124).
    act(() => fire('pointermove', 130))
    act(() => fire('pointerover', 130))
    box.scrollHeight = 2000
    rerender({ conversation: 'c1', items: [1, 2, 3], empty: false })
    expect(box.scrollTop).toBe(1800)
    el.remove()
  })

  it('sans envoi, une carte qui arrive sous un pointeur au repos ne fige pas le fil (fiche 331)', () => {
    const { box, el, result, rerender } = setup()
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    const button = document.createElement('button')
    card.append(button)
    el.firstElementChild?.append(card)
    const fire = (target: Element, type: string, x: number) =>
      act(() => {
        target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 40 }))
      })
    // Pointeur amené dans le fil pendant la réponse, puis laissé là.
    fire(document.body, 'pointermove', 60)
    // Recette de la rc.2 : la carte « Retenir ? » arrive sous le pointeur au repos (Chromium le
    // signale), puis la question : le fil suit, la question se voit, pas de flèche.
    fire(button, 'pointerover', 60)
    box.scrollHeight = 1500
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1500)
    expect(result.current.atBottom).toBe(true)
    // Un vrai mouvement sur la carte, même sans changer d'élément, la fait retenir (fiche 124).
    fire(button, 'pointermove', 70)
    box.scrollHeight = 1700
    rerender({ conversation: 'c1', items: [1, 2, 3], empty: false })
    expect(box.scrollTop).toBe(1500)
    el.remove()
  })

  it.each([
    ['pointerover', 'pointermove'],
    ['pointermove', 'pointerover']
  ])('pointeur amené sur une carte (%s puis %s) : elle retient le fil', (first, second) => {
    const { box, el, rerender } = setup()
    document.body.append(el)
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    el.firstElementChild?.append(card)
    act(() => {
      document.body.dispatchEvent(
        new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 })
      )
    })
    // Entrée par un vrai mouvement, à la nouvelle position, dans un ordre ou dans l'autre.
    for (const type of [first, second]) {
      act(() => {
        card.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 60, clientY: 40 }))
      })
    }
    box.scrollHeight = 1500
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(1000)
    el.remove()
  })
})

describe('clic commencé dans le fil (fiche 250)', () => {
  /**
   * Fil près du bas, avec ce que fait le navigateur quand son contenu rétrécit : le défilement est
   * borné à la nouvelle hauteur, que la hauteur minimale de la colonne (l'élément contenu) relève.
   */
  function clampingThread() {
    const thread = setup()
    const column = thread.el.firstElementChild as HTMLElement
    const content = { height: 1000 }
    // La colonne commence 52 px sous le haut du contenu qui défile (un bandeau au-dessus d'elle).
    const above = 52
    vi.spyOn(thread.el, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect)
    vi.spyOn(column, 'getBoundingClientRect').mockImplementation(
      () => ({ top: 100 + above - thread.box.scrollTop }) as DOMRect
    )
    const reserved = () => parseFloat(column.style.minHeight) || 0
    const height = () => Math.max(content.height, above + reserved())
    Object.defineProperty(thread.el, 'scrollHeight', { get: height })
    /** La fin d'un tour : le bas du fil perd `px` pixels. */
    const shrink = (px: number) => {
      content.height -= px
      thread.box.scrollTop = Math.min(thread.box.scrollTop, height() - thread.box.clientHeight)
    }
    // Le fil s'est ouvert en bas ; le navigateur borne le `scrollTop = scrollHeight` du suivi.
    shrink(0)
    const button = document.createElement('button')
    column.append(button)
    document.body.append(thread.el)
    return { ...thread, column, button, shrink }
  }
  const press = (target: Element, type: string) =>
    act(() => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 60, clientY: 150 }))
    })

  it('le bas qui rétrécit entre l’appui et le relâché ne déplace pas le fil sous le pointeur', () => {
    vi.useFakeTimers()
    try {
      const { box, el, column, button, shrink } = clampingThread()
      expect(box.scrollTop).toBe(800)
      press(button, 'pointerdown')
      // Rien ne bouge à l'appui : la hauteur réservée est celle du moment.
      expect(column.style.minHeight).toBe('948px')
      expect(el.scrollHeight).toBe(1000)
      shrink(20)
      expect(box.scrollTop).toBe(800)
      press(button, 'pointerup')
      // Le `click` part après `pointerup`, dans la même tâche : la hauteur tient encore.
      expect(column.style.minHeight).toBe('948px')
      act(() => vi.runAllTimers())
      // Relâché : le fil reprend sa vraie hauteur.
      expect(column.style.minHeight).toBe('')
      shrink(0)
      expect(box.scrollTop).toBe(780)
      el.remove()
    } finally {
      vi.useRealTimers()
    }
  })

  it('pointeur sur une carte qui retient le fil : le bas qui rétrécit avant l’appui ne la déplace pas', () => {
    vi.useFakeTimers()
    try {
      // Relevé dans `filles-fusion` : visée à 1885, le bas perd 50 px, appui à 1864,5 (20,5 px
      // plus bas, à côté de la flèche de la ligne).
      const { box, el, column, button, shrink } = clampingThread()
      const card = document.createElement('div')
      card.setAttribute('data-scroll-hold', '')
      const row = document.createElement('button')
      card.append(row)
      column.append(card)
      expect(box.scrollTop).toBe(800)
      act(() => row.dispatchEvent(new Event('pointerover', { bubbles: true })))
      expect(column.style.minHeight).toBe('948px')
      shrink(20)
      expect(box.scrollTop).toBe(800)
      // Un clic sur la ligne : la hauteur gardée reste celle de l'arrivée du pointeur, et tient
      // après le relâché tant que le pointeur est sur la carte.
      press(row, 'pointerdown')
      expect(column.style.minHeight).toBe('948px')
      press(row, 'pointerup')
      act(() => vi.runAllTimers())
      expect(column.style.minHeight).toBe('948px')
      expect(box.scrollTop).toBe(800)
      // Pointeur sorti de la carte : le fil reprend sa vraie hauteur, et le bas qu'il suivait.
      act(() => button.dispatchEvent(new Event('pointerover', { bubbles: true })))
      expect(column.style.minHeight).toBe('')
      shrink(0)
      expect(box.scrollTop).toBe(780)
      el.remove()
    } finally {
      vi.useRealTimers()
    }
  })

  it('message envoyé depuis une carte qui retient le fil : la hauteur est rendue, le fil va en bas', () => {
    const { box, el, column, shrink, result } = clampingThread()
    const card = document.createElement('div')
    card.setAttribute('data-scroll-hold', '')
    column.append(card)
    act(() => card.dispatchEvent(new Event('pointerover', { bubbles: true })))
    shrink(20)
    expect(box.scrollTop).toBe(800)
    act(() => result.current.followSent())
    expect(column.style.minHeight).toBe('')
    shrink(0)
    expect(box.scrollTop).toBe(780)
    el.remove()
  })

  it('appui hors du fil ou clic droit : rien n’est réservé ; appui annulé : la hauteur est rendue', () => {
    vi.useFakeTimers()
    try {
      const { el, column, button } = clampingThread()
      press(document.body, 'pointerdown')
      expect(column.style.minHeight).toBe('')
      act(() => {
        button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 2 }))
      })
      expect(column.style.minHeight).toBe('')
      press(button, 'pointerdown')
      expect(column.style.minHeight).toBe('948px')
      press(button, 'pointercancel')
      act(() => vi.runAllTimers())
      expect(column.style.minHeight).toBe('')
      el.remove()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('suivi du bas pendant un appui (fiche 250)', () => {
  const press = (target: Element, type: string) =>
    act(() => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 60, clientY: 150 }))
    })

  it('près du bas sans y être : ni la hauteur gardée ni un élément qui arrive ne le déplacent avant le relâché', () => {
    vi.useFakeTimers()
    try {
      const { box, el, rerender, result, userScroll } = setup()
      const column = el.firstElementChild as HTMLElement
      const button = document.createElement('button')
      column.append(button)
      document.body.append(el)
      // 30 px au-dessus du bas (fil de 1000, vue de 200) : encore « en bas » pour le suivi.
      userScroll(770)
      press(button, 'pointerdown')
      // La hauteur gardée redimensionne la colonne (marge du bas reprise dedans) : observé.
      act(() => resize?.())
      expect(box.scrollTop).toBe(770)
      expect(result.current.atBottom).toBe(true)
      // Un élément arrive pendant l'appui : le fil ne suit pas encore, mais la flèche le dit tout
      // de suite, pas au relâché (seconde chasse rc.4, comme pendant le maintien).
      box.scrollHeight = 1100
      rerender({ conversation: 'c1', items: [1, 2], empty: false })
      expect(box.scrollTop).toBe(770)
      expect(result.current.atBottom).toBe(false)
      press(button, 'pointerup')
      expect(box.scrollTop).toBe(770)
      // Relâché (après le `click`) : le fil rattrape le bas qu'il suivait, la flèche part.
      act(() => vi.runAllTimers())
      expect(box.scrollTop).toBe(1100)
      expect(result.current.atBottom).toBe(true)
      el.remove()
    } finally {
      vi.useRealTimers()
    }
  })
})

/**
 * Aller à un message (sommaire, message à rendre) depuis le bas du fil (chasse 1.3) : les
 * premières images du défilement doux restent à moins de 60 px du bas ; un fil qui change de
 * taille à ce moment-là (la bobine de fin de tour retirée, une image chargée) le ramenait en bas,
 * et le message visé n'était jamais atteint (e2e `fun` et `degrade-haut`, rouges sur GitHub).
 */
describe('aller à un message depuis le bas du fil (sommaire)', () => {
  /** Départ en bas ; première image du défilement doux, encore près du bas. */
  function leaving(go: (thread: ReturnType<typeof useThreadScroll>) => void) {
    const t = setup()
    expect(t.box.scrollTop).toBe(1000)
    act(() => go(t.result.current))
    t.userScroll(990)
    return t
  }
  const scrollEnd = (el: HTMLElement) => act(() => el.dispatchEvent(new Event('scrollend')))

  it('sommaire : le bas qui rétrécit au début du défilement ne ramène pas le fil en bas', () => {
    const { box, el, result, rerender, userScroll } = leaving((thread) => thread.leave())
    expect(result.current.atBottom).toBe(false)
    box.scrollHeight = 946
    act(() => resize?.())
    expect(box.scrollTop).toBe(990)
    // Un élément qui arrive pendant le défilement non plus.
    rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(box.scrollTop).toBe(990)
    userScroll(300)
    scrollEnd(el)
    expect(box.scrollTop).toBe(300)
    expect(result.current.atBottom).toBe(false)
    // Arrivé : le fil ne suit pas ce qui arrive en bas, la flèche le dit.
    box.scrollHeight = 1200
    act(() => resize?.())
    expect(box.scrollTop).toBe(300)
    expect(result.current.atBottom).toBe(false)
  })

  it('message à rendre (fiche 193) : même chose', () => {
    const { box, result } = leaving((thread) => thread.reveal.go(7))
    expect(result.current.reveal.id).toBe(7)
    box.scrollHeight = 946
    act(() => resize?.())
    expect(box.scrollTop).toBe(990)
    expect(result.current.atBottom).toBe(false)
  })

  it('arrivé près du bas (dernier message) : le suivi reprend à la fin du défilement', () => {
    const { box, el, result } = leaving((thread) => thread.leave())
    userScroll980(box, result)
    scrollEnd(el)
    expect(result.current.atBottom).toBe(true)
    box.scrollHeight = 1300
    act(() => resize?.())
    expect(box.scrollTop).toBe(1300)
  })

  it('rien n’a défilé (message déjà à sa place) : le suivi reprend peu après', () => {
    vi.useFakeTimers()
    try {
      const { box, result } = setup()
      act(() => result.current.leave())
      expect(result.current.atBottom).toBe(false)
      act(() => vi.advanceTimersByTime(400))
      box.scrollHeight = 1300
      act(() => resize?.())
      expect(box.scrollTop).toBe(1300)
      expect(result.current.atBottom).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('défilement en cours, même lent : le suivi ne reprend qu’à sa fin, même sans « scrollend »', () => {
    vi.useFakeTimers()
    try {
      const { box, result, userScroll } = leaving((thread) => thread.leave())
      act(() => vi.advanceTimersByTime(250))
      userScroll(985)
      act(() => vi.advanceTimersByTime(250))
      userScroll(980)
      act(() => vi.advanceTimersByTime(250))
      box.scrollHeight = 1000
      act(() => resize?.())
      expect(box.scrollTop).toBe(980)
      expect(result.current.atBottom).toBe(false)
      // Plus aucune image : fini, près du bas, le suivi reprend.
      act(() => vi.advanceTimersByTime(300))
      expect(result.current.atBottom).toBe(true)
      box.scrollHeight = 1300
      act(() => resize?.())
      expect(box.scrollTop).toBe(1300)
    } finally {
      vi.useRealTimers()
    }
  })

  it('message envoyé ou « Aller en bas » pendant le défilement : retour en bas, suivi repris', () => {
    const sent = leaving((thread) => thread.leave())
    act(() => sent.result.current.followSent())
    sent.box.scrollHeight = 1300
    act(() => resize?.())
    expect(sent.box.scrollTop).toBe(1300)
    expect(sent.result.current.atBottom).toBe(true)

    const down = leaving((thread) => thread.leave())
    act(() => down.result.current.scrollToBottom())
    down.box.scrollHeight = 1400
    down.rerender({ conversation: 'c1', items: [1, 2], empty: false })
    expect(down.box.scrollTop).toBe(1400)
  })

  it('deux clics de suite dans le sommaire, autre conversation, démontage : rien ne reste bloqué', () => {
    vi.useFakeTimers()
    try {
      const t = leaving((thread) => thread.leave())
      act(() => t.result.current.leave())
      t.userScroll(500)
      scrollEnd(t.el)
      expect(t.result.current.atBottom).toBe(false)
      // Autre conversation : elle s'ouvre en bas et suit.
      act(() => t.result.current.leave())
      t.box.scrollHeight = 1100
      t.rerender({ conversation: 'c2', items: [1], empty: false })
      expect(t.box.scrollTop).toBe(1100)
      expect(t.result.current.atBottom).toBe(true)
      act(() => t.result.current.leave())
      t.unmount()
      act(() => vi.advanceTimersByTime(1000))
    } finally {
      vi.useRealTimers()
    }
  })
})

/** Fin du défilement à moins de 60 px du bas. */
function userScroll980(
  box: { scrollTop: number },
  result: { current: ReturnType<typeof useThreadScroll> }
) {
  box.scrollTop = 980
  act(() => result.current.onScroll())
}

describe('zone de saisie qui flotte sur le bas du fil (chasse 1.3)', () => {
  // La hauteur de la saisie est réservée en bas de la colonne (marge intérieure) : elle fait
  // grandir ou rétrécir le contenu qui défile, observé comme le reste.
  it('saisie qui grandit puis rétrécit, fil en bas : la fin reste au-dessus de la saisie', () => {
    const { box, result } = setup()
    expect(box.scrollTop).toBe(1000)
    for (const height of [1080, 1160, 1080, 1000]) {
      box.scrollHeight = height
      act(() => resize?.())
      expect(box.scrollTop).toBe(height)
      expect(result.current.atBottom).toBe(true)
    }
  })

  it('saisie qui grandit, fil remonté : rien ne bouge, la flèche reste', () => {
    const { box, result, userScroll } = setup()
    userScroll(300)
    box.scrollHeight = 1160
    act(() => resize?.())
    expect(box.scrollTop).toBe(300)
    expect(result.current.atBottom).toBe(false)
  })

  it('redescendu à la main jusqu’à la marge réservée : en bas, la flèche disparaît', () => {
    const { box, result, userScroll } = setup()
    box.scrollHeight = 1160
    act(() => resize?.())
    userScroll(200)
    expect(result.current.atBottom).toBe(false)
    // Le bas du défilement est la fin de la marge : la fin du fil est juste au-dessus de la saisie.
    userScroll(box.scrollHeight - box.clientHeight)
    expect(result.current.atBottom).toBe(true)
  })
})

describe('plancher du fil pendant un tour (fiche 313)', () => {
  /**
   * Colonne dont le contenu a la hauteur `natural` (bas du dernier élément) ; `min-height` relève
   * la colonne, comme le navigateur. `writes` : écritures de `min-height` (mises en page forcées).
   */
  function floorSetup() {
    const scroller = fakeScroller()
    const column = scroller.el.firstElementChild as HTMLElement
    const content = document.createElement('div')
    column.appendChild(content)
    const size = { natural: 500, width: 800, writes: 0 }
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect
    column.getBoundingClientRect = () => rect(0, height())
    content.getBoundingClientRect = () => rect(0, size.natural)
    const style = column.style
    let minHeight = ''
    Object.defineProperty(style, 'minHeight', {
      get: () => minHeight,
      set: (value: string) => {
        size.writes++
        minHeight = value
      }
    })
    const height = () => Math.max(size.natural, parseFloat(minHeight) || 0)
    Object.defineProperty(column, 'offsetHeight', { get: height })
    Object.defineProperty(scroller.el, 'clientWidth', { get: () => size.width })
    type Props = {
      conversation: string | null
      items: unknown[]
      empty: boolean
      busy: boolean
      cards: number
    }
    const hook = renderHook(
      (props: Props) => {
        const thread = useThreadScroll(props)
        thread.scroller.current = scroller.el
        return thread
      },
      {
        initialProps: {
          conversation: 'c1',
          items: [1],
          empty: false,
          busy: true,
          cards: 0
        } as Props
      }
    )
    /** `cards` : cartes qui attendent une réponse (autorisation, question). */
    const at = (items: unknown[], busy = true, conversation = 'c1', cards = 0) =>
      hook.rerender({ conversation, items, empty: false, busy, cards })
    return { column, size, height, at, ...hook }
  }

  it('une phrase qui rentre dans un groupe ne fait pas rétrécir le fil ; libéré au message suivant', () => {
    const { column, size, height, at, result } = floorSetup()
    size.natural = 540
    at([1, 2])
    // La phrase rentre dans le groupe : une ligne de moins, le fil garde sa hauteur.
    size.natural = 498
    at([1, 3])
    expect(height()).toBe(540)
    // Fin du tour : le plancher reste (rien ne saute), jusqu'au message suivant.
    at([1, 3], false)
    expect(height()).toBe(540)
    act(() => result.current.followSent())
    expect(column.style.minHeight).toBe('')
  })

  it('seconde revue, C : aucune écriture de style pendant que le fil grandit, ni en fin de tour', () => {
    const { size, height, at } = floorSetup()
    for (let n = 1; n <= 10; n++) {
      size.natural = 500 + n * 40
      at([1, n])
    }
    expect(size.writes).toBe(0)
    // Une ligne de moins : une écriture, le plancher tient.
    size.natural = 860
    at([1, 11])
    expect(height()).toBe(900)
    expect(size.writes).toBe(1)
    // La réponse arrive et dépasse le plancher : rien à écrire ; la fin du tour non plus ne le
    // relâche par une écriture qui ferait sauter le fil (−50 px puis +54 px).
    size.natural = 1000
    at([1, 12])
    const before = size.writes
    at([1, 12], false)
    expect(height()).toBe(1000)
    expect(size.writes - before).toBeLessThanOrEqual(1)
  })

  it('autre conversation ou autre largeur : le plancher repart de la vraie hauteur', () => {
    const { size, height, at } = floorSetup()
    size.natural = 900
    at([1, 2])
    size.natural = 300
    at([9], true, 'c2')
    expect(height()).toBe(300)
    size.natural = 900
    at([9, 10], true, 'c2')
    size.width = 1200
    size.natural = 860
    at([9, 11], true, 'c2')
    expect(height()).toBe(860)
  })

  it('revue UI : une phrase de deux lignes qui rentre dans un groupe ne relâche pas le plancher', () => {
    const { size, height, at } = floorSetup()
    size.natural = 900
    at([1, 2])
    // 67 px de moins (phrase de 100 caractères sur deux lignes à 760 px) : le fil ne bouge pas.
    size.natural = 833
    at([1, 3])
    expect(height()).toBe(900)
    // Un pli replié (300 px de moins) : au plus deux lignes de blanc (troisième passe, 2).
    size.natural = 600
    at([1, 4])
    expect(height()).toBe(690)
  })

  it('revue, point 7 : une carte répondue qui rétrécit relâche le plancher', () => {
    const { size, height, at } = floorSetup()
    size.natural = 540
    at([1, 2], true, 'c1', 1)
    // Carte d'autorisation répondue : 140 px de moins, le fil reprend sa vraie hauteur.
    size.natural = 400
    at([1, 3], true, 'c1', 0)
    expect(height()).toBe(400)
    // Une ligne de moins (une phrase rentre dans un groupe) : le plancher tient.
    size.natural = 360
    at([1, 4])
    expect(height()).toBe(400)
  })

  it('sans tour en cours : aucun plancher', () => {
    const { column, size, at } = floorSetup()
    size.natural = 400
    at([1], false)
    expect(column.style.minHeight).toBe('')
  })
})

describe('cartes qui attendent (plancher, fiche 313)', () => {
  it('autorisations et questions en attente, rien d’autre', () => {
    const items = [
      { kind: 'tool', id: 1, permission: { state: 'pending' } },
      { kind: 'tool', id: 2, permission: { state: { optionId: 'a' } } },
      { kind: 'elicitation', id: 3, state: 'pending' },
      { kind: 'elicitation', id: 4, state: 'accept' },
      { kind: 'agent', id: 5, text: 'Bonjour' }
    ] as never
    expect(waitingCards(items)).toBe(2)
  })
})

describe('plancher : troisième passe de revue (fiche 313)', () => {
  /**
   * Fil dont la hauteur suit sa colonne, et dont le défilement se borne comme dans le navigateur
   * quand le contenu rétrécit (à la lecture, mise en page faite).
   */
  function setup(initial = 900) {
    const el = document.createElement('div')
    const column = document.createElement('div')
    const content = document.createElement('div')
    el.appendChild(column)
    column.appendChild(content)
    const size = { natural: initial, clientHeight: 400, top: 0 }
    let minHeight = ''
    Object.defineProperty(column.style, 'minHeight', {
      get: () => minHeight,
      set: (value: string) => {
        minHeight = value
      }
    })
    const height = () => Math.max(size.natural, parseFloat(minHeight) || 0)
    const max = () => Math.max(0, height() - size.clientHeight)
    Object.defineProperties(el, {
      scrollHeight: { get: height },
      clientHeight: { get: () => size.clientHeight },
      clientWidth: { get: () => 800 },
      scrollTop: {
        get: () => (size.top = Math.min(size.top, max())),
        set: (value: number) => {
          size.top = Math.min(Math.max(0, value), max())
        }
      }
    })
    // Toute lecture de mise en page borne le défilement, comme le navigateur.
    const layout = () => {
      size.top = Math.min(size.top, max())
      return height()
    }
    Object.defineProperty(column, 'offsetHeight', { get: layout })
    column.getBoundingClientRect = () => ({ top: 0, bottom: layout() }) as DOMRect
    content.getBoundingClientRect = () => ({ top: 0, bottom: (layout(), size.natural) }) as DOMRect
    type Props = {
      conversation: string
      items: unknown[]
      empty: boolean
      busy: boolean
      cards: number
    }
    const hook = renderHook(
      (props: Props) => {
        const thread = useThreadScroll(props)
        thread.scroller.current = el
        return thread
      },
      {
        initialProps: {
          conversation: 'c1',
          items: [0],
          empty: false,
          busy: true,
          cards: 0
        } as Props
      }
    )
    let n = 0
    const at = (natural: number, extra: Partial<Props> = {}) => {
      size.natural = natural
      hook.rerender({
        conversation: 'c1',
        items: [++n],
        empty: false,
        busy: true,
        cards: 0,
        ...extra
      })
    }
    const gap = () => height() - size.clientHeight - size.top
    return { el, column, size, height, gap, at, ...hook }
  }

  it('1 : après une carte répondue, une phrase qui rentre ne fait pas perdre le bas', () => {
    const { gap, at, result } = setup()
    at(1000, { cards: 1 })
    at(920, { cards: 0 }) // carte répondue : plancher lâché
    at(1101) // le fil grandit
    at(1033) // une phrase de deux lignes rentre dans un groupe
    expect(gap()).toBeLessThan(2)
    expect(result.current.atBottom).toBe(true)
    at(1227) // la suite du tour arrive : toujours suivie
    expect(gap()).toBeLessThan(2)
  })

  it('2 : déplier puis replier un groupe pendant le tour ne laisse pas l’écran vide', () => {
    const { el, column, height, at } = setup(400)
    at(1348) // groupe déplié
    // L'utilisateur le replie : le plancher est lâché.
    const details = document.createElement('details')
    column.appendChild(details)
    at(282)
    details.dispatchEvent(new Event('toggle'))
    expect(height()).toBeLessThanOrEqual(282 + 90)
    // Même sans évènement (la recherche qui referme, un pli rendu ailleurs) : au plus deux lignes.
    at(1348)
    at(300)
    expect(height()).toBeLessThanOrEqual(300 + 90)
    void el
  })

  it('2 : en fin de tour, un plancher qui dépasse le contenu de plus d’une ligne est lâché', () => {
    const { height, at } = setup(900)
    at(1000)
    at(930) // 70 px de blanc
    at(930, { busy: false })
    expect(height()).toBe(930)
  })
})
