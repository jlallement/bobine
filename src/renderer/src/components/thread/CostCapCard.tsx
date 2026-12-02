import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleDollarSign } from 'lucide-react'
import { formatCap } from '@shared/cost-cap'
import type { TranscriptItem } from '@shared/transcript'
import { TurnControlsContext } from '../../turn-controls'
import '../../turn-guards.css'

type Card = Extract<TranscriptItem, { kind: 'cost-cap' }>

/** Avant le message retenu : le vôtre, ou une consigne de l'app (réveil, fusion, tour de table). */
function heldLabel(item: Card) {
  if (item.heldByApp)
    return item.answer === 'continue' ? 'turnGuards.cap.heldAppSent' : 'turnGuards.cap.heldApp'
  return item.answer === 'continue' ? 'turnGuards.cap.heldSent' : 'turnGuards.cap.held'
}

/** Après « Arrêter » : le message retenu n'est pas parti, ou le tour s'est arrêté. */
function stoppedLabel(item: Card) {
  if (item.held === undefined) return 'turnGuards.cap.stopped'
  return item.heldByApp ? 'turnGuards.cap.heldAppDropped' : 'turnGuards.cap.heldDropped'
}

/**
 * Plafond de coût franchi (fiche 157) : ce que la conversation a coûté, et « Continuer (plafond
 * + X) » ou « Arrêter » ; une fois répondu, ce qui a été choisi. Sans `TurnControls` (fil d'un
 * sous-agent, essais), la carte se lit sans boutons.
 */
export function CostCapCard({ item }: { item: Card }) {
  const { t } = useTranslation()
  const controls = useContext(TurnControlsContext)
  const values = {
    spent: formatCap(item.spent, item.unit, true),
    limit: formatCap(item.limit, item.unit)
  }
  return (
    <div className="cost-cap-card" data-testid="cost-cap-card" data-answer={item.answer ?? ''}>
      <div className="cost-cap-title">
        <CircleDollarSign size={15} aria-hidden />
        <strong>{t('turnGuards.cap.title')}</strong>
      </div>
      <p className="cost-cap-detail">
        {t(item.interrupted ? 'turnGuards.cap.interrupted' : 'turnGuards.cap.ended', values)}
      </p>
      {item.held !== undefined && (
        <blockquote className="cost-cap-held" data-testid="cost-cap-held">
          <span>{t(heldLabel(item))}</span>
          {/* Guillemets de la langue, espaces insécables comprises (revue UI, chasse 1.4). */}
          {item.held && (
            <span className="cost-cap-quote">
              {t('turnGuards.cap.heldQuote', { text: item.held })}
            </span>
          )}
        </blockquote>
      )}
      {item.answer ? (
        <p className="cost-cap-answer" data-testid="cost-cap-answer">
          {item.answer === 'continue'
            ? t('turnGuards.cap.continued', {
                limit: formatCap(item.raisedTo ?? item.limit + item.step, item.unit)
              })
            : t(stoppedLabel(item))}
        </p>
      ) : (
        controls &&
        !item.superseded && (
          <div className="cost-cap-actions">
            <button
              type="button"
              className="btn primary small"
              onClick={() => controls.answerCostCap(item.id, 'continue')}
              data-testid="cost-cap-continue"
            >
              {t('turnGuards.cap.continue', { step: formatCap(item.step, item.unit, true) })}
            </button>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => controls.answerCostCap(item.id, 'stop')}
              data-testid="cost-cap-stop"
            >
              {t('turnGuards.cap.stop')}
            </button>
          </div>
        )
      )}
    </div>
  )
}
