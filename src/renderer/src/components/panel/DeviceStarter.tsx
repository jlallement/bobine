import { LoaderCircle, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DeviceBoot, DeviceCatalog } from '@shared/device-boot'
import { ipcErrorText } from '../../ipc-errors'
import {
  AGENT_BOOT_TOOL,
  chosenDevice,
  starterView,
  type DeviceKind,
  type StarterView
} from '../../device-starter'
import { DevicePicker } from './DevicePicker'
import { AndroidIcon, AppleIcon } from './PanelIcons'
import { StarterBooting, StarterTimeout } from './StarterBooting'
import { StarterFailed } from './StarterFailed'
import { StarterTools } from './StarterTools'
import '../../device-starter.css'

/** Relecture de l'état tant que l'onglet montre le choix ou un démarrage (C22). */
const REFRESH_MS = 3000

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
  toolsMissing,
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
  /** iOS : Xcode pas choisi (`state.toolsMissing`) ; quand cela change, le catalogue est relu (C22). */
  toolsMissing?: boolean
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
  // « Choisir un autre appareil » : ce démarrage vu ailleurs n'est plus montré tant que son état ne
  // change pas (sinon la relecture de 3 s le ramènerait, C10).
  const [dismissed, setDismissed] = useState<string | undefined>(undefined)
  const zone = useRef<HTMLDivElement>(null)

  // Relectures qui se croisent (retour sur la fenêtre, Xcode choisi, onglet rouvert) : seule la
  // plus récente est montrée, une réponse plus ancienne arrivée après est ignorée (revue, m3).
  const catalogRequest = useRef(0)
  const loadCatalog = useCallback(() => {
    const request = ++catalogRequest.current
    void api(kind)
      .catalog(conversationId)
      .then((next) => {
        if (request === catalogRequest.current) setCatalog(next)
      })
      .catch(() => {})
  }, [kind, conversationId])

  // Catalogue à l'ouverture et au retour de la fenêtre ; état relu toutes les 3 s, fenêtre visible.
  useEffect(() => {
    loadCatalog()
    const readTools = () =>
      void window.api.conversations
        .appTools(conversationId)
        .then((tools) => setAgentCan(tools.names.includes(AGENT_BOOT_TOOL[kind])))
        .catch(() => setAgentCan(false))
    readTools()
    // Outils de l'agent changés en cours de session (fiche 241) : la phrase de C1 suit (revue C1).
    const offTools = window.api.agent.onEvent((payload) => {
      if (payload.conversationId === conversationId && payload.event.type === 'app-tools') {
        readTools()
      }
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadCatalog()
    }
    document.addEventListener('visibilitychange', onVisible)
    // Retour sur la fenêtre (depuis Xcode ou Android Studio) : ce qui y a été installé ou créé
    // apparaît sans autre geste (C17, C22).
    window.addEventListener('focus', loadCatalog)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, REFRESH_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', loadCatalog)
      offTools()
      window.clearInterval(timer)
    }
  }, [kind, conversationId, loadCatalog, refresh])

  // Xcode vient d'être choisi (ou ne l'est plus) : la relecture légère l'a vu, le catalogue suit.
  const toolsSeen = useRef(toolsMissing)
  useEffect(() => {
    if (toolsSeen.current !== toolsMissing) loadCatalog()
    toolsSeen.current = toolsMissing
  }, [toolsMissing, loadCatalog])

  const shownBoot = boot && dismissed === dismissKey(boot) ? undefined : boot
  const view = starterView(catalog, shownBoot)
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

  // Échec : le sélecteur reste sur l'appareil qui n'a pas démarré, tant qu'on n'en choisit pas un autre.
  const device = chosenDevice(catalog, picked ?? (view.kind === 'failed' ? boot?.id : stopped))
  const start = () => {
    if (!device) return
    setError(null)
    void api(kind)
      .boot(conversationId, device.id)
      .then(() => refresh())
      .catch((e: unknown) => setError(ipcErrorText(e)))
  }
  const waitMore = (id: string) => {
    void api(kind)
      .waitMore(id)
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
      <StarterSwitch
        view={view}
        kind={kind}
        icon={icon}
        catalog={catalog}
        device={device}
        stopped={stopped}
        agentCan={agentCan}
        error={error}
        onPick={setPicked}
        onOpen={loadCatalog}
        onStart={start}
        onStop={stop}
        onWaitMore={waitMore}
        onOther={() => boot && setDismissed(dismissKey(boot))}
      />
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
  onWaitMore: (id: string) => void
  onOther: () => void
}

/** L'état à montrer, en composant : ses gestes (relecture du catalogue) ne sont lus qu'au clic. */
function StarterSwitch({ view, ...props }: ViewProps & { view: StarterView }) {
  return <>{renderView(view, props)}</>
}

function renderView(view: StarterView, props: ViewProps): ReactNode {
  switch (view.kind) {
    case 'loading':
      return null
    case 'booting':
      return (
        <StarterBooting
          boot={view.boot}
          icon={props.icon}
          onStop={props.onStop}
          onOther={props.onOther}
        />
      )
    case 'timeout':
      return (
        <StarterTimeout
          boot={view.boot}
          onWaitMore={props.onWaitMore}
          onStop={props.onStop}
          onOther={props.onOther}
        />
      )
    case 'tools':
      return <StarterTools catalog={view.catalog} icon={props.icon} />
    case 'failed':
      return props.catalog ? (
        <StarterFailed
          kind={props.kind}
          boot={view.boot}
          catalog={props.catalog}
          device={props.device}
          onPick={props.onPick}
          onOpen={props.onOpen}
          onStart={props.onStart}
        />
      ) : null
    default:
      return <StarterChoice {...props} />
  }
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
      {catalog?.unauthorized?.map((name) => (
        <div className="ds-inline-notice" key={name} data-testid="device-start-unauthorized">
          <Smartphone size={15} className="ds-inline-notice-icon" aria-hidden="true" />
          <span>
            <b>{t('deviceStart.unauthorized', { name })}</b>
            {t('deviceStart.unauthorizedText')}
          </span>
        </div>
      ))}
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
  /** Retour à l'appareil précédent (C26) : le focus va au nom dès que la barre est là (B1). */
  const wantBar = useRef(false)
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
  // Sans dépendances : la barre peut n'apparaître qu'au rendu suivant le retour.
  useLayoutEffect(() => {
    if (!wantBar.current || starterShown) return
    const name = firstControl.current?.querySelector<HTMLElement>('button')
    if (!name) return
    wantBar.current = false
    focusInsideRef.current = false
    name.focus()
  })
  /** Le geste vient de la zone (menu du nom, « Arrêter ») : le focus suivra (C27, C30). */
  const focusInside = useCallback(() => {
    focusInsideRef.current = true
  }, [])
  /** Retour à l'ancien appareil : le focus va à son nom, s'il était dans la zone. */
  const focusBar = useCallback(() => {
    if (focusInsideRef.current) wantBar.current = true
  }, [])
  /** Le geste a échoué : le focus reste où il est, rien ne le prendra plus tard (M2). */
  const cancel = useCallback(() => {
    focusInsideRef.current = false
    wantBar.current = false
  }, [])
  return { announce, setAnnounce, focusInsideRef, focusInside, focusBar, cancel }
}

/** Ce qui identifie l'état d'un démarrage vu ailleurs, pour son renvoi (C10). */
function dismissKey(boot: DeviceBoot): string {
  return `${boot.origin}:${boot.id}:${boot.status}:${boot.unresponsive ? 1 : 0}`
}

/**
 * Onglet rouvert, état pas encore lu (fiche 324, revue 324-onglets) : une roue sobre à la place de
 * l'état vide, jamais le choix ni un panneau blanc. Elle n'apparaît qu'après 200 ms (CSS) : une
 * lecture rapide ne fait rien clignoter.
 */
/**
 * Zone de l'écran d'un appareil démarré qui n'a pas encore d'image (fiche 324) : la roue pendant
 * la mesure, puis, si elle a échoué, une phrase courte au lieu d'une roue sans fin (revue
 * 324-onglets-2, m-1). Le main retente la mesure et prévient l'onglet.
 */
export function DeviceScreenWaiting({ unreadable }: { unreadable: boolean }) {
  const { t } = useTranslation()
  if (!unreadable) return <DeviceTabLoading />
  return (
    <div className="device-start-zone device-loading" role="status" data-testid="device-unreadable">
      <p className="device-unreadable">{t('deviceStart.screenUnreadable')}</p>
    </div>
  )
}

export function DeviceTabLoading() {
  const { t } = useTranslation()
  return (
    <div className="device-start-zone device-loading" role="status" data-testid="device-loading">
      <LoaderCircle size={18} className="spin" aria-hidden="true" />
      <span className="sr-only">{t('deviceStart.loading')}</span>
    </div>
  )
}
