import { useState } from 'react'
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
  if (whole) return <>{text}</>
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
