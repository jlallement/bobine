/**
 * Le seul modèle de confirmation sur place de la fiche 316 (revue C, M3), celui de la maquette 312
 * (`.mq-confirm`) : un bloc en colonne qui remplace la rangée d'actions — la question en gras, ce qui
 * serait perdu (en ambre, une même couleur partout), puis le refus à gauche (`ghost`) et l'action à
 * droite. Le refus prend le focus quand quelque chose serait perdu. Pour « Nettoyer »,
 * « Abandonner la fusion » et les orphelins.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import '../../confirm-block.css'

export function ConfirmBlock({
  question,
  losses = [],
  refuse,
  action,
  danger = true,
  busy = false,
  onRefuse,
  onAction,
  testId,
  idPrefix = testId
}: {
  question: ReactNode
  losses?: readonly { id: string; text: ReactNode }[]
  refuse: string
  action: string
  /** L'action efface quelque chose (style danger) ; sinon, style normal. */
  danger?: boolean
  busy?: boolean
  onRefuse: () => void
  onAction: () => void
  testId: string
  /** Préfixe des repères des boutons et des pertes (`<préfixe>-keep`, `-confirm`, `-<id>`). */
  idPrefix?: string
}) {
  const refuseRef = useRef<HTMLButtonElement>(null)
  const losing = losses.length > 0
  useEffect(() => {
    if (losing) refuseRef.current?.focus()
  }, [losing])
  return (
    <div className="confirm-block" role="group" data-testid={testId}>
      <span className="confirm-block-question">{question}</span>
      {losses.map((loss) => (
        <span key={loss.id} className="confirm-block-loss" data-testid={`${idPrefix}-${loss.id}`}>
          {loss.text}
        </span>
      ))}
      <div className="worktree-form-actions">
        <button
          type="button"
          className="btn small ghost"
          ref={refuseRef}
          onClick={onRefuse}
          data-testid={`${idPrefix}-keep`}
        >
          {refuse}
        </button>
        <button
          type="button"
          className={`btn small ${danger ? 'danger' : 'primary'}`}
          disabled={busy}
          onClick={onAction}
          data-testid={`${idPrefix}-confirm`}
        >
          {action}
        </button>
      </div>
    </div>
  )
}
