import { Check, Copy, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCopyFeedback } from './useCopyFeedback'

/**
 * Bouton « Copier » : le texte (ou celui que rend `text()`) va dans le presse-papiers. Le même
 * retour partout (fiche 185, P3) : l'icône devient ✓ et une bulle « Copié » s'affiche (en CSS : ni
 * couche qui prendrait Échap au dialogue, ni infobulle Radix par bouton dans un long fil). Le nom
 * passe par `title`, que l'app affiche en infobulle (`installTitleTooltips`, fiche 126). Retour
 * commun (fiche 306) : `useCopyFeedback`, 1,5 s ; la coche se pose d'une petite mise à l'échelle.
 */
export function CopyButton({
  text,
  label,
  className = '',
  testId
}: {
  text: () => string
  label?: string
  className?: string
  testId?: string
}) {
  const { t } = useTranslation()
  // Chaque clic réarme le délai, même si la bulle est encore là.
  const { state, copy } = useCopyFeedback()
  const name = label ?? t('copy.action')
  const said = state === 'done' ? t('copy.done') : state === 'failed' ? t('copy.failed') : undefined
  return (
    <button
      type="button"
      className={`icon-button small copy-button${state === 'done' ? ' copied' : state === 'failed' ? ' copy-failed' : ''} ${className}`}
      title={said ? undefined : name}
      aria-label={said ?? name}
      data-copied={said}
      onClick={() => copy(text())}
      data-testid={testId}
    >
      {state === 'done' ? (
        <Check size={13} className="copy-check" />
      ) : state === 'failed' ? (
        <X size={13} />
      ) : (
        <Copy size={13} />
      )}
    </button>
  )
}
