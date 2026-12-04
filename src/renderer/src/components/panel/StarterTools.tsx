import { Check, Copy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { DeviceCatalog, DeviceOpenTarget } from '@shared/device-boot'
import { platformFeatures } from '../../platform-features'
import { StarterDetails } from './StarterDetails'
import { useCopyFeedback } from '../common/useCopyFeedback'

/**
 * Outils absents ou incomplets (C16-C20) : ce qui manque, où le trouver, et une seule action quand
 * il y en a une (rien n'est installé ni téléchargé par Bobine). Pastille grise : rien n'est cassé.
 */
export function StarterTools({ catalog, icon }: { catalog: DeviceCatalog; icon: ReactNode }) {
  const { t } = useTranslation()
  const [details, setDetails] = useState(false)
  const open = (target: DeviceOpenTarget) => () => void window.api.deviceTools.open(target)
  const ide = catalog.canOpenIde
  const xcode = open('xcode')
  const studio = open('androidStudio')
  const view = ((): {
    title: string
    text?: ReactNode
    action?: ReactNode
    extra?: ReactNode
  } => {
    switch (catalog.tools) {
      case 'no-xcode':
        return {
          title: t('deviceStart.tools.noXcode'),
          text: t('deviceStart.tools.noXcodeText'),
          action: <Main label={t('deviceStart.tools.getXcode')} onClick={open('appStoreXcode')} />
        }
      case 'xcode-not-selected':
        return {
          title: t('deviceStart.tools.notSelected'),
          text: t('deviceStart.tools.notSelectedText'),
          extra: catalog.selectCommand && (
            <div className="ds-command">
              <code data-testid="device-start-command">{catalog.selectCommand}</code>
            </div>
          ),
          action: (
            <>
              {ide && <Main label={t('deviceStart.tools.openXcode')} onClick={xcode} />}
              {catalog.selectCommand && <CopyCommand command={catalog.selectCommand} />}
            </>
          )
        }
      case 'error':
        return {
          title: t('deviceStart.tools.unresponsive'),
          text: catalog.said && (
            <>
              {t('deviceStart.xcodeSaid')} <span className="ds-quote">{catalog.said}</span>
            </>
          ),
          // Ouvrir Xcode ne répare pas forcément : en contour (C19).
          action: ide && (
            <button type="button" className="btn" onClick={xcode} data-testid="device-start-tool">
              {t('deviceStart.tools.openXcode')}
            </button>
          )
        }
      case 'no-ios-platform':
      case 'no-simulator': {
        const platform = catalog.tools === 'no-ios-platform'
        return {
          title: t(platform ? 'deviceStart.tools.noPlatform' : 'deviceStart.tools.noSimulators'),
          text: t(
            platform ? 'deviceStart.tools.noPlatformText' : 'deviceStart.tools.noSimulatorsText'
          ),
          action: ide && <Main label={t('deviceStart.tools.openXcode')} onClick={xcode} />
        }
      }
      case 'no-sdk':
        return {
          title: t('deviceStart.tools.noSdk'),
          text: (
            <Trans
              t={t}
              i18nKey={
                platformFeatures().windowsPaths
                  ? 'deviceStart.tools.noSdkTextWindows'
                  : 'deviceStart.tools.noSdkText'
              }
              components={{ code: <code /> }}
            />
          ),
          action: (
            <Main label={t('deviceStart.tools.getStudio')} onClick={open('androidStudioPage')} />
          )
        }
      default: {
        const emulator = catalog.tools === 'no-emulator'
        return {
          title: t(emulator ? 'deviceStart.tools.noEmulator' : 'deviceStart.tools.noAvd'),
          text: t(emulator ? 'deviceStart.tools.noEmulatorText' : 'deviceStart.tools.noAvdText'),
          // Android Studio trouvé : l'ouvrir ; sinon, aucun bouton (C20, C32).
          action: ide && <Main label={t('deviceStart.tools.openStudio')} onClick={studio} />
        }
      }
    }
  })()
  return (
    <div
      className={`side-panel-empty device-start ds-neutral${details ? ' has-details' : ''}`}
      data-view="tools"
      data-tools={catalog.tools}
    >
      {icon}
      <b className="side-panel-empty-title" tabIndex={-1}>
        {view.title}
      </b>
      {view.text && <p>{view.text}</p>}
      {view.extra}
      {view.action && <div className="ds-actions">{view.action}</div>}
      {catalog.tools === 'error' && catalog.detail && (
        <StarterDetails text={catalog.detail} onToggle={setDetails} />
      )}
    </div>
  )
}

function Main({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn primary" onClick={onClick} data-testid="device-start-tool">
      {label}
    </button>
  )
}

/** « Copier la commande » (contour), puis « Copié » (C18). Bobine ne lance jamais `sudo`. */
function CopyCommand({ command }: { command: string }) {
  const { t } = useTranslation()
  const copied = useCopyFeedback()
  const Icon = copied.state === 'done' ? Check : Copy
  return (
    <button
      type="button"
      className="btn"
      onClick={() => void copied.copy(command)}
      data-testid="device-start-copy-command"
    >
      <Icon size={14} aria-hidden="true" />
      {copied.state === 'done'
        ? t('copy.done')
        : copied.state === 'failed'
          ? t('copy.failed')
          : t('deviceStart.tools.copyCommand')}
    </button>
  )
}
