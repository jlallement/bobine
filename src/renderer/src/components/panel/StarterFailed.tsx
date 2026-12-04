import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BootableDevice, DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import type { DeviceKind } from '../../device-starter'
import { DevicePicker } from './DevicePicker'
import { StarterDetails } from './StarterDetails'

/**
 * Échec (C13) : « … n'a pas démarré », la raison traduite si elle est reconnue, sinon ce que l'outil
 * a répondu (sa dernière ligne utile) ; le sélecteur sur cet appareil et « Réessayer » (plein), qui
 * devient « Démarrer » si l'on en choisit un autre ; « Détails » avec la sortie complète.
 */
export function StarterFailed({
  kind,
  boot,
  catalog,
  device,
  onPick,
  onOpen,
  onStart
}: {
  kind: DeviceKind
  boot: DeviceBoot
  catalog: DeviceCatalog
  device: BootableDevice | undefined
  onPick: (id: string) => void
  onOpen: () => void
  onStart: () => void
}) {
  const { t } = useTranslation()
  const [details, setDetails] = useState(false)
  const retry = !device || device.id === boot.id
  return (
    <div
      className={`side-panel-empty device-start ds-err${details ? ' has-details' : ''}`}
      data-view="failed"
    >
      <CircleAlert size={18} />
      <b className="side-panel-empty-title" tabIndex={-1}>
        {t('deviceStart.failed', { name: boot.name })}
      </b>
      <FailureReason kind={kind} boot={boot} />
      {device && (
        <div className="ds-form">
          <DevicePicker
            kind={kind}
            devices={catalog.devices}
            value={device}
            onChoose={onPick}
            onOpen={onOpen}
          />
          <button
            type="button"
            className="btn primary ds-main"
            onClick={onStart}
            data-autofocus
            data-testid="device-start-button"
          >
            {retry ? t('deviceStart.retry') : t('deviceStart.start')}
          </button>
        </div>
      )}
      {boot.detail && <StarterDetails text={boot.detail} onToggle={setDetails} />}
    </div>
  )
}

/** La raison reconnue (clé du main), sinon « Xcode a répondu : » / « L'émulateur a répondu : ». */
export function FailureReason({ kind, boot }: { kind: DeviceKind; boot: DeviceBoot }) {
  const { t } = useTranslation()
  if (boot.reason) return <p>{t(boot.reason.key as never, boot.reason.values ?? {})}</p>
  if (!boot.said) return null
  return (
    <p>
      {kind === 'ios' ? t('deviceStart.xcodeSaid') : t('deviceStart.emulatorSaid')}{' '}
      <span className="ds-quote">{boot.said}</span>
    </p>
  )
}
