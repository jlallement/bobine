/**
 * Enregistrement vidéo dans la barre de l'onglet Simulateur (fiche 342) : ⏺ pour démarrer, puis,
 * pendant l'enregistrement, un repère « REC » (pastille ronde, texte, durée qui avance) et ■
 * « Arrêter » ; à la fin, un bandeau sous la barre avec « Ouvrir » et « Afficher dans le Finder ».
 * Jamais la couleur seule : la forme (rond, carré) et le texte disent l'état (Jérôme est protanope).
 */
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Square, X } from 'lucide-react'
import type {
  SimulatorRecordingEnded,
  SimulatorRecordingView,
  SimulatorState
} from '@shared/simulator'
import { Tip } from '../common/Menus'
import { ipcErrorText } from '../../ipc-errors'

/** `m:ss` d'une durée en millisecondes. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Taille lisible (« 4,1 Mo ») dans la langue de l'interface. */
function megabytes(bytes: number, language: string): string {
  return (bytes / 1024 ** 2).toLocaleString(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })
}

/** Durée qui avance chaque seconde depuis `startedAt` (0 au départ, jamais négative). */
function useElapsed(startedAt: number | undefined): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startedAt === undefined) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [startedAt])
  return startedAt === undefined ? 0 : Math.max(0, now - startedAt)
}

/** Bouton ⏺ / repère « REC » et ■, dans la barre. */
export function SimulatorRecordButton({
  conversationId,
  state,
  onError
}: {
  conversationId: string
  state: SimulatorState
  /** Refus de démarrer ou d'arrêter, à montrer sous la barre. */
  onError: (text: string) => void
}) {
  const { t } = useTranslation()
  const recording = state.recording
  const elapsed = useElapsed(recording?.startedAt)
  const [pending, setPending] = useState(false)

  const start = async () => {
    setPending(true)
    try {
      const answer = await window.api.simulator.record(conversationId, 'start')
      if (answer.refused)
        onError(t(`simulator.record.refused.${answer.refused}`, { detail: answer.detail ?? '' }))
    } catch (error) {
      onError(ipcErrorText(error))
    } finally {
      setPending(false)
    }
  }
  const stop = async () => {
    setPending(true)
    try {
      await window.api.simulator.record(conversationId, 'stop')
    } catch (error) {
      onError(ipcErrorText(error))
    } finally {
      setPending(false)
    }
  }

  if (recording)
    return (
      <RecordingIndicator recording={recording} elapsed={elapsed} pending={pending} onStop={stop} />
    )
  // Moteur qui n'enregistre pas (AXe) : grisé avec sa raison, plutôt qu'absent.
  const unavailable = !state.canRecord
  const label = unavailable ? t('simulator.record.needsNative') : t('simulator.record.start')
  return (
    <Tip label={label}>
      <button
        type="button"
        className="icon-button small simulator-record"
        aria-label={label}
        aria-disabled={unavailable || pending ? 'true' : undefined}
        onClick={() => {
          if (!unavailable && !pending) void start()
        }}
        data-testid="simulator-record"
      >
        {/* Glyphe d'enregistrement : anneau et disque plein (la forme dit « bouton », pas la
            couleur seule, à côté de la pastille d'état du moteur). */}
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="8" cy="8" r="3.75" className="simulator-record-dot" />
        </svg>
      </button>
    </Tip>
  )
}

function RecordingIndicator({
  recording,
  elapsed,
  pending,
  onStop
}: {
  recording: SimulatorRecordingView
  elapsed: number
  pending: boolean
  onStop: () => void
}) {
  const { t } = useTranslation()
  const time = clock(elapsed)
  const limit = clock(recording.maxSeconds * 1000)
  const title =
    recording.by === 'agent'
      ? t('simulator.record.byAgentTitle', { time, limit })
      : t('simulator.record.byUserTitle', { time, limit })
  return (
    <span className="simulator-recording" data-testid="simulator-recording" title={title}>
      <span className="simulator-rec-mark" aria-hidden="true">
        <span className="simulator-rec-dot" />
        {t('simulator.record.rec')}
      </span>
      {recording.by === 'agent' && (
        <span className="simulator-rec-by" data-testid="simulator-recording-agent">
          {t('simulator.record.agent')}
        </span>
      )}
      <span
        className="simulator-rec-time"
        aria-hidden="true"
        data-testid="simulator-recording-time"
      >
        {time}
      </span>
      <button
        type="button"
        className="simulator-rec-stop"
        aria-label={t('simulator.record.stopLabel', { time })}
        aria-disabled={pending ? 'true' : undefined}
        onClick={() => {
          if (!pending) onStop()
        }}
        data-testid="simulator-record-stop"
      >
        <Square size={10} aria-hidden="true" fill="currentColor" />
        <span>{t('simulator.record.stop')}</span>
      </button>
    </span>
  )
}

/** Fin du dernier enregistrement de la conversation, écoutée pour le bandeau. */
export function useRecordingEnded(conversationId: string) {
  // Gardée avec sa conversation : une autre conversation affichée ne la montre pas.
  const [ended, setEnded] = useState<SimulatorRecordingEnded | null>(null)
  useEffect(
    () =>
      window.api.simulator.onRecordingEnded((end) => {
        if (end.conversationId === conversationId) setEnded(end)
      }),
    [conversationId]
  )
  const dismiss = useCallback(() => setEnded(null), [])
  return { ended: ended?.conversationId === conversationId ? ended : null, dismiss }
}

/** Bandeau de fin : la vidéo et ses deux actions, ou l'échec. */
export function RecordingNotice({
  ended,
  onDismiss,
  onError
}: {
  ended: SimulatorRecordingEnded
  onDismiss: () => void
  onError: (text: string) => void
}) {
  const { t, i18n } = useTranslation()
  const file = ended.file
  const open = (how: 'open' | 'reveal') => {
    if (!file) return
    void window.api.simulator.openRecording(file.path, how).catch((error: unknown) => {
      onError(ipcErrorText(error))
    })
  }
  const text = !file
    ? t('simulator.record.lost')
    : t(file.ending === 'interrupted' ? 'simulator.record.interrupted' : 'simulator.record.saved', {
        duration: clock(file.durationMs),
        size: megabytes(file.bytes, i18n.language)
      })
  return (
    <div
      className={`simulator-rec-notice${file ? '' : ' failed'}`}
      role={file ? 'status' : 'alert'}
      data-testid="simulator-recording-notice"
    >
      <span className="simulator-rec-notice-text" title={file ? file.path : ended.error}>
        {text}
      </span>
      {file && (
        <>
          <button type="button" className="simulator-rec-action" onClick={() => open('open')}>
            {t('simulator.record.open')}
          </button>
          <button type="button" className="simulator-rec-action" onClick={() => open('reveal')}>
            {t('simulator.record.reveal')}
          </button>
        </>
      )}
      <Tip label={t('simulator.record.dismiss')}>
        <button
          type="button"
          className="icon-button simulator-rec-dismiss"
          aria-label={t('simulator.record.dismiss')}
          onClick={onDismiss}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </Tip>
    </div>
  )
}
