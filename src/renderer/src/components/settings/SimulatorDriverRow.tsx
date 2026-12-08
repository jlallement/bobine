import { CircleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  SimulatorDriverChoice,
  SimulatorDriverInfo,
  SimulatorDriversView
} from '@shared/simulator'
import { platformFeatures } from '../../platform-features'
import { Row } from './rows'

/**
 * Moteur du simulateur iOS (fiches 336, 339) : « Automatique » par défaut, qui dit le moteur qu'il
 * emploie (« Automatique (natif) »), puis AXe et Natif à choisir à la main. Un moteur indisponible
 * reste dans la liste, grisé, et sa raison est dite sous la ligne. Mac seulement.
 */
export function SimulatorDriverRow({
  value,
  onChange
}: {
  value: SimulatorDriverChoice
  onChange: (driver: SimulatorDriverChoice) => void
}) {
  const { t } = useTranslation()
  const [view, setView] = useState<SimulatorDriversView | null>(null)
  const supported = platformFeatures().simulator
  // Relu à chaque choix : « Automatique » réessaie le natif après un changement (fiche 339).
  useEffect(() => {
    if (!supported) return
    // Canal absent (essais de composants qui ne le simulent pas) : pas de ligne.
    const drivers = (window.api as Partial<Window['api']>).simulator?.drivers
    if (!drivers) return
    let live = true
    void drivers()
      .then((next) => live && setView(next))
      .catch(() => live && setView(null))
    // Bascule d'« Automatique » pendant que les Réglages sont ouverts (événement du main).
    const off = window.api.simulator.onDriversChanged?.((next) => live && setView(next))
    return () => {
      live = false
      off?.()
    }
  }, [supported, value])
  if (!supported || !view || view.drivers.length === 0) return null
  const name = (d: SimulatorDriverInfo) => t(`settings.general.simulatorDriver.options.${d.id}`)
  const unavailable = view.drivers.filter((d) => !d.available)
  // Choix enregistré mais indisponible : AXe sert ; la liste le montre tel qu'il est.
  const chosen = view.drivers.find((d) => d.id === value)
  const shown = value === 'auto' || chosen?.available ? value : 'axe'
  // La raison d'un moteur grisé suit la phrase de la ligne (lue avec elle par VoiceOver).
  const why = unavailable.map((d) =>
    t('settings.general.simulatorDriver.unavailable', {
      name: name(d),
      reason: t(`settings.general.simulatorDriver.reason.${d.reason ?? 'notYet'}`)
    })
  )
  const fellBack = value === 'auto' && view.autoFellBack
  return (
    <Row
      label={t('settings.general.simulatorDriver.label')}
      hint={[t('settings.general.simulatorDriver.hint'), ...why].join(' ')}
      note={
        fellBack ? (
          <div
            className="settings-row-note"
            role="status"
            data-testid="settings-simulator-driver-fellback"
          >
            <CircleAlert size={14} aria-hidden />
            <span>{t('settings.general.simulatorDriver.autoFellBack')}</span>
          </div>
        ) : undefined
      }
    >
      <select
        className="settings-input"
        aria-label={t('settings.general.simulatorDriver.label')}
        value={shown}
        onChange={(e) => onChange(e.target.value as SimulatorDriverChoice)}
        data-testid="settings-simulator-driver"
      >
        <option value="auto">
          {t('settings.general.simulatorDriver.options.auto', {
            engine: t(`settings.general.simulatorDriver.engine.${view.auto}`)
          })}
        </option>
        {view.drivers.map((d) => (
          <option key={d.id} value={d.id} disabled={!d.available}>
            {name(d)}
          </option>
        ))}
      </select>
    </Row>
  )
}
