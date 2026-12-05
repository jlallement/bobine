import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * E1 (fiche 312) : une autre conversation dont le tour écrit dans ce dépôt (son titre), relue avec
 * une génération (une réponse plus ancienne n'écrase jamais une plus récente). `key` : ce qui, en
 * changeant, fait relire (liste, branche, début ou fin de tour, « Actualiser ») ; le retour sur la
 * fenêtre aussi. Avant git light, cet état venait avec celui de « Pousser » (fiche 329).
 */
export function useFolderTurn(conversationId: string, enabled: boolean, key: string) {
  const [turn, setTurn] = useState<string | null>(null)
  const reads = useRef(0)
  const read = useCallback(() => {
    if (!enabled) return
    const mine = ++reads.current
    const keep = (next: string | null) => {
      if (reads.current === mine) setTurn(next)
    }
    window.api.changes
      .folderTurn?.(conversationId)
      .then(keep)
      .catch(() => keep(null))
  }, [conversationId, enabled])
  useEffect(() => read(), [read, key])
  useEffect(() => {
    window.addEventListener('focus', read)
    return () => window.removeEventListener('focus', read)
  }, [read])
  return { turn: enabled ? turn : null, read }
}
