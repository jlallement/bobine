import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Info, TriangleAlert, X } from 'lucide-react'
import type { AppAlert } from '@shared/app-alerts'
import { translate } from '@shared/i18n/message'
import { requestSettings } from '../../open-settings'
import '../../app-alerts.css'
import '../../safe-boundary.css'

/**
 * Avis de l'app en haut de la fenêtre principale (fiche 194) : problème interne de Bobine (un par
 * lancement, avec son compte), plantage du lancement précédent (rapport local, rien d'envoyé). Ils
 * restent jusqu'au ✕ ; le main les garde, la fenêtre les relit à son chargement.
 */
export function AppAlertsBar() {
  const [alerts, setAlerts] = useState<AppAlert[]>([])
  useEffect(() => {
    let live = true
    void window.api.app
      .alerts()
      .then((list) => live && setAlerts(list))
      .catch(() => {})
    const off = window.api.app.onAlerts(setAlerts)
    return () => {
      live = false
      off()
    }
  }, [])
  if (alerts.length === 0) return null
  return (
    <div className="app-alerts" data-testid="app-alerts">
      {alerts.map((alert) =>
        alert.kind === 'notice' ? (
          <NoticeCard key={alert.kind} alert={alert} />
        ) : (
          <AppAlertCard key={alert.kind} alert={alert} />
        )
      )}
    </div>
  )
}

/**
 * Un retour après coup sans conversation où se poser (fiche 316, revue C v3 D5) : worktree gardé à
 * la suppression, conversation archivée qui laisse son worktree partagé. Avec son lien, s'il y en a.
 */
function NoticeCard({ alert }: { alert: Extract<AppAlert, { kind: 'notice' }> }) {
  const { t } = useTranslation()
  const { link } = alert
  return (
    <div className="app-alert" role="status" data-testid="app-alert-notice">
      <Info size={16} aria-hidden />
      <div className="app-alert-text">
        <span>{translate(alert.message)}</span>
        {link && (
          <div className="app-alert-actions">
            <button
              className="btn small"
              data-testid="app-alert-notice-link"
              onClick={() => {
                requestSettings(link)
                void window.api.app.dismissAlert('notice')
              }}
            >
              {link === 'data'
                ? t('transcript.notice.trashLink')
                : t('transcript.notice.diagnosticsLink')}
            </button>
          </div>
        )}
      </div>
      <CloseAlert kind="notice" />
    </div>
  )
}

function CloseAlert({ kind }: { kind: AppAlert['kind'] }) {
  const { t } = useTranslation()
  return (
    <button
      className="icon-button small"
      aria-label={t('appAlert.close')}
      title={t('appAlert.close')}
      data-testid="app-alert-close"
      onClick={() => void window.api.app.dismissAlert(kind)}
    >
      <X size={14} />
    </button>
  )
}

function AppAlertCard({ alert }: { alert: Exclude<AppAlert, { kind: 'notice' }> }) {
  const { t } = useTranslation()
  const internal = alert.kind === 'internal-error'
  const Icon = internal ? TriangleAlert : Info
  return (
    <div className="app-alert" role="status" data-testid={`app-alert-${alert.kind}`}>
      <Icon size={16} aria-hidden />
      <div className="app-alert-text">
        <b>
          {internal
            ? t('appAlert.internal.title', { count: alert.count })
            : t('appAlert.crashed.title')}
        </b>
        <small>{internal ? t('appAlert.internal.detail') : t('appAlert.crashed.detail')}</small>
        {internal && (
          <details className="safe-details">
            <summary>{t('errorBoundary.details')}</summary>
            <pre>{alert.detail}</pre>
          </details>
        )}
        <div className="app-alert-actions">
          {internal ? (
            <button className="btn small" onClick={() => void window.api.app.showLog()}>
              {t('errorBoundary.showLog')}
            </button>
          ) : (
            <button
              className="btn small"
              data-testid="app-alert-show-report"
              onClick={() => void window.api.app.showCrashReport()}
            >
              {t('appAlert.crashed.show')}
            </button>
          )}
        </div>
      </div>
      <CloseAlert kind={alert.kind} />
    </div>
  )
}
