/**
 * Débit du flux dans la barre de l'onglet Simulateur (fiches 009, 336) : affiché pendant le flux,
 * avec la version du moteur en infobulle. Un seul moteur depuis la fiche 344 : son nom n'est plus
 * montré (rien à distinguer) ; ses problèmes sont dits sous la barre (`SimulatorTab`).
 */
import { useTranslation } from 'react-i18next'
import type { SimulatorState } from '@shared/simulator'

export function SimulatorBarStatus({
  state,
  streaming,
  fps
}: {
  state: SimulatorState
  streaming: boolean
  fps: number | null
}) {
  const { t } = useTranslation()
  if (!streaming || fps === null) return null
  const version = state.engine?.version
  return (
    <span
      className="simulator-name simulator-fps"
      title={version ? t('simulator.fpsWithEngine', { version }) : t('simulator.fps')}
      data-testid="simulator-fps"
    >
      <span>{t('panel.device.fps', { fps })}</span>
    </span>
  )
}
