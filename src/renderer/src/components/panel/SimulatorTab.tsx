import { Circle, Lock } from 'lucide-react'
import type { ImageAttachment } from '@shared/attachments'
import { AttachImageButton, screenAttachment } from './AttachImageButton'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DeviceScreenWaiting,
  DeviceStarter,
  DeviceTabLoading,
  useStarterHandoff
} from './DeviceStarter'
import { DeviceNameMenu, LiveBadge } from './DeviceNameMenu'
import { SimulatorBarStatus } from './SimulatorBarStatus'
import { RecordingNotice, SimulatorRecordButton } from './SimulatorRecordButton'
import { PostureControl, RotateButtons, RotationNotice } from './SimulatorOrientationControls'
import { OtherDeviceNotice, useSwitchBack } from './OtherDeviceNotice'
import type { SimulatorState } from '@shared/simulator'
import { deviceChassis } from '../../device-chassis'
import { useDeviceRoom } from '../../device-room'
import { useDeviceZoom } from '../../device-zoom'
import { GestureFeed, useScreenGestures } from '../../screen-gestures'
import { GestureOverlay, type AgentMark } from './GestureOverlay'
import { ControlSeparator, DeviceControls, DeviceZoomControls } from './DeviceControls'
import { Tip } from '../common/Menus'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import { ipcErrorText } from '../../ipc-errors'

/** Rafraîchissement des captures quand il n'y a pas de flux vidéo (fiche 008). */
const REFRESH_MS = 1000

/**
 * Onglet « Simulateur » : l'écran de l'appareil de la conversation dans un châssis (fiche 044), en
 * vidéo (fiche 009 ; le moteur du simulateur, fiche 344) ou par captures successives. Un clic est
 * un toucher, un glisser un balayage, la molette un défilement.
 */
// eslint-disable-next-line max-lines-per-function, complexity -- onglet pas encore découpé (fiche 089) : à faire comme Composer si on y retouche
export function SimulatorTab({
  conversationId,
  onAttach
}: {
  conversationId: string
  /** « Joindre au message » (fiche 066). */
  onAttach?: (image: ImageAttachment) => void
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<SimulatorState | null>(null)
  const [shot, setShot] = useState<{ data: string; width: number; height: number } | null>(null)
  const [streaming, setStreaming] = useState(false)
  const [streamNote, setStreamNote] = useState<string | null>(null)
  const [hasFrame, setHasFrame] = useState(false)
  /** Images dessinées par seconde pendant le direct (`null` sans flux). */
  const [fps, setFps] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  // Calque du pointeur (fiche 341) : son propre fil, pour ne jamais redessiner l'onglet au survol.
  const [feed] = useState(() => new GestureFeed())
  const [agentMark, setAgentMark] = useState<AgentMark | null>(null)
  const agentSeq = useRef(0)
  // Un démarrage en cours prime sur « Booted » de `simctl`, dit avant la fin de `bootstatus` (C6).
  const booting =
    !!state?.boot && state.boot.status !== 'failed' && state.boot.id === state.device?.udid
  const booted = state?.device?.state === 'Booted' && !booting
  const udid = state?.device?.udid
  // Place disponible pour le cadre, suivie quand le panneau change de taille.
  const room = useDeviceRoom(area, booted, controls)
  // Démarrage depuis l'onglet (fiche 324) : annonce, et focus sur le nom quand l'appareil arrive.
  const bar = useRef<HTMLDivElement>(null)
  const handoff = useStarterHandoff(state?.boot, !booted, bar)
  const refresh = useCallback(() => {
    void window.api.simulator.getState(conversationId).then(setState)
  }, [conversationId])
  // « Démarrer un autre appareil » depuis le menu du nom : retour à l'ancien si besoin (C26).
  const switchBack = useSwitchBack(
    'ios',
    conversationId,
    (started) =>
      state?.boot?.id === started
        ? state.boot.status === 'failed'
          ? 'failed'
          : 'booting'
        : state?.device?.udid === started && state.device.state === 'Booted'
          ? 'ready'
          : 'stopped',
    refresh,
    handoff.setAnnounce,
    handoff.focusBar
  )
  const notice = switchBack.notice
  // L'échec d'un autre appareil (bandeau, C26) ne remplace jamais l'état de celui de la
  // conversation : arrêté ensuite depuis le menu, l'onglet dit « est arrêté » (C27).
  const starterBoot =
    state?.boot?.status === 'failed' && state.device && state.boot.id !== state.device.udid
      ? undefined
      : state?.boot
  const otherFailed =
    !!notice &&
    state?.boot?.id === notice.bootId &&
    state.boot.status === 'failed' &&
    state.device?.udid === notice.deviceId
      ? state.boot
      : undefined

  useEffect(() => {
    let alive = true
    void window.api.simulator.getState(conversationId).then((s) => alive && setState(s))
    const off = window.api.simulator.onState((s) => {
      if (s.conversationId === conversationId) setState(s)
    })
    return () => {
      alive = false
      off()
    }
  }, [conversationId])

  // Gestes réussis de l'agent, montrés un instant sur l'écran (fiche 341).
  useEffect(
    () =>
      window.api.simulator.onGesture((gesture) => {
        if (gesture.conversationId !== conversationId) return
        const id = ++agentSeq.current
        setAgentMark(
          gesture.kind === 'tap'
            ? {
                id,
                kind: 'tap',
                at: gesture.at,
                ...(gesture.holdMs !== undefined ? { holdMs: gesture.holdMs } : {})
              }
            : { id, kind: 'swipe', from: gesture.from, to: gesture.to }
        )
      }),
    [conversationId]
  )

  // Flux vidéo : seule l'image la plus récente est décodée (hors du fil principal) puis dessinée.
  useEffect(() => {
    if (!booted || !udid) return
    let alive = true
    let latest: Uint8Array | null = null
    let decoding = false
    let drawn = 0
    // Débit affiché : images dessinées pendant la dernière seconde.
    const meter = window.setInterval(() => {
      if (alive) setFps(drawn)
      drawn = 0
    }, 1000)
    const draw = async () => {
      if (decoding || !latest) return
      decoding = true
      const data = latest
      latest = null
      try {
        const bitmap = await createImageBitmap(new Blob([data as BlobPart], { type: 'image/jpeg' }))
        const el = canvas.current
        if (alive && el) {
          if (el.width !== bitmap.width) el.width = bitmap.width
          if (el.height !== bitmap.height) el.height = bitmap.height
          el.getContext('2d')?.drawImage(bitmap, 0, 0)
          drawn++
          setHasFrame(true)
        }
        bitmap.close()
      } catch {
        // Image abîmée : la suivante la remplacera.
      } finally {
        decoding = false
        if (latest && alive) void draw()
      }
    }
    const offFrame = window.api.simulator.onFrame((frame) => {
      if (frame.conversationId !== conversationId) return
      latest = frame.data
      void draw()
    })
    // Fin reçue avant la réponse du démarrage : la réponse ne remet pas « en direct ».
    let ended = false
    const offEnd = window.api.simulator.onStreamEnded((end) => {
      if (end.conversationId !== conversationId || !alive) return
      ended = true
      setStreaming(false)
      setFps(null)
      setStreamNote(i18next.t('panel.device.streamInterrupted', { reason: end.reason }))
    })
    void window.api.simulator
      .startStream(conversationId)
      .then((started) => {
        if (alive) setStreaming(started && !ended)
      })
      .catch(() => alive && setStreaming(false))
    return () => {
      alive = false
      window.clearInterval(meter)
      offFrame()
      offEnd()
      setStreaming(false)
      setHasFrame(false)
      setFps(null)
      void window.api.simulator.stopStream()
    }
  }, [conversationId, booted, udid])

  // Sans flux : une capture par seconde (et après chaque action de l'agent).
  useEffect(() => {
    if (!booted || streaming) return
    let alive = true
    const refresh = async () => {
      if (busy.current) return
      busy.current = true
      try {
        const next = await window.api.simulator.screenshot(conversationId)
        if (alive) setShot(next)
      } catch {
        // Appareil en cours d'arrêt… la prochaine capture dira.
      } finally {
        busy.current = false
      }
    }
    void refresh()
    const timer = setInterval(() => void refresh(), REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [conversationId, booted, streaming, state])

  const screen = state?.screen ?? (shot ? { width: shot.width, height: shot.height } : null)
  // Écran couché (fiche 343) : le châssis d'un appareil debout, tourné d'un quart.
  const landscape = !!screen && screen.width > screen.height
  const upright = screen && landscape ? { width: screen.height } : screen
  const standing = upright ? deviceChassis(state?.device?.deviceType, upright) : null
  const chassis =
    standing && landscape ? { ...standing, side: standing.top, top: standing.side } : standing
  // Échelle (pixels de l'écran de l'utilisateur par point) pour que le châssis tienne dans le panneau.
  const outer =
    screen && chassis
      ? { width: screen.width + 2 * chassis.side, height: screen.height + 2 * chassis.top }
      : null
  const fit =
    outer && room && room.width > 0 && room.height > 0
      ? Math.min(room.width / outer.width, room.height / outer.height)
      : 0
  // Zoom choisi dans l'en-tête (fiche 084) : « ajuster » (`fit`) au départ.
  const { zoom, scale, setZoom, stage } = useDeviceZoom(fit)

  const report = (promise: Promise<unknown>) => {
    setError(null)
    promise.catch((e: unknown) => setError(ipcErrorText(e)))
  }

  // Clic = toucher, glisser = balayage, molette = défilement (fiche 044).
  const gestures = useScreenGestures({
    screen,
    scale,
    enabled: !!state?.touch,
    wheelScrolls: zoom === 'fit',
    feed,
    perform: (g) =>
      report(
        g.kind === 'tap'
          ? window.api.simulator.tap(conversationId, g.at.x, g.at.y)
          : window.api.simulator.swipe(conversationId, g.from, g.to, g.ms / 1000)
      ),
    // Doigt en direct (fiche 336) : la liste suit la souris, un appui tenu est un appui long.
    live: state?.liveTouch
      ? (phase, at) => report(window.api.simulator.touch(conversationId, phase, at.x, at.y))
      : undefined
  })

  const press = (button: 'home' | 'lock') =>
    report(window.api.simulator.button(conversationId, button))

  // État pas encore lu (onglet rouvert) : l'attente, jamais le choix à la place du démarrage en
  // cours (recette 2026-12-05) ni un panneau vide (revue 324-onglets, M2).
  if (!state) return <DeviceTabLoading />
  const announce = (
    <span className="sr-only" aria-live="polite" data-testid="device-start-announce">
      {handoff.announce}
    </span>
  )
  // Fin d'un enregistrement vidéo (fiche 342) : bandeau sous la barre, et aussi quand l'appareil
  // s'est arrêté entre-temps (la vidéo est là même si le simulateur ne l'est plus, fiche 346).
  const recordingNotice = state.lastRecording && (
    <RecordingNotice
      ended={state.lastRecording}
      onDismiss={() => {
        void window.api.simulator
          .record(conversationId, 'dismiss')
          .then(refresh, (error: unknown) => setError(ipcErrorText(error)))
      }}
      onError={setError}
    />
  )
  if (!state.device || !booted) {
    return (
      <>
        {announce}
        {recordingNotice}
        {recordingNotice && error && (
          <div className="browser-error" role="alert" data-testid="simulator-error">
            {error}
          </div>
        )}
        <DeviceStarter
          kind="ios"
          conversationId={conversationId}
          boot={starterBoot}
          stopped={state?.device?.state === 'Shutdown' ? state.device.udid : undefined}
          toolsMissing={state?.toolsMissing === true}
          refresh={refresh}
          onAnnounce={handoff.setAnnounce}
          focusInsideRef={handoff.focusInsideRef}
        />
      </>
    )
  }

  const showVideo = streaming && hasFrame
  const picture = (
    <>
      <canvas ref={canvas} className={showVideo ? '' : 'hidden'} data-testid="simulator-video" />
      {!showVideo && shot && (
        <img
          src={`data:image/jpeg;base64,${shot.data}`}
          alt={t('panel.device.screen', { name: state.device.name })}
          draggable={false}
          data-testid="simulator-screen"
        />
      )}
      {/* Ni image ni taille encore (simulateur qui ne dessine pas encore) : l'attente, pas un vide. */}
      {!showVideo && !shot && !screen && (
        <DeviceScreenWaiting unreadable={state.screenUnreadable === true} />
      )}
    </>
  )
  const homeSize = 44
  return (
    <>
      {announce}
      <div className="simulator-tab" data-testid="simulator-tab">
        <div className="simulator-bar" ref={bar}>
          <DeviceNameMenu
            kind="ios"
            conversationId={conversationId}
            current={{
              id: state.device.udid,
              name: state.device.name,
              detail: state.device.runtime
            }}
            onChanged={() => {
              setError(null)
              refresh()
            }}
            onStartOther={(device) => {
              // Le focus suit le démarrage, puis revient au nom en cas d'échec (B1, C30).
              handoff.focusInside()
              switchBack.remember(state.device?.udid ?? '', device)
            }}
            onStop={handoff.focusInside}
            onStopped={(name) => handoff.setAnnounce(t('deviceStart.announce.stopped', { name }))}
            onFailed={(text) => {
              handoff.cancel()
              switchBack.forget()
              setError(text)
            }}
          />
          {streaming && <LiveBadge testId="simulator-live" />}
          <SimulatorBarStatus state={state} streaming={streaming} fps={fps} />
          <span className="grow" />
          {booted && (
            <SimulatorRecordButton
              conversationId={conversationId}
              state={state}
              onError={setError}
            />
          )}
          {screen && chassis && (
            <DeviceZoomControls
              zoom={zoom}
              scale={scale}
              onZoom={setZoom}
              testId="simulator-zoom"
            />
          )}
        </div>
        {otherFailed && (
          <OtherDeviceNotice kind="ios" boot={otherFailed} onDismiss={switchBack.dismiss} />
        )}
        {/* Raison déjà dite sous la barre (moteur qui n'a pas démarré, fiche 344) : pas deux fois. */}
        {error && error !== state.engine?.error && (
          <div className="browser-error" role="alert" data-testid="simulator-error">
            {error}
          </div>
        )}
        {recordingNotice}
        <RotationNotice state={state} />
        {!state.touch && (
          <div className="simulator-hint" data-testid="simulator-engine-hint">
            {state.engine?.error ?? t('simulator.noEngine')}
          </div>
        )}
        {/* Sans touchers, la raison est déjà dite au-dessus (fiche 344) : pas deux fois. */}
        {streamNote && !streaming && state.touch && (
          <div className="simulator-hint">{streamNote}</div>
        )}
        <div className="simulator-screen" ref={area}>
          <div
            className={`device-stage${screen && chassis && outer && scale > 0 ? (zoom === 'fit' ? '' : ' zoomed') : ' fill'}`}
            ref={stage}
            data-testid="simulator-stage"
          >
            {screen && chassis && outer && scale > 0 ? (
              <div
                className="simulator-device"
                style={{
                  width: outer.width * scale,
                  height: outer.height * scale,
                  padding: `${chassis.top * scale}px ${chassis.side * scale}px`,
                  borderRadius:
                    (chassis.radius > 0 ? chassis.radius + chassis.side : chassis.side * 2.5) *
                    scale
                }}
                data-testid="simulator-device"
                data-home-button={chassis.homeButton ? 'true' : undefined}
              >
                <div
                  className={`simulator-display${state.touch ? ' touchable' : ''}`}
                  style={{
                    width: screen.width * scale,
                    height: screen.height * scale,
                    borderRadius: chassis.radius * scale
                  }}
                  {...gestures}
                  data-testid="simulator-display"
                >
                  {picture}
                  {state.touch && (
                    <GestureOverlay
                      feed={feed}
                      scale={scale}
                      screen={screen}
                      longPress={!!state.liveTouch}
                      agent={agentMark}
                    />
                  )}
                </div>
                {chassis.homeButton && (
                  <button
                    type="button"
                    className={`simulator-home${landscape ? ' sideways' : ''}`}
                    aria-label={t('panel.device.home')}
                    style={{
                      width: homeSize * scale,
                      height: homeSize * scale,
                      ...(landscape
                        ? homeSide(
                            state.orientation?.rotation,
                            ((chassis.side - homeSize) / 2) * scale
                          )
                        : { bottom: ((chassis.top - homeSize) / 2) * scale })
                    }}
                    onClick={() => press('home')}
                  />
                )}
              </div>
            ) : (
              picture
            )}
          </div>
          <DeviceControls testId="simulator-controls" ref={controls}>
            {state.touch && (
              <>
                <Tip label={t('panel.device.home')}>
                  <button
                    className="icon-button"
                    aria-label={t('panel.device.home')}
                    onClick={() => press('home')}
                  >
                    <Circle size={16} />
                  </button>
                </Tip>
                <Tip label={t('simulator.lock')}>
                  <button
                    className="icon-button"
                    aria-label={t('simulator.lock')}
                    onClick={() => press('lock')}
                  >
                    <Lock size={16} />
                  </button>
                </Tip>
                <ControlSeparator />
                <RotateButtons conversationId={conversationId} state={state} onError={setError} />
              </>
            )}
            {onAttach && (
              <>
                {state.touch && <ControlSeparator />}
                <AttachImageButton
                  label={t('panel.device.attach')}
                  testId="simulator-attach"
                  size="normal"
                  take={async () =>
                    screenAttachment(
                      await window.api.simulator.screenshot(conversationId),
                      t('simulator.title', { name: state.device?.name ?? '' }).trim()
                    )
                  }
                  onAttach={onAttach}
                />
              </>
            )}
          </DeviceControls>
          {state.touch && (
            <PostureControl conversationId={conversationId} state={state} onError={setError} />
          )}
        </div>
      </div>
    </>
  )
}

/**
 * Bouton d'accueil d'un appareil couché (fiche 343) : sur le côté, au milieu. Appareil tourné à
 * gauche (`landscapeLeft`, interface à 270°, relevé à l'essai réel) : le bas de l'appareil, donc le
 * bouton, passe à droite ; tourné à droite (90°) : à gauche.
 */
export function homeSide(rotation: number | undefined, gap: number) {
  return {
    top: '50%',
    transform: 'translateY(-50%)',
    ...(rotation === 90 ? { left: gap } : { right: gap })
  }
}
