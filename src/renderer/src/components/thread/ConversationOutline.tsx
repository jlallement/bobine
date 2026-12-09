import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { TranscriptItem } from '@shared/transcript'
import { useTranslation } from 'react-i18next'
import { OUTLINE_MAX_HEIGHT, outlineHeight, outlineLayout } from './outline-layout'
import { threadBottomInset } from '../../useThreadDockInset'

/** Place minimale à gauche du fil pour afficher le sommaire sans recouvrir le texte. */
const MIN_GUTTER = 64

/** Messages du fil que le sommaire repère. */
const MESSAGE =
  '[data-testid=user-message], [data-testid=role-request], [data-testid=roundtable-bubble]'

/**
 * Dernier message de la colonne du fil dans l'ordre du document, cherché depuis la fin : ses
 * enfants sont parcourus du dernier au premier, et la recherche s'arrête au premier qui en
 * contient un (le dernier message est près du bas), sans parcourir tout le fil.
 */
function lastMessage(column: Element): HTMLElement | null {
  for (let child = column.lastElementChild; child; child = child.previousElementSibling) {
    // Dans l'ordre du document, ses descendants viennent après lui.
    const inner = child.querySelectorAll<HTMLElement>(MESSAGE)
    if (inner.length > 0) return inner[inner.length - 1] ?? null
    if (child instanceof HTMLElement && child.matches(MESSAGE)) return child
  }
  return null
}

/** Fil qui défile, amené tout en bas (à un pixel près : arrondis du défilement). */
const atBottom = (el: HTMLElement) =>
  el.scrollHeight > el.clientHeight + 1 && el.scrollHeight - el.scrollTop - el.clientHeight <= 1

/**
 * Sommaire de la conversation, comme dans Claude Desktop : un trait par message de
 * l'utilisateur en haut à gauche du fil, celui qu'on lit mis en avant ; au survol, la liste des
 * messages ; un clic amène au message. Sur une longue conversation, la colonne de traits reste
 * dans sa hauteur maximale : un trait pour plusieurs messages (fiche 173, `outline-layout.ts`).
 */
export function ConversationOutline({
  items,
  scroller,
  onGo,
  onLeave
}: {
  items: readonly TranscriptItem[]
  scroller: RefObject<HTMLDivElement | null>
  /** Message `id` pas encore rendu (long fil ouvert par la fin, fiche 193) : le fil le rend. */
  onGo?: (id: number) => void
  /**
   * Message déjà rendu : le fil va défiler jusqu'à lui ; le suivi du bas est lâché d'abord, sans
   * quoi un fil qui change de taille au début du défilement le ramène en bas (chasse 1.3).
   */
  onLeave?: () => void
}) {
  const { t } = useTranslation()
  // Une demande à des rôles (bulle « @Rôle … », fiche 263) est un message de l'utilisateur ; sa
  // suite dans une carte-réponse n'est pas à sa place dans le fil.
  // Les demandes de l'app d'un tour de table (provenance `roundtable`, en anglais) n'en sont pas ;
  // le tour lui-même y figure par sa question, marquée « Tour de table » (fiche 285).
  const messages = items.flatMap((i): { id: number; text: string; roundtable?: true }[] => {
    if (i.kind === 'roundtable')
      return i.question.trim() ? [{ id: i.id, text: i.question, roundtable: true }] : []
    if (i.kind === 'user' && i.from?.kind === 'roundtable') return []
    return (i.kind === 'user' || (i.kind === 'role-request' && !i.followUp)) && i.text.trim()
      ? [{ id: i.id, text: i.text }]
      : []
  })
  const [current, setCurrent] = useState<number | undefined>(undefined)
  const [room, setRoom] = useState(false)
  const [height, setHeight] = useState(0)
  const count = messages.length
  const firstId = messages[0]?.id
  const messageIds = useRef<number[]>([])
  useLayoutEffect(() => {
    messageIds.current = messages.map((m) => m.id)
  })

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const update = () => {
      const column = el.querySelector('.column')
      const gutter = column ? (el.clientWidth - column.clientWidth) / 2 : 0
      setRoom(gutter >= MIN_GUTTER)
      // Zone visible : sans le bas du fil caché par la zone de saisie (chasse 1.3).
      const visible = el.clientHeight - threadBottomInset(el)
      setHeight(outlineHeight(visible))
      // Tout en bas d'un fil qui défile : le dernier message (ci-dessous), trouvé depuis la fin
      // (fiche 347) : pendant une réponse, le fil est en bas à chaque morceau, et parcourir tout un
      // long fil pour lui coûtait plusieurs ms par image.
      // Sans aucun message rendu : le premier du fil, comme le relevé complet, sans le refaire.
      if (atBottom(el)) {
        const last = lastMessage(column ?? el)
        setCurrent(last ? Number(last.dataset['itemId']) : firstId)
        return
      }
      // Le message lu : le dernier dont le haut a passé le premier tiers de la zone visible.
      const line = el.getBoundingClientRect().top + visible / 3
      let id: number | undefined
      const nodes = el.querySelectorAll<HTMLElement>(MESSAGE)
      for (const node of nodes) {
        if (node.getBoundingClientRect().top <= line) id = Number(node.dataset['itemId'])
      }
      // Tout en bas d'un fil qui défile : le dernier message, même si son haut n'atteint jamais le
      // premier tiers (échanges courts en fin de fil). Sans cela, ses derniers messages ne
      // pouvaient jamais être le message lu, pas même après un clic sur eux (fiche 277).
      const last = nodes[nodes.length - 1]
      if (last && atBottom(el)) id = Number(last.dataset['itemId'])
      // Au-dessus du premier message rendu (long fil ouvert par la fin) : le message d'avant lui.
      const firstShown = Number(nodes[0]?.dataset['itemId'])
      setCurrent(id ?? messageIds.current.findLast((m) => m < firstShown) ?? firstId)
    }
    update()
    // Une fois par image au plus (fiche 347) : le relevé parcourt tous les messages rendus (un long
    // fil : des milliers de nœuds), et le défilement comme le redimensionnement le demandent à
    // chaque morceau d'une réponse. Les évènements de défilement passent avant les rappels
    // d'image : le message lu est relevé dans l'image même.
    let frame = 0
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => ((frame = 0), update()))
    }
    el.addEventListener('scroll', schedule, { passive: true })
    const observer = new ResizeObserver(schedule)
    observer.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('scroll', schedule)
      observer.disconnect()
    }
  }, [scroller, count, firstId])

  if (messages.length < 2 || !room) return null
  // Avant la première mesure du fil : la hauteur maximale.
  const layout = outlineLayout(count, height || OUTLINE_MAX_HEIGHT)
  const currentIndex = messages.findIndex((m) => m.id === current)
  const go = (id: number) => {
    const target = scroller.current?.querySelector(`[data-item-id="${id}"]`)
    if (target) {
      onLeave?.()
      target.scrollIntoView({ block: 'start', behavior: 'smooth' })
    } else onGo?.(id)
  }
  return (
    <nav
      className="outline"
      aria-label={t('outline.label')}
      data-testid="outline"
      // Liste ouverte sur le message lu, pas sur le premier (longue conversation, fiche 173).
      onMouseEnter={(e) =>
        e.currentTarget.querySelector('.outline-list .current')?.scrollIntoView({ block: 'center' })
      }
    >
      <div
        className="outline-bars"
        aria-hidden
        style={{ gap: layout.gap }}
        data-testid="outline-bars"
      >
        {layout.bars.map((bar) => (
          <span
            key={bar.first}
            data-first={bar.first}
            data-last={bar.last}
            className={`outline-bar${currentIndex >= bar.first && currentIndex <= bar.last ? ' current' : ''}`}
          />
        ))}
      </div>
      <ol className="outline-list" data-testid="outline-list">
        {messages.map((m) => (
          <li key={m.id}>
            <button
              className={m.id === current ? 'current' : ''}
              onClick={() => go(m.id)}
              title={m.text}
              data-testid="outline-item"
              data-roundtable={m.roundtable}
            >
              {m.roundtable && (
                <span className="outline-mark" data-testid="outline-roundtable">
                  {t('roundtable.name')} ·{' '}
                </span>
              )}
              {m.text.trim().split('\n')[0]}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}
