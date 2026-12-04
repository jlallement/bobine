import { SlidersHorizontal } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Tip } from '../common/Menus'

/**
 * Place des puces de mode et de modèle (fiche 185, F11 / idée P6). Elles n'arrivent qu'une fois
 * l'agent prêt : sans rien, la barre se décale d'un coup. Leur largeur, retenue par profil d'agent,
 * réserve leur place en attendant, avec leur dernier texte grisé (chasse 1.4, n° 16 : plus de
 * pastille vide) ; la puce la remplace en fondu
 * (`motion.css`). Profil inconnu, ou jamais mesuré : rien n'est réservé (jamais la largeur d'un
 * autre agent, qui décalerait la barre à son tour).
 */
type Slot = 'mode' | 'model'
/** Largeur de chaque puce, et son dernier texte (montré grisé pendant le démarrage, chasse 1.4). */
type Widths = Partial<Record<Slot, number>> & Partial<Record<`${Slot}Text`, string>>

const KEY = 'bobine.composerChipWidths'
const SELECTORS: Record<Slot, string> = { mode: '.mode-chip', model: '.model-chip' }

function readAll(): Record<string, Widths> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Widths>
  } catch {
    return {}
  }
}

/** Largeurs à réserver pour ce profil, seulement tant que l'agent démarre. */
export function useReservedWidths(profileId: string | undefined, starting: boolean): Widths {
  return useMemo(
    () => (starting && profileId ? (readAll()[profileId] ?? {}) : {}),
    [starting, profileId]
  )
}

/**
 * Retient la largeur des puces affichées pour ce profil. Mesurée quand elles changent (prêt,
 * valeur choisie), pas à chaque frappe ; écrite seulement si elle a changé.
 */
export function useRememberChipWidths(
  bar: RefObject<HTMLElement | null>,
  profileId: string | undefined,
  ready: boolean,
  chipsKey: string
): void {
  // Puces déjà mesurées pour ce profil (mêmes valeurs) : rien à relire. Chaque fin de tour repasse
  // par « prêt » ; relire `offsetWidth` dans le rendu forçait alors une mise en page de tout le
  // document, long fil compris (≈ 100 ms sur 5 000 éléments, e2e `perf`, chasse 1.4).
  const measured = useRef<string | null>(null)
  useLayoutEffect(() => {
    const element = bar.current
    if (!element || !ready || !profileId) return
    const key = `${profileId}\n${chipsKey}`
    if (measured.current === key) return
    measured.current = key
    const widths: Widths = {}
    for (const slot of ['mode', 'model'] as const) {
      const chip = element.querySelector<HTMLElement>(SELECTORS[slot])
      if (chip?.offsetWidth) widths[slot] = chip.offsetWidth
      const text = chip?.querySelector('.chip-label')?.textContent?.trim()
      if (text) widths[`${slot}Text`] = text
    }
    const all = readAll()
    if (JSON.stringify(all[profileId] ?? {}) === JSON.stringify(widths)) return
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...all, [profileId]: widths }))
    } catch {
      // Stockage indisponible : la barre se décalera, comme avant.
    }
  }, [bar, profileId, ready, chipsKey])
}

/**
 * À la place d'une puce qui va arriver : son dernier texte, grisé ; sinon `fallback` (« Démarrage… »
 * pour le modèle) ; sinon la place seule, sans pastille vide (chasse 1.4, n° 16).
 */
export function ChipPlaceholder({
  width,
  text,
  fallback,
  reason
}: {
  width: number | undefined
  text?: string | undefined
  fallback?: string
  /** Pourquoi elle est grisée (relecture I6) : infobulle et description, atteinte au clavier. */
  reason?: string
}) {
  if (!width) return null
  const shown = text ?? fallback
  const className = `chip-placeholder${shown ? ' with-text' : ''}`
  if (!reason) {
    return (
      <span
        className={className}
        style={{ width }}
        aria-hidden="true"
        data-testid="chip-placeholder"
      >
        {shown}
      </span>
    )
  }
  return (
    <Tip label={reason}>
      <button
        type="button"
        className={className}
        style={{ width }}
        aria-disabled
        aria-description={reason}
        data-reason={reason}
        data-testid="chip-placeholder"
      >
        {shown}
      </button>
    </Tip>
  )
}

/**
 * Bouton des réglages de la session pendant le démarrage (relecture I6) : grisé, il dit pourquoi
 * (infobulle, description) au lieu d'un bouton `disabled` muet ; aucun menu ne s'ouvre.
 */
export function StartingSettingsButton({ label, reason }: { label: string; reason: string }) {
  return (
    <Tip label={reason}>
      <button
        type="button"
        className="icon-button"
        aria-label={label}
        aria-disabled
        aria-description={reason}
        data-reason={reason}
        data-testid="session-settings"
      >
        <SlidersHorizontal size={17} />
      </button>
    </Tip>
  )
}
