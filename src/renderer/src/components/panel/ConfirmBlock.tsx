/**
 * Le seul modèle de confirmation sur place de la fiche 316 (revue C, M3), celui de la maquette 312
 * (`.mq-confirm`) : un bloc en colonne qui remplace la rangée d'actions — la question en gras, ce qui
 * serait perdu (en ambre, une même couleur partout), puis le refus à gauche (`ghost`) et l'action à
 * droite. Le refus prend le focus quand quelque chose serait perdu. Pour « Nettoyer »,
 * « Abandonner la fusion » et les orphelins. Revue C v3 (D1) : un groupe nommé par sa question et
 * décrit par ses pertes (lecteur d'écran), Échap vaut le refus, et le focus revient ensuite au
 * bouton qui a ouvert la question (`returnFocus`).
 */
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import '../../confirm-block.css'
import { isComposing } from '../../ime'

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
  idPrefix = testId,
  actionTestId,
  notice,
  returnFocus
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
  /** Repère de l'action, s'il diffère de `<préfixe>-confirm` (« Relire »). */
  actionTestId?: string
  /** Un avis sous la question, hors des pertes (revue C v4 V2) : « ce qui serait effacé a changé ». */
  notice?: ReactNode
  /** Le bouton qui a ouvert la question, relu après le refus (il a pu être rendu de nouveau). */
  returnFocus?: () => HTMLElement | null | undefined
}) {
  const refuseRef = useRef<HTMLButtonElement>(null)
  const id = useId()
  const losing = losses.length > 0
  // Revue C v4 (V1, V3) : à chaque bloc rendu (la clé change avec ce qui est montré), le focus va
  // au refus — jamais à l'action, jamais dans la zone de saisie.
  useEffect(() => {
    refuseRef.current?.focus()
  }, [])
  const refused = () => {
    onRefuse()
    // Après le rendu qui retire la question et remet la rangée d'actions.
    // Sauf si une nouvelle question s'est ouverte entre-temps : elle garde son focus.
    if (returnFocus) {
      setTimeout(() => {
        if (!document.activeElement?.closest('.confirm-block')) returnFocus()?.focus()
      }, 0)
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isComposing(event) || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    refused()
  }
  return (
    <div
      className="confirm-block"
      role="group"
      aria-labelledby={`${id}-question`}
      {...(losing ? { 'aria-describedby': `${id}-losses` } : {})}
      onKeyDown={onKeyDown}
      data-testid={testId}
    >
      <span className="confirm-block-question" id={`${id}-question`}>
        {question}
      </span>
      {notice && (
        <span className="confirm-block-notice" data-testid={`${idPrefix}-changed`}>
          {notice}
        </span>
      )}
      {losing && (
        <span className="confirm-block-losses" id={`${id}-losses`}>
          {losses.map((loss) => (
            <span
              key={loss.id}
              className="confirm-block-loss"
              data-testid={`${idPrefix}-${loss.id}`}
            >
              {loss.text}
              {/* Revue C v4 V5 : le lecteur d'écran marque une pause entre deux pertes. */}
              {!(typeof loss.text === 'string' && /[.!?:]$/.test(loss.text)) && (
                <span className="sr-only">.</span>
              )}
            </span>
          ))}
        </span>
      )}
      <div className="worktree-form-actions">
        <button
          type="button"
          className="btn small ghost"
          ref={refuseRef}
          onClick={refused}
          data-testid={`${idPrefix}-keep`}
        >
          {refuse}
        </button>
        <button
          type="button"
          // Revue C v3 D6 : une action qui n'efface rien (« Archiver ») en bouton normal.
          className={`btn small${danger ? ' danger' : ''}`}
          disabled={busy}
          onClick={onAction}
          data-testid={actionTestId ?? `${idPrefix}-confirm`}
        >
          {action}
        </button>
      </div>
    </div>
  )
}
