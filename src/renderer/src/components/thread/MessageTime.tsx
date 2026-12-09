import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { fullTime, messageTime, turnDuration } from '../../time'
import { useToday } from '../../useToday'

/**
 * Heure d'un message (date complète dans l'infobulle). Refaite seulement si l'heure, la langue ou
 * le jour change (fiche 347) : un message dont le parent refait son rendu (début et fin de chaque
 * tour, pour tous les messages du fil) ne la reformate pas.
 */
export const MessageTime = memo(function MessageTime({ at }: { at: number }) {
  // Abonné à la langue : elle change le format, sans changer `at`.
  useTranslation()
  // Abonné au jour : après minuit, un message d'hier prend sa date (« 9 déc., 23:50 »).
  useToday()
  return (
    <time className="msg-time" dateTime={new Date(at).toISOString()} title={fullTime(at)}>
      {messageTime(at)}
    </time>
  )
})

/**
 * Durée du tour, à côté de l'heure de sa dernière réponse (fiche 156) ; sous la seconde, « < 1 s »,
 * comme les sous-agents (fiche 261).
 */
export function MessageDuration({ ms }: { ms: number }) {
  const { t } = useTranslation()
  const text = turnDuration(ms)
  return (
    <span
      className="msg-duration"
      title={t('transcript.duration.title', { duration: text })}
      data-testid="turn-duration"
    >
      {text}
    </span>
  )
}
