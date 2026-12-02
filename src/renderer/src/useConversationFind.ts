import { useState, type RefObject } from 'react'
import { useThreadFind } from './useThreadFind'

/**
 * Recherche dans la conversation ouverte (⌘F, fiche 086) : la barre (ouverte, texte, `focus` qui
 * change à chaque ⌘F), ⌘K → ⌘F en attente du fil, et les résultats dans le fil. Sorti d'`App.tsx`
 * tel quel.
 */
export function useConversationFind(options: {
  conversationId: string | null
  /** Fil vide (pas encore arrivé, accueil). */
  empty: boolean
  /** Élément qui défile et contient le fil. */
  scroller: RefObject<HTMLElement | null>
  /** Éléments du fil. */
  items: unknown
  /** Panneau agrandi réduit : la barre est sur le fil. */
  unmaximizePanel: () => void
}) {
  const { conversationId, empty, scroller, items, unmaximizePanel } = options
  // Recherche dans la conversation ouverte (⌘F, fiche 086) ; `focus` change à chaque ⌘F.
  const [find, setFind] = useState({ open: false, query: '', focus: 0 })
  const openFind = (query?: string) => {
    unmaximizePanel()
    setFind((f) => ({ open: true, query: query ?? f.query, focus: f.focus + 1 }))
  }
  // ⌘K → ⌘F : ouverte une fois la conversation affichée (son fil chargé), après la zone de saisie
  // qui prend le clavier en arrivant ; la barre le garde (ajustement pendant le rendu).
  const [pendingFind, setPendingFind] = useState<{ id: string; query: string } | null>(null)
  if (pendingFind && pendingFind.id === conversationId && !empty) {
    setPendingFind(null)
    openFind(pendingFind.query)
  }
  const threadFind = useThreadFind({
    container: scroller,
    query: find.query,
    active: find.open,
    content: items,
    conversation: conversationId
  })
  return { find, setFind, openFind, setPendingFind, threadFind }
}
