import { LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import { ipcErrorText } from '../../ipc-errors'
import { turnDuration } from '../../time'
import {
  AGENT_BOOT_TOOL,
  chosenDevice,
  starterView,
  type DeviceKind,
  type StarterView
} from '../../device-starter'
import { DevicePicker } from './DevicePicker'
import { AndroidIcon, AppleIcon } from './PanelIcons'
import '../../device-starter.css'

/** Relecture de l'état tant que l'onglet montre le choix ou un démarrage (C22). */
const REFRESH_MS = 3000
/** Après ce temps de démarrage, une phrase dit qu'un premier démarrage peut être long (C8). */
const SLOW_MS = 30_000

const api = (kind: DeviceKind) => (kind === 'ios' ? window.api.simulator : window.api.android)

/**
 * Onglet iOS ou Android sans appareil à montrer (fiche 324) : choisir et démarrer un appareil, suivre
 * son démarrage, l'arrêter. Le main tient le démarrage ; l'onglet ne fait que le montrer.
 */
export function DeviceStarter({
  kind,
  conversationId,
  boot,
  stopped,
  refresh,
  onAnnounce,
  focusInsideRef
}: {
  kind: DeviceKind
  conversationId: string
  /** Démarrage qui concerne la conversation (`state.boot`). */
  boot: DeviceBoot | undefined
  /** Appareil de la conversation arrêté (C2) : son identifiant. */
  stopped: string | undefined
  /** Relit l'état de l'onglet (`getState`). */
  refresh: () => void
  /** Annonce au lecteur d'écran (région de l'onglet, gardée quand l'appareil arrive, C31). */
  onAnnounce: (text: string) => void
  /** Le focus est dans la zone (l'onglet le lit quand l'appareil arrive, C30). */
  focusInsideRef: { current: boolean }
}) {
  const { t } = useTranslation()
  const [catalog, setCatalog] = useState<DeviceCatalog | null>(null)
  const [picked, setPicked] = useState<string | undefined>(undefined)
  const [agentCan, setAgentCan] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const zone = useRef<HTMLDivElement>(null)

  const loadCatalog = useCallback(() => {
    void api(kind)
      .catalog(conversationId)
      .then(setCatalog)
      .catch(() => {})
  }, [kind, conversationId])

  // Catalogue à l'ouverture et au retour de la fenêtre ; état relu toutes les 3 s, fenêtre visible.
  useEffect(() => {
    loadCatalog()
    void window.api.conversations
      .appTools(conversationId)
      .then((tools) => setAgentCan(tools.names.includes(AGENT_BOOT_TOOL[kind])))
      .catch(() => setAgentCan(false))
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadCatalog()
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, REFRESH_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [kind, conversationId, loadCatalog, refresh])

  const view = starterView(catalog, boot)
  // Annonce du début du démarrage (C31) ; jamais le temps qui passe. Sa fin : catalogue relu.
  const bootKey = boot ? `${boot.id}:${boot.status}` : ''
  const previous = useRef<DeviceBoot | undefined>(undefined)
  useEffect(() => {
    const before = previous.current
    previous.current = boot
    if (boot?.status === 'booting' && before?.status !== 'booting') {
      onAnnounce(t('deviceStart.announce.booting', { name: boot.name }))
    } else if (!boot && before) loadCatalog()
    // `bootKey` résume `boot` : on n'annonce qu'aux changements d'état.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootKey])

  // Focus après un geste (C30), seulement s'il était dans la zone : jamais pris à la saisie.
  useLayoutEffect(() => {
    if (!focusInsideRef.current) return
    const target = zone.current?.querySelector<HTMLElement>('[data-autofocus]')
    target?.focus()
  }, [view.kind, focusInsideRef])

  const device = chosenDevice(catalog, picked ?? stopped)
  const start = () => {
    if (!device) return
    setError(null)
    void api(kind)
      .boot(conversationId, device.id)
      .then(() => refresh())
      .catch((e: unknown) => setError(ipcErrorText(e)))
  }
  const stop = (id: string) => {
    void api(kind)
      .stopBoot(conversationId, id)
      .then((done) => {
        if (done) onAnnounce(t('deviceStart.announce.stopped', { name: boot?.name ?? '' }))
        refresh()
      })
      .catch((e: unknown) => setError(ipcErrorText(e)))
  }

  const icon = kind === 'ios' ? <AppleIcon size={18} /> : <AndroidIcon size={18} />
  return (
    <div
      ref={zone}
      className="device-start-zone"
      onFocus={() => (focusInsideRef.current = true)}
      onBlur={(event) => {
        // Un bouton qui disparaît (« Démarrer » remplacé par « Arrêter ») ne fait pas sortir le focus.
        const next = event.relatedTarget
        focusInsideRef.current = !next || !!zone.current?.contains(next as Node)
      }}
      data-testid="device-start"
    >
      {renderView(view, {
        kind,
        icon,
        catalog,
        device,
        stopped,
        agentCan,
        error,
        onPick: setPicked,
        onOpen: loadCatalog,
        onStart: start,
        onStop: stop
      })}
    </div>
  )
}

interface ViewProps {
  kind: DeviceKind
  icon: ReactNode
  catalog: DeviceCatalog | null
  device: ReturnType<typeof chosenDevice>
  stopped: string | undefined
  agentCan: boolean
  error: string | null
  onPick: (id: string) => void
  onOpen: () => void
  onStart: () => void
  onStop: (id: string) => void
}

function renderView(view: StarterView, props: ViewProps): ReactNode {
  if (view.kind === 'loading') return null
  if (view.kind === 'booting' || view.kind === 'timeout') {
    return <StarterBooting boot={view.boot} {...props} />
  }
  return <StarterChoice {...props} />
}

/** Choix de l'appareil (C1-C5). */
function StarterChoice({
  kind,
  icon,
  catalog,
  device,
  stopped,
  agentCan,
  error,
  onPick,
  onOpen,
  onStart
}: ViewProps) {
  const { t } = useTranslation()
  const stoppedDevice = stopped ? catalog?.devices.find((d) => d.id === stopped) : undefined
  const title = stoppedDevice
    ? t('deviceStart.stopped', { name: stoppedDevice.name })
    : t(kind === 'ios' ? 'deviceStart.noSimulator' : 'deviceStart.noAndroid')
  const sentence = agentCan
    ? t(stoppedDevice ? 'deviceStart.agentCanIt' : 'deviceStart.agentCanToo')
    : ''
  return (
    <div className="side-panel-empty device-start" data-view="choice">
      {icon}
      <b className="side-panel-empty-title">{title}</b>
      {sentence && <p>{sentence}</p>}
      {device && catalog && (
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
            {t('deviceStart.start')}
          </button>
        </div>
      )}
      {error && (
        <p className="ds-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** Démarrage en cours (C8-C11) : roue, temps écoulé, « Arrêter » quand il est permis. */
function StarterBooting({ boot, icon, onStop }: ViewProps & { boot: DeviceBoot }) {
  const { t } = useTranslation()
  const elapsed = useElapsed(boot.startedAt)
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
      {elapsed !== null && elapsed >= SLOW_MS && <p>{t('deviceStart.slow')}</p>}
      <div className="ds-progress">
        <LoaderCircle size={15} className="spin" aria-hidden="true" />
        {elapsed !== null && (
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
    </div>
  )
}

/** Temps écoulé depuis `startedAt`, mis à jour chaque seconde. */
function useElapsed(startedAt: number | undefined): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startedAt === undefined) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [startedAt])
  return startedAt === undefined ? null : Math.max(0, now - startedAt)
}

/**
 * Ce que l'onglet garde quand l'appareil démarré remplace l'état vide (C30, C31) : la région
 * annoncée (montée dans les deux vues, elle survit au changement) et le focus, rendu à la première
 * commande de l'appareil s'il était dans la zone — jamais pris à la saisie.
 */
export function useStarterHandoff(
  boot: DeviceBoot | undefined,
  starterShown: boolean,
  firstControl: { current: HTMLElement | null }
) {
  const { t } = useTranslation()
  const [announce, setAnnounce] = useState('')
  const focusInsideRef = useRef(false)
  const last = useRef<DeviceBoot | undefined>(undefined)
  useEffect(() => {
    if (boot) {
      last.current = boot
      return
    }
    const before = last.current
    last.current = undefined
    if (starterShown || before?.status !== 'booting') return
    setAnnounce(t('deviceStart.announce.ready', { name: before.name }))
    if (focusInsideRef.current) firstControl.current?.querySelector<HTMLElement>('button')?.focus()
    focusInsideRef.current = false
  }, [boot, starterShown, firstControl, t])
  return { announce, setAnnounce, focusInsideRef }
}
