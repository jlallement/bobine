import { Hourglass, LoaderCircle } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DeviceBoot } from '@shared/device-boot'
import { turnDuration } from '../../time'

/** Après ce temps de démarrage, une phrase dit qu'un premier démarrage peut être long (C8). */
const SLOW_MS = 30_000

/** Démarrage en cours (C8-C11) : roue, temps écoulé, « Arrêter » quand il est permis. */
export function StarterBooting({
  boot,
  icon,
  onStop,
  onOther
}: {
  boot: DeviceBoot
  icon: ReactNode
  onStop: (id: string) => void
  /** Vu ailleurs : revenir au choix sans rien arrêter (C10). */
  onOther: () => void
}) {
  const { t } = useTranslation()
  const outside = boot.origin === 'outside'
  // Vu ailleurs : son vrai début est inconnu, le temps compte depuis que Bobine le voit.
  const elapsed = useElapsed(outside ? boot.seenAt : boot.startedAt)
  if (outside && boot.unresponsive)
    return <StarterUnresponsive boot={boot} icon={icon} onOther={onOther} />
  const title =
    boot.origin === 'panel'
      ? t('deviceStart.booting', { name: boot.name })
      : boot.origin === 'agent'
        ? t('deviceStart.agentBooting', { name: boot.name })
        : t('deviceStart.elsewhere', { name: boot.name })
  return (
    <div className="side-panel-empty device-start" data-view="booting">
      {icon}
      <b
        className="side-panel-empty-title"
        tabIndex={-1}
        data-autofocus={boot.canStop ? undefined : true}
      >
        {title}
      </b>
      {/* Moins d'une seconde : pas de « depuis au moins < 1 s » (revue 324-inc3, B1). */}
      {outside && elapsed !== null && elapsed >= 1000 && (
        <p>{t('deviceStart.seenFor', { duration: turnDuration(elapsed) })}</p>
      )}
      {!outside && elapsed !== null && elapsed >= SLOW_MS && <p>{t('deviceStart.slow')}</p>}
      <div className="ds-progress">
        <LoaderCircle size={15} className="spin" aria-hidden="true" />
        {!outside && elapsed !== null && (
          <span className="ds-elapsed" aria-hidden="true" data-testid="device-start-elapsed">
            {turnDuration(elapsed)}
          </span>
        )}
      </div>
      {boot.canStop && (
        <div className="ds-actions">
          <button
            type="button"
            className="btn"
            onClick={() => onStop(boot.id)}
            data-autofocus
            data-testid="device-start-stop"
          >
            {t('deviceStart.stop')}
          </button>
        </div>
      )}
      {outside && <OtherDevice onOther={onOther} />}
    </div>
  )
}

/** Android : `offline` depuis 60 s hors de la file (C10) ; pas d'« Arrêter », son AVD n'est pas sûr. */
function StarterUnresponsive({
  boot,
  icon,
  onOther
}: {
  boot: DeviceBoot
  icon: ReactNode
  onOther: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="side-panel-empty device-start ds-neutral" data-view="unresponsive">
      {icon}
      <b className="side-panel-empty-title" tabIndex={-1} data-autofocus>
        {t('deviceStart.unresponsive', { name: boot.name })}
      </b>
      <p>{t('deviceStart.unresponsiveText')}</p>
      <OtherDevice onOther={onOther} />
    </div>
  )
}

/** « Choisir un autre appareil » (contour) : retour au choix, rien n'est arrêté (C10). */
function OtherDevice({ onOther }: { onOther: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="ds-actions">
      <button type="button" className="btn" onClick={onOther} data-testid="device-start-other">
        {t('deviceStart.other')}
      </button>
    </div>
  )
}

/**
 * Pas prêt au bout du délai (C12) : la durée réelle en minutes entières, « Attendre encore » (plein,
 * relance le délai) et « Arrêter » (contour) seulement s'il est réalisable et permis.
 */
export function StarterTimeout({
  boot,
  onWaitMore,
  onStop,
  onOther
}: {
  boot: DeviceBoot
  onWaitMore: (id: string) => void
  onStop: (id: string) => void
  /** Vu ailleurs : revenir au choix, à côté d'« Attendre encore » (décision du 2026-12-04). */
  onOther: () => void
}) {
  // Vu ailleurs et jamais lancé par Bobine (pas de vrai début connu) ; un démarrage d'une autre
  // conversation, lancé par Bobine, garde « Arrêter » (C11).
  const outside = boot.origin === 'outside' && boot.startedAt === undefined
  const { t } = useTranslation()
  // Vu ailleurs : depuis que Bobine le voit (une borne basse, toujours vraie).
  const elapsed = useElapsed(boot.startedAt ?? boot.seenAt)
  // Minutes entières écoulées ; moins d'une (délai raccourci des essais) : pas de phrase (I8).
  const minutes = Math.floor((elapsed ?? 0) / 60_000)
  return (
    <div className="side-panel-empty device-start ds-neutral" data-view="timeout">
      <Hourglass size={18} />
      <b className="side-panel-empty-title" tabIndex={-1}>
        {t('deviceStart.notReady', { name: boot.name })}
      </b>
      {minutes >= 1 && <p>{t('deviceStart.notReadyText', { count: minutes })}</p>}
      <div className={`ds-actions${outside ? ' ds-row' : ''}`}>
        <button
          type="button"
          className="btn primary"
          onClick={() => onWaitMore(boot.id)}
          data-autofocus
          data-testid="device-start-wait-more"
        >
          {t('deviceStart.waitMore')}
        </button>
        {/* Vu ailleurs : jamais « Arrêter », Bobine ne l'a pas lancé (décision du 2026-12-04). */}
        {outside ? (
          <button type="button" className="btn" onClick={onOther} data-testid="device-start-other">
            {t('deviceStart.other')}
          </button>
        ) : (
          boot.canStop && (
            <button
              type="button"
              className="btn"
              onClick={() => onStop(boot.id)}
              data-testid="device-start-stop"
            >
              {t('deviceStart.stop')}
            </button>
          )
        )}
      </div>
    </div>
  )
}

/** Temps écoulé depuis `startedAt`, mis à jour chaque seconde. */
export function useElapsed(startedAt: number | undefined): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startedAt === undefined) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [startedAt])
  return startedAt === undefined ? null : Math.max(0, now - startedAt)
}
