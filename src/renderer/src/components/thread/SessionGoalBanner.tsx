import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ChevronDown, CirclePause, Goal } from 'lucide-react'
import type { SessionGoal } from '@shared/agent'
import { Tip } from '../common/Menus'
import '../../session-goal.css'

/** Bulle du texte replié : coupée comme la ligne « Objectif atteint » du fil. */
const TIP_CHARS = 300
/** En deçà, « Détails » ne garde que son chevron (maquette v3, cas 8). */
const COMPACT_PX = 560

const elide = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

/**
 * Objectif de session de l'agent (fiche 351), sous le titre de la conversation, hors du fil : une
 * ligne tant qu'il est en cours ou en pause, rien sinon. L'état se lit par une icône de forme
 * différente et un mot ; le filet coloré ne fait que le redire (protanopie). État générique : le
 * format de chaque agent est lu par son profil, côté main. La zone annoncée reste montée quand le
 * bandeau part, pour dire « Objectif atteint » ou « Objectif effacé ». Monté par conversation
 * (`key`) : changer de conversation n'annonce rien.
 */
export function SessionGoalBanner({ goal }: { goal: SessionGoal | undefined }) {
  const announced = useGoalAnnouncement(goal)
  const shown = goal && (goal.status === 'active' || goal.status === 'paused') ? goal : undefined
  return (
    <>
      {shown && <GoalBand goal={shown} />}
      <span role="status" className="sr-only" data-testid="session-goal-status">
        {announced}
      </span>
    </>
  )
}

function GoalBand({ goal }: { goal: SessionGoal }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const detailId = useId()
  const slot = useRef<HTMLDivElement>(null)
  const compact = useNarrow(slot)
  const paused = goal.status === 'paused'
  const Icon = paused ? CirclePause : Goal
  const reason = paused ? goal.reason : undefined
  const tip = elide(goal.objective, TIP_CHARS)
  const label = open ? t('sessionGoal.hideDetails') : t('sessionGoal.details')
  const rounds = goal.rounds ?? 0
  const button = (
    <button
      type="button"
      className={`goal-button no-drag${compact ? ' icon-only' : ''}`}
      aria-expanded={open}
      aria-controls={detailId}
      {...(compact ? { 'aria-label': label } : {})}
      onClick={() => setOpen(!open)}
      data-testid="session-goal-toggle"
    >
      {!compact && <span>{label}</span>}
      <ChevronDown size={14} className="goal-chevron" aria-hidden="true" />
    </button>
  )
  return (
    <div className="goal-slot" ref={slot}>
      <div
        className="goal"
        data-status={goal.status}
        data-open={open}
        role="region"
        aria-label={t('sessionGoal.region')}
        data-testid="session-goal"
      >
        <div className="goal-row">
          <span className="goal-state">
            <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{t(paused ? 'sessionGoal.paused' : 'sessionGoal.active')}</span>
          </span>
          <span className="goal-sep" aria-hidden="true">
            ·
          </span>
          {/* Élision visuelle seulement : le lecteur d'écran lit tout, sauf déplié (le détail le
              redit). Un clic déplie aussi ; au clavier, c'est le bouton. */}
          <span
            className="goal-text"
            aria-hidden={open || undefined}
            title={reason ? t('sessionGoal.objectiveTip', { objective: tip }) : tip}
            onClick={() => setOpen(!open)}
            data-testid="session-goal-text"
          >
            {reason ? <span lang="en">{reason}</span> : goal.objective}
          </span>
          {/* Étroit : les tours cèdent la place à l'objectif (ils sont dans « Détails »). */}
          {!paused && !compact && rounds > 0 && (
            <span className="goal-round" aria-hidden={open || undefined}>
              {goal.maxRounds
                ? t('sessionGoal.turn', { n: rounds, max: goal.maxRounds })
                : t('sessionGoal.turnNoLimit', { n: rounds })}
            </span>
          )}
          {compact ? <Tip label={label}>{button}</Tip> : button}
        </div>
        <div className="goal-detail" id={detailId} hidden={!open} data-testid="session-goal-detail">
          <p className="goal-full">{goal.objective}</p>
          {(reason || rounds > 0) && (
            <dl className="goal-facts">
              {reason && (
                <>
                  <dt>{t('sessionGoal.reason')}</dt>
                  <dd lang="en">{reason}</dd>
                </>
              )}
              {rounds > 0 && (
                <>
                  <dt>{t(goal.maxRounds ? 'sessionGoal.turns' : 'sessionGoal.turnsNoLimit')}</dt>
                  <dd>
                    {goal.maxRounds
                      ? t('sessionGoal.turnsValue', { n: rounds, max: goal.maxRounds })
                      : rounds}
                  </dd>
                </>
              )}
            </dl>
          )}
        </div>
      </div>
    </div>
  )
}

/** L'emplacement est-il étroit (fenêtre réduite, panneau ouvert) ? */
function useNarrow(slot: React.RefObject<HTMLDivElement | null>): boolean {
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    const element = slot.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const measure = () => setNarrow(element.clientWidth > 0 && element.clientWidth < COMPACT_PX)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [slot])
  return narrow
}

/**
 * Ce que la zone annoncée dit d'un changement d'état : posé, en pause (et pourquoi), repris,
 * atteint, effacé ; jamais un tour de plus. Rien au montage (conversation ouverte ou changée).
 */
function useGoalAnnouncement(goal: SessionGoal | undefined): string {
  const { t } = useTranslation()
  const [previous, setPrevious] = useState(goal)
  const [text, setText] = useState('')
  // Comparé au rendu (et non dans un effet) : l'annonce part avec l'état qui la cause.
  if (goal !== previous) {
    setPrevious(goal)
    const changed =
      goal && (previous?.status !== goal.status || previous.objective !== goal.objective)
    if (changed) setText(announcement(goal, t))
  }
  return text
}

function announcement(goal: SessionGoal, t: TFunction): string {
  if (goal.status === 'active') return t('sessionGoal.announceActive')
  if (goal.status === 'achieved') return t('sessionGoal.announceAchieved')
  if (goal.status === 'cleared') return t('sessionGoal.announceCleared')
  return goal.reason
    ? t('sessionGoal.announcePaused', { reason: goal.reason })
    : t('sessionGoal.paused')
}
