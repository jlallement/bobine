import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Fin de tour annoncée (fiche 321, Ac2) : vrai quand l'agent travaillait au rendu d'avant, dans la
 * même conversation, et qu'il est de nouveau prêt ; faux dès qu'un tour repart ou qu'on change de
 * conversation (ce n'est pas une fin de tour). Contrairement à la bobine qui se pose (fiche 306),
 * ne dépend pas de « Réduire les animations ». Une erreur, un agent arrêté ou une action demandée
 * ne sont pas une fin calme : leur propre bandeau ou carte les dit.
 */
export function useTurnDone(conversationId: string | null | undefined, status?: string): boolean {
  const busy = status === 'busy'
  const previous = useRef({ conversationId, busy })
  const [done, setDone] = useState(false)
  useEffect(() => {
    const before = previous.current
    previous.current = { conversationId, busy }
    if (before.conversationId !== conversationId || status !== 'ready') setDone(false)
    else if (before.busy) setDone(true)
  }, [conversationId, busy, status])
  return done
}

/**
 * Région polie, hors de la vue : « Réponse terminée » à la fin d'un tour, pour qui ne regarde pas
 * l'écran. Toujours montée (une région qui apparaît avec son texte n'est pas toujours lue), vidée
 * quand un tour repart : la phrase suivante est de nouveau annoncée.
 */
export function TurnDoneAnnounce({
  conversationId,
  status
}: {
  conversationId: string | null | undefined
  status: string | undefined
}) {
  const { t } = useTranslation()
  const done = useTurnDone(conversationId, status)
  return (
    <div className="sr-only" role="status" aria-live="polite" data-testid="turn-done-live">
      {done ? t('a11y.turnDone') : ''}
    </div>
  )
}
