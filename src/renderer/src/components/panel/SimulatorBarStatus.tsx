/**
 * État du moteur dans la barre de l'onglet Simulateur (fiches 009, 336, 337) : le débit en direct,
 * sinon la version d'AXe ; avec un autre moteur que celui par défaut, son nom toujours lisible
 * (« Natif (bêta) »), suivi, si la place le permet, de qui lit l'écran (« · lecture de l'écran :
 * AXe »), pour qu'on ne croie pas que le moteur est AXe.
 */
import { useTranslation } from 'react-i18next'
import { FALLBACK_SIMULATOR_DRIVER, type SimulatorState } from '@shared/simulator'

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
  const version = state.axe?.version
  const other =
    state.driver && state.driver !== FALLBACK_SIMULATOR_DRIVER ? state.driver : undefined
  const engineName = other ? t(`settings.general.simulatorDriver.options.${other}`) : undefined
  const fpsTitle = !version
    ? t('simulator.fps')
    : engineName
      ? t('simulator.fpsWithEngine', { name: engineName, version })
      : t('simulator.fpsWithAxe', { version })
  return (
    <>
      {streaming && fps !== null ? (
        <span className="simulator-name simulator-fps" title={fpsTitle} data-testid="simulator-fps">
          <span>{t('panel.device.fps', { fps })}</span>
        </span>
      ) : (
        !other &&
        version &&
        state.touch && (
          <span
            className="simulator-name"
            title={
              state.axe?.path
                ? t('simulator.axeVersionAt', { path: state.axe.path })
                : t('simulator.axeVersion')
            }
          >
            <span>{t('simulator.axe', { version })}</span>
          </span>
        )
      )}
      {engineName && state.touch && (
        <span
          className="simulator-name simulator-engine"
          title={
            version
              ? t('simulator.engineTitleVersion', { name: engineName, version })
              : t('simulator.engineTitle', { name: engineName })
          }
          data-testid="simulator-engine"
        >
          <span>{engineName}</span>
          {state.accessibilityBy && (
            <span
              className="simulator-reading"
              title={t('simulator.accessibilityByTitle')}
              data-testid="simulator-accessibility-by"
            >
              {t('simulator.accessibilityBy', {
                name: t(`simulator.engines.${state.accessibilityBy}`)
              })}
            </span>
          )}
        </span>
      )}
    </>
  )
}
