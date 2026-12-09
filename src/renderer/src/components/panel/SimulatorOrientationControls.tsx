/**
 * Rotation et posture du simulateur iOS (fiche 343, maquette validée : variante A).
 * - Deux boutons dans la pastille : « Tourner à gauche », « Tourner à droite ». Grisés (mais
 *   focalisables) avec leur raison pendant un enregistrement ou avec AXe.
 * - Pour un appareil pliable (iPhone Duo) : boutons segmentés Fermé / Entrouvert / Ouvert sous la
 *   pastille, puis l'écran allumé en texte (le fait observé ; la posture est l'intention).
 * - Un bandeau d'information quand l'app au premier plan n'a pas suivi la rotation.
 * Jamais la couleur seule : le choix se lit au gras, au cadre et à l'ombre (Jérôme est protanope).
 */
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Info, LoaderCircle } from 'lucide-react'
import {
  SIMULATOR_POSTURES,
  type SimulatorPosture,
  type SimulatorRotation,
  type SimulatorState
} from '@shared/simulator'
import { Tip } from '../common/Menus'
import { ipcErrorText } from '../../ipc-errors'

/** Pourquoi la rotation et la posture sont impossibles ; `undefined` si elles le sont. */
function blocked(state: SimulatorState): 'needsNative' | 'recording' | undefined {
  if (!state.canRotate) return 'needsNative'
  if (state.recording) return 'recording'
  return undefined
}

/**
 * Téléphone et flèche, dans le sens du quart de tour : à gauche, la flèche passe au-dessus du
 * téléphone vers la gauche (sens anti-horaire, comme `rotate.left` d'Apple) ; à droite, l'inverse.
 */
function RotateIcon({ direction }: { direction: SimulatorRotation }) {
  const left = direction === 'left'
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x={left ? 5 : 10} y="8" width="9" height="13" rx="1.5" />
      <path d={left ? 'M21 12V8a4 4 0 0 0-4-4h-6' : 'M3 12V8a4 4 0 0 1 4-4h6'} />
      <path d={left ? 'm14 1-3 3 3 3' : 'm10 1 3 3-3 3'} />
    </svg>
  )
}

export function RotateButtons({
  conversationId,
  state,
  onError
}: {
  conversationId: string
  state: SimulatorState
  onError: (text: string | null) => void
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const reasonId = useId()
  const reason = blocked(state)
  const rotate = async (direction: SimulatorRotation) => {
    if (reason || pending) return
    setPending(true)
    onError(null)
    try {
      await window.api.simulator.rotate(conversationId, direction)
    } catch (error) {
      onError(ipcErrorText(error))
    } finally {
      setPending(false)
    }
  }
  const reasonText = reason ? t(`simulator.rotation.blocked.${reason}`) : undefined
  return (
    <>
      {(['left', 'right'] as const).map((direction) => {
        const label = t(`simulator.rotation.${direction}`)
        return (
          <Tip key={direction} label={reasonText ? `${label} — ${reasonText}` : label}>
            <button
              type="button"
              className="icon-button"
              aria-label={label}
              aria-disabled={reason || pending ? 'true' : undefined}
              aria-describedby={reason ? reasonId : undefined}
              onClick={() => void rotate(direction)}
              data-testid={`simulator-rotate-${direction}`}
            >
              <RotateIcon direction={direction} />
            </button>
          </Tip>
        )
      })}
      {reasonText && (
        <span id={reasonId} className="sr-only">
          {reasonText}
        </span>
      )}
    </>
  )
}

/** Silhouettes des postures (dessin de la maquette) : fermé, entrouvert, ouvert. */
function PostureIcon({ posture }: { posture: SimulatorPosture }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {posture === 'closed' && <rect x="8" y="3" width="8" height="18" rx="2" />}
      {posture === 'half_open' && (
        <>
          <path d="M11 5 3 7.5v11L11 21Z" />
          <path d="M13 5l8 2.5v11L13 21Z" />
        </>
      )}
      {posture === 'open' && (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M12 4v16" strokeDasharray="2 2" />
        </>
      )}
    </svg>
  )
}

/** Écran qu'une posture allume, quand ce n'est pas iOS qui choisit (entrouvert). */
const LIT_FOR: Partial<Record<SimulatorPosture, 'outer' | 'inner'>> = {
  closed: 'outer',
  open: 'inner'
}

/** Boutons segmentés de la posture et ligne « Écran allumé » ; rien sans charnière. */
export function PostureControl({
  conversationId,
  state,
  onError
}: {
  conversationId: string
  state: SimulatorState
  onError: (text: string | null) => void
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<SimulatorPosture | null>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const lineId = useId()
  const displays = state.displays
  if (!displays) return null
  const reason = blocked(state)
  const disabled = !!reason || pending !== null
  const current = pending ?? displays.posture

  const choose = async (posture: SimulatorPosture) => {
    if (disabled || posture === displays.posture) return
    setPending(posture)
    onError(null)
    try {
      const result = await window.api.simulator.posture(conversationId, posture)
      const expected = LIT_FOR[posture]
      if (expected && result.lit !== expected)
        onError(t('simulator.posture.notChanged', { posture: t(`simulator.posture.${posture}`) }))
    } catch (error) {
      onError(ipcErrorText(error))
    } finally {
      setPending(null)
    }
  }
  // Groupe radio : un seul arrêt de tabulation ; les flèches déplacent le focus, Espace ou
  // Entrée choisit (un changement de posture prend plusieurs secondes : jamais au simple passage).
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (index + step + SIMULATOR_POSTURES.length) % SIMULATOR_POSTURES.length
    buttons.current[next]?.focus()
  }
  const line = reason
    ? t(`simulator.posture.blocked.${reason}`)
    : pending
      ? t('simulator.posture.changing')
      : undefined
  return (
    <div className="simulator-posture" data-testid="simulator-posture">
      <div
        className="simulator-posture-seg"
        role="radiogroup"
        aria-label={t('simulator.posture.label')}
        aria-busy={pending ? 'true' : undefined}
        aria-describedby={lineId}
      >
        {SIMULATOR_POSTURES.map((posture, index) => (
          <button
            key={posture}
            ref={(element) => {
              buttons.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={posture === current}
            aria-disabled={disabled ? 'true' : undefined}
            tabIndex={posture === current ? 0 : -1}
            onClick={() => void choose(posture)}
            onKeyDown={(event) => onKey(event, index)}
            data-testid={`simulator-posture-${posture}`}
          >
            {pending === posture ? (
              <LoaderCircle size={16} className="spin" aria-hidden="true" />
            ) : (
              <PostureIcon posture={posture} />
            )}
            {t(`simulator.posture.${posture}`)}
          </button>
        ))}
      </div>
      <span className="simulator-lit" id={lineId} aria-live="polite" data-testid="simulator-lit">
        {line ?? (
          <>
            {t('simulator.posture.lit')} <b>{t(`simulator.posture.screens.${displays.lit}`)}</b>
            {displays.posture === 'half_open' && ` ${t('simulator.posture.chosenByIos')}`}
          </>
        )}
      </span>
    </div>
  )
}

type Word = 'portrait' | 'landscape' | 'portraitUpsideDown'
/** Mot d'une rotation de l'interface (0, 90, 180, 270). */
const UI_WORD: Record<number, Word> = {
  0: 'portrait',
  90: 'landscape',
  180: 'portraitUpsideDown',
  270: 'landscape'
}
/** Mot d'une orientation de l'appareil. */
const DEVICE_WORD: Record<string, Word> = {
  portrait: 'portrait',
  portraitUpsideDown: 'portraitUpsideDown',
  landscapeLeft: 'landscape',
  landscapeRight: 'landscape'
}

/** Bandeau d'information : l'app au premier plan n'a pas suivi la rotation (pas une erreur). */
export function RotationNotice({ state }: { state: SimulatorState }) {
  const { t } = useTranslation()
  const orientation = state.orientation
  if (!orientation?.notFollowed) return null
  const app = UI_WORD[orientation.rotation] ?? 'portrait'
  const device = DEVICE_WORD[orientation.notFollowed] ?? 'landscape'
  return (
    <div className="simulator-info" role="status" data-testid="simulator-rotation-notice">
      <Info size={14} aria-hidden="true" />
      <span>
        {t('simulator.rotation.notFollowed', {
          app: t(`simulator.rotation.words.${app}`),
          device: t(`simulator.rotation.words.${device}`)
        })}
      </span>
    </div>
  )
}
