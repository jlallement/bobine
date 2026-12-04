import { CircleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BootableDevice, DeviceBoot } from '@shared/device-boot'
import type { DeviceKind } from '../../device-starter'
import { FailureReason } from './StarterFailed'

const api = (kind: DeviceKind) => (kind === 'ios' ? window.api.simulator : window.api.android)

/** Où en est l'appareil demandé depuis le menu du nom (vu par l'onglet). */
export type SwitchProgress = 'booting' | 'ready' | 'failed' | 'stopped'

/**
 * « Démarrer un autre appareil » depuis le menu du nom (fiche 324, C26) : l'ancien appareil est
 * retenu ; si le nouveau est arrêté ou échoue alors que l'ancien tourne encore, le panneau le choisit
 * de nouveau (il annule son propre changement). Un échec laisse un bandeau au-dessus de l'écran.
 */
export function useSwitchBack(
  kind: DeviceKind,
  conversationId: string,
  progress: (startedId: string) => SwitchProgress,
  refresh: () => void,
  announce: (text: string) => void,
  /** Retour à l'ancien appareil : le focus revient à son nom (B1). */
  onBack: () => void
) {
  const { t } = useTranslation()
  const switching = useRef<{ from: string; started: BootableDevice; seen: boolean }>(undefined)
  const [notice, setNotice] = useState<{ bootId: string; deviceId: string }>()
  useEffect(() => {
    const current = switching.current
    if (!current) return
    const now = progress(current.started.id)
    if (now === 'booting') current.seen = true
    if (now === 'ready') switching.current = undefined
    // « arrêté » ne compte qu'après avoir vu le démarrage (l'état arrive après la demande).
    if (now === 'booting' || now === 'ready' || (now === 'stopped' && !current.seen)) return
    switching.current = undefined
    const { from, started } = current
    void api(kind)
      .select(conversationId, from)
      .then(() => {
        onBack()
        if (now === 'failed') {
          setNotice({ bootId: started.id, deviceId: from })
          announce(t('deviceStart.failed', { name: started.name }))
        }
        refresh()
      })
      .catch(() => {})
  })
  return {
    /** Le menu demande un autre appareil : l'appareil actuel est retenu. */
    remember: (from: string, started: BootableDevice) => {
      switching.current = { from, started, seen: false }
      setNotice(undefined)
    },
    /** Le démarrage n'a pas été accepté : rien à attendre (revue 324-4, mineur 4). */
    forget: () => {
      switching.current = undefined
    },
    notice,
    dismiss: () => setNotice(undefined)
  }
}

/**
 * Bandeau au-dessus de l'écran : « « … » n'a pas démarré », « Détails » et « Masquer ». Sans rôle
 * `alert` : l'annonce passe par la région de l'onglet (C31). Il disparaît au démarrage suivant ou au
 * changement d'appareil.
 */
export function OtherDeviceNotice({
  kind,
  boot,
  onDismiss
}: {
  kind: DeviceKind
  boot: DeviceBoot
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <div className="ds-notice-wrap" data-testid="device-other-failed">
      <div className="ds-notice">
        <CircleAlert size={15} className="ds-notice-icon" aria-hidden="true" />
        <span className="ds-notice-text">{t('deviceStart.failed', { name: boot.name })}</span>
        {(boot.reason || boot.said || boot.detail) && (
          <button
            type="button"
            className="btn ghost ds-details-toggle"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            data-testid="device-other-details"
          >
            {t('deviceStart.details')}
          </button>
        )}
        <button
          type="button"
          className="icon-button small"
          aria-label={t('deviceStart.dismiss')}
          title={t('deviceStart.dismiss')}
          onClick={onDismiss}
          data-testid="device-other-dismiss"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="ds-notice-details">
          <FailureReason kind={kind} boot={boot} />
          {boot.detail && (
            <div className="ds-log">
              <pre data-testid="device-other-log">{boot.detail}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
