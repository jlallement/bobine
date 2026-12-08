import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SimulatorDriverId, SimulatorDriverInfo } from '@shared/simulator'
import { platformFeatures } from '../../platform-features'
import { Row } from './rows'

/**
 * Moteur du simulateur iOS (fiche 336) : AXe par défaut, le moteur natif en bêta (fiche 337). Un
 * moteur indisponible reste dans la liste, grisé, et sa raison est dite sous la ligne. Mac seulement.
 */
export function SimulatorDriverRow({
  value,
  onChange
}: {
  value: SimulatorDriverId
  onChange: (driver: SimulatorDriverId) => void
}) {
  const { t } = useTranslation()
  const [drivers, setDrivers] = useState<SimulatorDriverInfo[] | null>(null)
  const supported = platformFeatures().simulator
  useEffect(() => {
    if (!supported) return
    // Canal absent (essais de composants qui ne le simulent pas) : pas de ligne.
    const drivers = (window.api as Partial<Window['api']>).simulator?.drivers
    if (!drivers) return
    let live = true
    void drivers()
      .then((list) => live && setDrivers(list))
      .catch(() => live && setDrivers([]))
    return () => {
      live = false
    }
  }, [supported])
  if (!supported || !drivers || drivers.length === 0) return null
  const name = (d: SimulatorDriverInfo) => t(`settings.general.simulatorDriver.options.${d.id}`)
  const unavailable = drivers.filter((d) => !d.available)
  // Choix enregistré mais indisponible : AXe sert ; la liste le montre tel qu'il est.
  const chosen = drivers.find((d) => d.id === value)
  const shown = chosen?.available ? value : 'axe'
  // La raison d'un moteur grisé suit la phrase de la ligne (lue avec elle par VoiceOver).
  const why = unavailable.map((d) =>
    t('settings.general.simulatorDriver.unavailable', {
      name: name(d),
      reason: t(`settings.general.simulatorDriver.reason.${d.reason ?? 'notYet'}`)
    })
  )
  return (
    <Row
      label={t('settings.general.simulatorDriver.label')}
      hint={[t('settings.general.simulatorDriver.hint'), ...why].join(' ')}
    >
      <select
        className="settings-input"
        aria-label={t('settings.general.simulatorDriver.label')}
        value={shown}
        onChange={(e) => onChange(e.target.value as SimulatorDriverId)}
        data-testid="settings-simulator-driver"
      >
        {drivers.map((d) => (
          <option key={d.id} value={d.id} disabled={!d.available}>
            {name(d)}
          </option>
        ))}
      </select>
    </Row>
  )
}
