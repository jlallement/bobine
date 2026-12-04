import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCopyFeedback } from '../common/useCopyFeedback'

/**
 * « Détails » d'un échec ou d'un outil qui ne répond pas (C13, C19) : la sortie complète, en chasse
 * fixe, sélectionnable, à la largeur de la colonne, « Copier » dans son coin. À l'ouverture, la
 * marge haute de l'état se réduit (`onToggle`) et le journal est amené en vue.
 */
export function StarterDetails({
  text,
  onToggle
}: {
  text: string
  onToggle?: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const copied = useCopyFeedback()
  const log = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (open) log.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open])
  const toggle = () => {
    setOpen(!open)
    onToggle?.(!open)
  }
  const copy = () => void copied.copy(text)
  const copyLabel =
    copied.state === 'done'
      ? t('copy.done')
      : copied.state === 'failed'
        ? t('copy.failed')
        : t('deviceStart.copyOutput')
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div className="ds-details">
      <button
        type="button"
        className="btn ghost ds-details-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        data-testid="device-start-details"
      >
        <Chevron size={14} aria-hidden="true" />
        {t('deviceStart.details')}
      </button>
      {open && (
        <div className="ds-log" id={id} ref={log}>
          <pre data-testid="device-start-log">{text}</pre>
          <button
            type="button"
            className="icon-button small ds-log-copy"
            aria-label={copyLabel}
            title={copyLabel}
            onClick={copy}
            data-copied={copied.state === 'done' ? 'true' : undefined}
            data-testid="device-start-copy-log"
          >
            {copied.state === 'done' ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </div>
  )
}
