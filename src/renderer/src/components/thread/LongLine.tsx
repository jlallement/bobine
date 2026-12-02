import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { excerpt } from '@shared/long-line'
import { countText } from '@shared/i18n/format'

/**
 * Une très longue ligne de diff (code minifié, chasse 1.4, F13) : l'extrait centré sur le passage
 * changé, surligné, et « Afficher la ligne entière ».
 */
export function LongLine({ text, other }: { text: string; other?: string | undefined }) {
  const { t } = useTranslation()
  const [whole, setWhole] = useState(false)
  // Le bouton disparaît : le focus passe à la ligne entière (I5), jamais dans la saisie.
  const line = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (whole) line.current?.focus()
  }, [whole])
  if (whole)
    return (
      <span ref={line} tabIndex={-1} className="diff-long-whole" data-testid="diff-long-whole">
        {text}
      </span>
    )
  const part = excerpt(text, other)
  return (
    <span className="diff-long" data-testid="diff-long-line">
      {part.head && <span className="diff-cut">…</span>}
      {part.before}
      {part.changed && <mark className="diff-changed">{part.changed}</mark>}
      {part.after}
      {part.tail && <span className="diff-cut">…</span>}{' '}
      <button
        type="button"
        className="link-button diff-whole-line"
        onClick={() => setWhole(true)}
        data-testid="diff-whole-line"
      >
        {t('diff.wholeLine', { n: countText(text.length) })}
      </button>
    </span>
  )
}
