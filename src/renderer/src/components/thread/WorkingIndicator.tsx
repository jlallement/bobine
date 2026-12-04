import { useContext, useEffect, useMemo, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  activityLabel,
  backgroundActivity,
  currentActivity,
  currentStepId,
  elapsedLabel,
  NOTHING_SINCE_MS,
  quietLabel,
  settledActivity
} from '@shared/activity'
import type { TranscriptItem } from '@shared/transcript'
import { SpoolMark } from '../common/SpoolMark'
import { DiscussionContext } from '../discussion/DocumentCards'

/** Début du tour en cours, par conversation (garde le chrono en changeant de conversation). */
const turnStarts = new Map<string, { userId: number; start: number }>()

function turnStart(conversationId: string, userId: number): number {
  const known = turnStarts.get(conversationId)
  if (known?.userId === userId) return known.start
  const start = Date.now()
  turnStarts.set(conversationId, { userId, start })
  return start
}

/** Début de l'étape en cours, par conversation : le temps repart de zéro à chaque étape (fiche 128). */
const stepStarts = new Map<string, { userId: number; stepId: number; start: number }>()

function stepStart(conversationId: string, userId: number, stepId: number): number {
  const known = stepStarts.get(conversationId)
  if (known?.userId === userId && known.stepId === stepId) return known.start
  const start = Date.now()
  stepStarts.set(conversationId, { userId, stepId, start })
  return start
}

/**
 * Indicateur d'activité à la fin du fil pendant que l'agent travaille, comme Claude Desktop :
 * bobine dont le fil s'enroule (fiche 069), ce qu'il fait (réfléchit, écrit, outil, attend votre accord)
 * et depuis quand : la durée du tour, et celle de l'étape en cours en plus petit (fiche 128 revue
 * par la fiche 267, recette D14 : « Réfléchit… 2 s » faisait croire le tour tout juste commencé).
 * Après la fin du tour, quand l'agent travaille encore (`background`, fiche 255) : le
 * sous-agent en cours ou « travaille après le tour », et le temps depuis l'envoi du message.
 */
export function WorkingIndicator({
  conversationId,
  items,
  workspace,
  background = false,
  silent = false
}: {
  conversationId: string
  items: readonly TranscriptItem[]
  /** Dossier de la conversation : chemins relatifs dans le libellé de l'outil (fiche 107). */
  workspace?: string
  /** Tour fini, l'agent travaille encore (sous-agent en arrière-plan, réponse hors tour). */
  background?: boolean
  /**
   * Bandeau de silence (fiche 194) : l'agent n'a rien envoyé depuis longtemps. Plus de verbe ni de
   * bobine qui tourne, qui contrediraient le bandeau : « Réponse en cours » et la durée du tour
   * (fiche 276, T13). Le verbe revient dès que l'agent reparle.
   */
  silent?: boolean
}) {
  // Recalculé quand le message de l'utilisateur change : le statut « occupé » arrive parfois avant
  // le message du nouveau tour, qui donnerait sinon le début du tour précédent (fiche 095).
  const user = items.findLast((i) => i.kind === 'user')
  const userId = user?.id ?? -1
  const stepId = currentStepId(items)
  // Après le tour, l'indicateur peut apparaître bien après l'envoi : l'heure du message fait foi.
  const sentAt = background ? user?.at : undefined
  const start = useMemo(
    () => sentAt ?? turnStart(conversationId, userId),
    [conversationId, userId, sentAt]
  )
  const stepAt = useMemo(
    () => stepStart(conversationId, userId, stepId),
    [conversationId, userId, stepId]
  )
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  // Discussion (fiche 224) : son dossier se dit « Documents ».
  const documents = useContext(DiscussionContext) ? t('discussion.documents.tab') : undefined
  const changedAt = useLastChange(items)
  const activity = background
    ? backgroundActivity(items)
    : settledActivity(currentActivity(items, workspace, documents), now - changedAt)
  const waiting = activity.kind === 'permission' || activity.kind === 'question'
  // Agent qui se tait : la roue de l'app, pas la bobine d'accent de l'attente de l'utilisateur, et
  // ce qui est vrai (« Rien reçu de l'agent depuis 1 min », chasse 1.4, revue UI).
  const quiet = silent || activity.kind === 'quiet'
  // « Rien reçu de l'agent depuis 1 min » dit déjà une durée : pas une seconde à côté (revue UI v3).
  const nothingSince = quiet && now - changedAt >= NOTHING_SINCE_MS
  // L'étape en plus petit, seulement si elle n'est pas le tour entier ; après le tour, le temps
  // depuis l'envoi seul : celui de l'étape ne dirait rien (fiche 255).
  const step =
    !background && !silent && stepAt - start >= 1000 ? elapsedLabel(now - stepAt) : undefined
  return (
    <div
      className={`working${waiting ? ' waiting' : ''}`}
      data-testid="working"
      data-activity={silent ? 'silent' : activity.kind}
    >
      {quiet ? (
        <LoaderCircle size={16} className="working-icon spin quiet" aria-hidden />
      ) : (
        <SpoolMark size={16} motion={waiting ? 'none' : 'loop'} className="working-icon" />
      )}
      {/* La région annoncée ne contient que l'activité (revue de la fiche 321) : les durées, qui
          changent chaque seconde, sont hors d'elle ; certains lecteurs d'écran relisaient toute
          la région à chaque seconde, même pour un changement caché. */}
      <span className="working-label" role="status" aria-live="polite">
        {silent ? quietLabel(now - changedAt) : activityLabel(activity)}
      </span>
      {/* Les durées changent chaque seconde : visibles, pas annoncées (fiche 304). */}
      {!nothingSince && (
        <span
          className="working-time"
          aria-hidden="true"
          title={t('activity.turnStarted', { elapsed: elapsedLabel(now - start) })}
        >
          {elapsedLabel(now - start)}
        </span>
      )}
      {step && (
        <span
          className="working-step"
          aria-hidden="true"
          title={t('activity.stepStarted', { elapsed: step })}
          data-testid="working-step"
        >
          {t('activity.step', { elapsed: step })}
        </span>
      )}
    </div>
  )
}

/**
 * Heure du dernier changement du fil (nouvel élément, texte qui s'allonge) : « Écrit… » ne dure
 * pas quand plus rien n'arrive (chasse 1.4, n° 13).
 */
function useLastChange(items: readonly TranscriptItem[]): number {
  const last = items.at(-1)
  const length = last && 'text' in last ? (last.text?.length ?? 0) : 0
  const mark = `${items.length}:${last?.id ?? ''}:${length}`
  return useMemo(() => clock(mark), [mark])
}

/** Heure d'un changement (le repère sert de clé au calcul). */
const clock = (_mark: string) => Date.now()
